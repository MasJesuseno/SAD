import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { authenticate, checkUserActivePeriod } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';

const router = Router();

const profilePhotosDir = path.resolve(__dirname, '../../../uploads/employee-photos');
ensureUploadDir(profilePhotosDir);

const profilePhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, profilePhotosDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const uid = req.user?.id ?? 'u';
      cb(null, `profile-${uid}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Format foto wajah harus JPG, PNG, atau WebP (maks. 5 MB)'));
      return;
    }
    cb(null, true);
  },
});

function deleteOldPhoto(urlPath: string | null | undefined) {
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

const ijazahDir = path.resolve(__dirname, '../../../uploads/employee-ijazah');
ensureUploadDir(ijazahDir);

const ijazahUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ijazahDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
      cb(null, `ijazah-${req.user?.id ?? 'u'}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('File ijazah harus berformat PDF, JPG, atau PNG (maks. 5 MB)'));
      return;
    }
    cb(null, true);
  },
});

function removeUploadedFile(file?: Express.Multer.File | null) {
  if (!file) return;
  if (fs.existsSync(file.path)) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // ignore
    }
  }
}

const captchaStore = new Map<string, { answer: string; expires: number }>();

function cleanupCaptcha() {
  const now = Date.now();
  for (const [key, value] of captchaStore) {
    if (value.expires < now) captchaStore.delete(key);
  }
}

function createCaptcha() {
  cleanupCaptcha();
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  let question: string;
  let answer: string;
  if (Math.random() < 0.5) {
    question = `${a} + ${b}`;
    answer = String(a + b);
  } else {
    const x = Math.max(a, b);
    const y = Math.min(a, b);
    question = `${x} - ${y}`;
    answer = String(x - y);
  }
  const captchaId = crypto.randomUUID();
  captchaStore.set(captchaId, { answer, expires: Date.now() + 5 * 60 * 1000 });
  return { captchaId, question: `${question} = ?` };
}

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  captchaId: z.string().min(1),
  captchaAnswer: z.string().min(1),
});

router.get('/captcha', (_req, res) => {
  res.json(createCaptcha());
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);

    const captchaEntry = captchaStore.get(body.captchaId);
    captchaStore.delete(body.captchaId);
    if (!captchaEntry || captchaEntry.expires < Date.now() || captchaEntry.answer !== body.captchaAnswer.trim()) {
      res.status(400).json({ message: 'Captcha salah atau kadaluarsa' });
      return;
    }
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: body.username }, { email: body.username }],
      },
      include: {
        currentBranch: true,
        currentCounter: true,
        employee: {
          include: {
            currentBranch: true,
            currentCounter: true,
            directorate: true,
            department: true,
            position: true,
          },
        },
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      res.status(401).json({ message: 'Username atau password salah' });
      return;
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ message: 'Username atau password salah' });
      return;
    }

    const activeErr = checkUserActivePeriod(user);
    if (activeErr) {
      await recordAudit({
        req,
        userId: user.id,
        action: 'LOGIN_BLOCKED',
        entityType: 'User',
        entityId: user.id,
        summary: `Login ditolak (${user.username}): ${activeErr}`,
      });
      res.status(403).json({ message: activeErr });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = jwt.sign({ userId: user.id }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });

    const roles = user.userRoles.map((ur) => ({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
      scopeLevel: ur.role.scopeLevel,
    }));
    const permissions = Array.from(
      new Set(user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code)))
    );

    await recordAudit({
      req,
      userId: user.id,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      summary: `User ${user.username} berhasil login`,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName ?? user.employee?.fullName ?? user.username,
        email: user.email,
        photoUrl: user.employee?.photoUrl ?? user.photoUrl ?? null,
        activeFrom: user.activeFrom,
        activeUntil: user.activeUntil,
        currentBranch: user.currentBranch ?? user.employee?.currentBranch ?? null,
        currentCounter: user.currentCounter ?? user.employee?.currentCounter ?? null,
        employee: user.employee,
        roles,
        permissions,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      include: {
        currentBranch: true,
        currentCounter: true,
        employee: {
          include: {
            currentBranch: true,
            currentCounter: true,
            directorate: true,
            department: true,
            position: true,
          },
        },
        userRoles: {
          include: {
            role: {
              include: { rolePermissions: { include: { permission: true } } },
            },
          },
        },
      },
    });

    res.json({
      id: user.id,
      username: user.username,
      fullName: user.fullName ?? user.employee?.fullName ?? user.username,
      email: user.email,
      photoUrl: user.employee?.photoUrl ?? user.photoUrl ?? null,
      activeFrom: user.activeFrom,
      activeUntil: user.activeUntil,
      currentBranch: user.currentBranch ?? user.employee?.currentBranch ?? null,
      currentCounter: user.currentCounter ?? user.employee?.currentCounter ?? null,
      employee: user.employee,
      roles: user.userRoles.map((ur) => ({
        id: ur.role.id,
        code: ur.role.code,
        name: ur.role.name,
        scopeLevel: ur.role.scopeLevel,
      })),
      permissions: Array.from(
        new Set(user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code)))
      ),
    });
  } catch (err) {
    next(err);
  }
});

// MY PROFILE — AMBIL, UPDATE DATA PRIBADI & UPDATE FOTO WAJAH (KAMERA / UPLOAD)
router.get('/profile', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      include: {
        currentBranch: { select: { id: true, code: true, name: true } },
        currentCounter: { select: { id: true, code: true, name: true, counterType: true } },
        employee: {
          include: {
            currentBranch: { select: { id: true, code: true, name: true } },
            directorate: { select: { id: true, code: true, name: true } },
            department: { select: { id: true, name: true } },
            position: { select: { id: true, name: true } },
            educations: { orderBy: [{ graduationYear: 'desc' }, { id: 'desc' }] },
            families: { orderBy: [{ birthDate: 'asc' }, { id: 'asc' }] },
            manager: { select: { id: true, nip: true, fullName: true } },
          },
        },
        userRoles: {
          include: { role: { select: { id: true, code: true, name: true, scopeLevel: true } } },
        },
      },
    });

    res.json({
      id: user.id,
      username: user.username,
      fullName: user.fullName ?? user.employee?.fullName ?? user.username,
      email: user.email ?? user.employee?.email ?? '',
      phone: user.employee?.phone ?? '',
      photoUrl: user.employee?.photoUrl ?? user.photoUrl ?? null,
      signatureUrl: user.signatureUrl ?? null,
      activeFrom: user.activeFrom,
      activeUntil: user.activeUntil,
      lastLoginAt: user.lastLoginAt,
      currentBranch: user.currentBranch ?? user.employee?.currentBranch ?? null,
      currentCounter: user.currentCounter ?? null,
      employee: user.employee
        ? {
            id: user.employee.id,
            nip: user.employee.nip,
            fullName: user.employee.fullName,
            phone: user.employee.phone,
            email: user.employee.email,
            joinDate: user.employee.joinDate,
            endDate: user.employee.endDate,
            employmentStatus: user.employee.employmentStatus,
            photoUrl: user.employee.photoUrl,
            branch: user.employee.currentBranch,
            directorate: user.employee.directorate,
            department: user.employee.department,
            position: user.employee.position,
            educations: user.employee.educations,
            families: user.employee.families,
            manager: user.employee.manager,
          }
        : null,
      roles: user.userRoles.map((ur) => ur.role),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/profile', authenticate, async (req, res, next) => {
  try {
    const body = z
      .object({
        fullName: z.string().min(2).max(120),
        email: z.string().email('Format email tidak valid').optional().nullable().or(z.literal('')),
        phone: z.string().max(40).optional().nullable(),
      })
      .parse(req.body);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    const cleanEmail = body.email && body.email.trim() !== '' ? body.email.trim() : null;
    const cleanPhone = body.phone && body.phone.trim() !== '' ? body.phone.trim() : null;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          fullName: body.fullName.trim(),
          email: cleanEmail,
        },
      });
      if (user.employeeId) {
        await tx.employee.update({
          where: { id: user.employeeId },
          data: {
            fullName: body.fullName.trim(),
            email: cleanEmail,
            phone: cleanPhone,
          },
        });
      }
    });

    await recordAudit({
      req,
      action: 'UPDATE_MY_PROFILE',
      entityType: 'User',
      entityId: user.id,
      summary: `User @${user.username} memperbarui data My Profile`,
      newValues: { fullName: body.fullName.trim(), email: cleanEmail, phone: cleanPhone },
    });

    res.json({ message: 'Data profil berhasil diperbarui.' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/profile/photo',
  authenticate,
  profilePhotoUpload.single('photo'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ message: 'Foto wajah belum diambil atau dipilih' });
        return;
      }

      const user = await prisma.user.findUniqueOrThrow({
        where: { id: req.user!.id },
        include: { employee: true },
      });

      const oldPhoto = user.employee?.photoUrl ?? user.photoUrl;
      deleteOldPhoto(oldPhoto);

      const photoUrl = `/uploads/employee-photos/${req.file.filename}`;
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { photoUrl },
        });
        if (user.employeeId) {
          await tx.employee.update({
            where: { id: user.employeeId },
            data: { photoUrl },
          });
        }
      });

      await recordAudit({
        req,
        action: 'UPDATE_MY_PROFILE_PHOTO',
        entityType: user.employeeId ? 'Employee' : 'User',
        entityId: user.employeeId ?? user.id,
        summary: `User @${user.username} memperbarui foto wajah (Face Recognition) melalui My Profile`,
      });

      res.json({ photoUrl, message: 'Foto wajah berhasil disimpan dan siap untuk Face Recognition absensi.' });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/profile/photo', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      include: { employee: true },
    });

    const oldPhoto = user.employee?.photoUrl ?? user.photoUrl;
    deleteOldPhoto(oldPhoto);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { photoUrl: null },
      });
      if (user.employeeId) {
        await tx.employee.update({
          where: { id: user.employeeId },
          data: { photoUrl: null },
        });
      }
    });

    await recordAudit({
      req,
      action: 'DELETE_MY_PROFILE_PHOTO',
      entityType: user.employeeId ? 'Employee' : 'User',
      entityId: user.employeeId ?? user.id,
      summary: `User @${user.username} menghapus foto wajah di My Profile`,
    });

    res.json({ message: 'Foto wajah berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

// RIWAYAT PENDIDIKAN KARYAWAN (SELF-SERVICE — DIISI SENDIRI OLEH KARYAWAN)
const educationSchema = z.object({
  jenjang: z.string().trim().min(1, 'Jenjang wajib diisi').max(30),
  institution: z.string().trim().min(2, 'Asal kampus/sekolah minimal 2 karakter').max(150),
  graduationYear: z
    .preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number().int().min(1950, 'Tahun lulus tidak valid').max(2100, 'Tahun lulus tidak valid').optional()
    ),
});

async function getSelfEmployeeId(req: any, res: any): Promise<number | null> {
  if (!req.user?.employeeId) {
    res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
    return null;
  }
  return req.user.employeeId as number;
}

router.post('/profile/educations', authenticate, ijazahUpload.single('certificate'), async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) {
      removeUploadedFile(req.file);
      return;
    }
    const body = educationSchema.parse(req.body || {});
    const created = await prisma.employeeEducation.create({
      data: {
        employeeId,
        jenjang: body.jenjang,
        institution: body.institution,
        graduationYear: body.graduationYear ?? null,
        certificateUrl: req.file ? `/uploads/employee-ijazah/${req.file.filename}` : null,
        certificateName: req.file ? req.file.originalname : null,
      },
    });
    await recordAudit({
      req,
      action: 'CREATE_MY_EDUCATION',
      entityType: 'EmployeeEducation',
      entityId: created.id,
      summary: `Karyawan menambah riwayat pendidikan ${created.jenjang} — ${created.institution}`,
    });
    res.status(201).json({ message: 'Riwayat pendidikan berhasil disimpan.', education: created });
  } catch (err: any) {
    removeUploadedFile(req.file);
    next(err);
  }
});

router.put('/profile/educations/:id', authenticate, ijazahUpload.single('certificate'), async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) {
      removeUploadedFile(req.file);
      return;
    }
    const id = Number(req.params.id);
    const existing = await prisma.employeeEducation.findFirst({ where: { id, employeeId } });
    if (!existing) {
      removeUploadedFile(req.file);
      res.status(404).json({ message: 'Data pendidikan tidak ditemukan.' });
      return;
    }
    const body = educationSchema.parse(req.body || {});
    let certificateUrl = existing.certificateUrl;
    let certificateName = existing.certificateName;
    if (req.file) {
      deleteOldPhoto(existing.certificateUrl);
      certificateUrl = `/uploads/employee-ijazah/${req.file.filename}`;
      certificateName = req.file.originalname;
    } else if (String(req.body?.removeCertificate || '') === 'true') {
      deleteOldPhoto(existing.certificateUrl);
      certificateUrl = null;
      certificateName = null;
    }
    const updated = await prisma.employeeEducation.update({
      where: { id },
      data: {
        jenjang: body.jenjang,
        institution: body.institution,
        graduationYear: body.graduationYear ?? null,
        certificateUrl,
        certificateName,
      },
    });
    await recordAudit({
      req,
      action: 'UPDATE_MY_EDUCATION',
      entityType: 'EmployeeEducation',
      entityId: id,
      summary: `Karyawan memperbarui riwayat pendidikan ${updated.jenjang} — ${updated.institution}`,
    });
    res.json({ message: 'Riwayat pendidikan berhasil diperbarui.', education: updated });
  } catch (err: any) {
    removeUploadedFile(req.file);
    next(err);
  }
});

router.delete('/profile/educations/:id', authenticate, async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) return;
    const id = Number(req.params.id);
    const existing = await prisma.employeeEducation.findFirst({ where: { id, employeeId } });
    if (!existing) {
      res.status(404).json({ message: 'Data pendidikan tidak ditemukan.' });
      return;
    }
    deleteOldPhoto(existing.certificateUrl);
    await prisma.employeeEducation.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE_MY_EDUCATION',
      entityType: 'EmployeeEducation',
      entityId: id,
      summary: `Karyawan menghapus riwayat pendidikan ${existing.jenjang} — ${existing.institution}`,
    });
    res.json({ message: 'Riwayat pendidikan berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

// KELUARGA KARYAWAN (SELF-SERVICE — DIISI SENDIRI OLEH KARYAWAN)
const familySchema = z.object({
  fullName: z.string().trim().min(2, 'Nama anggota keluarga minimal 2 karakter').max(120),
  relation: z.string().trim().min(1, 'Hubungan keluarga wajib dipilih').max(30),
  gender: z.string().trim().max(10).optional().nullable(),
  birthDate: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Format tanggal lahir harus YYYY-MM-DD'),
  educationLevel: z.string().trim().max(40).optional().nullable(),
  occupation: z.string().trim().max(100).optional().nullable(),
});

function parseBirthDate(value: string | null | undefined): Date | null {
  if (!value || value.trim() === '') return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

router.post('/profile/families', authenticate, async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) return;
    const body = familySchema.parse(req.body || {});
    const created = await prisma.employeeFamily.create({
      data: {
        employeeId,
        fullName: body.fullName,
        relation: body.relation,
        gender: body.gender?.trim() || null,
        birthDate: parseBirthDate(body.birthDate),
        educationLevel: body.educationLevel?.trim() || null,
        occupation: body.occupation?.trim() || null,
      },
    });
    await recordAudit({
      req,
      action: 'CREATE_MY_FAMILY',
      entityType: 'EmployeeFamily',
      entityId: created.id,
      summary: `Karyawan menambah anggota keluarga ${created.fullName} (${created.relation})`,
    });
    res.status(201).json({ message: 'Anggota keluarga berhasil ditambahkan.', family: created });
  } catch (err) {
    next(err);
  }
});

router.put('/profile/families/:id', authenticate, async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) return;
    const id = Number(req.params.id);
    const existing = await prisma.employeeFamily.findFirst({ where: { id, employeeId } });
    if (!existing) {
      res.status(404).json({ message: 'Data anggota keluarga tidak ditemukan.' });
      return;
    }
    const body = familySchema.parse(req.body || {});
    const updated = await prisma.employeeFamily.update({
      where: { id },
      data: {
        fullName: body.fullName,
        relation: body.relation,
        gender: body.gender?.trim() || null,
        birthDate: parseBirthDate(body.birthDate),
        educationLevel: body.educationLevel?.trim() || null,
        occupation: body.occupation?.trim() || null,
      },
    });
    await recordAudit({
      req,
      action: 'UPDATE_MY_FAMILY',
      entityType: 'EmployeeFamily',
      entityId: id,
      summary: `Karyawan memperbarui anggota keluarga ${updated.fullName} (${updated.relation})`,
    });
    res.json({ message: 'Anggota keluarga berhasil diperbarui.', family: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/profile/families/:id', authenticate, async (req, res, next) => {
  try {
    const employeeId = await getSelfEmployeeId(req, res);
    if (!employeeId) return;
    const id = Number(req.params.id);
    const existing = await prisma.employeeFamily.findFirst({ where: { id, employeeId } });
    if (!existing) {
      res.status(404).json({ message: 'Data anggota keluarga tidak ditemukan.' });
      return;
    }
    await prisma.employeeFamily.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE_MY_FAMILY',
      entityType: 'EmployeeFamily',
      entityId: id,
      summary: `Karyawan menghapus anggota keluarga ${existing.fullName} (${existing.relation})`,
    });
    res.json({ message: 'Anggota keluarga berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(6),
    });
    const { currentPassword, newPassword } = schema.parse(req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      res.status(400).json({ message: 'Password saat ini tidak cocok' });
      return;
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await recordAudit({
      req,
      action: 'CHANGE_PASSWORD',
      entityType: 'User',
      entityId: user.id,
      summary: `User ${user.username} mengganti password`,
    });
    res.json({ message: 'Password berhasil diperbarui' });
  } catch (err) {
    next(err);
  }
});

export default router;
