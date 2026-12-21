import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { parsePagination } from '../../utils/helpers';
import { sendExcelWorkbook } from '../../utils/excelExport';
import { buildRfm, type RfmQuery, type RfmRow } from './rfm.service';

const router = Router();
router.use(authenticate);

function parseRfmQuery(req: any): RfmQuery {
  const dateFromStr = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
  const dateToStr = req.query.dateTo ? String(req.query.dateTo).trim() : '';
  const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
  const fundTypeId = req.query.fundTypeId ? Number(req.query.fundTypeId) : undefined;

  return {
    ...(dateFromStr ? { dateFrom: new Date(`${dateFromStr}T00:00:00.000Z`) } : {}),
    ...(dateToStr ? { dateTo: new Date(`${dateToStr}T23:59:59.999Z`) } : {}),
    ...(branchId ? { branchId } : {}),
    ...(fundTypeId ? { fundTypeId } : {}),
  };
}

function filterRows(rows: RfmRow[], req: any): RfmRow[] {
  const segment = req.query.segment ? String(req.query.segment) : '';
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
  const sort = req.query.sort ? String(req.query.sort) : 'monetary_desc';

  let result = rows;
  if (segment) result = result.filter((r) => r.segment === segment);
  if (search) {
    result = result.filter(
      (r) =>
        r.name.toLowerCase().includes(search) ||
        r.donorCode.toLowerCase().includes(search) ||
        (r.phone || '').toLowerCase().includes(search) ||
        (r.email || '').toLowerCase().includes(search)
    );
  }

  const sorted = [...result];
  switch (sort) {
    case 'recency_asc':
      sorted.sort((a, b) => a.recencyDays - b.recencyDays);
      break;
    case 'frequency_desc':
      sorted.sort((a, b) => b.frequency - a.frequency || b.monetary - a.monetary);
      break;
    case 'name_asc':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'amount_desc':
    default:
      sorted.sort((a, b) => b.monetary - a.monetary);
      break;
  }
  return sorted;
}

router.get('/summary', requirePermission('rfm.view'), async (req, res, next) => {
  try {
    const result = await buildRfm(parseRfmQuery(req));
    res.json({
      method: result.method,
      period: result.period,
      totals: result.totals,
      segments: result.segments,
      matrix: result.matrix,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/donors', requirePermission('rfm.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const result = await buildRfm(parseRfmQuery(req));
    const rows = filterRows(result.rows, req);
    res.json({
      method: result.method,
      period: result.period,
      totals: result.totals,
      items: rows.slice(skip, skip + limit),
      total: rows.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(rows.length / limit)),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/filters', requirePermission('rfm.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const [branches, fundTypes] = await Promise.all([
      prisma.branch.findMany({
        where: branchId ? { id: branchId } : undefined,
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.fundType.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    res.json({ branches, fundTypes });
  } catch (err) {
    next(err);
  }
});

router.get('/export.xlsx', requirePermission('rfm.view'), async (req, res, next) => {
  try {
    const result = await buildRfm(parseRfmQuery(req));
    const rows = filterRows(result.rows, req);

    const data = rows.map((r, idx) => ({
      no: idx + 1,
      donorCode: r.donorCode,
      name: r.name,
      donorType: r.donorType,
      branchName: r.branchName,
      phone: r.phone || '-',
      email: r.email || '-',
      lastDonationDate: new Date(r.lastDonationDate).toLocaleDateString('id-ID'),
      recencyDays: r.recencyDays,
      frequency: r.frequency,
      monetary: r.monetary,
      rScore: r.rScore,
      fScore: r.fScore,
      mScore: r.mScore,
      rfmCode: r.rfmCode,
      segment: r.segmentLabel,
    }));

    const period = `${result.period.dateFrom || 'awal'} s/d ${result.period.dateTo || 'sekarang'}`;
    await sendExcelWorkbook(res, {
      filename: `Analisis-RFM-Donatur-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Analisis RFM',
      title: 'Analisis Donatur RFM (Recency, Frequency, Monetary)',
      subtitle: `Periode ${period} • Metode skor: ${result.method === 'quintile' ? 'Kuintil' : 'Ambang nilai'} • Total ${rows.length} donatur`,
      columns: [
        { header: 'No', key: 'no', width: 6, align: 'center' },
        { header: 'Kode Donatur', key: 'donorCode', width: 16 },
        { header: 'Nama Donatur', key: 'name', width: 32 },
        { header: 'Tipe', key: 'donorType', width: 14 },
        { header: 'Cabang', key: 'branchName', width: 22 },
        { header: 'Telepon', key: 'phone', width: 18 },
        { header: 'Email', key: 'email', width: 26 },
        { header: 'Donasi Terakhir', key: 'lastDonationDate', width: 16, align: 'center' },
        { header: 'Recency (hari)', key: 'recencyDays', width: 13, align: 'right', numFmt: '#,##0' },
        { header: 'Frequency', key: 'frequency', width: 11, align: 'right', numFmt: '#,##0' },
        { header: 'Monetary (Rp)', key: 'monetary', width: 18, align: 'right', numFmt: '#,##0' },
        { header: 'Skor R', key: 'rScore', width: 8, align: 'center' },
        { header: 'Skor F', key: 'fScore', width: 8, align: 'center' },
        { header: 'Skor M', key: 'mScore', width: 8, align: 'center' },
        { header: 'Kode RFM', key: 'rfmCode', width: 10, align: 'center' },
        { header: 'Segmen', key: 'segment', width: 30 },
      ],
      rows: data,
      totalsRow: {
        no: '',
        donorCode: 'TOTAL',
        name: `${rows.length} donatur`,
        monetary: rows.reduce((s, r) => s + r.monetary, 0),
        frequency: rows.reduce((s, r) => s + r.frequency, 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
