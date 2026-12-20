import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { EmploymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';

const router = Router();
router.use(authenticate);

const employeePhotosDir = path.resolve(__dirname, '../../../uploads/employee-photos');
ensureUploadDir(employeePhotosDir);

const employeePhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, employeePhotosDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `emp-${req.params.id}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // max 5 MB
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Format foto wajah harus JPG, PNG, atau WebP (maks. 5 MB)'));
      return;
    }
    cb(null, true);
  },
});

function removeFileIfExists(urlPath: string | null | undefined) {
  if (!urlPath) return;
  const abs = path.resolve(__dirname, '../../..', urlPath.replace(/^\//, ''));
  if (fs.existsSync(abs)) {
    try {
      fs.unlinkSync(abs);
    } catch {
      // ignore
    }
  }
}

router.get('/', requirePermission('employees.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const directorateId = req.query.directorateId ? Number(req.query.directorateId) : undefined;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
    const positionId = req.query.positionId ? Number(req.query.positionId) : undefined;
    const levelId = req.query.levelId ? Number(req.query.levelId) : undefined;
    const roleId = req.query.roleId ? Number(req.query.roleId) : undefined;
    const employmentStatusRaw = req.query.employmentStatus ? String(req.query.employmentStatus).trim().toUpperCase() : '';
    const employmentStatus = (Object.values(EmploymentStatus) as string[]).includes(employmentStatusRaw)
      ? (employmentStatusRaw as EmploymentStatus)
      : undefined;
    const hasAccount = req.query.hasAccount ? String(req.query.hasAccount).trim().toLowerCase() : '';
    const photoStatus = req.query.photoStatus ? String(req.query.photoStatus).trim().toUpperCase() : '';
    const endDateStatus = req.query.endDateStatus ? String(req.query.endDateStatus).trim().toUpperCase() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';

    const andConditions: Prisma.EmployeeWhereInput[] = [];

    if (branchId) andConditions.push({ currentBranchId: branchId });
    if (directorateId) andConditions.push({ directorateId });
    if (departmentId) andConditions.push({ departmentId });
    if (positionId) andConditions.push({ positionId });
    if (levelId) andConditions.push({ levelId });
    if (employmentStatus) andConditions.push({ employmentStatus });

    if (roleId) {
      andConditions.push({
        user: {
          is: {
            userRoles: { some: { roleId } },
          },
        },
      });
    } else if (hasAccount === 'yes') {
      andConditions.push({ user: { isNot: null } });
    } else if (hasAccount === 'no') {
      andConditions.push({ user: { is: null } });
    }

    if (photoStatus === 'READY') {
      andConditions.push({ AND: [{ photoUrl: { not: null } }, { photoUrl: { not: '' } }] });
    } else if (photoStatus === 'EMPTY') {
      andConditions.push({ OR: [{ photoUrl: null }, { photoUrl: '' }] });
    }

    if (endDateStatus === 'UNLIMITED') {
      andConditions.push({ endDate: null });
    } else if (endDateStatus === 'LIMITED') {
      andConditions.push({ endDate: { not: null } });
    } else if (endDateStatus === 'EXPIRED') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      andConditions.push({ endDate: { lt: todayStart } });
    }

    if (search) {
      andConditions.push({
        OR: [
          { fullName: { contains: search } },
          { nip: { contains: search } },
          { phone: { contains: search } },
          { email: { contains: search } },
          { user: { is: { username: { contains: search } } } },
        ],
      });
    }

    const data = await prisma.employee.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : {},
      include: {
        currentBranch: { select: { id: true, code: true, name: true } },
        currentCounter: { select: { id: true, code: true, name: true, counterType: true } },
        directorate: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        level: { select: { id: true, code: true, name: true } },
        educations: { orderBy: [{ graduationYear: 'desc' }, { id: 'desc' }] },
        manager: { select: { id: true, nip: true, fullName: true } },
        user: {
          select: {
            id: true,
            username: true,
            isActive: true,
            userRoles: { include: { role: { select: { id: true, code: true, name: true } } } },
          },
        },
        _count: { select: { fundraisedDonates: true } },
      },
      orderBy: { fullName: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('employees.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      nip: z.string().min(2).max(30),
      fullName: z.string().min(2).max(120),
      currentBranchId: z.coerce.number().int().positive(),
      currentCounterId: z.coerce.number().int().positive().optional().nullable(),
      directorateId: z.coerce.number().int().positive().optional().nullable(),
      departmentId: z.coerce.number().int().positive().optional().nullable(),
      positionId: z.coerce.number().int().positive().optional().nullable(),
      levelId: z.coerce.number().int().positive().optional().nullable(),
      managerId: z.coerce.number().int().positive().optional().nullable(),
      phone: z.string().max(40).optional().nullable(),
      email: z.string().max(120).optional().nullable(),
      joinDate: z.string().optional().nullable(),
      endDate: z.string().optional().nullable(),
      employmentStatus: z.nativeEnum(EmploymentStatus).default(EmploymentStatus.ACTIVE),
      loginUsername: z.string().max(50).optional().nullable(),
      loginPassword: z.string().max(100).optional().nullable(),
      loginRoleId: z.coerce.number().int().positive().optional().nullable(),
      loginRoleIds: z.array(z.coerce.number().int().positive()).optional(),
    });
    const body = schema.parse(req.body);
    const joinDate = body.joinDate ? new Date(body.joinDate) : new Date();
    const endDate = body.endDate && body.endDate.trim() !== '' ? new Date(body.endDate) : null;
    if (endDate && endDate < joinDate) {
      res.status(400).json({ message: 'Tanggal Selesai tidak boleh lebih awal dari Tanggal Masuk' });
      return;
    }
    const cleanUsername = body.loginUsername?.trim().toLowerCase() || '';
    const cleanPassword = body.loginPassword?.trim() || '';

    if (cleanUsername && cleanPassword.length < 6) {
      res.status(400).json({ message: 'Password akun login minimal 6 karakter saat membuat user baru' });
      return;
    }
    if (cleanUsername) {
      const dup = await prisma.user.findUnique({ where: { username: cleanUsername } });
      if (dup) {
        res.status(400).json({ message: `Username "${cleanUsername}" sudah digunakan oleh akun lain` });
        return;
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.create({
        data: {
          nip: body.nip,
          fullName: body.fullName,
          currentBranchId: body.currentBranchId,
          currentCounterId: body.currentCounterId ?? null,
          directorateId: body.directorateId ?? null,
          departmentId: body.departmentId ?? null,
          positionId: body.positionId ?? null,
          levelId: body.levelId ?? null,
          managerId: body.managerId ?? null,
          phone: body.phone ?? null,
          email: body.email?.trim() || null,
          joinDate,
          endDate,
          employmentStatus: body.employmentStatus,
        },
        include: {
          currentBranch: true,
          currentCounter: true,
          directorate: true,
          department: true,
          position: true,
          level: true,
          manager: { select: { id: true, nip: true, fullName: true } },
        },
      });

      if (cleanUsername && cleanPassword) {
        const passwordHash = await bcrypt.hash(cleanPassword, 10);
        let roleIdsToAssign = (body.loginRoleIds || []).filter((n) => Number.isFinite(n) && n > 0);
        if (roleIdsToAssign.length === 0 && body.loginRoleId) {
          roleIdsToAssign = [body.loginRoleId];
        }
        if (roleIdsToAssign.length === 0) {
          const fallback =
            (await tx.role.findFirst({ where: { code: 'EMPLOYEE' }, select: { id: true } })) ??
            (await tx.role.findFirst({ select: { id: true }, orderBy: { id: 'asc' } }));
          if (fallback) roleIdsToAssign = [fallback.id];
        }

        const isActiveUser =
          body.employmentStatus !== EmploymentStatus.RESIGNED && body.employmentStatus !== EmploymentStatus.INACTIVE;

        const newUser = await tx.user.create({
          data: {
            employeeId: emp.id,
            username: cleanUsername,
            fullName: emp.fullName,
            email: emp.email || null,
            passwordHash,
            currentBranchId: emp.currentBranchId,
            currentCounterId: emp.currentCounterId,
            activeUntil: endDate,
            isActive: isActiveUser,
          },
        });

        if (roleIdsToAssign.length > 0) {
          await tx.userRole.createMany({
            data: Array.from(new Set(roleIdsToAssign)).map((roleId) => ({ userId: newUser.id, roleId })),
          });
        }
      }

      return emp;
    });

    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Employee',
      entityId: created.id,
      summary: `Tambah karyawan ${created.fullName} (${created.nip})${cleanUsername ? ` + akun @${cleanUsername}` : ''}`,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('employees.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      nip: z.string().min(2).max(30).optional(),
      fullName: z.string().min(2).max(120).optional(),
      currentBranchId: z.coerce.number().int().positive().optional(),
      directorateId: z.coerce.number().int().positive().optional().nullable(),
      departmentId: z.coerce.number().int().positive().optional().nullable(),
      positionId: z.coerce.number().int().positive().optional().nullable(),
      levelId: z.coerce.number().int().positive().optional().nullable(),
      managerId: z.coerce.number().int().positive().optional().nullable(),
      phone: z.string().max(40).optional().nullable(),
      email: z.string().max(120).optional().nullable(),
      joinDate: z.string().optional().nullable(),
      endDate: z.string().optional().nullable(),
      employmentStatus: z.nativeEnum(EmploymentStatus).optional(),
      loginUsername: z.string().max(50).optional().nullable(),
      loginPassword: z.string().max(100).optional().nullable(),
      loginRoleId: z.coerce.number().int().positive().optional().nullable(),
      loginRoleIds: z.array(z.coerce.number().int().positive()).optional(),
    });
    const body = schema.parse(req.body);

    const parsedEndDate =
      body.endDate === undefined
        ? undefined
        : body.endDate && body.endDate.trim() !== ''
        ? new Date(body.endDate)
        : null;

    if (body.joinDate && parsedEndDate && parsedEndDate < new Date(body.joinDate)) {
      res.status(400).json({ message: 'Tanggal Selesai tidak boleh lebih awal dari Tanggal Masuk' });
      return;
    }

    if (body.managerId && body.managerId === id) {
      res.status(400).json({ message: 'Karyawan tidak dapat menjadi atasan bagi dirinya sendiri' });
      return;
    }

    const existingUser = await prisma.user.findUnique({ where: { employeeId: id } });
    const cleanUsername = body.loginUsername?.trim().toLowerCase() || '';
    const cleanPassword = body.loginPassword?.trim() || '';

    if (cleanPassword && cleanPassword.length < 6) {
      res.status(400).json({ message: 'Password baru minimal 6 karakter' });
      return;
    }
    if (!existingUser && cleanUsername && !cleanPassword) {
      res.status(400).json({ message: 'Password wajib diisi (min. 6 karakter) saat membuat akun login baru untuk karyawan ini' });
      return;
    }
    if (cleanUsername) {
      const dup = await prisma.user.findUnique({ where: { username: cleanUsername } });
      if (dup && dup.id !== existingUser?.id) {
        res.status(400).json({ message: `Username "${cleanUsername}" sudah digunakan oleh akun lain` });
        return;
      }
    }

    const { loginUsername: _lu, loginPassword: _lp, loginRoleId: _lr, loginRoleIds: _lrs, ...empFields } = body;

    const updated = await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: {
          ...empFields,
          ...(empFields.email !== undefined ? { email: empFields.email?.trim() || null } : {}),
          joinDate: empFields.joinDate ? new Date(empFields.joinDate) : undefined,
          ...(parsedEndDate !== undefined ? { endDate: parsedEndDate } : {}),
        },
        include: {
          currentBranch: true,
          currentCounter: true,
          directorate: true,
          department: true,
          position: true,
          level: true,
          manager: { select: { id: true, nip: true, fullName: true } },
        },
      });

      const isInactiveEmp =
        emp.employmentStatus === EmploymentStatus.RESIGNED || emp.employmentStatus === EmploymentStatus.INACTIVE;

      if (existingUser) {
        const userPatch: Record<string, any> = {
          fullName: emp.fullName,
          ...(empFields.email !== undefined ? { email: emp.email || null } : {}),
          ...(cleanUsername ? { username: cleanUsername } : {}),
          ...(parsedEndDate !== undefined ? { activeUntil: parsedEndDate } : {}),
          ...(isInactiveEmp ? { isActive: false } : {}),
        };
        if (cleanPassword) {
          userPatch.passwordHash = await bcrypt.hash(cleanPassword, 10);
        }
        await tx.user.update({ where: { id: existingUser.id }, data: userPatch });

        if (body.loginRoleIds && body.loginRoleIds.length > 0) {
          const uniqueIds = Array.from(new Set(body.loginRoleIds));
          await tx.userRole.deleteMany({ where: { userId: existingUser.id } });
          await tx.userRole.createMany({
            data: uniqueIds.map((roleId) => ({ userId: existingUser.id, roleId })),
          });
        }
      } else if (cleanUsername && cleanPassword) {
        const passwordHash = await bcrypt.hash(cleanPassword, 10);
        let roleIdsToAssign = (body.loginRoleIds || []).filter((n) => Number.isFinite(n) && n > 0);
        if (roleIdsToAssign.length === 0 && body.loginRoleId) {
          roleIdsToAssign = [body.loginRoleId];
        }
        if (roleIdsToAssign.length === 0) {
          const fallback =
            (await tx.role.findFirst({ where: { code: 'EMPLOYEE' }, select: { id: true } })) ??
            (await tx.role.findFirst({ select: { id: true }, orderBy: { id: 'asc' } }));
          if (fallback) roleIdsToAssign = [fallback.id];
        }

        const newUser = await tx.user.create({
          data: {
            employeeId: emp.id,
            username: cleanUsername,
            fullName: emp.fullName,
            email: emp.email || null,
            photoUrl: emp.photoUrl || null,
            passwordHash,
            currentBranchId: emp.currentBranchId,
            currentCounterId: emp.currentCounterId,
            activeUntil: emp.endDate,
            isActive: !isInactiveEmp,
          },
        });
        if (roleIdsToAssign.length > 0) {
          await tx.userRole.createMany({
            data: Array.from(new Set(roleIdsToAssign)).map((roleId) => ({ userId: newUser.id, roleId })),
          });
        }
      }

      return emp;
    });

    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Employee',
      entityId: id,
      summary: `Update profil karyawan ${updated.fullName}${cleanPassword ? ' (termasuk update password akun)' : ''}`,
      newValues: { ...empFields, loginUsername: cleanUsername || undefined, passwordChanged: Boolean(cleanPassword) },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// UPLOAD FOTO WAJAH KARYAWAN (UNTUK FACE RECOGNITION ABSENSI)
router.post(
  '/:id/photo',
  requirePermission('employees.manage'),
  employeePhotoUpload.single('photo'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        res.status(400).json({ message: 'File foto wajah belum dipilih' });
        return;
      }

      const existing = await prisma.employee.findUniqueOrThrow({ where: { id } });
      removeFileIfExists(existing.photoUrl);

      const photoUrl = `/uploads/employee-photos/${req.file.filename}`;
      const updated = await prisma.employee.update({
        where: { id },
        data: { photoUrl },
        include: { currentBranch: true, directorate: true, department: true, position: true, level: true },
      });

      // Sinkronkan juga ke akun user terkait (jika ada)
      await prisma.user.updateMany({
        where: { employeeId: id },
        data: { photoUrl },
      });

      await recordAudit({
        req,
        action: 'UPLOAD_EMPLOYEE_PHOTO',
        entityType: 'Employee',
        entityId: id,
        summary: `Upload foto wajah (Face Recognition) karyawan ${updated.fullName} (${updated.nip})`,
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id/photo', requirePermission('employees.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.employee.findUniqueOrThrow({ where: { id } });
    removeFileIfExists(existing.photoUrl);

    const updated = await prisma.employee.update({
      where: { id },
      data: { photoUrl: null },
    });

    await prisma.user.updateMany({
      where: { employeeId: id },
      data: { photoUrl: null },
    });

    await recordAudit({
      req,
      action: 'DELETE_EMPLOYEE_PHOTO',
      entityType: 'Employee',
      entityId: id,
      summary: `Hapus foto wajah karyawan ${updated.fullName} (${updated.nip})`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
