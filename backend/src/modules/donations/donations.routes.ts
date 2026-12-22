import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import { DonationStatus, JournalStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, isOwnDataOnly, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { formatRupiah, generateReceiptNumber, parsePagination } from '../../utils/helpers';
import { generateDonationReceiptPdf } from '../../utils/donationReceiptPdf';
import { createDonationJournal, ensureDonationJournal } from '../../utils/donationJournal';
import { generateDonationReceiptThermalPdf } from '../../utils/donationReceiptThermalPdf';
import { sendExcelWorkbook } from '../../utils/excelExport';

const router = Router();
router.use(authenticate);

export const ACTIVE_DONATION_STATUSES: DonationStatus[] = [
  DonationStatus.NEW,
  DonationStatus.REQUEST_SETTLE,
  DonationStatus.SETTLE,
  DonationStatus.REQUEST_RECLASSIFY,
];

function buildDonationSearchOr(search: string) {
  const q = search.toLowerCase();
  const matchesAnon =
    q.length >= 3 && ('hamba allah (anonim)'.includes(q) || q.includes('hamba') || q.includes('anonim'));
  return [
    { receiptNumber: { contains: search } },
    { proofNumber: { contains: search } },
    { donor: { name: { contains: search } } },
    { donor: { donorCode: { contains: search } } },
    ...(matchesAnon ? [{ isAnonymous: true }] : []),
  ];
}

function buildDonationBaseWhere(req: any) {
  const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
  const counterId = req.query.counterId ? Number(req.query.counterId) : undefined;
  const fundraiserId = req.query.fundraiserId ? Number(req.query.fundraiserId) : undefined;
  const fundTypeId = req.query.fundTypeId ? Number(req.query.fundTypeId) : undefined;
  const fundCategory = req.query.fundCategory ? String(req.query.fundCategory).trim().toUpperCase() : '';
  const campaignId = req.query.campaignId ? Number(req.query.campaignId) : undefined;
  const priorityId = req.query.priorityId ? Number(req.query.priorityId) : undefined;
  const isAnonymous =
    req.query.isAnonymous !== undefined && req.query.isAnonymous !== ''
      ? req.query.isAnonymous === 'true'
      : undefined;
  const search = req.query.search ? String(req.query.search).trim() : '';
  const dateFromStr = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
  const dateToStr = req.query.dateTo ? String(req.query.dateTo).trim() : '';
  const dateFrom = dateFromStr ? new Date(`${dateFromStr}T00:00:00.000Z`) : undefined;
  const dateTo = dateToStr ? new Date(`${dateToStr}T23:59:59.999Z`) : undefined;
  const minAmount =
    req.query.minAmount !== undefined && String(req.query.minAmount).trim() !== ''
      ? Number(req.query.minAmount)
      : undefined;
  const maxAmount =
    req.query.maxAmount !== undefined && String(req.query.maxAmount).trim() !== ''
      ? Number(req.query.maxAmount)
      : undefined;

  const itemFilter =
    fundTypeId || fundCategory || campaignId
      ? {
          items: {
            some: {
              ...(fundTypeId ? { fundTypeId } : {}),
              ...(fundCategory ? { fundType: { category: fundCategory } } : {}),
              ...(campaignId ? { campaignId } : {}),
            },
          },
        }
      : {};

  return {
    ...(isOwnDataOnly(req) ? { createdById: req.user!.id } : {}),
    ...(branchId ? { branchId } : {}),
    ...(counterId ? { counterId } : {}),
    ...(fundraiserId ? { fundraiserId } : {}),
    ...(isAnonymous !== undefined ? { isAnonymous } : {}),
    ...(priorityId ? { donor: { priorityId } } : {}),
    ...(dateFrom || dateTo
      ? {
          donationDate: {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          },
        }
      : {}),
    ...((minAmount !== undefined && Number.isFinite(minAmount)) || (maxAmount !== undefined && Number.isFinite(maxAmount))
      ? {
          totalAmount: {
            ...(minAmount !== undefined && Number.isFinite(minAmount) ? { gte: minAmount } : {}),
            ...(maxAmount !== undefined && Number.isFinite(maxAmount) ? { lte: maxAmount } : {}),
          },
        }
      : {}),
    ...itemFilter,
    ...(search ? { OR: buildDonationSearchOr(search) } : {}),
  };
}

router.get('/', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const statusParam = req.query.status ? (String(req.query.status) as DonationStatus) : undefined;
    const baseWhere = buildDonationBaseWhere(req);

    const where = {
      ...baseWhere,
      ...(statusParam ? { status: statusParam } : {}),
    };

    const activeTotalWhere = statusParam
      ? where
      : { ...baseWhere, status: { in: ACTIVE_DONATION_STATUSES } };

    const [items, total, agg, statusGroups] = await Promise.all([
      prisma.donation.findMany({
        where,
        include: {
          branch: { select: { id: true, code: true, name: true } },
          counter: { select: { id: true, code: true, name: true } },
          fundraiser: { select: { id: true, nip: true, fullName: true } },
          donor: { select: { id: true, donorCode: true, name: true, phone: true, email: true, npwz: true } },
          paymentChannel: { select: { id: true, code: true, name: true, group: true } },
          bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
          items: { include: { fundType: true, campaign: true } },
          mutationAllocations: { select: { id: true, bankMutationId: true, allocatedAmount: true } },
          cashDepositItem: {
            include: { cashDeposit: { select: { id: true, depositNumber: true, status: true } } },
          },
          voidRequestedBy: { select: { id: true, username: true, fullName: true } },
          voidApprovedBy: { select: { id: true, username: true, fullName: true } },
          settledBy: { select: { id: true, username: true, fullName: true } },
        },
        orderBy: [{ donationDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.donation.count({ where }),
      prisma.donation.aggregate({ where: activeTotalWhere, _sum: { totalAmount: true } }),
      prisma.donation.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { id: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      NEW: 0,
      REQUEST_VOID: 0,
      VOID: 0,
      REQUEST_SETTLE: 0,
      SETTLE: 0,
      REQUEST_RECLASSIFY: 0,
    };
    for (const g of statusGroups) {
      statusCounts[g.status] = g._count.id;
    }

    res.json({
      items,
      total,
      totalAmount: Number(agg._sum.totalAmount || 0),
      statusCounts,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

// INPUT DONASI MULTI-AKAD -> STATUS AWAL OTOMATIS `NEW` (+ SNAPSHOT CABANG & COUNTER!)
router.post('/', requirePermission('donations.create'), async (req, res, next) => {
  try {
    const schema = z.object({
      donorId: z.coerce.number().int().positive().optional().nullable(),
      isAnonymous: z.boolean().default(false),
      donationDate: z.string().min(1),
      paymentChannelId: z.coerce.number().int().positive(),
      bankAccountId: z.coerce.number().int().positive().optional().nullable(),
      branchId: z.coerce.number().int().positive().optional(),
      counterId: z.coerce.number().int().positive().optional().nullable(),
      fundraiserId: z.coerce.number().int().positive().optional().nullable(),
      proofNumber: z.string().max(120).optional().nullable(),
      voucherNumber: z.string().max(60).optional().nullable(),
      notes: z.string().max(300).optional().nullable(),
      items: z
        .array(
          z.object({
            fundTypeId: z.coerce.number().int().positive(),
            campaignId: z.coerce.number().int().positive().optional().nullable(),
            amount: z.coerce.number().positive(),
            notes: z.string().max(250).optional().nullable(),
          })
        )
        .min(1),
    });
    const body = schema.parse(req.body);

    if (!body.isAnonymous && !body.donorId) {
      res.status(400).json({ message: 'Pilih donatur atau tandai sebagai donasi Hamba Allah (Anonim)' });
      return;
    }

    let snapshotBranchId = body.branchId ?? req.user!.branchId ?? 1;
    let snapshotCounterId = body.counterId !== undefined ? body.counterId : req.user!.counterId;
    const fundraiserId = body.fundraiserId !== undefined ? body.fundraiserId : req.user!.employeeId;

    if (fundraiserId && (body.counterId === undefined || body.branchId === undefined)) {
      const emp = await prisma.employee.findUnique({ where: { id: fundraiserId } });
      if (emp) {
        if (body.branchId === undefined) snapshotBranchId = emp.currentBranchId;
        if (body.counterId === undefined) snapshotCounterId = emp.currentCounterId;
      }
    }

    const totalAmount = body.items.reduce((acc, it) => acc + Number(it.amount), 0);
    const receiptNumber = generateReceiptNumber('LZM');

    const created = await prisma.donation.create({
      data: {
        receiptNumber,
        branchId: snapshotBranchId,
        counterId: snapshotCounterId,
        fundraiserId,
        donorId: body.isAnonymous ? null : body.donorId!,
        isAnonymous: body.isAnonymous,
        donationDate: new Date(body.donationDate),
        totalAmount,
        paymentChannelId: body.paymentChannelId,
        bankAccountId: body.bankAccountId ?? null,
        proofNumber: body.proofNumber ?? null,
        voucherNumber: body.voucherNumber ?? null,
        notes: body.notes ?? null,
        status: DonationStatus.NEW,
        createdById: req.user!.id,
        items: {
          create: body.items.map((it) => ({
            fundTypeId: it.fundTypeId,
            campaignId: it.campaignId ?? null,
            amount: it.amount,
            notes: it.notes ?? null,
          })),
        },
      },
      include: {
        branch: true,
        counter: true,
        fundraiser: true,
        donor: true,
        paymentChannel: { include: { coaAccount: true } },
        bankAccount: { include: { coaAccount: true } },
        items: { include: { fundType: true, campaign: true } },
      },
    });

    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Donation',
      entityId: created.id,
      summary: `Input donasi ${created.receiptNumber} [NEW] sebesar ${formatRupiah(totalAmount)} (${created.counter?.name || created.branch.name})`,
      newValues: { receiptNumber, status: 'NEW', totalAmount, branchId: snapshotBranchId, counterId: snapshotCounterId },
    });

    // Auto-jurnal akuntansi (COA) untuk donasi masuk
    await createDonationJournal(created, req.user!.id);

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// 1. PETUGAS LAPANGAN AJUKAN VOID (NEW -> REQUEST_VOID)
router.post('/:id/request-void', requirePermission('donations.request_void'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { reason } = z
      .object({ reason: z.string().min(3, 'Alasan pembatalan minimal 3 karakter').max(300) })
      .parse(req.body);

    const existing = await prisma.donation.findUniqueOrThrow({ where: { id } });
    if (isOwnDataOnly(req) && existing.createdById !== req.user!.id) {
      res.status(403).json({
        message: 'Anda hanya dapat mengajukan Void untuk donasi yang Anda input sendiri',
      });
      return;
    }
    if (existing.status !== DonationStatus.NEW) {
      res.status(400).json({
        message: `Hanya transaksi berstatus NEW yang dapat diajukan Void (status saat ini: ${existing.status})`,
      });
      return;
    }

    const updated = await prisma.donation.update({
      where: { id },
      data: {
        status: DonationStatus.REQUEST_VOID,
        voidReason: reason,
        voidRequestedById: req.user!.id,
        voidRequestedAt: new Date(),
      },
    });

    await recordAudit({
      req,
      action: 'REQUEST_VOID',
      entityType: 'Donation',
      entityId: id,
      summary: `Pengajuan Void ${existing.receiptNumber}: ${reason}`,
      oldValues: { status: existing.status },
      newValues: { status: 'REQUEST_VOID', voidReason: reason },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// 2. TIM APPROVAL SETUJUI / TOLAK VOID (REQUEST_VOID -> VOID atau kembali ke NEW)
router.post('/:id/approve-void', requirePermission('donations.approve_void'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        approve: z.boolean(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const existing = await prisma.donation.findUniqueOrThrow({ where: { id } });
    if (existing.status !== DonationStatus.REQUEST_VOID) {
      res.status(400).json({
        message: `Transaksi ini tidak sedang dalam status REQUEST_VOID (status saat ini: ${existing.status})`,
      });
      return;
    }

    const updated = await prisma.donation.update({
      where: { id },
      data: body.approve
        ? {
            status: DonationStatus.VOID,
            voidApprovedById: req.user!.id,
            voidApprovedAt: new Date(),
            ...(body.notes ? { voidReason: `${existing.voidReason || ''} | Approval: ${body.notes}`.slice(0, 300) } : {}),
          }
        : {
            status: DonationStatus.NEW,
            voidRequestedById: null,
            voidRequestedAt: null,
            voidReason: null,
          },
    });

    await recordAudit({
      req,
      action: body.approve ? 'APPROVE_VOID' : 'REJECT_VOID',
      entityType: 'Donation',
      entityId: id,
      summary: body.approve
        ? `Tim Approval menyetujui VOID untuk ${existing.receiptNumber}`
        : `Tim Approval menolak pengajuan Void ${existing.receiptNumber} (kembali ke NEW)${body.notes ? `: ${body.notes}` : ''}`,
      oldValues: { status: 'REQUEST_VOID', voidReason: existing.voidReason },
      newValues: { status: updated.status, notes: body.notes ?? null },
    });

    if (body.approve) {
      try {
        await prisma.journalEntry.updateMany({
          where: { donationId: id, status: { not: 'VOIDED' } },
          data: { status: JournalStatus.VOIDED, voidedAt: new Date() },
        });
      } catch (e) {
        console.error('Void journal failed:', e);
      }
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// 3. TIM KEUANGAN SETTLE MANUAL (UNTUK NON-TUNAI / VERIFIKASI LANGSUNG: NEW / REQUEST_SETTLE -> SETTLE)
router.post('/:id/settle', requirePermission('donations.settle'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.donation.findUniqueOrThrow({ where: { id } });
    if (existing.status !== DonationStatus.NEW && existing.status !== DonationStatus.REQUEST_SETTLE) {
      res.status(400).json({
        message: `Transaksi dengan status ${existing.status} tidak dapat di-Settle`,
      });
      return;
    }

    const updated = await prisma.donation.update({
      where: { id },
      data: {
        status: DonationStatus.SETTLE,
        settledById: req.user!.id,
        settledAt: new Date(),
      },
    });

    await ensureDonationJournal(id, req.user!.id);

    await recordAudit({
      req,
      action: 'SETTLE_DONATION',
      entityType: 'Donation',
      entityId: id,
      summary: `Tim Keuangan menetapkan SETTLE untuk ${existing.receiptNumber}`,
      oldValues: { status: existing.status },
      newValues: { status: 'SETTLE' },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// KLAIM DONASI ANONIM (HAMBA ALLAH -> DONATUR RESMI + AUDIT TRAIL)
router.post('/:id/claim-anonymous', requirePermission('donations.claim_anonymous'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        donorId: z.coerce.number().int().positive(),
        claimNotes: z.string().min(3).max(300),
      })
      .parse(req.body);

    const existing = await prisma.donation.findUniqueOrThrow({ where: { id } });
    if (!existing.isAnonymous) {
      res.status(400).json({ message: 'Transaksi ini bukan donasi anonim (Hamba Allah)' });
      return;
    }

    const donor = await prisma.donor.findUniqueOrThrow({ where: { id: body.donorId } });
    const updated = await prisma.donation.update({
      where: { id },
      data: {
        donorId: donor.id,
        isAnonymous: false,
        claimedAt: new Date(),
        claimedById: req.user!.id,
        claimNotes: body.claimNotes,
      },
      include: { donor: true, items: { include: { fundType: true, campaign: true } } },
    });

    await recordAudit({
      req,
      action: 'CLAIM_ANONYMOUS_DONATION',
      entityType: 'Donation',
      entityId: id,
      summary: `Klaim donasi anonim ${existing.receiptNumber} dipindahkan ke ${donor.name} (${donor.donorCode})`,
      oldValues: { isAnonymous: true, donorId: null },
      newValues: { isAnonymous: false, donorId: donor.id, claimNotes: body.claimNotes },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// EXPORT EXCEL DATA TRANSAKSI DONASI (KHUSUS USER DENGAN ROLE EXPORT / IZIN export.excel)
router.get('/export.xlsx', requirePermission('export.excel'), async (req, res, next) => {
  try {
    const statusParam = req.query.status ? (String(req.query.status) as DonationStatus) : undefined;
    const baseWhere = buildDonationBaseWhere(req);
    const where = {
      ...baseWhere,
      ...(statusParam ? { status: statusParam } : {}),
    };

    const donations = await prisma.donation.findMany({
      where,
      include: {
        branch: { select: { name: true } },
        counter: { select: { name: true } },
        fundraiser: { select: { fullName: true } },
        donor: { select: { donorCode: true, name: true, npwz: true } },
        paymentChannel: { select: { name: true } },
        bankAccount: { select: { bankName: true, accountNumber: true } },
        items: { include: { fundType: true, campaign: true } },
      },
      orderBy: [{ donationDate: 'desc' }, { id: 'desc' }],
      take: 25000,
    });

    let sumActive = 0;
    const rows = donations.map((d, idx) => {
      const amt = Number(d.totalAmount || 0);
      if (d.status !== DonationStatus.VOID) sumActive += amt;

      return {
        no: idx + 1,
        receiptNumber: d.receiptNumber,
        donationDate: new Date(d.donationDate).toISOString().slice(0, 10),
        donorCode: d.isAnonymous ? '-' : d.donor?.donorCode || '-',
        donorName: d.isAnonymous ? 'Hamba Allah (Anonim)' : d.donor?.name || '-',
        npwz: d.isAnonymous ? '-' : d.donor?.npwz || '-',
        fundCategory: Array.from(new Set(d.items.map((i) => i.fundType.category))).join(', '),
        akad: d.items.map((i) => i.fundType.name).join(', '),
        campaign: d.items.map((i) => i.campaign?.name).filter(Boolean).join(', ') || '-',
        paymentChannel: d.paymentChannel?.name || '-',
        bankAccount: d.bankAccount ? `${d.bankAccount.bankName} ${d.bankAccount.accountNumber}` : '-',
        branchName: d.branch?.name || '-',
        counterName: d.counter?.name || '-',
        fundraiser: d.fundraiser?.fullName || '-',
        status: d.status,
        totalAmount: amt,
        settledAt: d.settledAt ? new Date(d.settledAt).toISOString().slice(0, 10) : '-',
        notes: d.notes || '',
      };
    });

    await recordAudit({
      req,
      action: 'EXPORT_EXCEL_DONATIONS',
      entityType: 'Donation',
      entityId: `COUNT-${rows.length}`,
      summary: `Export Excel Data Transaksi Donasi (${rows.length} baris, total aktif ${formatRupiah(sumActive)})`,
    });

    await sendExcelWorkbook(res, {
      filename: `Transaksi-Donasi-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Transaksi Donasi',
      title: 'LAPORAN DATA TRANSAKSI DONASI',
      subtitle: `Diekspor oleh: ${req.user!.fullName} • Tanggal: ${new Date().toLocaleString('id-ID')} • Jumlah Baris: ${rows.length} (Total Aktif non-VOID: ${formatRupiah(sumActive)})`,
      columns: [
        { header: 'No', key: 'no', width: 6, align: 'center' },
        { header: 'No. Kwitansi', key: 'receiptNumber', width: 22 },
        { header: 'Tanggal', key: 'donationDate', width: 13, align: 'center' },
        { header: 'Kode Donatur', key: 'donorCode', width: 15 },
        { header: 'Nama Donatur', key: 'donorName', width: 28 },
        { header: 'NPWZ', key: 'npwz', width: 18 },
        { header: 'Jenis Donasi', key: 'fundCategory', width: 15 },
        { header: 'Akad (PSAK 109)', key: 'akad', width: 26 },
        { header: 'Campaign / Program', key: 'campaign', width: 28 },
        { header: 'Metode Bayar', key: 'paymentChannel', width: 18 },
        { header: 'Rekening Bank', key: 'bankAccount', width: 24 },
        { header: 'Cabang', key: 'branchName', width: 18 },
        { header: 'Counter / Lokasi', key: 'counterName', width: 20 },
        { header: 'Fundraiser', key: 'fundraiser', width: 20 },
        { header: 'Status', key: 'status', width: 15, align: 'center' },
        { header: 'Nominal (Rp)', key: 'totalAmount', width: 18, numFmt: '#,##0.00', align: 'right' },
        { header: 'Tgl. Settle', key: 'settledAt', width: 13, align: 'center' },
        { header: 'Catatan', key: 'notes', width: 30 },
      ],
      rows,
      totalsRow: {
        status: 'TOTAL AKTIF',
        totalAmount: sumActive,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GENERATE LAPORAN DONASI PDF BERKOP LOGO ORGANISASI
router.get('/report.pdf', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const statusParam = req.query.status ? (String(req.query.status) as DonationStatus) : undefined;
    const baseWhere = buildDonationBaseWhere(req);

    const where = {
      ...baseWhere,
      status: statusParam ? statusParam : { in: ACTIVE_DONATION_STATUSES },
    };

    const [org, donations, agg] = await Promise.all([
      prisma.organizationSetting.findUnique({ where: { id: 1 } }),
      prisma.donation.findMany({
        where,
        include: {
          branch: { select: { name: true, city: true, headName: true, headTitle: true, signatureUrl: true } },
          counter: { select: { name: true } },
          donor: { select: { name: true, donorCode: true } },
          paymentChannel: { select: { name: true } },
          items: { include: { fundType: { select: { name: true } } } },
        },
        orderBy: [{ donationDate: 'desc' }, { id: 'desc' }],
        take: 250,
      }),
      prisma.donation.aggregate({ where, _sum: { totalAmount: true }, _count: { id: true } }),
    ]);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Laporan-Donasi-${Date.now()}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    doc.pipe(res);

    let headerTextX = 36;
    if (org?.logoUrl) {
      const logoPath = path.resolve(__dirname, '../../..', org.logoUrl.replace(/^\//, ''));
      if (fs.existsSync(logoPath)) {
        try {
          doc.image(logoPath, 36, 30, { fit: [64, 44] });
          headerTextX = 110;
        } catch {
          // ignore
        }
      }
    }

    doc.fontSize(15).fillColor('#EA580C').text(org?.organizationName || 'LAZISMU', headerTextX, 32);
    doc.fontSize(9).fillColor('#475569').text(org?.tagline || 'Lembaga Amil Zakat Nasional', headerTextX, 50);
    if (org?.address || org?.phone || org?.website) {
      doc
        .fontSize(8)
        .fillColor('#64748B')
        .text([org?.address, org?.phone, org?.website].filter(Boolean).join(' • '), headerTextX, 62);
    }

    doc.moveTo(36, 82).lineTo(806, 82).strokeColor('#EA580C').lineWidth(1.5).stroke();

    doc.fontSize(13).fillColor('#0F172A').text('LAPORAN REKAPITULASI & RINCIAN DONASI', 36, 92, {
      width: 770,
      align: 'center',
    });
    const printedAt = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    doc.fontSize(8.5).fillColor('#64748B').text(
      `Dicetak: ${printedAt}  |  Status: ${statusParam || 'NEW + REQUEST_SETTLE + SETTLE (Tanpa VOID)'}  |  Total: ${agg._count.id} trx  |  Grand Total: ${formatRupiah(Number(agg._sum.totalAmount || 0))}`,
      36,
      109,
      { width: 770, align: 'center' }
    );

    const drawTableHeader = (yPos: number) => {
      doc.rect(36, yPos, 770, 20).fill('#FFF7ED');
      doc.fillColor('#9A3412').fontSize(8.5);
      doc.text('No', 42, yPos + 6, { width: 24 });
      doc.text('No. Kwitansi', 68, yPos + 6, { width: 100 });
      doc.text('Tanggal', 170, yPos + 6, { width: 70 });
      doc.text('Donatur', 242, yPos + 6, { width: 155 });
      doc.text('Akad', 400, yPos + 6, { width: 120 });
      doc.text('Counter / Metode', 523, yPos + 6, { width: 115 });
      doc.text('Status', 640, yPos + 6, { width: 65 });
      doc.text('Nominal (Rp)', 706, yPos + 6, { width: 94, align: 'right' });
      return yPos + 24;
    };

    let y = drawTableHeader(128);
    let shownSum = 0;

    donations.forEach((d, idx) => {
      if (y > 530) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
        y = drawTableHeader(36);
      }
      shownSum += Number(d.totalAmount);
      const tgl = new Date(d.donationDate).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
      const donorLabel = d.isAnonymous ? 'Hamba Allah (Anonim)' : d.donor?.name || '-';
      const akadLabel = d.items.map((i) => i.fundType.name).join(', ');
      const locLabel = d.counter?.name || d.paymentChannel?.name || '-';

      doc.fillColor('#0F172A').fontSize(8);
      doc.text(String(idx + 1), 42, y, { width: 24 });
      doc.text(d.receiptNumber, 68, y, { width: 100 });
      doc.text(tgl, 170, y, { width: 70 });
      doc.text(donorLabel.slice(0, 30), 242, y, { width: 155 });
      doc.text(akadLabel.slice(0, 24), 400, y, { width: 120 });
      doc.text(locLabel.slice(0, 22), 523, y, { width: 115 });
      doc.text(d.status, 640, y, { width: 65 });
      doc.text(formatRupiah(Number(d.totalAmount)), 706, y, { width: 94, align: 'right' });
      y += 16;
    });

    doc.moveTo(36, y + 4).lineTo(806, y + 4).strokeColor('#CBD5E1').lineWidth(0.8).stroke();
    doc.fontSize(9.5).fillColor('#0F172A').text('SUBTOTAL HALAMAN LAPORAN', 420, y + 10, { width: 270, align: 'right' });
    doc.fontSize(9.5).fillColor('#EA580C').text(formatRupiah(shownSum), 700, y + 10, { width: 100, align: 'right' });

    doc.end();
  } catch (err) {
    next(err);
  }
});

// CETAK KUITANSI MODE THERMAL PRINTER (58mm / 80mm)
router.get('/:id/receipt-thermal.pdf', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const widthMm = String(req.query.width) === '58' ? 58 : 80;
    const result = await generateDonationReceiptThermalPdf(id, widthMm);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${result.filename}"`);
    res.send(result.buffer);
  } catch (err: any) {
    if (err?.message?.includes('VOID')) {
      res.status(400).json({ message: err.message });
      return;
    }
    next(err);
  }
});

// GENERATE E-KWITANSI / BSZ PDF (1/2 A4 = A5 LANDSCAPE — TEMA ORANYE LAZISMU & TTD HYBRID)
router.get('/:id/receipt.pdf', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await generateDonationReceiptPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${result.filename}"`);
    res.send(result.buffer);
  } catch (err: any) {
    if (err?.message?.includes('VOID')) {
      res.status(400).json({ message: err.message });
      return;
    }
    next(err);
  }
});


// ---------- REKLASIFIKASI JENIS DANA DONASI ----------
router.post('/:id/reclassify', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        newFundTypeId: z.coerce.number().int().positive(),
        reason: z.string().min(3).max(300),
      })
      .parse(req.body);

    const donation = await prisma.donation.findUniqueOrThrow({
      where: { id },
      include: { items: { include: { fundType: true } } },
    });
    if (donation.status === 'VOID') {
      res.status(400).json({ message: 'Donasi VOID tidak dapat direklasifikasi' });
      return;
    }

    const newFundType = await prisma.fundType.findUniqueOrThrow({ where: { id: body.newFundTypeId } });
    if (!newFundType.coaAccountId) {
      res.status(400).json({ message: 'Akun COA untuk jenis dana baru belum diatur' });
      return;
    }

    // group old fund types
    const oldGroups = new Map<number, { fundType: any; amount: number }>();
    for (const it of donation.items) {
      const cur = oldGroups.get(it.fundTypeId) || { fundType: it.fundType, amount: 0 };
      cur.amount += Number(it.amount);
      oldGroups.set(it.fundTypeId, cur);
    }

    const linesToCreate: any[] = [];
    let total = 0;
    for (const [oldId, g] of oldGroups) {
      if (oldId === body.newFundTypeId) continue;
      if (!g.fundType.coaAccountId) {
        res.status(400).json({ message: `Akun COA untuk jenis dana lama (${g.fundType.name}) belum diatur` });
        return;
      }
      linesToCreate.push({ coaAccountId: g.fundType.coaAccountId, debit: g.amount, credit: 0, description: `Reklasifikasi dari ${g.fundType.name}` });
      total += g.amount;
    }
    if (linesToCreate.length > 0) {
      linesToCreate.push({ coaAccountId: newFundType.coaAccountId, debit: 0, credit: total, description: `Reklasifikasi ke ${newFundType.name}` });
    }

    if (linesToCreate.length > 0) {
      const entryNumber = `RKL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;
      await prisma.journalEntry.create({
        data: {
          entryNumber,
          entryDate: new Date(),
          description: `Reklasifikasi jenis dana donasi ${donation.receiptNumber}: ${body.reason}`,
          status: JournalStatus.POSTED,
          sourceType: 'RECLASSIFY',
          sourceId: donation.id,
          donationId: donation.id,
          createdById: req.user!.id,
          postedById: req.user!.id,
          postedAt: new Date(),
          lines: { create: linesToCreate },
        },
      });
    }

    await prisma.donationItem.updateMany({
      where: { donationId: id },
      data: { fundTypeId: body.newFundTypeId },
    });

    await recordAudit({
      req,
      action: 'RECLASSIFY_DONATION',
      entityType: 'Donation',
      entityId: id,
      summary: `Reklasifikasi donasi ${donation.receiptNumber} ke ${newFundType.name}`,
      oldValues: { fundTypeIds: [...oldGroups.keys()] },
      newValues: { fundTypeId: body.newFundTypeId, reason: body.reason },
    });

    res.json({ message: 'Reklasifikasi berhasil' });
  } catch (err) {
    next(err);
  }
});



// ---------- PENGAJUAN REKLASIFIKASI JENIS DANA (CRM) ----------
router.post('/:id/reclassify-requests', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        newFundTypeId: z.coerce.number().int().positive(),
        reason: z.string().min(3).max(300),
      })
      .parse(req.body);

    const donation = await prisma.donation.findUniqueOrThrow({ where: { id } });
    if (donation.status === 'VOID') {
      res.status(400).json({ message: 'Donasi VOID tidak dapat direklasifikasi' });
      return;
    }
    if (donation.status === DonationStatus.REQUEST_RECLASSIFY) {
      res.status(400).json({ message: 'Donasi sedang menunggu approval reklasifikasi' });
      return;
    }
    const pending = await prisma.donationReclassifyRequest.findFirst({
      where: { donationId: id, status: 'PENDING' },
    });
    if (pending) {
      res.status(400).json({ message: 'Donasi sedang menunggu approval reklasifikasi' });
      return;
    }
    await prisma.fundType.findUniqueOrThrow({ where: { id: body.newFundTypeId } });

    const created = await prisma.$transaction(async (tx) => {
      const reqCreated = await tx.donationReclassifyRequest.create({
        data: {
          donationId: id,
          newFundTypeId: body.newFundTypeId,
          reason: body.reason,
          requestedById: req.user!.id,
          previousStatus: donation.status,
        },
      });
      await tx.donation.update({
        where: { id },
        data: { status: DonationStatus.REQUEST_RECLASSIFY },
      });
      return reqCreated;
    });
    await recordAudit({
      req,
      action: 'REQUEST_RECLASSIFY_DONATION',
      entityType: 'Donation',
      entityId: id,
      summary: `Pengajuan reklasifikasi donasi ${donation.receiptNumber}`,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ---------- DAFTAR PENGAJUAN REKLASIFIKASI (KEUANGAN) ----------
router.get('/reclassify-requests', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const status = req.query.status !== undefined ? String(req.query.status) : 'PENDING';
    const dateFromStr = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateToStr = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const donorSearch = req.query.donor ? String(req.query.donor).trim() : '';
    const dateFrom = dateFromStr ? new Date(`${dateFromStr}T00:00:00.000Z`) : undefined;
    const dateTo = dateToStr ? new Date(`${dateToStr}T23:59:59.999Z`) : undefined;

    const where: any = {};
    if (status !== '') where.status = status;
    if (dateFrom || dateTo) {
      where.createdAt = {
        ...(dateFrom ? { gte: dateFrom } : {}),
        ...(dateTo ? { lte: dateTo } : {}),
      };
    }
    const items = await prisma.donationReclassifyRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    const donationIds = [...new Set(items.map((r) => r.donationId))];
    const fundTypeIds = [...new Set(items.map((r) => r.newFundTypeId))];
    const [donations, fundTypes] = await Promise.all([
      prisma.donation.findMany({
        where: { id: { in: donationIds } },
        select: { id: true, receiptNumber: true, totalAmount: true, donationDate: true, donor: { select: { name: true } }, isAnonymous: true },
      }),
      prisma.fundType.findMany({ where: { id: { in: fundTypeIds } }, select: { id: true, name: true, code: true } }),
    ]);
    const donationMap = new Map(donations.map((d) => [d.id, d]));
    const fundTypeMap = new Map(fundTypes.map((f) => [f.id, f]));

    let filteredItems = items;
    if (donorSearch) {
      const q = donorSearch.toLowerCase();
      filteredItems = items.filter((r) => {
        const d = donationMap.get(r.donationId);
        if (!d) return false;
        if (d.isAnonymous) return 'hamba allah'.includes(q) || q.includes('hamba') || q.includes('anonim');
        return (d.donor?.name || '').toLowerCase().includes(q);
      });
    }

    res.json(
      filteredItems.map((r) => ({
        ...r,
        donation: donationMap.get(r.donationId) || null,
        newFundType: fundTypeMap.get(r.newFundTypeId) || null,
      }))
    );
  } catch (err) {
    next(err);
  }
});

// ---------- PERSETUJUAN REKLASIFIKASI (KEUANGAN) ----------
router.post('/reclassify-requests/:id/approve', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const request = await prisma.donationReclassifyRequest.findUniqueOrThrow({ where: { id } });
    if (request.status !== 'PENDING') {
      res.status(400).json({ message: 'Pengajuan sudah diproses' });
      return;
    }

    const donation = await prisma.donation.findUniqueOrThrow({
      where: { id: request.donationId },
      include: { items: { include: { fundType: true } } },
    });
    if (donation.status === 'VOID') {
      res.status(400).json({ message: 'Donasi VOID tidak dapat direklasifikasi' });
      return;
    }

    const newFundType = await prisma.fundType.findUniqueOrThrow({ where: { id: request.newFundTypeId } });
    if (!newFundType.coaAccountId) {
      res.status(400).json({ message: 'Akun COA untuk jenis dana baru belum diatur' });
      return;
    }

    const oldGroups = new Map<number, { fundType: any; amount: number }>();
    for (const it of donation.items) {
      const cur = oldGroups.get(it.fundTypeId) || { fundType: it.fundType, amount: 0 };
      cur.amount += Number(it.amount);
      oldGroups.set(it.fundTypeId, cur);
    }

    const linesToCreate: any[] = [];
    let total = 0;
    for (const [oldId, g] of oldGroups) {
      if (oldId === request.newFundTypeId) continue;
      if (!g.fundType.coaAccountId) {
        res.status(400).json({ message: `Akun COA untuk jenis dana lama (${g.fundType.name}) belum diatur` });
        return;
      }
      linesToCreate.push({ coaAccountId: g.fundType.coaAccountId, debit: g.amount, credit: 0, description: `Reklasifikasi dari ${g.fundType.name}` });
      total += g.amount;
    }
    if (linesToCreate.length > 0) {
      linesToCreate.push({ coaAccountId: newFundType.coaAccountId, debit: 0, credit: total, description: `Reklasifikasi ke ${newFundType.name}` });
      const entryNumber = `RKL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;
      await prisma.journalEntry.create({
        data: {
          entryNumber,
          entryDate: new Date(),
          description: `Reklasifikasi jenis dana donasi ${donation.receiptNumber}: ${request.reason}`,
          status: JournalStatus.POSTED,
          sourceType: 'RECLASSIFY',
          sourceId: donation.id,
          donationId: donation.id,
          createdById: req.user!.id,
          postedById: req.user!.id,
          postedAt: new Date(),
          lines: { create: linesToCreate },
        },
      });
    }

    await prisma.donationItem.updateMany({
      where: { donationId: donation.id },
      data: { fundTypeId: request.newFundTypeId },
    });

    await prisma.donation.update({
      where: { id: donation.id },
      data: { status: (request.previousStatus as DonationStatus) || DonationStatus.NEW },
    });

    await prisma.donationReclassifyRequest.update({
      where: { id },
      data: { status: 'APPROVED', approvedById: req.user!.id, approvedAt: new Date() },
    });

    await recordAudit({
      req,
      action: 'APPROVE_RECLASSIFY_DONATION',
      entityType: 'Donation',
      entityId: donation.id,
      summary: `Persetujuan reklasifikasi donasi ${donation.receiptNumber} ke ${newFundType.name}`,
    });

    res.json({ message: 'Reklasifikasi disetujui' });
  } catch (err) {
    next(err);
  }
});

router.post('/reclassify-requests/:id/reject', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z.object({ notes: z.string().min(3).max(300) }).parse(req.body);
    const request = await prisma.donationReclassifyRequest.findUniqueOrThrow({ where: { id } });
    if (request.status !== 'PENDING') {
      res.status(400).json({ message: 'Pengajuan sudah diproses' });
      return;
    }
    await prisma.donation.update({
      where: { id: request.donationId },
      data: { status: (request.previousStatus as DonationStatus) || DonationStatus.NEW },
    });
    await prisma.donationReclassifyRequest.update({
      where: { id },
      data: { status: 'REJECTED', approvedById: req.user!.id, approvedAt: new Date(), rejectionReason: body.notes },
    });
    await recordAudit({
      req,
      action: 'REJECT_RECLASSIFY_DONATION',
      entityType: 'DonationReclassifyRequest',
      entityId: id,
      summary: `Penolakan reklasifikasi pengajuan #${id}`,
    });
    res.json({ message: 'Pengajuan ditolak' });
  } catch (err) {
    next(err);
  }
});

export default router;
