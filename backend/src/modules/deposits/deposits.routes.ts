import { Router } from 'express';
import { z } from 'zod';
import {
  CashDepositStatus,
  DonationStatus,
  MutationClassification,
  PaymentChannelGroup,
  ReconciliationStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, isOwnDataOnly, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { formatRupiah, generateReceiptNumber } from '../../utils/helpers';
import { ensureDonationJournal } from '../../utils/donationJournal';

const router = Router();
router.use(authenticate);

// Daftar donasi tunai/jemput berstatus NEW yang BELUM masuk batch setoran
router.get('/undeposited', requirePermission('deposits.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const counterId = req.query.counterId ? Number(req.query.counterId) : undefined;

    const ownOnly = isOwnDataOnly(req);
    const donations = await prisma.donation.findMany({
      where: {
        status: DonationStatus.NEW,
        paymentChannel: { group: PaymentChannelGroup.CASH },
        cashDepositItem: null,
        ...(ownOnly ? { createdById: req.user!.id } : {}),
        ...(branchId ? { branchId } : {}),
        ...(counterId ? { counterId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        counter: { select: { id: true, name: true } },
        donor: { select: { id: true, donorCode: true, name: true } },
        paymentChannel: { select: { id: true, name: true } },
        fundraiser: { select: { id: true, fullName: true } },
      },
      orderBy: { donationDate: 'desc' },
      take: 200,
    });

    const totalUndeposited = donations.reduce((s, d) => s + Number(d.totalAmount), 0);
    res.json({ items: donations, count: donations.length, totalUndeposited });
  } catch (err) {
    next(err);
  }
});

router.get('/', requirePermission('deposits.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const ownOnly = isOwnDataOnly(req);
    const data = await prisma.cashDeposit.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        ...(ownOnly ? { depositedById: req.user!.employeeId ?? -1 } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        counter: { select: { id: true, name: true } },
        depositedBy: { select: { id: true, fullName: true } },
        bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
        bankMutation: { select: { id: true, mutationDate: true, amount: true, description: true } },
        _count: { select: { items: true } },
      },
      orderBy: { depositDate: 'desc' },
      take: 100,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Buat Batch Setoran Tunai -> seluruh donasi terpilih otomatis berubah NEW -> REQUEST_SETTLE!
router.post('/', requirePermission('deposits.create'), async (req, res, next) => {
  try {
    const body = z
      .object({
        bankAccountId: z.coerce.number().int().positive(),
        depositDate: z.string().min(1),
        donationIds: z.array(z.coerce.number().int().positive()).min(1),
        counterId: z.coerce.number().int().positive().optional().nullable(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const ownOnly = isOwnDataOnly(req);
    const donations = await prisma.donation.findMany({
      where: {
        id: { in: body.donationIds },
        status: DonationStatus.NEW,
        cashDepositItem: null,
        paymentChannel: { group: PaymentChannelGroup.CASH },
        ...(ownOnly ? { createdById: req.user!.id } : {}),
      },
    });

    if (donations.length !== body.donationIds.length) {
      res.status(400).json({
        message: ownOnly
          ? 'Sebagian donasi tidak valid (hanya donasi tunai milik Anda, berstatus NEW, dan belum masuk batch setoran lain)'
          : 'Sebagian donasi tidak valid (harus tunai, berstatus NEW, dan belum masuk batch setoran lain)',
      });
      return;
    }

    const totalAmount = donations.reduce((sum, d) => sum + Number(d.totalAmount), 0);
    const depositNumber = generateReceiptNumber('STR');
    const snapshotBranchId = req.user!.branchId ?? donations[0].branchId;
    const snapshotCounterId =
      body.counterId !== undefined ? body.counterId : req.user!.counterId ?? donations[0].counterId;

    const created = await prisma.$transaction(async (tx) => {
      const dep = await tx.cashDeposit.create({
        data: {
          depositNumber,
          branchId: snapshotBranchId,
          counterId: snapshotCounterId,
          depositedById: req.user!.employeeId,
          bankAccountId: body.bankAccountId,
          depositDate: new Date(body.depositDate),
          totalAmount,
          notes: body.notes ?? null,
          status: CashDepositStatus.SUBMITTED,
          items: {
            create: donations.map((d) => ({ donationId: d.id })),
          },
        },
        include: { bankAccount: true, counter: true, _count: { select: { items: true } } },
      });

      await tx.donation.updateMany({
        where: { id: { in: donations.map((d) => d.id) } },
        data: { status: DonationStatus.REQUEST_SETTLE },
      });

      return dep;
    });

    await recordAudit({
      req,
      action: 'CREATE_CASH_DEPOSIT',
      entityType: 'CashDeposit',
      entityId: created.id,
      summary: `Batch setoran tunai ${depositNumber} (${donations.length} transaksi -> REQUEST_SETTLE, ${formatRupiah(totalAmount)})`,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// Tim Keuangan Verifikasi Batch Setoran -> seluruh donasi dalam batch otomatis menjadi SETTLE!
router.post('/:id/verify', requirePermission('deposits.verify'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        bankMutationId: z.coerce.number().int().positive().optional().nullable(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body || {});

    const existing = await prisma.cashDeposit.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
    if (existing.status !== CashDepositStatus.SUBMITTED) {
      res.status(400).json({ message: `Batch ini berstatus ${existing.status}, tidak dapat diverifikasi ulang` });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const dep = await tx.cashDeposit.update({
        where: { id },
        data: {
          status: CashDepositStatus.VERIFIED,
          bankMutationId: body.bankMutationId ?? null,
          verifiedById: req.user!.id,
          verifiedAt: new Date(),
          notes: body.notes ?? undefined,
        },
      });

      const donationIds = existing.items.map((it) => it.donationId);
      if (donationIds.length > 0) {
        await tx.donation.updateMany({
          where: { id: { in: donationIds } },
          data: {
            status: DonationStatus.SETTLE,
            settledById: req.user!.id,
            settledAt: new Date(),
          },
        });
      }

      if (body.bankMutationId) {
        await tx.bankMutation.update({
          where: { id: body.bankMutationId },
          data: {
            classification: MutationClassification.CASH_DEPOSIT,
            reconciliationStatus: ReconciliationStatus.MATCHED,
            allocatedAmount: dep.totalAmount,
            notes: `Cocok dengan batch setoran tunai ${dep.depositNumber}`,
          },
        });
      }
      return dep;
    });

    // Pastikan jurnal akuntansi ada untuk setiap donasi dalam batch
    for (const it of existing.items) {
      try {
        await ensureDonationJournal(it.donationId, req.user!.id);
      } catch (e) {
        console.error('ensure journal failed:', e);
      }
    }

    await recordAudit({
      req,
      action: 'VERIFY_CASH_DEPOSIT',
      entityType: 'CashDeposit',
      entityId: id,
      summary: `Tim Keuangan verifikasi batch ${updated.depositNumber} (${existing.items.length} donasi -> SETTLE)`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Tim Keuangan Tolak Batch Setoran -> lepas item & kembalikan status donasi ke NEW
router.post('/:id/reject', requirePermission('deposits.verify'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { reason } = z
      .object({ reason: z.string().min(3, 'Alasan penolakan minimal 3 karakter').max(300) })
      .parse(req.body);

    const existing = await prisma.cashDeposit.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
    if (existing.status !== CashDepositStatus.SUBMITTED) {
      res.status(400).json({ message: `Hanya batch berstatus SUBMITTED yang dapat ditolak` });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const donationIds = existing.items.map((it) => it.donationId);
      await tx.cashDepositItem.deleteMany({ where: { cashDepositId: id } });
      if (donationIds.length > 0) {
        await tx.donation.updateMany({
          where: { id: { in: donationIds } },
          data: { status: DonationStatus.NEW },
        });
      }
      return tx.cashDeposit.update({
        where: { id },
        data: {
          status: CashDepositStatus.REJECTED,
          rejectionReason: reason,
          verifiedById: req.user!.id,
          verifiedAt: new Date(),
        },
      });
    });

    await recordAudit({
      req,
      action: 'REJECT_CASH_DEPOSIT',
      entityType: 'CashDeposit',
      entityId: id,
      summary: `Tim Keuangan menolak batch ${existing.depositNumber} (${existing.items.length} donasi kembali ke NEW): ${reason}`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
