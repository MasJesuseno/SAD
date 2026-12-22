import { Router } from 'express';
import { DonationStatus, PaymentChannelGroup, ReconciliationStatus, MutationClassification } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { parsePagination } from '../../utils/helpers';

const router = Router();
router.use(authenticate);

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const ACTIVE_STATUSES: DonationStatus[] = [
  DonationStatus.NEW,
  DonationStatus.REQUEST_SETTLE,
  DonationStatus.SETTLE,
];

router.get('/summary', requirePermission('dashboard.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const dateFromStr = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateToStr = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const year = req.query.year ? Number(req.query.year) : undefined;

    let dateFrom: Date | undefined;
    let dateTo: Date | undefined;

    if (dateFromStr || dateToStr) {
      if (dateFromStr) dateFrom = new Date(`${dateFromStr}T00:00:00.000Z`);
      if (dateToStr) dateTo = new Date(`${dateToStr}T23:59:59.999Z`);
    } else if (year) {
      dateFrom = new Date(`${year}-01-01T00:00:00.000Z`);
      dateTo = new Date(`${year}-12-31T23:59:59.999Z`);
    }

    const dateFilter =
      dateFrom || dateTo
        ? {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          }
        : undefined;

    const donationWhere = {
      status: { in: ACTIVE_STATUSES },
      ...(branchId ? { branchId } : {}),
      ...(dateFilter ? { donationDate: dateFilter } : {}),
    };

    const [
      donorsCount,
      prospectsCount,
      employeesCount,
      countersCount,
      donationsAgg,
      settledAgg,
      pendingVoidCount,
      pendingSettleCount,
      anonAgg,
      unmatchedAgg,
      undepositedCashAgg,
      byFundTypeRaw,
      byCounterRaw,
      byBranchRaw,
      recentDonations,
    ] = await Promise.all([
      prisma.donor.count({ where: branchId ? { branchId } : undefined }),
      prisma.prospect.count({ where: branchId ? { branchId } : undefined }),
      prisma.employee.count({ where: { employmentStatus: 'ACTIVE', ...(branchId ? { currentBranchId: branchId } : {}) } }),
      prisma.counter.count({ where: { isActive: true, ...(branchId ? { branchId } : {}) } }),
      prisma.donation.aggregate({ where: donationWhere, _sum: { totalAmount: true }, _count: { id: true } }),
      prisma.donation.aggregate({
        where: { status: DonationStatus.SETTLE, ...(branchId ? { branchId } : {}), ...(dateFilter ? { donationDate: dateFilter } : {}) },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.donation.count({
        where: { status: DonationStatus.REQUEST_VOID, ...(branchId ? { branchId } : {}) },
      }),
      prisma.donation.count({
        where: { status: DonationStatus.REQUEST_SETTLE, ...(branchId ? { branchId } : {}) },
      }),
      prisma.donation.aggregate({
        where: { ...donationWhere, isAnonymous: true },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.bankMutation.aggregate({
        where: {
          ...(branchId ? { bankAccount: { branchId } } : {}),
          ...(dateFilter ? { mutationDate: dateFilter } : {}),
          reconciliationStatus: { in: [ReconciliationStatus.UNMATCHED, ReconciliationStatus.PARTIAL] },
          classification: { in: [MutationClassification.UNCLASSIFIED, MutationClassification.DONATION] },
        },
        _sum: { amount: true, allocatedAmount: true },
        _count: { id: true },
      }),
      prisma.donation.aggregate({
        where: {
          status: DonationStatus.NEW,
          ...(branchId ? { branchId } : {}),
          ...(dateFilter ? { donationDate: dateFilter } : {}),
          paymentChannel: { group: PaymentChannelGroup.CASH },
          cashDepositItem: null,
        },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.donationItem.groupBy({
        by: ['fundTypeId'],
        where: { donation: donationWhere },
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.donation.groupBy({
        by: ['counterId'],
        where: donationWhere,
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.donation.groupBy({
        by: ['branchId'],
        where: donationWhere,
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.donation.findMany({
        where: donationWhere,
        include: {
          donor: { select: { name: true, donorCode: true } },
          counter: { select: { name: true } },
          branch: { select: { name: true } },
          items: { include: { fundType: { select: { name: true } } } },
        },
        orderBy: { donationDate: 'desc' },
        take: 8,
      }),
    ]);

    const [fundTypes, counters, branches] = await Promise.all([
      prisma.fundType.findMany(),
      prisma.counter.findMany({ include: { branch: { select: { name: true } } } }),
      prisma.branch.findMany(),
    ]);

    const ftMap = new Map(fundTypes.map((f) => [f.id, f]));
    const ctrMap = new Map(counters.map((c) => [c.id, c]));
    const brMap = new Map(branches.map((b) => [b.id, b]));

    const byFundType = byFundTypeRaw
      .map((r) => ({
        fundTypeId: r.fundTypeId,
        code: ftMap.get(r.fundTypeId)?.code || '-',
        name: ftMap.get(r.fundTypeId)?.name || 'Lainnya',
        category: ftMap.get(r.fundTypeId)?.category || 'OTHER',
        totalAmount: Number(r._sum.amount || 0),
        count: r._count.id,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const byCounter = byCounterRaw
      .map((r) => ({
        counterId: r.counterId,
        name: r.counterId ? ctrMap.get(r.counterId)?.name || `Counter #${r.counterId}` : 'Transfer Langsung / Non-Counter',
        branchName: r.counterId ? ctrMap.get(r.counterId)?.branch.name || '-' : '-',
        totalAmount: Number(r._sum.totalAmount || 0),
        count: r._count.id,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const byBranch = byBranchRaw
      .map((r) => ({
        branchId: r.branchId,
        name: brMap.get(r.branchId)?.name || `Cabang #${r.branchId}`,
        totalAmount: Number(r._sum.totalAmount || 0),
        count: r._count.id,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    // Tentukan mode tren: bulanan bila rentang <= 18 bulan, tahunan bila lebih panjang / semua periode
    const useMonthly = Boolean(
      dateFrom && dateTo && (dateTo.getTime() - dateFrom.getTime()) / (1000 * 60 * 60 * 24) <= 550
    );

    const conditions: string[] = [`status IN ('NEW', 'REQUEST_SETTLE', 'SETTLE', 'REQUEST_RECLASSIFY')`];
    const params: unknown[] = [];
    if (branchId) {
      conditions.push(`branchId = ?`);
      params.push(branchId);
    }
    if (dateFrom) {
      conditions.push(`donationDate >= ?`);
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push(`donationDate <= ?`);
      params.push(dateTo);
    }
    const whereSql = conditions.join(' AND ');

    let trend: Array<{ label: string; totalAmount: number; count: number }> = [];
    if (useMonthly && dateFrom && dateTo) {
      const monthlyRaw = await prisma.$queryRawUnsafe<Array<{ yr: number; mo: number; totalAmount: string; trxCount: bigint }>>(
        `SELECT YEAR(donationDate) AS yr, MONTH(donationDate) AS mo, SUM(totalAmount) AS totalAmount, COUNT(id) AS trxCount
         FROM donations
         WHERE ${whereSql}
         GROUP BY YEAR(donationDate), MONTH(donationDate)
         ORDER BY yr ASC, mo ASC`,
        ...params
      );
      const mapByYm = new Map(monthlyRaw.map((r) => [`${r.yr}-${r.mo}`, { totalAmount: Number(r.totalAmount || 0), count: Number(r.trxCount || 0) }]));

      // Lengkapi setiap bulan di dalam rentang agar grafik rapi (bulan kosong = 0)
      const cursor = new Date(Date.UTC(dateFrom.getUTCFullYear(), dateFrom.getUTCMonth(), 1));
      const endMonth = new Date(Date.UTC(dateTo.getUTCFullYear(), dateTo.getUTCMonth(), 1));
      const multiYear = dateFrom.getUTCFullYear() !== dateTo.getUTCFullYear();
      while (cursor <= endMonth) {
        const y = cursor.getUTCFullYear();
        const m = cursor.getUTCMonth() + 1;
        const found = mapByYm.get(`${y}-${m}`);
        trend.push({
          label: multiYear ? `${MONTH_NAMES[m - 1]} ${String(y).slice(-2)}` : MONTH_NAMES[m - 1],
          totalAmount: found?.totalAmount ?? 0,
          count: found?.count ?? 0,
        });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    } else {
      const yearlyRaw = await prisma.$queryRawUnsafe<Array<{ yr: number; totalAmount: string; trxCount: bigint }>>(
        `SELECT YEAR(donationDate) AS yr, SUM(totalAmount) AS totalAmount, COUNT(id) AS trxCount
         FROM donations
         WHERE ${whereSql}
         GROUP BY YEAR(donationDate)
         ORDER BY yr ASC`,
        ...params
      );
      trend = yearlyRaw.map((r) => ({
        label: String(r.yr),
        totalAmount: Number(r.totalAmount || 0),
        count: Number(r.trxCount || 0),
      }));
    }

    const unmatchedMutationAmount =
      Number(unmatchedAgg._sum.amount || 0) - Number(unmatchedAgg._sum.allocatedAmount || 0);

    res.json({
      period: {
        dateFrom: dateFromStr || null,
        dateTo: dateToStr || null,
        trendMode: useMonthly ? 'monthly' : 'yearly',
      },
      kpis: {
        totalDonationsAmount: Number(donationsAgg._sum.totalAmount || 0),
        totalDonationsCount: donationsAgg._count.id,
        settledAmount: Number(settledAgg._sum.totalAmount || 0),
        settledCount: settledAgg._count.id,
        pendingVoidCount,
        pendingSettleCount,
        anonymousAmount: Number(anonAgg._sum.totalAmount || 0),
        anonymousCount: anonAgg._count.id,
        unmatchedMutationAmount,
        unmatchedMutationCount: unmatchedAgg._count.id,
        undepositedCashAmount: Number(undepositedCashAgg._sum.totalAmount || 0),
        undepositedCashCount: undepositedCashAgg._count.id,
        donorsCount,
        prospectsCount,
        employeesCount,
        countersCount,
      },
      byFundType,
      byCounter,
      byBranch,
      trend,
      recentDonations,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', requirePermission('audit.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        include: {
          user: { select: { id: true, username: true, employee: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count(),
    ]);
    res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

export default router;
