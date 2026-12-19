import { Router } from 'express';
import { z } from 'zod';
import { AttendancePermitStatus, AttendanceStatus, ScopeLevel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requireAnyPermission, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';

const router = Router();
router.use(authenticate);

function localDateOnly(d = new Date()): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

function parseDateOnly(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function parseHHMM(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fmtTime(d: Date | null | undefined): string {
  if (!d) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
}

async function getEmployeeForUser(req: any) {
  if (!req.user?.employeeId) return null;
  return prisma.employee.findUnique({
    where: { id: req.user.employeeId },
    include: {
      currentBranch: true,
      currentCounter: true,
    },
  });
}

// STATUS ABSENSI HARI INI (untuk halaman Absensi Karyawan)
router.get('/today', requireAnyPermission(['attendance.self', 'profile.self']), async (req, res, next) => {
  try {
    const employee = await getEmployeeForUser(req);
    if (!employee) {
      res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
      return;
    }
    const today = localDateOnly();
    const attendance = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: today } },
      include: { permitReviewedBy: { select: { id: true, username: true, fullName: true } } },
    });
    res.json({
      serverTime: new Date().toISOString(),
      today: attendance,
      employee: {
        id: employee.id,
        nip: employee.nip,
        fullName: employee.fullName,
        photoUrl: employee.photoUrl,
        currentBranch: employee.currentBranch,
        currentCounter: employee.currentCounter,
      },
      branch: {
        id: employee.currentBranch.id,
        name: employee.currentBranch.name,
        attendanceCheckInDeadline: employee.currentBranch.attendanceCheckInDeadline,
        attendanceCheckOutStart: employee.currentBranch.attendanceCheckOutStart,
      },
    });
  } catch (err) {
    next(err);
  }
});

// RIWAYAT ABSENSI SENDIRI
router.get('/me', requireAnyPermission(['attendance.self', 'profile.self']), async (req, res, next) => {
  try {
    const employee = await getEmployeeForUser(req);
    if (!employee) {
      res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
      return;
    }
    const take = Math.min(Number(req.query.limit) || 31, 100);
    const rows = await prisma.attendance.findMany({
      where: { employeeId: employee.id },
      orderBy: { date: 'desc' },
      take,
      include: { permitReviewedBy: { select: { id: true, username: true, fullName: true } } },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ABSEN MASUK (wajib Permit Kehadiran jika melewati batas akhir absen masuk)
router.post('/check-in', requireAnyPermission(['attendance.self', 'profile.self']), async (req, res, next) => {
  try {
    const employee = await getEmployeeForUser(req);
    if (!employee) {
      res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
      return;
    }
    const body = z
      .object({
        permitReason: z.string().max(500).optional().nullable(),
        faceMatchPercent: z.number().min(0).max(100),
      })
      .parse(req.body || {});
    const MIN_FACE_MATCH = 60;
    if (!employee.photoUrl) {
      res.status(400).json({ message: 'Foto profil wajah belum terdaftar. Daftarkan foto wajah di My Profile terlebih dahulu.' });
      return;
    }
    if (body.faceMatchPercent < MIN_FACE_MATCH) {
      res.status(400).json({
        message: `Kecocokan wajah ${body.faceMatchPercent.toFixed(1)}% di bawah batas minimum ${MIN_FACE_MATCH}%. Absen ditolak.`,
        faceMatchPercent: body.faceMatchPercent,
        minFaceMatch: MIN_FACE_MATCH,
      });
      return;
    }
    const now = new Date();
    const today = localDateOnly(now);

    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: today } },
    });
    if (existing) {
      res.status(400).json({ message: `Anda sudah absen masuk hari ini pukul ${fmtTime(existing.checkInAt)}.` });
      return;
    }

    const branch = employee.currentBranch;
    const deadline = branch.attendanceCheckInDeadline || '08:00';
    const isLate = minutesOfDay(now) > parseHHMM(deadline);
    const reason = body.permitReason?.trim() || '';

    if (isLate && reason.length < 5) {
      res.status(400).json({
        message: `Anda melewati batas akhir absen masuk (${deadline}). Permit Kehadiran wajib diisi (minimal 5 karakter).`,
        requirePermit: true,
        deadline,
      });
      return;
    }

    const created = await prisma.attendance.create({
      data: {
        employeeId: employee.id,
        branchId: branch.id,
        date: today,
        checkInAt: now,
        checkInMatchPercent: Math.round(body.faceMatchPercent * 100) / 100,
        status: isLate ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
        permitReason: isLate ? reason : null,
        permitStatus: isLate ? AttendancePermitStatus.PENDING : AttendancePermitStatus.NONE,
      },
    });

    await recordAudit({
      req,
      action: 'ATTENDANCE_CHECK_IN',
      entityType: 'Attendance',
      entityId: created.id,
      summary: `Absen masuk ${employee.fullName} (${employee.nip}) pukul ${fmtTime(now)} (kecocokan wajah ${body.faceMatchPercent.toFixed(1)}%)${isLate ? ' — TERLAMBAT, menunggu approval Permit Kehadiran' : ''}`,
      newValues: { date: today.toISOString().slice(0, 10), checkInAt: now, faceMatchPercent: created.checkInMatchPercent, status: created.status, permitStatus: created.permitStatus },
    });

    res.status(201).json({
      message: isLate
        ? 'Absen masuk tercatat. Permit Kehadiran dikirim dan menunggu persetujuan atasan.'
        : 'Absen masuk berhasil.',
      attendance: created,
    });
  } catch (err) {
    next(err);
  }
});

// ABSEN PULANG (hanya mulai jam Mulai Absen Pulang cabang)
router.post('/check-out', requireAnyPermission(['attendance.self', 'profile.self']), async (req, res, next) => {
  try {
    const employee = await getEmployeeForUser(req);
    if (!employee) {
      res.status(400).json({ message: 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.' });
      return;
    }
    const body = z.object({ faceMatchPercent: z.number().min(0).max(100) }).parse(req.body || {});
    const MIN_FACE_MATCH = 60;
    if (!employee.photoUrl) {
      res.status(400).json({ message: 'Foto profil wajah belum terdaftar. Daftarkan foto wajah di My Profile terlebih dahulu.' });
      return;
    }
    if (body.faceMatchPercent < MIN_FACE_MATCH) {
      res.status(400).json({
        message: `Kecocokan wajah ${body.faceMatchPercent.toFixed(1)}% di bawah batas minimum ${MIN_FACE_MATCH}%. Absen ditolak.`,
        faceMatchPercent: body.faceMatchPercent,
        minFaceMatch: MIN_FACE_MATCH,
      });
      return;
    }
    const now = new Date();
    const today = localDateOnly(now);
    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: employee.id, date: today } },
    });
    if (!existing || !existing.checkInAt) {
      res.status(400).json({ message: 'Anda belum absen masuk hari ini.' });
      return;
    }
    if (existing.checkOutAt) {
      res.status(400).json({ message: `Anda sudah absen pulang hari ini pukul ${fmtTime(existing.checkOutAt)}.` });
      return;
    }
    const start = employee.currentBranch.attendanceCheckOutStart || '16:00';
    if (minutesOfDay(now) < parseHHMM(start)) {
      res.status(400).json({ message: `Absen pulang baru dapat dilakukan mulai pukul ${start}.` });
      return;
    }

    const updated = await prisma.attendance.update({
      where: { id: existing.id },
      data: { checkOutAt: now, checkOutMatchPercent: Math.round(body.faceMatchPercent * 100) / 100 },
    });

    await recordAudit({
      req,
      action: 'ATTENDANCE_CHECK_OUT',
      entityType: 'Attendance',
      entityId: updated.id,
      summary: `Absen pulang ${employee.fullName} (${employee.nip}) pukul ${fmtTime(now)} (kecocokan wajah ${body.faceMatchPercent.toFixed(1)}%)`,
      newValues: { checkOutAt: now, faceMatchPercent: updated.checkOutMatchPercent },
    });

    res.json({ message: 'Absen pulang berhasil.', attendance: updated });
  } catch (err) {
    next(err);
  }
});

// REKAP KEHADIRAN KARYAWAN PER BULAN
router.get('/recap', requirePermission('attendance.report'), async (req, res, next) => {
  try {
    const monthParam = String(req.query.month || '').trim();
    const now = new Date();
    const monthMatch = monthParam.match(/^(\d{4})-(\d{2})$/);
    const year = monthMatch ? Number(monthMatch[1]) : now.getFullYear();
    const monthIdx = monthMatch ? Number(monthMatch[2]) - 1 : now.getMonth();
    const periodStart = new Date(Date.UTC(year, monthIdx, 1));
    const periodEnd = new Date(Date.UTC(year, monthIdx + 1, 0));
    const monthLabel = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const empWhere: any = {};
    if (branchId) empWhere.currentBranchId = branchId;

    const [employees, attendances] = await Promise.all([
      prisma.employee.findMany({
        where: empWhere,
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          nip: true,
          fullName: true,
          directorate: { select: { name: true } },
          department: { select: { name: true } },
          position: { select: { name: true } },
          currentBranch: { select: { id: true, name: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          date: { gte: periodStart, lte: periodEnd },
          ...(branchId ? { branchId } : {}),
          checkInAt: { not: null },
        },
        select: {
          employeeId: true,
          status: true,
          checkInAt: true,
          checkOutAt: true,
        },
      }),
    ]);

    const stats = new Map<number, { count: number; lateCount: number; inMinutes: number[]; outMinutes: number[] }>();
    for (const a of attendances) {
      let s = stats.get(a.employeeId);
      if (!s) {
        s = { count: 0, lateCount: 0, inMinutes: [], outMinutes: [] };
        stats.set(a.employeeId, s);
      }
      s.count += 1;
      if (a.status === AttendanceStatus.LATE) s.lateCount += 1;
      if (a.checkInAt) s.inMinutes.push(a.checkInAt.getHours() * 60 + a.checkInAt.getMinutes());
      if (a.checkOutAt) s.outMinutes.push(a.checkOutAt.getHours() * 60 + a.checkOutAt.getMinutes());
    }

    const avgHHMM = (arr: number[]): string | null => {
      if (arr.length === 0) return null;
      const avg = Math.round(arr.reduce((x, y) => x + y, 0) / arr.length);
      const h = Math.floor(avg / 60) % 24;
      const m = ((avg % 60) + 60) % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    const items = employees.map((e) => {
      const s = stats.get(e.id);
      return {
        employeeId: e.id,
        nip: e.nip,
        fullName: e.fullName,
        directorate: e.directorate?.name || '-',
        department: e.department?.name || '-',
        position: e.position?.name || '-',
        branch: e.currentBranch?.name || '-',
        attendanceCount: s?.count || 0,
        lateCount: s?.lateCount || 0,
        avgCheckIn: avgHHMM(s?.inMinutes || []),
        avgCheckOut: avgHHMM(s?.outMinutes || []),
      };
    });

    res.json({
      month: monthLabel,
      period: {
        start: periodStart.toISOString().slice(0, 10),
        end: periodEnd.toISOString().slice(0, 10),
      },
      summary: {
        totalEmployees: items.length,
        totalAttendance: items.reduce((acc, it) => acc + it.attendanceCount, 0),
        employeesWithAttendance: items.filter((it) => it.attendanceCount > 0).length,
      },
      items,
    });
  } catch (err) {
    next(err);
  }
});

// DAFTAR KEHADIRAN (atasan / admin)
router.get('/records', requirePermission('attendance.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const employeeId = req.query.employeeId ? Number(req.query.employeeId) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const permitStatus = req.query.permitStatus ? String(req.query.permitStatus) : undefined;
    const search = String(req.query.search || '').trim();

    const where: any = {};
    if (branchId) where.branchId = branchId;
    if (employeeId) where.employeeId = employeeId;
    if (status && ['PRESENT', 'LATE'].includes(status)) where.status = status as AttendanceStatus;
    if (permitStatus && ['NONE', 'PENDING', 'APPROVED', 'REJECTED'].includes(permitStatus)) {
      where.permitStatus = permitStatus as AttendancePermitStatus;
    }
    if (req.query.dateFrom || req.query.dateTo) {
      where.date = {};
      if (req.query.dateFrom) where.date.gte = parseDateOnly(String(req.query.dateFrom));
      if (req.query.dateTo) where.date.lte = parseDateOnly(String(req.query.dateTo));
    }
    if (search) {
      where.employee = {
        OR: [
          { fullName: { contains: search } },
          { nip: { contains: search } },
        ],
      };
    }

    const rows = await prisma.attendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { checkInAt: 'desc' }],
      take: 1000,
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
        permitReviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });

    res.json({
      items: rows,
      summary: {
        total: rows.length,
        present: rows.filter((r) => r.status === AttendanceStatus.PRESENT).length,
        late: rows.filter((r) => r.status === AttendanceStatus.LATE).length,
        pendingPermit: rows.filter((r) => r.permitStatus === AttendancePermitStatus.PENDING).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// DAFTAR APPROVAL PERMIT KEHADIRAN (atasan)
router.get('/approvals', requirePermission('attendance.approve'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const statusParam = String(req.query.status || 'PENDING');
    const where: any = {};
    if (branchId) where.branchId = branchId;
    if (statusParam === 'ALL') {
      where.permitStatus = { in: [AttendancePermitStatus.PENDING, AttendancePermitStatus.APPROVED, AttendancePermitStatus.REJECTED] };
    } else if (['PENDING', 'APPROVED', 'REJECTED'].includes(statusParam)) {
      where.permitStatus = statusParam as AttendancePermitStatus;
    }

    const rows = await prisma.attendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { checkInAt: 'desc' }],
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
        permitReviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// UBAH DATA KEHADIRAN (role kelola kehadiran)
router.put('/:id', requirePermission('attendance.update'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        checkInAt: z.string().datetime().nullable().optional(),
        checkOutAt: z.string().datetime().nullable().optional(),
        status: z.enum(['PRESENT', 'LATE']).optional(),
        permitReason: z.string().max(500).nullable().optional(),
        permitStatus: z.enum(['NONE', 'PENDING', 'APPROVED', 'REJECTED']).optional(),
        permitReviewNotes: z.string().max(500).nullable().optional(),
      })
      .parse(req.body || {});

    const existing = await prisma.attendance.findUnique({
      where: { id },
      include: { employee: { select: { id: true, nip: true, fullName: true } } },
    });
    if (!existing) {
      res.status(404).json({ message: 'Data kehadiran tidak ditemukan' });
      return;
    }
    const isNational = req.user!.scopeLevel === ScopeLevel.NATIONAL || req.user!.roles.includes('SUPER_ADMIN');
    if (!isNational && req.user!.branchId && existing.branchId !== req.user!.branchId) {
      res.status(403).json({ message: 'Anda hanya dapat mengubah data kehadiran di cabang Anda.' });
      return;
    }

    const data: any = {};
    if (body.checkInAt !== undefined) data.checkInAt = body.checkInAt ? new Date(body.checkInAt) : null;
    if (body.checkOutAt !== undefined) data.checkOutAt = body.checkOutAt ? new Date(body.checkOutAt) : null;
    if (body.status !== undefined) data.status = body.status as AttendanceStatus;
    if (body.permitReason !== undefined) data.permitReason = body.permitReason?.trim() || null;
    if (body.permitReviewNotes !== undefined) data.permitReviewNotes = body.permitReviewNotes?.trim() || null;
    if (body.permitStatus !== undefined) {
      data.permitStatus = body.permitStatus as AttendancePermitStatus;
      if (body.permitStatus === 'PENDING') {
        data.permitReviewedById = null;
        data.permitReviewedAt = null;
      } else if (body.permitStatus === 'APPROVED' || body.permitStatus === 'REJECTED') {
        data.permitReviewedById = req.user!.id;
        data.permitReviewedAt = new Date();
      } else if (body.permitStatus === 'NONE') {
        data.permitReviewedById = null;
        data.permitReviewedAt = null;
      }
    }

    const updated = await prisma.attendance.update({
      where: { id },
      data,
      include: {
        employee: { select: { id: true, nip: true, fullName: true } },
        branch: { select: { id: true, name: true } },
        permitReviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });

    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Attendance',
      entityId: id,
      summary: `Mengubah data kehadiran ${existing.employee.fullName} (${existing.employee.nip}) tanggal ${existing.date.toISOString().slice(0, 10)}`,
      oldValues: {
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        status: existing.status,
        permitStatus: existing.permitStatus,
        permitReason: existing.permitReason,
      },
      newValues: body,
    });

    res.json({ message: 'Data kehadiran berhasil diperbarui.', attendance: updated });
  } catch (err) {
    next(err);
  }
});

// HAPUS DATA KEHADIRAN (role kelola kehadiran)
router.delete('/:id', requirePermission('attendance.delete'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.attendance.findUnique({
      where: { id },
      include: { employee: { select: { id: true, nip: true, fullName: true } } },
    });
    if (!existing) {
      res.status(404).json({ message: 'Data kehadiran tidak ditemukan' });
      return;
    }
    const isNational = req.user!.scopeLevel === ScopeLevel.NATIONAL || req.user!.roles.includes('SUPER_ADMIN');
    if (!isNational && req.user!.branchId && existing.branchId !== req.user!.branchId) {
      res.status(403).json({ message: 'Anda hanya dapat menghapus data kehadiran di cabang Anda.' });
      return;
    }

    await prisma.attendance.delete({ where: { id } });

    await recordAudit({
      req,
      action: 'DELETE',
      entityType: 'Attendance',
      entityId: id,
      summary: `Menghapus data kehadiran ${existing.employee.fullName} (${existing.employee.nip}) tanggal ${existing.date.toISOString().slice(0, 10)}`,
      oldValues: {
        employeeId: existing.employeeId,
        branchId: existing.branchId,
        date: existing.date,
        checkInAt: existing.checkInAt,
        checkOutAt: existing.checkOutAt,
        status: existing.status,
        permitStatus: existing.permitStatus,
      },
    });

    res.json({ message: 'Data kehadiran berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

// SETUJUI / TOLAK PERMIT KEHADIRAN
router.post('/:id/approve', requirePermission('attendance.approve'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z.object({ approve: z.boolean(), notes: z.string().max(500).optional().nullable() }).parse(req.body || {});
    const existing = await prisma.attendance.findUnique({
      where: { id },
      include: { employee: { select: { id: true, nip: true, fullName: true } } },
    });
    if (!existing) {
      res.status(404).json({ message: 'Data kehadiran tidak ditemukan' });
      return;
    }
    if (existing.permitStatus !== AttendancePermitStatus.PENDING) {
      res.status(400).json({ message: 'Permit kehadiran ini sudah diproses.' });
      return;
    }
    const isNational = req.user!.scopeLevel === ScopeLevel.NATIONAL || req.user!.roles.includes('SUPER_ADMIN');
    if (!isNational && req.user!.branchId && existing.branchId !== req.user!.branchId) {
      res.status(403).json({ message: 'Anda hanya dapat memproses permit kehadiran karyawan di cabang Anda.' });
      return;
    }
    if (req.user!.employeeId && existing.employeeId === req.user!.employeeId) {
      res.status(400).json({ message: 'Anda tidak dapat menyetujui atau menolak permit kehadiran sendiri.' });
      return;
    }

    const updated = await prisma.attendance.update({
      where: { id },
      data: {
        permitStatus: body.approve ? AttendancePermitStatus.APPROVED : AttendancePermitStatus.REJECTED,
        permitReviewedById: req.user!.id,
        permitReviewedAt: new Date(),
        permitReviewNotes: body.notes?.trim() || null,
      },
      include: {
        employee: { select: { id: true, nip: true, fullName: true } },
        branch: { select: { id: true, name: true } },
        permitReviewedBy: { select: { id: true, username: true, fullName: true } },
      },
    });

    await recordAudit({
      req,
      action: body.approve ? 'ATTENDANCE_PERMIT_APPROVE' : 'ATTENDANCE_PERMIT_REJECT',
      entityType: 'Attendance',
      entityId: id,
      summary: `${body.approve ? 'Menyetujui' : 'Menolak'} Permit Kehadiran ${existing.employee.fullName} (${existing.employee.nip}) tanggal ${existing.date.toISOString().slice(0, 10)}`,
      oldValues: { permitStatus: existing.permitStatus },
      newValues: { permitStatus: updated.permitStatus, notes: updated.permitReviewNotes },
    });

    res.json({
      message: body.approve ? 'Permit kehadiran disetujui.' : 'Permit kehadiran ditolak.',
      attendance: updated,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
