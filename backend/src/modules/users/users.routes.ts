import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ScopeLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, checkUserActivePeriod, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';

const router = Router();
router.use(authenticate);

const userSignaturesDir = path.resolve(__dirname, '../../../uploads/user-signatures');
ensureUploadDir(userSignaturesDir);

const userSignatureUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, userSignaturesDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `user-${req.params.id}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Format tanda tangan harus PNG atau JPG/JPEG agar tampil di Kuitansi PDF'));
      return;
    }
    cb(null, true);
  },
});

function computePeriodStatus(u: { isActive: boolean; activeFrom: Date | null; activeUntil: Date | null }) {
  if (!u.isActive) return 'INACTIVE';
  const err = checkUserActivePeriod(u);
  if (!err) return 'ACTIVE';
  if (err.includes('belum aktif')) return 'UPCOMING';
  return 'EXPIRED';
}

router.get('/', requirePermission('users.view'), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        isActive: true,
        activeFrom: true,
        activeUntil: true,
        signatureUrl: true,
        lastLoginAt: true,
        employeeId: true,
        currentBranchId: true,
        currentCounterId: true,
        currentBranch: { select: { id: true, code: true, name: true } },
        currentCounter: { select: { id: true, code: true, name: true, counterType: true } },
        employee: {
          select: {
            id: true,
            nip: true,
            fullName: true,
            employmentStatus: true,
            currentBranch: { select: { id: true, name: true } },
          },
        },
        userRoles: { include: { role: { select: { id: true, code: true, name: true, scopeLevel: true } } } },
        _count: { select: { placements: true, createdDonations: true } },
      },
      orderBy: { id: 'asc' },
    });

    res.json(
      users.map((u) => ({
        ...u,
        unlimitedLogin: Boolean(u.employee?.employmentStatus === 'ACTIVE' && !u.activeFrom && !u.activeUntil),
        periodStatus: computePeriodStatus(u),
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      employeeId: z.coerce.number().int().positive().optional().nullable(),
      username: z.string().min(3).max(50),
      fullName: z.string().max(120).optional().nullable(),
      email: z.string().email().optional().nullable().or(z.literal('')),
      password: z.string().min(6),
      roleIds: z.array(z.coerce.number().int().positive()).min(1),
      currentBranchId: z.coerce.number().int().positive().optional().nullable(),
      currentCounterId: z.coerce.number().int().positive().optional().nullable(),
      unlimitedLogin: z.boolean().default(false),
      activeFrom: z.string().optional().nullable().or(z.literal('')),
      activeUntil: z.string().optional().nullable().or(z.literal('')),
      isActive: z.boolean().default(true),
    });
    const body = schema.parse(req.body);

    let branchId = body.currentBranchId ?? null;
    let resolvedName = body.fullName || null;
    let linkedEmp: { id: number; fullName: string; currentBranchId: number; employmentStatus: string } | null = null;
    if (body.employeeId) {
      linkedEmp = await prisma.employee.findUnique({ where: { id: body.employeeId } });
      if (linkedEmp) {
        if (!branchId) branchId = linkedEmp.currentBranchId;
        if (!resolvedName) resolvedName = linkedEmp.fullName;
      }
    }

    if (body.unlimitedLogin) {
      if (!linkedEmp || linkedEmp.employmentStatus !== 'ACTIVE') {
        res.status(400).json({ message: 'Unlimited Login hanya diperbolehkan untuk Karyawan Tetap (status Aktif)' });
        return;
      }
    } else if (!body.activeUntil) {
      res.status(400).json({ message: 'Tanggal akhir masa aktif wajib diisi jika Unlimited Login tidak dicentang' });
      return;
    }

    const activeFrom = body.unlimitedLogin ? null : body.activeFrom ? new Date(body.activeFrom) : null;
    const activeUntil = body.unlimitedLogin ? null : body.activeUntil ? new Date(body.activeUntil) : null;
    if (activeFrom && activeUntil && activeUntil < activeFrom) {
      res.status(400).json({ message: 'Tanggal akhir masa aktif tidak boleh lebih awal dari tanggal mulai' });
      return;
    }

    if (body.currentCounterId) {
      const ctr = await prisma.counter.findUnique({ where: { id: body.currentCounterId } });
      if (!ctr) {
        res.status(400).json({ message: 'Counter tidak ditemukan' });
        return;
      }
      if (!branchId) branchId = ctr.branchId;
      if (ctr.branchId !== branchId) {
        res.status(400).json({ message: 'Counter yang dipilih tidak berada pada cabang tersebut' });
        return;
      }
    }

    const passwordHash = await bcrypt.hash(body.password, 10);

    const created = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          employeeId: body.employeeId ?? null,
          username: body.username.toLowerCase(),
          fullName: resolvedName,
          email: body.email || null,
          passwordHash,
          currentBranchId: branchId,
          currentCounterId: body.currentCounterId ?? null,
          activeFrom,
          activeUntil,
          isActive: body.isActive,
        },
      });

      await tx.userRole.createMany({
        data: body.roleIds.map((roleId) => ({ userId: u.id, roleId })),
      });

      if (branchId) {
        await tx.userPlacement.create({
          data: {
            userId: u.id,
            branchId,
            counterId: body.currentCounterId ?? null,
            startDate: activeFrom ?? new Date(),
            isCurrent: true,
            notes: 'Penempatan awal user',
          },
        });
      }

      return u;
    });

    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'User',
      entityId: created.id,
      summary: `Buat akun user ${created.username}${activeUntil ? ` (aktif s/d ${body.activeUntil})` : ''}`,
      newValues: {
        username: created.username,
        employeeId: created.employeeId,
        currentBranchId: branchId,
        currentCounterId: body.currentCounterId ?? null,
        activeFrom: body.activeFrom || null,
        activeUntil: body.activeUntil || null,
        roleIds: body.roleIds,
      },
    });

    res.status(201).json({ id: created.id, username: created.username, isActive: created.isActive });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      employeeId: z.coerce.number().int().positive().optional().nullable(),
      fullName: z.string().max(120).optional().nullable(),
      email: z.string().email().optional().nullable().or(z.literal('')),
      password: z.string().min(6).optional().or(z.literal('')),
      roleIds: z.array(z.coerce.number().int().positive()).optional(),
      unlimitedLogin: z.boolean().optional(),
      activeFrom: z.string().optional().nullable().or(z.literal('')),
      activeUntil: z.string().optional().nullable().or(z.literal('')),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);

    const existing = await prisma.user.findUniqueOrThrow({ where: { id } });
    const targetEmpId = body.employeeId !== undefined ? body.employeeId : existing.employeeId;

    let activeFrom = body.activeFrom !== undefined ? (body.activeFrom ? new Date(body.activeFrom) : null) : undefined;
    let activeUntil = body.activeUntil !== undefined ? (body.activeUntil ? new Date(body.activeUntil) : null) : undefined;

    if (body.unlimitedLogin === true) {
      const emp = targetEmpId ? await prisma.employee.findUnique({ where: { id: targetEmpId } }) : null;
      if (!emp || emp.employmentStatus !== 'ACTIVE') {
        res.status(400).json({ message: 'Unlimited Login hanya diperbolehkan untuk Karyawan Tetap (status Aktif)' });
        return;
      }
      activeFrom = null;
      activeUntil = null;
    } else if (body.unlimitedLogin === false) {
      if (!activeUntil) {
        res.status(400).json({ message: 'Tanggal akhir masa aktif wajib diisi jika Unlimited Login tidak dicentang' });
        return;
      }
    }

    if (activeFrom && activeUntil && activeUntil < activeFrom) {
      res.status(400).json({ message: 'Tanggal akhir masa aktif tidak boleh lebih awal dari tanggal mulai' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      const data: Record<string, unknown> = {};
      if (body.employeeId !== undefined) data.employeeId = body.employeeId;
      if (body.fullName !== undefined) data.fullName = body.fullName || null;
      if (body.email !== undefined) data.email = body.email || null;
      if (body.isActive !== undefined) data.isActive = body.isActive;
      if (activeFrom !== undefined) data.activeFrom = activeFrom;
      if (activeUntil !== undefined) data.activeUntil = activeUntil;
      if (body.password) data.passwordHash = await bcrypt.hash(body.password, 10);

      await tx.user.update({ where: { id }, data });

      if (body.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: body.roleIds.map((roleId) => ({ userId: id, roleId })),
        });
      }
    });

    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'User',
      entityId: id,
      summary: `Update akun user ID ${id}${body.activeUntil ? ` (masa aktif s/d ${body.activeUntil})` : ''}`,
      newValues: {
        isActive: body.isActive,
        activeFrom: body.activeFrom,
        activeUntil: body.activeUntil,
        roleIds: body.roleIds,
      },
    });

    res.json({ message: 'User berhasil diperbarui' });
  } catch (err) {
    next(err);
  }
});

// MUTASI / ROTASI COUNTER ATAU CABANG PADA USER (TIDAK MENGUBAH TRANSAKSI HISTORIS!)
router.post('/:id/transfer', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      branchId: z.coerce.number().int().positive(),
      counterId: z.coerce.number().int().positive().optional().nullable(),
      effectiveDate: z.string().min(1),
      activeUntil: z.string().optional().nullable().or(z.literal('')),
      notes: z.string().max(300).optional().nullable(),
    });
    const body = schema.parse(req.body);
    const effectiveDate = new Date(body.effectiveDate);

    const existing = await prisma.user.findUniqueOrThrow({
      where: { id },
      include: { currentBranch: true, currentCounter: true },
    });

    if (body.counterId) {
      const ctr = await prisma.counter.findUnique({ where: { id: body.counterId } });
      if (!ctr || ctr.branchId !== body.branchId) {
        res.status(400).json({ message: 'Counter yang dipilih tidak berada pada cabang tujuan' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.userPlacement.updateMany({
        where: { userId: id, isCurrent: true },
        data: { isCurrent: false, endDate: effectiveDate },
      });

      await tx.userPlacement.create({
        data: {
          userId: id,
          branchId: body.branchId,
          counterId: body.counterId ?? null,
          startDate: effectiveDate,
          isCurrent: true,
          notes: body.notes ?? 'Mutasi / rotasi counter petugas',
        },
      });

      return tx.user.update({
        where: { id },
        data: {
          currentBranchId: body.branchId,
          currentCounterId: body.counterId ?? null,
          ...(body.activeUntil ? { activeUntil: new Date(body.activeUntil) } : {}),
        },
        include: {
          currentBranch: true,
          currentCounter: true,
          placements: {
            include: { branch: true, counter: true },
            orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
          },
        },
      });
    });

    await recordAudit({
      req,
      action: 'TRANSFER_USER_PLACEMENT',
      entityType: 'User',
      entityId: id,
      summary: `Mutasi user ${existing.username}: ${existing.currentCounter?.name || existing.currentBranch?.name || '-'} -> ${updated.currentCounter?.name || updated.currentBranch?.name || '-'}`,
      oldValues: { branchId: existing.currentBranchId, counterId: existing.currentCounterId },
      newValues: { branchId: body.branchId, counterId: body.counterId ?? null, effectiveDate, notes: body.notes },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/placements', requirePermission('users.view'), async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    const data = await prisma.userPlacement.findMany({
      where: { userId },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true, counterType: true } },
      },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// --- ROLES & PERMISSIONS ---
router.get('/roles', requirePermission('users.view'), async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
        userRoles: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                fullName: true,
                isActive: true,
                employee: { select: { fullName: true, nip: true } },
              },
            },
          },
        },
      },
      orderBy: { id: 'asc' },
    });
    res.json(roles);
  } catch (err) {
    next(err);
  }
});

router.get('/permissions', requirePermission('users.view'), async (_req, res, next) => {
  try {
    const perms = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] });
    res.json(perms);
  } catch (err) {
    next(err);
  }
});

router.post('/roles', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(40),
      name: z.string().min(2).max(80),
      description: z.string().max(250).optional().nullable(),
      scopeLevel: z.nativeEnum(ScopeLevel).default(ScopeLevel.BRANCH),
      permissionIds: z.array(z.coerce.number().int().positive()).default([]),
    });
    const body = schema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          code: body.code.toUpperCase(),
          name: body.name,
          description: body.description ?? null,
          scopeLevel: body.scopeLevel,
        },
      });
      if (body.permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: body.permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        });
      }
      return role;
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/roles/:id', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const roleId = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(40).optional(),
        name: z.string().min(2).max(80).optional(),
        description: z.string().max(250).optional().nullable(),
        scopeLevel: z.nativeEnum(ScopeLevel).optional(),
      })
      .parse(req.body);

    const updated = await prisma.role.update({
      where: { id: roleId },
      data: {
        ...(body.code ? { code: body.code.toUpperCase() } : {}),
        ...(body.name ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.scopeLevel ? { scopeLevel: body.scopeLevel } : {}),
      },
    });

    await recordAudit({
      req,
      action: 'UPDATE_ROLE',
      entityType: 'Role',
      entityId: roleId,
      summary: `Update role ${updated.code} (${updated.name})`,
      newValues: body,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.put('/roles/:id/permissions', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const roleId = Number(req.params.id);
    const { permissionIds, scopeLevel } = z
      .object({
        permissionIds: z.array(z.coerce.number().int().positive()),
        scopeLevel: z.nativeEnum(ScopeLevel).optional(),
      })
      .parse(req.body);

    await prisma.$transaction(async (tx) => {
      if (scopeLevel) {
        await tx.role.update({ where: { id: roleId }, data: { scopeLevel } });
      }
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        });
      }
    });

    await recordAudit({
      req,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entityType: 'Role',
      entityId: roleId,
      summary: `Update hak akses role ID ${roleId}`,
      newValues: { permissionIds, scopeLevel },
    });

    res.json({ message: 'Hak akses role berhasil diperbarui' });
  } catch (err) {
    next(err);
  }
});

// UPLOAD & HAPUS TANDA TANGAN DIGITAL USER (UNTUK KUITANSI 1/2 A4 — MODE HYBRID)
router.post(
  '/:id/signature',
  requirePermission('users.manage'),
  userSignatureUpload.single('signature'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        res.status(400).json({ message: 'File gambar tanda tangan (PNG/JPG) belum dipilih' });
        return;
      }

      const existing = await prisma.user.findUniqueOrThrow({ where: { id } });
      if (existing.signatureUrl) {
        const oldPath = path.resolve(__dirname, '../../..', existing.signatureUrl.replace(/^\//, ''));
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }

      const signatureUrl = `/uploads/user-signatures/${req.file.filename}`;
      const updated = await prisma.user.update({
        where: { id },
        data: { signatureUrl },
        select: { id: true, username: true, fullName: true, signatureUrl: true },
      });

      await recordAudit({
        req,
        action: 'UPLOAD_USER_SIGNATURE',
        entityType: 'User',
        entityId: id,
        summary: `Upload tanda tangan digital user @${updated.username}`,
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id/signature', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.user.findUniqueOrThrow({ where: { id } });
    if (existing.signatureUrl) {
      const oldPath = path.resolve(__dirname, '../../..', existing.signatureUrl.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore
        }
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { signatureUrl: null },
      select: { id: true, username: true, fullName: true, signatureUrl: true },
    });

    await recordAudit({
      req,
      action: 'DELETE_USER_SIGNATURE',
      entityType: 'User',
      entityId: id,
      summary: `Hapus tanda tangan digital user @${updated.username}`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
