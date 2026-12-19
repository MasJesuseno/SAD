import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ScopeLevel } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';

export interface AuthUser {
  id: number;
  username: string;
  employeeId: number | null;
  branchId: number | null;
  counterId: number | null;
  fullName: string;
  roles: string[];
  permissions: string[];
  scopeLevel: ScopeLevel;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function toDateOnlyStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toUtcDateOnlyStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Validasi masa aktif user berdasarkan tanggal kalender (activeFrom <= hari ini <= activeUntil).
 * Mengembalikan pesan error jika di luar masa aktif, atau null jika valid.
 */
export function checkUserActivePeriod(user: {
  isActive: boolean;
  activeFrom?: Date | null;
  activeUntil?: Date | null;
  employee?: { endDate?: Date | null } | null;
}): string | null {
  if (!user.isActive) {
    return 'Akun tidak aktif. Hubungi administrator.';
  }
  const todayStr = toDateOnlyStr(new Date());
  if (user.activeFrom) {
    const fromStr = toUtcDateOnlyStr(user.activeFrom);
    if (todayStr < fromStr) {
      return `Akun belum aktif. Masa aktif mulai tanggal ${fromStr}.`;
    }
  }
  if (user.employee?.endDate) {
    const empEndStr = toUtcDateOnlyStr(user.employee.endDate);
    if (todayStr > empEndStr) {
      return `Masa kerja karyawan telah berakhir pada tanggal ${empEndStr}. Hubungi SDM / admin.`;
    }
  }
  if (user.activeUntil) {
    const untilStr = toUtcDateOnlyStr(user.activeUntil);
    if (todayStr > untilStr) {
      return `Masa aktif akun telah berakhir pada tanggal ${untilStr}. Hubungi admin untuk perpanjangan.`;
    }
  }
  return null;
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : (req.query.token as string | undefined);
    if (!token) {
      res.status(401).json({ message: 'Token autentikasi tidak ditemukan' });
      return;
    }

    const decoded = jwt.verify(token, env.jwtSecret) as { userId: number };
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        employee: true,
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      res.status(401).json({ message: 'Akun tidak ditemukan' });
      return;
    }

    const activeErr = checkUserActivePeriod(user);
    if (activeErr) {
      res.status(401).json({ message: activeErr });
      return;
    }

    const roles = user.userRoles.map((ur) => ur.role.code);
    const permSet = new Set<string>();
    let highestScope: ScopeLevel = ScopeLevel.COUNTER;

    for (const ur of user.userRoles) {
      if (ur.role.scopeLevel === ScopeLevel.NATIONAL) {
        highestScope = ScopeLevel.NATIONAL;
      } else if (ur.role.scopeLevel === ScopeLevel.BRANCH && highestScope !== ScopeLevel.NATIONAL) {
        highestScope = ScopeLevel.BRANCH;
      }
      for (const rp of ur.role.rolePermissions) {
        permSet.add(rp.permission.code);
      }
    }

    req.user = {
      id: user.id,
      username: user.username,
      employeeId: user.employeeId,
      branchId: user.currentBranchId ?? user.employee?.currentBranchId ?? null,
      counterId: user.currentCounterId ?? user.employee?.currentCounterId ?? null,
      fullName: user.fullName ?? user.employee?.fullName ?? user.username,
      roles,
      permissions: Array.from(permSet),
      scopeLevel: highestScope,
    };

    next();
  } catch {
    res.status(401).json({ message: 'Token tidak valid atau sudah kedaluwarsa' });
  }
}

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }
    if (req.user.roles.includes('SUPER_ADMIN') || req.user.permissions.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({ message: `Akses ditolak. Membutuhkan izin: ${permission}` });
  };
}

export function requireAnyPermission(permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }
    if (
      req.user.roles.includes('SUPER_ADMIN') ||
      permissions.some((p) => req.user!.permissions.includes(p))
    ) {
      next();
      return;
    }
    res.status(403).json({ message: `Akses ditolak. Membutuhkan izin: ${permissions.join(' atau ')}` });
  };
}

/**
 * Role yang boleh melihat/menindak data seluruh cabang atau seluruh user.
 */
const ELEVATED_ROLES = [
  'SUPER_ADMIN',
  'BRANCH_ADMIN',
  'FINANCE_RECON',
  'APPROVAL_TEAM',
  'EXECUTIVE_VIEWER',
];

/**
 * Kasir / Frontliner Counter hanya boleh melihat & menindak donasi yang ia input sendiri.
 */
export function isOwnDataOnly(req: Request): boolean {
  if (!req.user) return false;
  return (
    req.user.roles.includes('CASHIER_COUNTER') &&
    !req.user.roles.some((r) => ELEVATED_ROLES.includes(r))
  );
}

export function getBranchFilter(req: Request, requestedBranchId?: number): number | undefined {
  if (!req.user) return requestedBranchId;
  if (req.user.scopeLevel === ScopeLevel.NATIONAL || req.user.roles.includes('SUPER_ADMIN')) {
    return requestedBranchId || undefined;
  }
  return req.user.branchId ?? undefined;
}
