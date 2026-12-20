import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import { CounterType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';

const router = Router();
router.use(authenticate);

const signaturesDir = path.resolve(__dirname, '../../../uploads/signatures');
ensureUploadDir(signaturesDir);
const brandingDir = path.resolve(__dirname, '../../../uploads/branding');
ensureUploadDir(brandingDir);

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, brandingDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `org-logo-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Format logo organisasi harus PNG atau JPG/JPEG agar tampil di Web & PDF'));
      return;
    }
    cb(null, true);
  },
});

const signatureUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, signaturesDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `branch-${req.params.id}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 }, // max 2 MB
  fileFilter: (_req, file, cb) => {
    const ok = ['image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Format tanda tangan harus PNG atau JPG/JPEG agar tampil di Kuitansi PDF'));
      return;
    }
    cb(null, true);
  },
});

// --- ORGANIZATION SETTINGS & LOGO ---
router.get('/settings', requirePermission('system.settings'), async (_req, res, next) => {
  try {
    let settings = await prisma.organizationSetting.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.organizationSetting.create({ data: { id: 1 } });
    }
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requirePermission('system.settings'), async (req, res, next) => {
  try {
    const body = z
      .object({
        organizationName: z.string().min(2).max(150).optional(),
        shortName: z.string().min(2).max(60).optional(),
        tagline: z.string().max(200).optional().nullable(),
        address: z.string().max(300).optional().nullable(),
        phone: z.string().max(60).optional().nullable(),
        fax: z.string().max(60).optional().nullable(),
        email: z.string().max(120).optional().nullable(),
        website: z.string().max(150).optional().nullable(),
        legalDecree: z.string().max(250).optional().nullable(),
        receiptDisclaimerText: z.string().max(3000).optional().nullable(),
        reportPrayerText: z.string().max(2000).optional().nullable(),
        reportPrayerSource: z.string().max(150).optional().nullable(),
        reportThankYouText: z.string().max(2000).optional().nullable(),
        reportCsNote: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const updated = await prisma.organizationSetting.upsert({
      where: { id: 1 },
      update: body,
      create: { id: 1, ...body },
    });

    await recordAudit({
      req,
      action: 'UPDATE_ORG_SETTINGS',
      entityType: 'OrganizationSetting',
      entityId: 1,
      summary: `Update profil organisasi (${updated.organizationName})`,
      newValues: body,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/settings/logo',
  requirePermission('system.settings'),
  logoUpload.single('logo'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ message: 'File gambar logo (PNG/JPG) belum dipilih' });
        return;
      }

      const existing = await prisma.organizationSetting.findUnique({ where: { id: 1 } });
      if (existing?.logoUrl && existing.logoUrl.startsWith('/uploads/branding/')) {
        const oldPath = path.resolve(__dirname, '../../..', existing.logoUrl.replace(/^\//, ''));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }

      const logoUrl = `/uploads/branding/${req.file.filename}`;
      const updated = await prisma.organizationSetting.upsert({
        where: { id: 1 },
        update: { logoUrl },
        create: { id: 1, logoUrl },
      });

      await recordAudit({
        req,
        action: 'UPLOAD_ORG_LOGO',
        entityType: 'OrganizationSetting',
        entityId: 1,
        summary: 'Upload logo organisasi baru',
        newValues: { logoUrl },
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/settings/logo', requirePermission('system.settings'), async (req, res, next) => {
  try {
    const existing = await prisma.organizationSetting.findUnique({ where: { id: 1 } });
    if (existing?.logoUrl && existing.logoUrl.startsWith('/uploads/branding/')) {
      const oldPath = path.resolve(__dirname, '../../..', existing.logoUrl.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    const updated = await prisma.organizationSetting.upsert({
      where: { id: 1 },
      update: { logoUrl: null },
      create: { id: 1, logoUrl: null },
    });
    await recordAudit({
      req,
      action: 'DELETE_ORG_LOGO',
      entityType: 'OrganizationSetting',
      entityId: 1,
      summary: 'Hapus logo organisasi',
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// --- BRANCHES ---
router.get('/branches', requirePermission('organization.view'), async (_req, res, next) => {
  try {
    const data = await prisma.branch.findMany({
      include: { _count: { select: { counters: true, currentEmployees: true, donors: true } } },
      orderBy: { id: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/branches', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(30),
      name: z.string().min(2).max(120),
      address: z.string().max(300).optional().nullable(),
      city: z.string().max(100).optional().nullable(),
      province: z.string().max(100).optional().nullable(),
      phone: z.string().max(50).optional().nullable(),
      email: z.string().max(100).optional().nullable(),
      headName: z.string().max(100).optional().nullable(),
      headTitle: z.string().max(100).optional().nullable(),
      areaCode: z.string().max(30).optional().nullable(),
      attendanceCheckInDeadline: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:MM').optional(),
      attendanceCheckOutStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:MM').optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const created = await prisma.branch.create({ data: body });
    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Branch',
      entityId: created.id,
      summary: `Tambah cabang ${created.name}`,
      newValues: created,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/branches/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      code: z.string().min(2).max(30).optional(),
      name: z.string().min(2).max(120).optional(),
      address: z.string().max(300).optional().nullable(),
      city: z.string().max(100).optional().nullable(),
      province: z.string().max(100).optional().nullable(),
      phone: z.string().max(50).optional().nullable(),
      email: z.string().max(100).optional().nullable(),
      headName: z.string().max(100).optional().nullable(),
      headTitle: z.string().max(100).optional().nullable(),
      areaCode: z.string().max(30).optional().nullable(),
      attendanceCheckInDeadline: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:MM').optional(),
      attendanceCheckOutStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:MM').optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const updated = await prisma.branch.update({ where: { id }, data: body });
    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Branch',
      entityId: id,
      summary: `Update cabang ${updated.name}`,
      newValues: body,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Upload Tanda Tangan Pimpinan Cabang (PNG/JPG -> tampil otomatis di BSZ / E-Kwitansi PDF)
router.post(
  '/branches/:id/signature',
  requirePermission('organization.manage'),
  signatureUpload.single('signature'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!req.file) {
        res.status(400).json({ message: 'File gambar tanda tangan (PNG/JPG) belum dipilih' });
        return;
      }

      const existing = await prisma.branch.findUniqueOrThrow({ where: { id } });
      if (existing.signatureUrl && existing.signatureUrl.startsWith('/uploads/signatures/')) {
        const oldPath = path.resolve(__dirname, '../../..', existing.signatureUrl.replace(/^\//, ''));
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

      const signatureUrl = `/uploads/signatures/${req.file.filename}`;
      const updated = await prisma.branch.update({
        where: { id },
        data: { signatureUrl },
      });

      await recordAudit({
        req,
        action: 'UPLOAD_BRANCH_SIGNATURE',
        entityType: 'Branch',
        entityId: id,
        summary: `Upload tanda tangan pimpinan cabang ${updated.name}`,
        newValues: { signatureUrl },
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/branches/:id/signature', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.branch.findUniqueOrThrow({ where: { id } });
    if (existing.signatureUrl && existing.signatureUrl.startsWith('/uploads/signatures/')) {
      const oldPath = path.resolve(__dirname, '../../..', existing.signatureUrl.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }
    const updated = await prisma.branch.update({
      where: { id },
      data: { signatureUrl: null },
    });
    await recordAudit({
      req,
      action: 'DELETE_BRANCH_SIGNATURE',
      entityType: 'Branch',
      entityId: id,
      summary: `Hapus tanda tangan pimpinan cabang ${updated.name}`,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// --- COUNTERS (LOKASI KERJA / GERAI) ---
router.get('/counters', requirePermission('organization.view'), async (req, res, next) => {
  try {
    const branchId = req.query.branchId ? Number(req.query.branchId) : undefined;
    const data = await prisma.counter.findMany({
      where: branchId ? { branchId } : undefined,
      include: {
        branch: { select: { id: true, code: true, name: true } },
        _count: { select: { currentUsers: true, donations: true } },
      },
      orderBy: [{ branchId: 'asc' }, { name: 'asc' }],
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/counters', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive(),
      code: z.string().min(2).max(40),
      name: z.string().min(2).max(150),
      counterType: z.nativeEnum(CounterType).default(CounterType.OFFICE),
      address: z.string().max(300).optional().nullable(),
      latitude: z.coerce.number().optional().nullable(),
      longitude: z.coerce.number().optional().nullable(),
      radiusMeters: z.coerce.number().int().positive().default(100),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const created = await prisma.counter.create({
      data: body,
      include: { branch: { select: { id: true, name: true } } },
    });
    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Counter',
      entityId: created.id,
      summary: `Tambah counter ${created.name} (${created.branch.name})`,
      newValues: created,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/counters/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      code: z.string().min(2).max(40).optional(),
      name: z.string().min(2).max(150).optional(),
      counterType: z.nativeEnum(CounterType).optional(),
      address: z.string().max(300).optional().nullable(),
      latitude: z.coerce.number().optional().nullable(),
      longitude: z.coerce.number().optional().nullable(),
      radiusMeters: z.coerce.number().int().positive().optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const updated = await prisma.counter.update({ where: { id }, data: body });
    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Counter',
      entityId: id,
      summary: `Update counter ${updated.name}`,
      newValues: body,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// --- DIRECTORATES (DIREKTORAT) ---
router.get('/directorates', requirePermission('organization.view'), async (_req, res, next) => {
  try {
    const data = await prisma.directorate.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/directorates', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(2).max(30),
        name: z.string().min(2).max(120),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    const created = await prisma.directorate.create({ data: body });
    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Directorate',
      entityId: created.id,
      summary: `Tambah direktorat ${created.name} (${created.code})`,
      newValues: created,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/directorates/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(30).optional(),
        name: z.string().min(2).max(120).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    const updated = await prisma.directorate.update({ where: { id }, data: body });
    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Directorate',
      entityId: id,
      summary: `Update direktorat ${updated.name}`,
      newValues: body,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/directorates/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.directorate.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (existing._count.employees > 0) {
      res.status(400).json({
        message: `Direktorat "${existing.name}" tidak dapat dihapus karena masih digunakan oleh ${existing._count.employees} karyawan. Nonaktifkan saja atau pindahkan karyawannya terlebih dahulu.`,
      });
      return;
    }
    await prisma.directorate.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE',
      entityType: 'Directorate',
      entityId: id,
      summary: `Hapus direktorat ${existing.name} (${existing.code})`,
      oldValues: existing,
    });
    res.json({ message: 'Direktorat berhasil dihapus' });
  } catch (err) {
    next(err);
  }
});

// --- DEPARTMENTS & POSITIONS ---
router.get('/departments', requirePermission('organization.view'), async (_req, res, next) => {
  try {
    const data = await prisma.department.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/departments', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({ code: z.string().min(2).max(30), name: z.string().min(2).max(100), isActive: z.boolean().optional() })
      .parse(req.body);
    const created = await prisma.department.create({ data: body });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/departments/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(30).optional(),
        name: z.string().min(2).max(100).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(await prisma.department.update({ where: { id }, data: body }));
  } catch (err) {
    next(err);
  }
});

router.get('/positions', requirePermission('organization.view'), async (_req, res, next) => {
  try {
    const data = await prisma.position.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/positions', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({ code: z.string().min(2).max(30), name: z.string().min(2).max(100), isActive: z.boolean().optional() })
      .parse(req.body);
    const created = await prisma.position.create({ data: body });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/positions/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(30).optional(),
        name: z.string().min(2).max(100).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(await prisma.position.update({ where: { id }, data: body }));
  } catch (err) {
    next(err);
  }
});

// --- LEVEL ---
router.get('/levels', requirePermission('organization.view'), async (_req, res, next) => {
  try {
    const data = await prisma.level.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { id: 'asc' },
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/levels', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({ code: z.string().min(2).max(30), name: z.string().min(2).max(100), isActive: z.boolean().optional() })
      .parse(req.body);
    const created = await prisma.level.create({ data: { ...body, code: body.code.toUpperCase() } });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/levels/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(30).optional(),
        name: z.string().min(2).max(100).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(
      await prisma.level.update({
        where: { id },
        data: { ...body, ...(body.code ? { code: body.code.toUpperCase() } : {}) },
      })
    );
  } catch (err) {
    next(err);
  }
});

router.delete('/levels/:id', requirePermission('organization.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const used = await prisma.employee.count({ where: { levelId: id } });
    if (used > 0) {
      res.status(400).json({ message: `Level masih dipakai oleh ${used} karyawan. Pindahkan dulu karyawan tersebut atau nonaktifkan level ini.` });
      return;
    }
    await prisma.level.delete({ where: { id } });
    res.json({ message: 'Level dihapus' });
  } catch (err) {
    next(err);
  }
});

export default router;
