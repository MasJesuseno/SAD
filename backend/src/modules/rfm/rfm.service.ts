import { DonationStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';

export interface RfmQuery {
  dateFrom?: Date;
  dateTo?: Date;
  branchId?: number;
  fundTypeId?: number;
}

export type RfmSegmentCode =
  | 'CHAMPIONS'
  | 'LOYAL'
  | 'POTENTIAL_LOYALIST'
  | 'NEW_DONOR'
  | 'PROMISING'
  | 'NEED_ATTENTION'
  | 'AT_RISK'
  | 'CANNOT_LOSE'
  | 'HIBERNATING'
  | 'LOST'
  | 'OTHERS';

export interface RfmSegmentDef {
  code: RfmSegmentCode;
  label: string;
  action: string;
}

export const SEGMENTS: RfmSegmentDef[] = [
  { code: 'CHAMPIONS', label: 'Champions (Juara)', action: 'Jaga hubungan personal, jadikan donatur utama program.' },
  { code: 'LOYAL', label: 'Loyal', action: 'Tawarkan komitmen donasi rutin dan program jangka panjang.' },
  { code: 'POTENTIAL_LOYALIST', label: 'Potential Loyalist (Calon Loyal)', action: 'Dorong donasi berikutnya, tawarkan program yang sesuai.' },
  { code: 'NEW_DONOR', label: 'New Donor (Donatur Baru)', action: 'Kirim ucapan terima kasih dan ingatkan program berikutnya.' },
  { code: 'PROMISING', label: 'Promising (Menjanjikan)', action: 'Tingkatkan frekuensi dengan pengingat dan kabar program.' },
  { code: 'NEED_ATTENTION', label: 'Need Attention (Perlu Perhatian)', action: 'Kirim kabar program dan kuitansi tertib.' },
  { code: 'AT_RISK', label: 'At Risk (Berisiko)', action: 'Hubungi secara personal, tanyakan kendala donatur.' },
  { code: 'CANNOT_LOSE', label: 'Cannot Lose Them (Jangan Sampai Hilang)', action: 'Prioritas fundraiser untuk kunjungan atau telepon.' },
  { code: 'HIBERNATING', label: 'Hibernating (Tidur)', action: 'Kampanye reaktivasi dengan cerita dampak program.' },
  { code: 'LOST', label: 'Lost (Hilang)', action: 'Evaluasi biaya kontak, masukkan kampanye reaktivasi.' },
  { code: 'OTHERS', label: 'Others (Lainnya)', action: 'Pantau pada periode berikutnya.' },
];

const SEGMENT_LABEL = new Map(SEGMENTS.map((s) => [s.code, s.label]));

export interface RfmRow {
  donorId: number;
  donorCode: string;
  name: string;
  donorType: string;
  branchName: string;
  phone: string | null;
  email: string | null;
  lastDonationDate: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  rScore: number;
  fScore: number;
  mScore: number;
  rfmCode: string;
  segment: RfmSegmentCode;
  segmentLabel: string;
}

export interface RfmSummaryItem {
  code: RfmSegmentCode;
  label: string;
  action: string;
  count: number;
  donorShare: number;
  totalAmount: number;
  amountShare: number;
  avgMonetary: number;
}

export interface RfmResult {
  method: 'quintile' | 'threshold';
  period: { dateFrom: string | null; dateTo: string | null };
  totals: {
    donors: number;
    transactions: number;
    totalAmount: number;
    avgRecencyDays: number;
    avgFrequency: number;
    avgMonetary: number;
  };
  segments: RfmSummaryItem[];
  matrix: Array<{ r: number; f: number; count: number }>;
  rows: RfmRow[];
}

function lowerBound(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBound(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function quintileScorer(values: number[], higherIsBetter: boolean): (value: number) => number {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return (value: number) => {
    const less = lowerBound(sorted, value);
    const equal = upperBound(sorted, value) - less;
    const position = n > 0 ? (less + equal / 2) / n : 0.5;
    const raw = Math.min(5, Math.max(1, Math.ceil(position * 5)));
    return higherIsBetter ? raw : 6 - raw;
  };
}

function thresholdScorer(thresholds: number[], higherIsBetter: boolean): (value: number) => number {
  return (value: number) => {
    let score = 1;
    for (const t of thresholds) {
      if (value >= t) score += 1;
    }
    score = Math.min(5, score);
    return higherIsBetter ? score : 6 - score;
  };
}

export function resolveSegment(r: number, f: number, m: number): RfmSegmentCode {
  if (r >= 4 && f >= 4 && m >= 4) return 'CHAMPIONS';
  if (r >= 3 && f >= 3 && m >= 3) return 'LOYAL';
  if (r >= 4 && f >= 2 && m >= 2) return 'POTENTIAL_LOYALIST';
  if (r >= 4 && f === 1) return 'NEW_DONOR';
  if (r >= 3 && f <= 2) return 'PROMISING';
  if (r <= 2 && m >= 4) return 'CANNOT_LOSE';
  if (r === 2 && m >= 3) return 'AT_RISK';
  if (r >= 3) return 'NEED_ATTENTION';
  if (r === 1 && f <= 2 && m <= 2) return 'LOST';
  if (r <= 2 && f <= 2) return 'HIBERNATING';
  return 'OTHERS';
}

function daysBetween(from: Date, to: Date): number {
  const ms = startOfDayUtc(to).getTime() - startOfDayUtc(from).getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

function startOfDayUtc(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function avg(nums: number[]): number {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export async function buildRfm(q: RfmQuery): Promise<RfmResult> {
  const where = {
    status: DonationStatus.SETTLE,
    donorId: { not: null as number | null },
    ...(q.branchId ? { branchId: q.branchId } : {}),
    ...(q.dateFrom || q.dateTo
      ? {
          donationDate: {
            ...(q.dateFrom ? { gte: q.dateFrom } : {}),
            ...(q.dateTo ? { lte: q.dateTo } : {}),
          },
        }
      : {}),
    ...(q.fundTypeId ? { items: { some: { fundTypeId: q.fundTypeId } } } : {}),
  };

  const grouped = await prisma.donation.groupBy({
    by: ['donorId'],
    where,
    _max: { donationDate: true },
    _min: { donationDate: true },
    _sum: { totalAmount: true },
    _count: { _all: true },
  });

  const metrics = grouped
    .filter((g) => g.donorId !== null)
    .map((g) => {
      const lastDonation = g._max.donationDate as Date;
      return {
        donorId: g.donorId as number,
        lastDonation,
        firstDonation: g._min.donationDate as Date,
        frequency: g._count._all,
        monetary: Number(g._sum.totalAmount || 0),
        recencyDays: daysBetween(lastDonation, new Date()),
      };
    });

  const donorIds = metrics.map((m) => m.donorId);
  const donors = donorIds.length
    ? await prisma.donor.findMany({
        where: { id: { in: donorIds } },
        include: { branch: { select: { name: true } } },
      })
    : [];
  const donorMap = new Map(donors.map((d) => [d.id, d]));

  const method: RfmResult['method'] = metrics.length >= 50 ? 'quintile' : 'threshold';

  const recencyScorer =
    method === 'quintile'
      ? quintileScorer(metrics.map((m) => m.recencyDays), false)
      : thresholdScorer([31, 91, 181, 366], false);
  const frequencyScorer =
    method === 'quintile'
      ? quintileScorer(metrics.map((m) => m.frequency), true)
      : thresholdScorer([2, 3, 5, 10], true);
  const monetaryScorer =
    method === 'quintile'
      ? quintileScorer(metrics.map((m) => m.monetary), true)
      : thresholdScorer([500000, 2000000, 5000000, 20000000], true);

  const rows: RfmRow[] = metrics
    .map((m) => {
      const donor = donorMap.get(m.donorId);
      const r = recencyScorer(m.recencyDays);
      const f = frequencyScorer(m.frequency);
      const mo = monetaryScorer(m.monetary);
      const segment = resolveSegment(r, f, mo);
      return {
        donorId: m.donorId,
        donorCode: donor?.donorCode || '-',
        name: donor?.name || `Donatur #${m.donorId}`,
        donorType: donor?.donorType || '-',
        branchName: donor?.branch?.name || '-',
        phone: donor?.phone || null,
        email: donor?.email || null,
        lastDonationDate: m.lastDonation.toISOString(),
        recencyDays: m.recencyDays,
        frequency: m.frequency,
        monetary: m.monetary,
        rScore: r,
        fScore: f,
        mScore: mo,
        rfmCode: `${r}${f}${mo}`,
        segment,
        segmentLabel: SEGMENT_LABEL.get(segment) || segment,
      };
    })
    .sort((a, b) => b.monetary - a.monetary);

  const totals = {
    donors: rows.length,
    transactions: rows.reduce((s, x) => s + x.frequency, 0),
    totalAmount: rows.reduce((s, x) => s + x.monetary, 0),
    avgRecencyDays: Math.round(avg(rows.map((x) => x.recencyDays))),
    avgFrequency: avg(rows.map((x) => x.frequency)),
    avgMonetary: avg(rows.map((x) => x.monetary)),
  };

  const segments: RfmSummaryItem[] = SEGMENTS.map((def) => {
    const items = rows.filter((x) => x.segment === def.code);
    const amount = items.reduce((s, x) => s + x.monetary, 0);
    return {
      code: def.code,
      label: def.label,
      action: def.action,
      count: items.length,
      donorShare: totals.donors ? (items.length / totals.donors) * 100 : 0,
      totalAmount: amount,
      amountShare: totals.totalAmount ? (amount / totals.totalAmount) * 100 : 0,
      avgMonetary: avg(items.map((x) => x.monetary)),
    };
  }).sort((a, b) => b.count - a.count);

  const matrix: Array<{ r: number; f: number; count: number }> = [];
  for (let r = 5; r >= 1; r--) {
    for (let f = 5; f >= 1; f--) {
      matrix.push({ r, f, count: rows.filter((x) => x.rScore === r && x.fScore === f).length });
    }
  }

  return {
    method,
    period: {
      dateFrom: q.dateFrom ? q.dateFrom.toISOString().slice(0, 10) : null,
      dateTo: q.dateTo ? q.dateTo.toISOString().slice(0, 10) : null,
    },
    totals,
    segments,
    matrix,
    rows,
  };
}
