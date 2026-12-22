import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import { ConfirmationStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';
import { parsePagination } from '../../utils/helpers';

const router = Router();
router.use(authenticate);

const uploadDir = path.resolve(__dirname, '../../../uploads/donation-confirmations');
ensureUploadDir(uploadDir);

const proofUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `confirm-${req.user?.id ?? 'u'}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype);
    if (!ok) {
      cb(new Error('Bukti harus berformat JPG, PNG, WebP, atau PDF (maks. 5 MB)'));
      return;
    }
    cb(null, true);
  },
});

function deleteFile(urlPath: string | null | undefined) {
  if (!urlPath) return;
  const abs = path.resolve(__dirname, '../../..', urlPath.replace(/^\//, ''));
  if (fs.existsSync(abs)) {
    try { fs.unlinkSync(abs); } catch { /* ignore */ }
  }
}

function makeCode() {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const r = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `CONF-${d}-${r}`;
}

// LIST
router.get('/', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const status = req.query.status ? String(req.query.status) as ConfirmationStatus : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const confirmationVia = req.query.confirmationVia ? String(req.query.confirmationVia).trim() : '';
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateTo = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const donationDateFrom = req.query.donationDateFrom ? String(req.query.donationDateFrom).trim() : '';
    const donationDateTo = req.query.donationDateTo ? String(req.query.donationDateTo).trim() : '';

    const where: any = {
      ...(branchId ? { branchId } : {}),
      ...(status ? { status } : {}),
      ...(confirmationVia ? { confirmationVia: { contains: confirmationVia } } : {}),
      ...(dateFrom || dateTo ? { inputDate: { ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000Z`) } : {}), ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}) } } : {}),
      ...(donationDateFrom || donationDateTo ? { transferDate: { ...(donationDateFrom ? { gte: new Date(`${donationDateFrom}T00:00:00.000Z`) } : {}), ...(donationDateTo ? { lte: new Date(`${donationDateTo}T23:59:59.999Z`) } : {}) } } : {}),
      ...(search ? { OR: [{ donorName: { contains: search } }, { confirmationCode: { contains: search } }, { notes: { contains: search } }] } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.donationConfirmation.findMany({
        where,
        include: {
          donor: { select: { id: true, donorCode: true, name: true } },
          branch: { select: { id: true, name: true } },
          fundType: { select: { id: true, name: true, code: true } },
          paymentChannel: { select: { id: true, code: true, name: true } },
          bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.donationConfirmation.count({ where }),
    ]);

    res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

// CREATE
router.post('/', requirePermission('donations.create'), proofUpload.single('proof'), async (req, res, next) => {
  try {
    const body = z
      .object({
        branchId: z.coerce.number().int().positive().optional(),
        donorId: z.coerce.number().int().positive().optional().nullable(),
        donorName: z.string().min(2).max(150).optional(),
        phone: z.string().max(50).optional().nullable(),
        email: z.string().max(200).optional().nullable(),
        homeAddress: z.string().max(400).optional().nullable(),
        homeCity: z.string().max(100).optional().nullable(),
        homeProvince: z.string().max(100).optional().nullable(),
        npwz: z.string().max(60).optional().nullable(),
        transferDate: z.string().min(1),
        amount: z.coerce.number().positive(),
        fundTypeId: z.coerce.number().int().positive().optional().nullable(),
        paymentChannelId: z.coerce.number().int().positive().optional().nullable(),
        bankAccountId: z.coerce.number().int().positive().optional().nullable(),
        notes: z.string().max(500).optional().nullable(),
        confirmationVia: z.string().max(50).optional().nullable(),
        staffNotes: z.string().max(500).optional().nullable(),
        status: z.nativeEnum(ConfirmationStatus).optional(),
        inputDate: z.string().optional(),
      })
      .parse(req.body);

    const branchId = body.branchId ?? req.user!.branchId ?? 1;

    let donorName = body.donorName?.trim();
    if (!donorName && body.donorId) {
      const donor = await prisma.donor.findUnique({ where: { id: body.donorId } });
      donorName = donor?.name;
    }
    if (!donorName) {
      res.status(400).json({ message: 'Nama donatur wajib diisi' });
      return;
    }

    const proofUrl = req.file ? `/uploads/donation-confirmations/${req.file.filename}` : null;
    const proofName = req.file ? req.file.originalname : null;

    const created = await prisma.donationConfirmation.create({
      data: {
        confirmationCode: makeCode(),
        inputDate: body.inputDate ? new Date(body.inputDate) : new Date(),
        branchId,
        donorId: body.donorId ?? null,
        donorName,
        phone: body.phone ?? null,
        email: body.email ?? null,
        homeAddress: body.homeAddress ?? null,
        homeCity: body.homeCity ?? null,
        homeProvince: body.homeProvince ?? null,
        npwz: body.npwz ?? null,
        transferDate: new Date(body.transferDate),
        amount: body.amount,
        fundTypeId: body.fundTypeId ?? null,
        paymentChannelId: body.paymentChannelId ?? null,
        bankAccountId: body.bankAccountId ?? null,
        proofFileUrl: proofUrl,
        proofFileName: proofName,
        notes: body.notes ?? null,
        confirmationVia: body.confirmationVia ?? null,
        staffNotes: body.staffNotes ?? null,
        status: body.status ?? ConfirmationStatus.BARU,
        createdById: req.user!.id,
      },
      include: {
        donor: { select: { id: true, donorCode: true, name: true } },
        branch: { select: { id: true, name: true } },
        fundType: { select: { id: true, name: true, code: true } },
        paymentChannel: { select: { id: true, code: true, name: true } },
        bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
      },
    });

    await recordAudit({
      req,
      action: 'CREATE_DONATION_CONFIRMATION',
      entityType: 'DonationConfirmation',
      entityId: created.id,
      summary: `Input konfirmasi donasi ${created.confirmationCode} - ${donorName}`,
    });

    res.status(201).json(created);
  } catch (err: any) {
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    next(err);
  }
});

// UPDATE
router.put('/:id', requirePermission('donations.create'), proofUpload.single('proof'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.donationConfirmation.findUniqueOrThrow({ where: { id } });

    const body = z
      .object({
        donorId: z.coerce.number().int().positive().optional().nullable(),
        donorName: z.string().min(2).max(150).optional(),
        phone: z.string().max(50).optional().nullable(),
        email: z.string().max(200).optional().nullable(),
        homeAddress: z.string().max(400).optional().nullable(),
        homeCity: z.string().max(100).optional().nullable(),
        homeProvince: z.string().max(100).optional().nullable(),
        npwz: z.string().max(60).optional().nullable(),
        transferDate: z.string().optional(),
        amount: z.coerce.number().positive().optional(),
        fundTypeId: z.coerce.number().int().positive().optional().nullable(),
        paymentChannelId: z.coerce.number().int().positive().optional().nullable(),
        bankAccountId: z.coerce.number().int().positive().optional().nullable(),
        notes: z.string().max(500).optional().nullable(),
        confirmationVia: z.string().max(50).optional().nullable(),
        staffNotes: z.string().max(500).optional().nullable(),
        status: z.nativeEnum(ConfirmationStatus).optional(),
        removeProof: z.string().optional(),
      })
      .parse(req.body);

    let proofFileUrl = existing.proofFileUrl;
    let proofFileName = existing.proofFileName;
    if (req.file) {
      deleteFile(existing.proofFileUrl);
      proofFileUrl = `/uploads/donation-confirmations/${req.file.filename}`;
      proofFileName = req.file.originalname;
    } else if (body.removeProof === 'true') {
      deleteFile(existing.proofFileUrl);
      proofFileUrl = null;
      proofFileName = null;
    }

    const updated = await prisma.donationConfirmation.update({
      where: { id },
      data: {
        ...(body.donorId !== undefined ? { donorId: body.donorId } : {}),
        ...(body.donorName !== undefined ? { donorName: body.donorName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.homeAddress !== undefined ? { homeAddress: body.homeAddress } : {}),
        ...(body.homeCity !== undefined ? { homeCity: body.homeCity } : {}),
        ...(body.homeProvince !== undefined ? { homeProvince: body.homeProvince } : {}),
        ...(body.npwz !== undefined ? { npwz: body.npwz } : {}),
        ...(body.transferDate !== undefined ? { transferDate: new Date(body.transferDate) } : {}),
        ...(body.amount !== undefined ? { amount: body.amount } : {}),
        ...(body.fundTypeId !== undefined ? { fundTypeId: body.fundTypeId } : {}),
        ...(body.paymentChannelId !== undefined ? { paymentChannelId: body.paymentChannelId } : {}),
        ...(body.bankAccountId !== undefined ? { bankAccountId: body.bankAccountId } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        ...(body.confirmationVia !== undefined ? { confirmationVia: body.confirmationVia } : {}),
        ...(body.staffNotes !== undefined ? { staffNotes: body.staffNotes } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        proofFileUrl,
        proofFileName,
      },
      include: {
        donor: { select: { id: true, donorCode: true, name: true } },
        branch: { select: { id: true, name: true } },
        fundType: { select: { id: true, name: true, code: true } },
        paymentChannel: { select: { id: true, code: true, name: true } },
        bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
      },
    });

    await recordAudit({
      req,
      action: 'UPDATE_DONATION_CONFIRMATION',
      entityType: 'DonationConfirmation',
      entityId: id,
      summary: `Update konfirmasi donasi ${existing.confirmationCode}`,
    });

    res.json(updated);
  } catch (err: any) {
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    next(err);
  }
});

// DELETE
router.delete('/:id', requirePermission('donations.create'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.donationConfirmation.findUniqueOrThrow({ where: { id } });
    deleteFile(existing.proofFileUrl);
    await prisma.donationConfirmation.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE_DONATION_CONFIRMATION',
      entityType: 'DonationConfirmation',
      entityId: id,
      summary: `Hapus konfirmasi donasi ${existing.confirmationCode}`,
    });
    res.json({ message: 'Dihapus' });
  } catch (err) {
    next(err);
  }
});

export default router;
