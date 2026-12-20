import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import { LeaveRequestStatus, LeaveType, ScopeLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requireAnyPermission, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';

const router = Router();
router.use(authenticate);

const leaveDocsDir = path.resolve(__dirname, '../../../uploads/leave-documents');
ensureUploadDir(leaveDocsDir);

const leaveDocUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, leaveDocsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
      cb(null, `leave-${req.user?.id ?? 'u'}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Dokumen harus berformat PDF, JPG, atau PNG (maks. 5 MB)'));
      return;
    }
    cb(null, true);
  },
});

function parseDateOnly(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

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

async function getEmployee(req: any) {
  if (!req.user?.employeeId) return null;
  return prisma.employee.findUnique({
    where: { id: req.user.employeeId },
    include: { currentBranch: true },
  });
}

// RIWAYAT PENGAJUAN CUTI & IZIN SENDIRI
router.get('/me', requireAnyPermission(['attendance.self', 'profile.self']), async (req, res, next) => {
  try {
    const employee = await getEmployee(req);
    if (!employee) {
      res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
      return;
    }
    const rows = await prisma.leaveRequest.findMany({
      where: { employeeId: employee.id },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        reviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// AJUKAN CUTI / IZIN (opsional unggah dokumen)
router.post(
  '/',
  requireAnyPermission(['attendance.self', 'profile.self']),
  leaveDocUpload.single('document'),
  async (req, res, next) => {
    try {
      const employee = await getEmployee(req);
      if (!employee) {
        removeUploadedFile(req.file);
        res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
        return;
      }
      const body = z
        .object({
          type: z.enum(['CUTI', 'IZIN']),
          startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal mulai harus YYYY-MM-DD'),
          endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal selesai harus YYYY-MM-DD'),
          reason: z.string().trim().min(5, 'Alasan / keterangan minimal 5 karakter').max(2000),
        })
        .parse(req.body || {});

      const start = parseDateOnly(body.startDate);
      const end = parseDateOnly(body.endDate);
      if (end < start) {
        removeUploadedFile(req.file);
        res.status(400).json({ message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
        return;
      }

      const created = await prisma.leaveRequest.create({
        data: {
          employeeId: employee.id,
          branchId: employee.currentBranchId,
          type: body.type as LeaveType,
          startDate: start,
          endDate: end,
          reason: body.reason,
          documentUrl: req.file ? `/uploads/leave-documents/${req.file.filename}` : null,
          documentName: req.file ? req.file.originalname : null,
          status: LeaveRequestStatus.PENDING,
        },
      });

      await recordAudit({
        req,
        action: 'LEAVE_REQUEST_CREATE',
        entityType: 'LeaveRequest',
        entityId: created.id,
        summary: `Pengajuan ${body.type === 'CUTI' ? 'Cuti' : 'Izin'} ${employee.fullName} (${employee.nip}) ${body.startDate} s/d ${body.endDate}${req.file ? ' dengan dokumen' : ''}`,
        newValues: { type: created.type, startDate: body.startDate, endDate: body.endDate, status: created.status, documentUrl: created.documentUrl },
      });

      res.status(201).json({
        message: `Pengajuan ${body.type === 'CUTI' ? 'Cuti' : 'Izin'} berhasil dikirim dan menunggu persetujuan atasan.`,
        leaveRequest: created,
      });
    } catch (err: any) {
      removeUploadedFile(req.file);
      next(err);
    }
  }
);

// DAFTAR PENGAJUAN UNTUK APPROVAL ATASAN
router.get('/', requirePermission('attendance.approve'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const statusParam = String(req.query.status || 'PENDING');
    const where: any = {};
    if (branchId) where.branchId = branchId;
    if (statusParam === 'ALL') {
      where.status = { in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED, LeaveRequestStatus.REJECTED] };
    } else if (['PENDING', 'APPROVED', 'REJECTED'].includes(statusParam)) {
      where.status = statusParam as LeaveRequestStatus;
    }
    if (req.query.type && ['CUTI', 'IZIN'].includes(String(req.query.type))) {
      where.type = String(req.query.type) as LeaveType;
    }

    const rows = await prisma.leaveRequest.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
      include: {
        employee: {
          select: {
            id: true,
            nip: true,
            fullName: true,
            currentCounter: { select: { id: true, name: true } },
          },
        },
        branch: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// SETUJUI / TOLAK PENGAJUAN CUTI & IZIN
router.post('/:id/approve', requirePermission('attendance.approve'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z.object({ approve: z.boolean(), notes: z.string().max(500).optional().nullable() }).parse(req.body || {});
    const existing = await prisma.leaveRequest.findUnique({
      where: { id },
      include: { employee: { select: { id: true, nip: true, fullName: true } } },
    });
    if (!existing) {
      res.status(404).json({ message: 'Pengajuan cuti / izin tidak ditemukan' });
      return;
    }
    if (existing.status !== LeaveRequestStatus.PENDING) {
      res.status(400).json({ message: 'Pengajuan ini sudah diproses.' });
      return;
    }
    const isNational = req.user!.scopeLevel === ScopeLevel.NATIONAL || req.user!.roles.includes('SUPER_ADMIN');
    if (!isNational && req.user!.branchId && existing.branchId !== req.user!.branchId) {
      res.status(403).json({ message: 'Anda hanya dapat memproses pengajuan di cabang Anda.' });
      return;
    }
    if (req.user!.employeeId && existing.employeeId === req.user!.employeeId) {
      res.status(400).json({ message: 'Anda tidak dapat menyetujui atau menolak pengajuan sendiri.' });
      return;
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: body.approve ? LeaveRequestStatus.APPROVED : LeaveRequestStatus.REJECTED,
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
        reviewNotes: body.notes?.trim() || null,
      },
      include: {
        employee: { select: { id: true, nip: true, fullName: true } },
        branch: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });

    await recordAudit({
      req,
      action: body.approve ? 'LEAVE_REQUEST_APPROVE' : 'LEAVE_REQUEST_REJECT',
      entityType: 'LeaveRequest',
      entityId: id,
      summary: `${body.approve ? 'Menyetujui' : 'Menolak'} pengajuan ${existing.type === 'CUTI' ? 'Cuti' : 'Izin'} ${existing.employee.fullName} (${existing.employee.nip})`,
      oldValues: { status: existing.status },
      newValues: { status: updated.status, notes: updated.reviewNotes },
    });

    res.json({
      message: body.approve ? 'Pengajuan disetujui.' : 'Pengajuan ditolak.',
      leaveRequest: updated,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
