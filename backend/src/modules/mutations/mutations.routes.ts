import { Router } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { DonationStatus, MutationClassification, ReconciliationStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requireAnyPermission, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { formatRupiah, generateReceiptNumber, parsePagination, parseSimpleCsv } from '../../utils/helpers';
import { ensureDonationJournal } from '../../utils/donationJournal';
import { sendExcelWorkbook } from '../../utils/excelExport';

const router = Router();
router.use(authenticate);

const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    const ok =
      name.endsWith('.xlsx') ||
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimetype === 'application/octet-stream';
    if (!ok) {
      cb(new Error('Format file harus Excel (.xlsx). Gunakan tombol Unduh Template Excel untuk format yang sesuai.'));
      return;
    }
    cb(null, true);
  },
});

function parseExcelDate(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Date(Date.UTC(val.getFullYear(), val.getMonth(), val.getDate()));
  }
  if (typeof val === 'object' && val !== null && 'result' in (val as any)) {
    return parseExcelDate((val as any).result);
  }
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    // Excel serial date (days since 1899-12-30)
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const s = String(val).trim();
  if (!s) return null;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    const yyyy = Number(dmy[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return new Date(Date.UTC(yyyy, mm - 1, dd));
    }
  }
  // YYYY-MM-DD
  const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymd) {
    return new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])));
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseExcelAmount(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'object' && val !== null && 'result' in (val as any)) {
    return parseExcelAmount((val as any).result);
  }
  let s = String(val).trim().replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');
  if (!s) return 0;
  // Format Indonesia: 1.250.000,50 -> 1250000.50
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    // Jika 2 digit setelah koma -> desimal, selain itu pemisah ribuan
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      s = `${parts[0]}.${parts[1]}`;
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes('.')) {
    const parts = s.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      s = s.replace(/\./g, '');
    }
  }
  const n = Number(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && val !== null) {
    if ('richText' in (val as any) && Array.isArray((val as any).richText)) {
      return (val as any).richText.map((r: any) => r.text || '').join('').trim();
    }
    if ('text' in (val as any)) return String((val as any).text || '').trim();
    if ('result' in (val as any)) return String((val as any).result ?? '').trim();
  }
  return String(val).trim();
}

interface TaggedDonorRow {
  id: number;
  donorCode: string;
  name: string;
  phone: string | null;
  bankTagging: string | null;
}

export interface TagSuggestion {
  donorId: number;
  donorCode: string;
  donorName: string;
  phone: string | null;
  matchedTag: string;
}

function parseDonorTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);
}

function findTagMatches(
  description: string,
  referenceNo: string | null | undefined,
  taggedDonors: TaggedDonorRow[]
): TagSuggestion[] {
  const haystack = `${description || ''} ${referenceNo || ''}`.toLowerCase();
  if (!haystack.trim() || taggedDonors.length === 0) return [];

  const matches: TagSuggestion[] = [];
  for (const d of taggedDonors) {
    const tags = parseDonorTags(d.bankTagging);
    let bestTag = '';
    for (const tag of tags) {
      if (haystack.includes(tag.toLowerCase()) && tag.length > bestTag.length) {
        bestTag = tag;
      }
    }
    if (bestTag) {
      matches.push({
        donorId: d.id,
        donorCode: d.donorCode,
        donorName: d.name,
        phone: d.phone,
        matchedTag: bestTag,
      });
    }
  }

  matches.sort((a, b) => b.matchedTag.length - a.matchedTag.length);
  return matches.slice(0, 5);
}

async function loadTaggedDonors(branchId?: number): Promise<TaggedDonorRow[]> {
  const rows = await prisma.donor.findMany({
    where: {
      isActive: true,
      bankTagging: { not: null },
      ...(branchId ? { branchId } : {}),
    },
    select: {
      id: true,
      donorCode: true,
      name: true,
      phone: true,
      bankTagging: true,
    },
  });
  return rows.filter((r) => Boolean(r.bankTagging && r.bankTagging.trim().length >= 3));
}

async function recalcMutationStatus(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], mutationId: number) {
  const mut = await tx.bankMutation.findUniqueOrThrow({ where: { id: mutationId } });
  const agg = await tx.donationMutationAllocation.aggregate({
    where: { bankMutationId: mutationId },
    _sum: { allocatedAmount: true },
  });
  const allocated = Number(agg._sum.allocatedAmount || 0);
  const total = Number(mut.amount);
  let status: ReconciliationStatus = ReconciliationStatus.UNMATCHED;
  if (mut.classification === MutationClassification.INTERNAL_TRANSFER || mut.classification === MutationClassification.OTHER_INCOME) {
    status = ReconciliationStatus.IGNORED;
  } else if (allocated >= total - 0.01) {
    status = ReconciliationStatus.MATCHED;
  } else if (allocated > 0) {
    status = ReconciliationStatus.PARTIAL;
  }

  return tx.bankMutation.update({
    where: { id: mutationId },
    data: {
      allocatedAmount: allocated,
      reconciliationStatus: status,
      ...(allocated > 0 && mut.classification === MutationClassification.UNCLASSIFIED
        ? { classification: MutationClassification.DONATION }
        : {}),
    },
  });
}

router.get('/', requirePermission('mutations.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const bankAccountId = req.query.bankAccountId ? Number(req.query.bankAccountId) : undefined;
    const status = req.query.status ? (String(req.query.status) as ReconciliationStatus) : undefined;
    const classification = req.query.classification ? (String(req.query.classification) as MutationClassification) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateTo = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const minAmount =
      req.query.minAmount !== undefined && String(req.query.minAmount).trim() !== ''
        ? Number(req.query.minAmount)
        : undefined;
    const maxAmount =
      req.query.maxAmount !== undefined && String(req.query.maxAmount).trim() !== ''
        ? Number(req.query.maxAmount)
        : undefined;
    const onlySuggested = req.query.onlySuggested === 'true';

    const where = {
      ...(branchId ? { bankAccount: { branchId } } : {}),
      ...(bankAccountId ? { bankAccountId } : {}),
      ...(status
        ? { reconciliationStatus: status }
        : onlySuggested
        ? { reconciliationStatus: { in: [ReconciliationStatus.UNMATCHED, ReconciliationStatus.PARTIAL] } }
        : {}),
      ...(classification ? { classification } : {}),
      ...(dateFrom || dateTo
        ? {
            mutationDate: {
              ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000Z`) } : {}),
              ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...((minAmount !== undefined && Number.isFinite(minAmount)) || (maxAmount !== undefined && Number.isFinite(maxAmount))
        ? {
            amount: {
              ...(minAmount !== undefined && Number.isFinite(minAmount) ? { gte: minAmount } : {}),
              ...(maxAmount !== undefined && Number.isFinite(maxAmount) ? { lte: maxAmount } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [{ description: { contains: search } }, { referenceNo: { contains: search } }],
          }
        : {}),
    };

    const [rawItems, total, aggAll, aggUnmatched, taggedDonors] = await Promise.all([
      prisma.bankMutation.findMany({
        where,
        include: {
          bankAccount: {
            include: { branch: { select: { id: true, name: true } }, defaultFundType: true },
          },
          allocations: {
            include: {
              donation: {
                select: {
                  id: true,
                  receiptNumber: true,
                  isAnonymous: true,
                  totalAmount: true,
                  status: true,
                  settledAt: true,
                  donor: { select: { id: true, donorCode: true, name: true } },
                },
              },
            },
          },
          cashDeposit: { select: { id: true, depositNumber: true, totalAmount: true, status: true } },
        },
        orderBy: [{ mutationDate: 'desc' }, { id: 'desc' }],
        skip: onlySuggested ? 0 : skip,
        take: onlySuggested ? 250 : limit,
      }),
      prisma.bankMutation.count({ where }),
      prisma.bankMutation.aggregate({ where, _sum: { amount: true, allocatedAmount: true } }),
      prisma.bankMutation.aggregate({
        where: {
          ...(branchId ? { bankAccount: { branchId } } : {}),
          reconciliationStatus: { in: [ReconciliationStatus.UNMATCHED, ReconciliationStatus.PARTIAL] },
          classification: { in: [MutationClassification.UNCLASSIFIED, MutationClassification.DONATION] },
        },
        _sum: { amount: true, allocatedAmount: true },
        _count: { id: true },
      }),
      loadTaggedDonors(branchId),
    ]);

    const enriched = rawItems.map((m) => {
      const canSuggest =
        m.reconciliationStatus === ReconciliationStatus.UNMATCHED ||
        m.reconciliationStatus === ReconciliationStatus.PARTIAL;
      return {
        ...m,
        tagSuggestions: canSuggest ? findTagMatches(m.description, m.referenceNo, taggedDonors) : [],
      };
    });

    const tagSuggestedCount = enriched.filter((m) => m.tagSuggestions.length > 0).length;
    const items = onlySuggested ? enriched.filter((m) => m.tagSuggestions.length > 0) : enriched;
    const effectiveTotal = onlySuggested ? items.length : total;

    const unmatchedAmount =
      Number(aggUnmatched._sum.amount || 0) - Number(aggUnmatched._sum.allocatedAmount || 0);

    res.json({
      items,
      total: effectiveTotal,
      page,
      limit,
      totalPages: Math.ceil(effectiveTotal / limit),
      summary: {
        filteredTotalAmount: Number(aggAll._sum.amount || 0),
        filteredAllocatedAmount: Number(aggAll._sum.allocatedAmount || 0),
        unmatchedCount: aggUnmatched._count.id,
        unmatchedAmount,
        tagSuggestedCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// EXPORT EXCEL DATA SETORAN / MUTASI BANK (KHUSUS USER DENGAN ROLE EXPORT / IZIN export.excel)
router.get('/export.xlsx', requirePermission('export.excel'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const bankAccountId = req.query.bankAccountId ? Number(req.query.bankAccountId) : undefined;
    const status = req.query.status ? (String(req.query.status) as ReconciliationStatus) : undefined;
    const classification = req.query.classification ? (String(req.query.classification) as MutationClassification) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateTo = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const minAmount =
      req.query.minAmount !== undefined && String(req.query.minAmount).trim() !== ''
        ? Number(req.query.minAmount)
        : undefined;
    const maxAmount =
      req.query.maxAmount !== undefined && String(req.query.maxAmount).trim() !== ''
        ? Number(req.query.maxAmount)
        : undefined;

    const where = {
      ...(branchId ? { bankAccount: { branchId } } : {}),
      ...(bankAccountId ? { bankAccountId } : {}),
      ...(status ? { reconciliationStatus: status } : {}),
      ...(classification ? { classification } : {}),
      ...(dateFrom || dateTo
        ? {
            mutationDate: {
              ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000Z`) } : {}),
              ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...((minAmount !== undefined && Number.isFinite(minAmount)) || (maxAmount !== undefined && Number.isFinite(maxAmount))
        ? {
            amount: {
              ...(minAmount !== undefined && Number.isFinite(minAmount) ? { gte: minAmount } : {}),
              ...(maxAmount !== undefined && Number.isFinite(maxAmount) ? { lte: maxAmount } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [{ description: { contains: search } }, { referenceNo: { contains: search } }],
          }
        : {}),
    };

    const items = await prisma.bankMutation.findMany({
      where,
      include: {
        bankAccount: { include: { branch: { select: { name: true } } } },
        allocations: {
          include: {
            donation: {
              select: {
                receiptNumber: true,
                isAnonymous: true,
                status: true,
                donor: { select: { donorCode: true, name: true } },
              },
            },
          },
        },
        cashDeposit: { select: { depositNumber: true } },
      },
      orderBy: [{ mutationDate: 'desc' }, { id: 'desc' }],
      take: 10000,
    });

    let sumAmount = 0;
    let sumAllocated = 0;
    let sumRemaining = 0;

    const rows = items.map((m, idx) => {
      const amt = Number(m.amount || 0);
      const alloc = Number(m.allocatedAmount || 0);
      const rem = amt - alloc;
      sumAmount += amt;
      sumAllocated += alloc;
      sumRemaining += rem;

      const allocDesc = m.allocations
        .map((a) => `${a.donation.receiptNumber} (${a.donation.isAnonymous ? 'Hamba Allah' : a.donation.donor?.name || '-'})`)
        .join('; ');
      const donStatus = m.allocations.map((a) => a.donation.status).join(', ');

      return {
        no: idx + 1,
        mutationDate: new Date(m.mutationDate).toISOString().slice(0, 10),
        bankName: m.bankAccount.bankName,
        accountNumber: m.bankAccount.accountNumber,
        branchName: m.bankAccount.branch?.name || '-',
        description: m.description,
        referenceNo: m.referenceNo || '-',
        classification: m.classification,
        amount: amt,
        allocatedAmount: alloc,
        remainingAmount: rem,
        reconciliationStatus: m.reconciliationStatus,
        allocations: allocDesc || (m.cashDeposit ? `Batch Tunai ${m.cashDeposit.depositNumber}` : '-'),
        donationStatus: donStatus || '-',
      };
    });

    await recordAudit({
      req,
      action: 'EXPORT_EXCEL_MUTATIONS',
      entityType: 'BankMutation',
      entityId: `COUNT-${rows.length}`,
      summary: `Export Excel Data Setoran/Mutasi Bank (${rows.length} baris, total ${formatRupiah(sumAmount)})`,
    });

    await sendExcelWorkbook(res, {
      filename: `Setoran-Bank-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Setoran Bank',
      title: 'LAPORAN DATA SETORAN / MUTASI BANK & REKONSILIASI',
      subtitle: `Diekspor oleh: ${req.user!.fullName} • Tanggal: ${new Date().toLocaleString('id-ID')} • Jumlah Baris: ${rows.length}`,
      columns: [
        { header: 'No', key: 'no', width: 6, align: 'center' },
        { header: 'Tanggal Mutasi', key: 'mutationDate', width: 15, align: 'center' },
        { header: 'Bank', key: 'bankName', width: 14 },
        { header: 'No. Rekening', key: 'accountNumber', width: 20 },
        { header: 'Cabang', key: 'branchName', width: 20 },
        { header: 'Keterangan / Berita Transfer', key: 'description', width: 40 },
        { header: 'No. Referensi', key: 'referenceNo', width: 18 },
        { header: 'Klasifikasi', key: 'classification', width: 16, align: 'center' },
        { header: 'Nominal Mutasi (Rp)', key: 'amount', width: 20, numFmt: '#,##0.00', align: 'right' },
        { header: 'Teralokasi (Rp)', key: 'allocatedAmount', width: 20, numFmt: '#,##0.00', align: 'right' },
        { header: 'Sisa Unmatched (Rp)', key: 'remainingAmount', width: 20, numFmt: '#,##0.00', align: 'right' },
        { header: 'Status Rekonsiliasi', key: 'reconciliationStatus', width: 16, align: 'center' },
        { header: 'Alokasi Donasi / Donatur', key: 'allocations', width: 34 },
        { header: 'Status Donasi', key: 'donationStatus', width: 16, align: 'center' },
      ],
      rows,
      totalsRow: {
        description: 'TOTAL',
        amount: sumAmount,
        allocatedAmount: sumAllocated,
        remainingAmount: sumRemaining,
      },
    });
  } catch (err) {
    next(err);
  }
});

// UNDUH TEMPLATE IMPORT EXCEL (.XLSX) MUTASI BANK
router.get('/import-template.xlsx', requireAnyPermission(['mutations.import', 'import.excel']), async (_req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'LAZISMU SAD';

    const ws = wb.addWorksheet('Template Mutasi Bank');
    ws.columns = [
      { header: 'Tanggal', key: 'tanggal', width: 16 },
      { header: 'Nominal', key: 'nominal', width: 20 },
      { header: 'Keterangan', key: 'keterangan', width: 48 },
      { header: 'No. Referensi', key: 'referensi', width: 22 },
    ];

    const hdr = ws.getRow(1);
    hdr.height = 24;
    hdr.eachCell((cell) => {
      cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEA580C' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF9A3412' } },
        bottom: { style: 'thin', color: { argb: 'FF9A3412' } },
      };
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const samples = [
      { tanggal: todayStr, nominal: 500123, keterangan: 'TRSF E-BANKING CR BPK AHMAD FAUZI INFAQ', referensi: 'REF-0001' },
      { tanggal: todayStr, nominal: 1250000, keterangan: 'BI-FAST CR DELTASINDO ZAKAT PERUSAHAAN', referensi: 'REF-0002' },
    ];

    samples.forEach((s) => {
      const r = ws.addRow(s);
      r.height = 19;
      r.getCell(1).alignment = { horizontal: 'center' };
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(2).alignment = { horizontal: 'right' };
    });

    ws.views = [{ state: 'frozen', ySplit: 1 }];

    // Sheet 2: Panduan Pengisian
    const guide = wb.addWorksheet('Panduan Pengisian');
    guide.getColumn(1).width = 24;
    guide.getColumn(2).width = 72;
    const gTitle = guide.addRow(['PANDUAN IMPOR EXCEL MUTASI BANK', '']);
    gTitle.getCell(1).font = { bold: true, size: 12, color: { argb: 'FFEA580C' } };
    guide.addRow(['', '']);
    const rules: Array<[string, string]> = [
      ['1. Kolom Tanggal', 'Wajib diisi. Mendukung format tanggal Excel, YYYY-MM-DD (misal 2026-12-19), maupun DD/MM/YYYY (misal 19/12/2026).'],
      ['2. Kolom Nominal', 'Wajib diisi angka positif (hanya transaksi KREDIT / dana masuk). Baris kosong atau bernilai <= 0 otomatis dilewati.'],
      ['3. Kolom Keterangan', 'Isi berita transfer / uraian rekening koran. Teks ini otomatis dipindai oleh fitur Suggest Matching (Tagging Donatur).'],
      ['4. Kolom No. Referensi', 'Opsional, sangat disarankan diisi jika tersedia di rekening koran agar sistem otomatis menolak duplikasi impor.'],
      ['5. Hapus Baris Contoh', 'Ganti atau hapus 2 baris contoh pada sheet "Template Mutasi Bank" sebelum mengunggah file.'],
    ];
    rules.forEach(([k, v]) => {
      const r = guide.addRow([k, v]);
      r.getCell(1).font = { bold: true, size: 10 };
      r.getCell(2).font = { size: 10 };
      r.getCell(2).alignment = { wrapText: true };
      r.height = 24;
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Template-Import-Mutasi-Bank.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

// IMPOR FILE EXCEL (.XLSX) MUTASI BANK
router.post(
  '/import-excel',
  requireAnyPermission(['mutations.import', 'import.excel']),
  excelUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ message: 'File Excel (.xlsx) belum dipilih' });
        return;
      }

      const bankAccountId = Number(req.body.bankAccountId);
      if (!bankAccountId || !Number.isFinite(bankAccountId)) {
        res.status(400).json({ message: 'Rekening Bank wajib dipilih' });
        return;
      }
      const skipDuplicateRef = String(req.body.skipDuplicateRef ?? 'true') !== 'false';

      const bankAcc = await prisma.bankAccount.findUnique({ where: { id: bankAccountId } });
      if (!bankAcc) {
        res.status(400).json({ message: 'Rekening Bank tidak ditemukan' });
        return;
      }

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(req.file.buffer as any);
      const ws = wb.worksheets[0];
      if (!ws || ws.rowCount < 2) {
        res.status(400).json({ message: 'File Excel kosong atau tidak memiliki data transaksi' });
        return;
      }

      // Deteksi baris header (cari di 5 baris pertama)
      let headerRowIdx = 1;
      let colDate = -1;
      let colAmount = -1;
      let colDesc = -1;
      let colRef = -1;

      for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
        const row = ws.getRow(r);
        let dIdx = -1;
        let aIdx = -1;
        let kIdx = -1;
        let rfIdx = -1;
        row.eachCell((cell, colNumber) => {
          const h = cellToString(cell.value).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (['tanggal', 'tgl', 'date', 'mutationdate', 'tanggalmutasi', 'tgltransaksi'].includes(h)) dIdx = colNumber;
          else if (['nominal', 'amount', 'kredit', 'credit', 'jumlah', 'nominalmutasirp', 'nominalmutasi', 'nilai'].includes(h)) aIdx = colNumber;
          else if (['keterangan', 'description', 'uraian', 'berita', 'beritatransfer', 'keteranganberitatransfer', 'catatan'].includes(h)) kIdx = colNumber;
          else if (['referensi', 'noreferensi', 'reference', 'referenceno', 'noref', 'ref', 'kodebank'].includes(h)) rfIdx = colNumber;
        });
        if (aIdx !== -1 && (dIdx !== -1 || kIdx !== -1)) {
          headerRowIdx = r;
          colDate = dIdx;
          colAmount = aIdx;
          colDesc = kIdx;
          colRef = rfIdx;
          break;
        }
      }

      if (colAmount === -1) {
        res.status(400).json({
          message:
            'Header kolom Excel tidak dikenali. Pastikan tersedia kolom "Tanggal", "Nominal", "Keterangan", dan "No. Referensi" (atau gunakan Template Excel resmi).',
        });
        return;
      }

      const batchCode = `XLS-${Date.now()}`;
      const parsedRows: Array<{
        mutationDate: Date;
        amount: number;
        description: string;
        referenceNo: string | null;
      }> = [];
      let skippedInvalid = 0;

      for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const rawAmt = colAmount > 0 ? row.getCell(colAmount).value : null;
        const rawDate = colDate > 0 ? row.getCell(colDate).value : null;
        const rawDesc = colDesc > 0 ? row.getCell(colDesc).value : null;
        const rawRef = colRef > 0 ? row.getCell(colRef).value : null;

        const descStr = cellToString(rawDesc);
        const refStr = cellToString(rawRef);
        // Lewati baris yang benar-benar kosong
        if (rawAmt === null && rawDate === null && !descStr && !refStr) continue;

        const amount = parseExcelAmount(rawAmt);
        const dt = parseExcelDate(rawDate);
        if (!amount || amount <= 0 || !dt) {
          skippedInvalid++;
          continue;
        }

        parsedRows.push({
          mutationDate: dt,
          amount,
          description: (descStr || 'Mutasi Bank').slice(0, 400),
          referenceNo: refStr ? refStr.slice(0, 100) : null,
        });
      }

      if (parsedRows.length === 0) {
        res.status(400).json({
          message: `Tidak ada baris mutasi kredit valid di file Excel (baris dilewati/tidak valid: ${skippedInvalid}).`,
        });
        return;
      }

      // Filter duplikat berdasarkan bankAccountId + referenceNo (bila opsi aktif)
      let toInsert = parsedRows;
      let skippedDuplicate = 0;
      if (skipDuplicateRef) {
        const refs = Array.from(
          new Set(parsedRows.map((x) => x.referenceNo).filter((x): x is string => Boolean(x)))
        );
        const existingRefs = new Set<string>();
        if (refs.length > 0) {
          const found = await prisma.bankMutation.findMany({
            where: { bankAccountId, referenceNo: { in: refs } },
            select: { referenceNo: true },
          });
          found.forEach((f) => {
            if (f.referenceNo) existingRefs.add(f.referenceNo);
          });
        }
        const seenInFile = new Set<string>();
        toInsert = [];
        for (const row of parsedRows) {
          if (row.referenceNo && (existingRefs.has(row.referenceNo) || seenInFile.has(row.referenceNo))) {
            skippedDuplicate++;
            continue;
          }
          if (row.referenceNo) seenInFile.add(row.referenceNo);
          toInsert.push(row);
        }
      }

      if (toInsert.length === 0) {
        res.json({
          importedCount: 0,
          skippedDuplicate,
          skippedInvalid,
          totalAmount: 0,
          batchCode,
          message: `Semua baris (${skippedDuplicate}) dilewati karena No. Referensi sudah pernah diimpor di rekening ini.`,
        });
        return;
      }

      const result = await prisma.bankMutation.createMany({
        data: toInsert.map((r) => ({
          bankAccountId,
          mutationDate: r.mutationDate,
          amount: r.amount,
          description: r.description,
          referenceNo: r.referenceNo,
          batchCode,
          classification: MutationClassification.UNCLASSIFIED,
          reconciliationStatus: ReconciliationStatus.UNMATCHED,
          importedById: req.user!.id,
        })),
      });

      const totalAmount = toInsert.reduce((s, r) => s + r.amount, 0);

      await recordAudit({
        req,
        action: 'IMPORT_MUTATIONS_EXCEL',
        entityType: 'BankMutation',
        entityId: batchCode,
        summary: `Impor Excel ${result.count} mutasi bank ${bankAcc.bankName} (${formatRupiah(totalAmount)}, duplikat dilewati: ${skippedDuplicate})`,
      });

      res.status(201).json({
        importedCount: result.count,
        skippedDuplicate,
        skippedInvalid,
        totalAmount,
        batchCode,
        message: `Berhasil mengimpor ${result.count} baris mutasi bank (${formatRupiah(totalAmount)}).`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Input Mutasi Bank Manual
router.post('/', requirePermission('mutations.import'), async (req, res, next) => {
  try {
    const body = z
      .object({
        bankAccountId: z.coerce.number().int().positive(),
        mutationDate: z.string().min(1),
        amount: z.coerce.number().positive(),
        description: z.string().min(1).max(400),
        referenceNo: z.string().max(100).optional().nullable(),
        classification: z.nativeEnum(MutationClassification).default(MutationClassification.UNCLASSIFIED),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const status =
      body.classification === MutationClassification.INTERNAL_TRANSFER ||
      body.classification === MutationClassification.OTHER_INCOME
        ? ReconciliationStatus.IGNORED
        : ReconciliationStatus.UNMATCHED;

    const created = await prisma.bankMutation.create({
      data: {
        ...body,
        mutationDate: new Date(body.mutationDate),
        reconciliationStatus: status,
        importedById: req.user!.id,
      },
      include: { bankAccount: true },
    });

    await recordAudit({
      req,
      action: 'CREATE_MUTATION',
      entityType: 'BankMutation',
      entityId: created.id,
      summary: `Input mutasi bank ${created.bankAccount.bankName} ${formatRupiah(body.amount)}`,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// Impor CSV Mutasi Bank (header: tanggal/date, nominal/amount, keterangan/description, referensi/reference)
router.post('/import-csv', requireAnyPermission(['mutations.import', 'import.excel']), async (req, res, next) => {
  try {
    const body = z
      .object({
        bankAccountId: z.coerce.number().int().positive(),
        csvText: z.string().min(5),
      })
      .parse(req.body);

    const rows = parseSimpleCsv(body.csvText);
    if (rows.length === 0) {
      res.status(400).json({ message: 'CSV kosong atau format header tidak terbaca' });
      return;
    }

    const batchCode = `IMP-${Date.now()}`;
    const toInsert = [];
    for (const r of rows) {
      const rawDate = r.tanggal || r.date || r.mutation_date || r.tgl;
      const rawAmt = (r.nominal || r.amount || r.kredit || r.credit || '').replace(/[^0-9.-]/g, '');
      const desc = r.keterangan || r.description || r.berita || r.uraian || 'Mutasi Bank';
      const ref = r.referensi || r.reference || r.reference_no || r.no_ref || null;
      const amount = Number(rawAmt);
      const dt = rawDate ? new Date(rawDate) : new Date();
      if (!amount || amount <= 0 || Number.isNaN(dt.getTime())) continue;

      toInsert.push({
        bankAccountId: body.bankAccountId,
        mutationDate: dt,
        amount,
        description: desc.slice(0, 400),
        referenceNo: ref ? ref.slice(0, 100) : null,
        batchCode,
        classification: MutationClassification.UNCLASSIFIED,
        reconciliationStatus: ReconciliationStatus.UNMATCHED,
        importedById: req.user!.id,
      });
    }

    if (toInsert.length === 0) {
      res.status(400).json({ message: 'Tidak ada baris kredit valid yang dapat diimpor dari CSV' });
      return;
    }

    const result = await prisma.bankMutation.createMany({ data: toInsert });
    await recordAudit({
      req,
      action: 'IMPORT_MUTATIONS_CSV',
      entityType: 'BankMutation',
      entityId: batchCode,
      summary: `Impor ${result.count} baris mutasi bank (${batchCode})`,
    });

    res.status(201).json({ importedCount: result.count, batchCode });
  } catch (err) {
    next(err);
  }
});

// Saran Auto-Matching (donasi existing nominal cocok ±7 hari + Saran Donatur dari Tagging Mutasi Bank)
router.get('/:id/suggestions', requirePermission('mutations.reconcile'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const mut = await prisma.bankMutation.findUniqueOrThrow({
      where: { id },
      include: { bankAccount: { include: { defaultFundType: true } } },
    });
    const remaining = Number(mut.amount) - Number(mut.allocatedAmount);
    const from = new Date(mut.mutationDate.getTime() - 7 * 86400000);
    const to = new Date(mut.mutationDate.getTime() + 7 * 86400000);

    const [exactMatches, taggedDonors] = await Promise.all([
      prisma.donation.findMany({
        where: {
          status: { in: [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE] },
          totalAmount: remaining,
          donationDate: { gte: from, lte: to },
        },
        include: {
          donor: { select: { id: true, donorCode: true, name: true, bankTagging: true } },
          items: { include: { fundType: true } },
          mutationAllocations: true,
        },
        take: 15,
      }),
      loadTaggedDonors(getBranchFilter(req)),
    ]);

    const donorSuggestions = findTagMatches(mut.description, mut.referenceNo, taggedDonors);
    const matchedDonorMap = new Map<number, string>();
    donorSuggestions.forEach((s) => matchedDonorMap.set(s.donorId, s.matchedTag));

    const suggestions = exactMatches
      .map((d) => ({
        ...d,
        matchedTag: d.donorId ? matchedDonorMap.get(d.donorId) ?? null : null,
      }))
      .sort((a, b) => (b.matchedTag ? 1 : 0) - (a.matchedTag ? 1 : 0));

    res.json({
      remaining,
      defaultFundTypeId: mut.bankAccount.defaultFundTypeId ?? null,
      defaultFundTypeName: mut.bankAccount.defaultFundType?.name ?? null,
      suggestions,
      donorSuggestions,
    });
  } catch (err) {
    next(err);
  }
});

// MATCH MASSAL MUTASI BANK DARI TAB SUGGEST MATCHING (TAGGING) -> STATUS DONASI REQUEST_SETTLE
router.post('/bulk-allocate', requirePermission('mutations.reconcile'), async (req, res, next) => {
  try {
    const body = z
      .object({
        items: z
          .array(
            z.object({
              mutationId: z.coerce.number().int().positive(),
              donorId: z.coerce.number().int().positive(),
              fundTypeId: z.coerce.number().int().positive(),
              campaignId: z.coerce.number().int().positive().optional().nullable(),
              notes: z.string().max(250).optional().nullable(),
            })
          )
          .min(1, 'Pilih minimal 1 mutasi untuk Match Massal')
          .max(200, 'Maksimal 200 mutasi per proses Match Massal'),
      })
      .parse(req.body);

    const bankTransferChannel = await prisma.paymentChannel.findFirst({
      where: { code: 'BANK_TRANSFER' },
    });
    const paymentChannelId = bankTransferChannel?.id ?? 1;

    let matchedCount = 0;
    let skippedCount = 0;
    let totalAmount = 0;
    const results: Array<{
      mutationId: number;
      status: 'MATCHED' | 'SKIPPED' | 'ERROR';
      receiptNumber?: string;
      amount?: number;
      reason?: string;
    }> = [];

    for (const row of body.items) {
      try {
        const outcome = await prisma.$transaction(async (tx) => {
          const mut = await tx.bankMutation.findUnique({
            where: { id: row.mutationId },
            include: { bankAccount: true },
          });
          if (!mut) {
            return { status: 'SKIPPED' as const, reason: 'Mutasi tidak ditemukan' };
          }
          if (
            mut.reconciliationStatus !== ReconciliationStatus.UNMATCHED &&
            mut.reconciliationStatus !== ReconciliationStatus.PARTIAL
          ) {
            return { status: 'SKIPPED' as const, reason: `Status mutasi sudah ${mut.reconciliationStatus}` };
          }
          const remaining = Number(mut.amount) - Number(mut.allocatedAmount);
          if (remaining <= 0.01) {
            return { status: 'SKIPPED' as const, reason: 'Sisa mutasi sudah 0' };
          }

          await tx.donor.findUniqueOrThrow({ where: { id: row.donorId } });
          await tx.fundType.findUniqueOrThrow({ where: { id: row.fundTypeId } });

          const createdDon = await tx.donation.create({
            data: {
              receiptNumber: generateReceiptNumber('LZM'),
              branchId: mut.bankAccount.branchId,
              counterId: req.user!.counterId,
              fundraiserId: req.user!.employeeId,
              donorId: row.donorId,
              isAnonymous: false,
              donationDate: mut.mutationDate,
              totalAmount: remaining,
              paymentChannelId,
              bankAccountId: mut.bankAccountId,
              proofNumber: mut.referenceNo,
              notes: row.notes || mut.description.slice(0, 280),
              status: DonationStatus.REQUEST_SETTLE,
              createdById: req.user!.id,
              items: {
                create: {
                  fundTypeId: row.fundTypeId,
                  campaignId: row.campaignId ?? null,
                  amount: remaining,
                  notes: row.notes || 'Match Massal via Tagging Mutasi Bank',
                },
              },
            },
          });

          await tx.donationMutationAllocation.create({
            data: {
              bankMutationId: mut.id,
              donationId: createdDon.id,
              allocatedAmount: remaining,
              matchedById: req.user!.id,
              notes: row.notes || 'Match Massal via Tagging Donatur',
            },
          });

          await recalcMutationStatus(tx, mut.id);
          return {
            status: 'MATCHED' as const,
            donationId: createdDon.id,
            receiptNumber: createdDon.receiptNumber,
            amount: remaining,
          };
        });

        if (outcome.status === 'MATCHED') {
          matchedCount++;
          totalAmount += outcome.amount || 0;
          if ((outcome as any).donationId) {
            await ensureDonationJournal((outcome as any).donationId, req.user!.id);
          }
          results.push({
            mutationId: row.mutationId,
            status: 'MATCHED',
            receiptNumber: outcome.receiptNumber,
            amount: outcome.amount,
          });
        } else {
          skippedCount++;
          results.push({
            mutationId: row.mutationId,
            status: 'SKIPPED',
            reason: outcome.reason,
          });
        }
      } catch (err: any) {
        skippedCount++;
        results.push({
          mutationId: row.mutationId,
          status: 'ERROR',
          reason: err?.message || 'Gagal memproses mutasi',
        });
      }
    }

    if (matchedCount > 0) {
      await recordAudit({
        req,
        action: 'BULK_ALLOCATE_MUTATIONS',
        entityType: 'BankMutation',
        entityId: `BULK-${matchedCount}`,
        summary: `Match Massal ${matchedCount} mutasi bank via Tagging (Total ${formatRupiah(totalAmount)}, dilewati: ${skippedCount})`,
        newValues: {
          matchedCount,
          skippedCount,
          totalAmount,
          mutationIds: results.filter((r) => r.status === 'MATCHED').map((r) => r.mutationId),
        },
      });
    }

    res.json({
      matchedCount,
      skippedCount,
      totalAmount,
      message: `Match Massal selesai: ${matchedCount} mutasi berhasil dicocokkan (${formatRupiah(totalAmount)}, status donasi REQUEST SETTLE — siap diverifikasi Settle)${skippedCount > 0 ? `, ${skippedCount} dilewati` : ''}.`,
      results,
    });
  } catch (err) {
    next(err);
  }
});

// Alokasikan mutasi ke donasi (bisa ke donasi existing ATAU langsung buat donasi baru!)
router.post('/:id/allocate', requirePermission('mutations.reconcile'), async (req, res, next) => {
  try {
    const mutationId = Number(req.params.id);
    const schema = z.object({
      donationId: z.coerce.number().int().positive().optional(),
      allocatedAmount: z.coerce.number().positive(),
      notes: z.string().max(250).optional().nullable(),
      // Jika donationId tidak diberikan, buat donasi baru langsung dari mutasi ini
      createDonation: z
        .object({
          donorId: z.coerce.number().int().positive(),
          fundTypeId: z.coerce.number().int().positive(),
          campaignId: z.coerce.number().int().positive().optional().nullable(),
          fundraiserId: z.coerce.number().int().positive().optional().nullable(),
          notes: z.string().max(250).optional().nullable(),
        })
        .optional(),
    });
    const body = schema.parse(req.body);

    const mut = await prisma.bankMutation.findUniqueOrThrow({
      where: { id: mutationId },
      include: { bankAccount: true },
    });

    const remaining = Number(mut.amount) - Number(mut.allocatedAmount);
    if (body.allocatedAmount > remaining + 0.01) {
      res.status(400).json({
        message: `Nominal alokasi (${formatRupiah(body.allocatedAmount)}) melebihi sisa mutasi yang belum teralokasi (${formatRupiah(remaining)})`,
      });
      return;
    }

    const bankTransferChannel = await prisma.paymentChannel.findFirst({
      where: { code: 'BANK_TRANSFER' },
    });

    let createdNewDonationId: number | null = null;
    const updatedMut = await prisma.$transaction(async (tx) => {
      let targetDonationId = body.donationId;

      if (!targetDonationId) {
        if (!body.createDonation) {
          throw new Error('Pilih transaksi donasi atau isi data donatur untuk membuat donasi baru');
        }
        const createdDon = await tx.donation.create({
          data: {
            receiptNumber: generateReceiptNumber('LZM'),
            branchId: mut.bankAccount.branchId,
            counterId: req.user!.counterId,
            fundraiserId: body.createDonation.fundraiserId ?? req.user!.employeeId,
            donorId: body.createDonation.donorId,
            isAnonymous: false,
            donationDate: mut.mutationDate,
            totalAmount: body.allocatedAmount,
            paymentChannelId: bankTransferChannel?.id ?? 1,
            bankAccountId: mut.bankAccountId,
            proofNumber: mut.referenceNo,
            notes: body.createDonation.notes || mut.description.slice(0, 280),
            status: DonationStatus.REQUEST_SETTLE,
            createdById: req.user!.id,
            items: {
              create: {
                fundTypeId: body.createDonation.fundTypeId,
                campaignId: body.createDonation.campaignId ?? null,
                amount: body.allocatedAmount,
                notes: body.createDonation.notes ?? null,
              },
            },
          },
        });
        targetDonationId = createdDon.id;
        createdNewDonationId = createdDon.id;
      }

      await tx.donationMutationAllocation.create({
        data: {
          bankMutationId: mutationId,
          donationId: targetDonationId,
          allocatedAmount: body.allocatedAmount,
          matchedById: req.user!.id,
          notes: body.notes ?? null,
        },
      });

      // Jika donasi existing sudah 100% tercocokkan dengan mutasi bank -> naik ke REQUEST_SETTLE (menunggu pengesahan Settle di Rekonsiliasi)
      const targetDon = await tx.donation.findUnique({ where: { id: targetDonationId } });
      if (targetDon && targetDon.status === DonationStatus.NEW) {
        const donAllocAgg = await tx.donationMutationAllocation.aggregate({
          where: { donationId: targetDonationId },
          _sum: { allocatedAmount: true },
        });
        if (Number(donAllocAgg._sum.allocatedAmount || 0) >= Number(targetDon.totalAmount) - 0.01) {
          await tx.donation.update({
            where: { id: targetDonationId },
            data: {
              status: DonationStatus.REQUEST_SETTLE,
            },
          });
        }
      }

      return recalcMutationStatus(tx, mutationId);
    });

    if (createdNewDonationId) {
      await ensureDonationJournal(createdNewDonationId, req.user!.id);
    }

    await recordAudit({
      req,
      action: 'ALLOCATE_MUTATION',
      entityType: 'BankMutation',
      entityId: mutationId,
      summary: `Alokasi mutasi #${mutationId} sebesar ${formatRupiah(body.allocatedAmount)}`,
    });

    res.json(updatedMut);
  } catch (err) {
    next(err);
  }
});

// 1-KLIK TETAPKAN SISA MUTASI SEBAGAI HAMBA ALLAH (ANONIM) SAAT TUTUP BUKU
router.post('/:id/assign-anonymous', requirePermission('mutations.reconcile'), async (req, res, next) => {
  try {
    const mutationId = Number(req.params.id);
    const body = z
      .object({
        fundTypeId: z.coerce.number().int().positive().optional(),
        campaignId: z.coerce.number().int().positive().optional().nullable(),
        notes: z.string().max(250).optional().nullable(),
      })
      .parse(req.body || {});

    const mut = await prisma.bankMutation.findUniqueOrThrow({
      where: { id: mutationId },
      include: { bankAccount: true },
    });

    const remaining = Number(mut.amount) - Number(mut.allocatedAmount);
    if (remaining <= 0) {
      res.status(400).json({ message: 'Mutasi ini sudah teralokasi 100%' });
      return;
    }

    const defaultFund =
      body.fundTypeId ??
      mut.bankAccount.defaultFundTypeId ??
      (await prisma.fundType.findFirstOrThrow({ where: { code: 'INF-UMUM' } })).id;
    const bankChannel = await prisma.paymentChannel.findFirst({ where: { code: 'BANK_TRANSFER' } });

    const result = await prisma.$transaction(async (tx) => {
      const anonDonation = await tx.donation.create({
        data: {
          receiptNumber: generateReceiptNumber('HA'),
          branchId: mut.bankAccount.branchId,
          counterId: null,
          donorId: null,
          isAnonymous: true,
          donationDate: mut.mutationDate,
          totalAmount: remaining,
          paymentChannelId: bankChannel?.id ?? 1,
          bankAccountId: mut.bankAccountId,
          proofNumber: mut.referenceNo,
          notes: body.notes || `Penetapan Hamba Allah dari mutasi bank: ${mut.description.slice(0, 200)}`,
          status: DonationStatus.REQUEST_SETTLE,
          createdById: req.user!.id,
          items: {
            create: {
              fundTypeId: defaultFund,
              campaignId: body.campaignId ?? null,
              amount: remaining,
              notes: 'Hamba Allah (tanpa konfirmasi)',
            },
          },
        },
      });

      await tx.donationMutationAllocation.create({
        data: {
          bankMutationId: mutationId,
          donationId: anonDonation.id,
          allocatedAmount: remaining,
          matchedById: req.user!.id,
          notes: 'Auto-alokasi Hamba Allah',
        },
      });

      const updatedMut = await recalcMutationStatus(tx, mutationId);
      return { mutation: updatedMut, donation: anonDonation };
    });

    await ensureDonationJournal(result.donation.id, req.user!.id);

    await recordAudit({
      req,
      action: 'ASSIGN_ANONYMOUS',
      entityType: 'BankMutation',
      entityId: mutationId,
      summary: `Tetapkan sisa mutasi #${mutationId} (${formatRupiah(remaining)}) sebagai Hamba Allah (${result.donation.receiptNumber})`,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Klasifikasikan mutasi (misal: Non-Donasi / Pindah Buku -> IGNORED)
router.patch('/:id/classify', requirePermission('mutations.reconcile'), async (req, res, next) => {
  try {
    const mutationId = Number(req.params.id);
    const body = z
      .object({
        classification: z.nativeEnum(MutationClassification),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.bankMutation.update({
        where: { id: mutationId },
        data: { classification: body.classification, notes: body.notes ?? undefined },
      });
      return recalcMutationStatus(tx, mutationId);
    });

    await recordAudit({
      req,
      action: 'CLASSIFY_MUTATION',
      entityType: 'BankMutation',
      entityId: mutationId,
      summary: `Ubah klasifikasi mutasi #${mutationId} menjadi ${body.classification}`,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// SAHKAN / SETTLE DONASI PADA MUTASI YANG SUDAH MATCHED (OPSIONAL: TETAPKAN DONATUR TERTENTU)
router.post('/:id/settle', requirePermission('donations.settle'), async (req, res, next) => {
  try {
    const mutationId = Number(req.params.id);
    const body = z
      .object({
        donorAssignments: z
          .array(
            z.object({
              donationId: z.coerce.number().int().positive(),
              donorId: z.coerce.number().int().positive(),
            })
          )
          .optional(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body || {});

    const mut = await prisma.bankMutation.findUniqueOrThrow({
      where: { id: mutationId },
      include: {
        allocations: {
          include: {
            donation: {
              include: { donor: { select: { id: true, donorCode: true, name: true } } },
            },
          },
        },
      },
    });

    if (mut.reconciliationStatus !== ReconciliationStatus.MATCHED) {
      res.status(400).json({ message: 'Hanya mutasi berstatus MATCHED yang dapat disahkan menjadi SETTLE' });
      return;
    }

    const activeAllocs = mut.allocations.filter((al) => al.donation.status !== DonationStatus.VOID);
    if (activeAllocs.length === 0) {
      res.status(400).json({ message: 'Mutasi ini belum memiliki alokasi donasi aktif untuk di-SETTLE' });
      return;
    }

    const assignMap = new Map<number, number>();
    for (const a of body.donorAssignments || []) {
      assignMap.set(a.donationId, a.donorId);
    }

    const now = new Date();
    const settledReceipts: string[] = [];

    const result = await prisma.$transaction(async (tx) => {
      for (const al of activeAllocs) {
        const don = al.donation;
        const assignedDonorId = assignMap.get(don.id);

        if (assignedDonorId) {
          // Validasi donatur tujuan ada
          await tx.donor.findUniqueOrThrow({ where: { id: assignedDonorId } });
        }

        const shouldClaim = Boolean(assignedDonorId && (don.isAnonymous || don.donorId !== assignedDonorId));
        if (don.status !== DonationStatus.SETTLE || shouldClaim) {
          await tx.donation.update({
            where: { id: don.id },
            data: {
              status: DonationStatus.SETTLE,
              settledById: req.user!.id,
              settledAt: don.settledAt ?? now,
              ...(shouldClaim
                ? {
                    donorId: assignedDonorId!,
                    isAnonymous: false,
                    claimedById: req.user!.id,
                    claimedAt: now,
                    claimNotes: body.notes || `Ditetapkan ke donatur saat pengesahan Settle mutasi bank #${mutationId}`,
                  }
                : {}),
              ...(body.notes && !shouldClaim
                ? { notes: don.notes ? `${don.notes} | Settle Keuangan: ${body.notes}` : `Settle Keuangan: ${body.notes}` }
                : {}),
            },
          });
          settledReceipts.push(don.receiptNumber);
        }
      }

      return tx.bankMutation.findUniqueOrThrow({
        where: { id: mutationId },
        include: {
          bankAccount: { include: { branch: { select: { id: true, name: true } } } },
          allocations: {
            include: {
              donation: {
                select: {
                  id: true,
                  receiptNumber: true,
                  isAnonymous: true,
                  totalAmount: true,
                  status: true,
                  settledAt: true,
                  donor: { select: { id: true, donorCode: true, name: true } },
                },
              },
            },
          },
        },
      });
    });

    for (const al of activeAllocs) {
      await ensureDonationJournal(al.donation.id, req.user!.id);
    }

    await recordAudit({
      req,
      action: 'SETTLE_MUTATION_DONATIONS',
      entityType: 'BankMutation',
      entityId: mutationId,
      summary: `Sahkan SETTLE donasi (${settledReceipts.join(', ') || 'sudah settled'}) dari mutasi bank #${mutationId}`,
      newValues: { settledReceipts, donorAssignments: body.donorAssignments || [], notes: body.notes || null },
    });

    res.json({
      message:
        settledReceipts.length > 0
          ? `Berhasil mengesahkan ${settledReceipts.length} donasi (${settledReceipts.join(', ')}) menjadi SETTLE.`
          : 'Seluruh donasi pada mutasi ini sudah berstatus SETTLE.',
      mutation: result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
