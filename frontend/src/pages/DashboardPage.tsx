import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  HeartHandshake,
  Landmark,
  Users,
  UserPlus,
  Wallet,
  Building2,
  CalendarRange,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api/client';
import { formatDate, formatNumber, formatRupiah, todayIso } from '../utils/format';

interface DashboardData {
  period: {
    dateFrom: string | null;
    dateTo: string | null;
    trendMode: 'monthly' | 'yearly';
  };
  kpis: {
    totalDonationsAmount: number;
    totalDonationsCount: number;
    settledAmount: number;
    settledCount: number;
    pendingVoidCount: number;
    pendingSettleCount: number;
    anonymousAmount: number;
    anonymousCount: number;
    unmatchedMutationAmount: number;
    unmatchedMutationCount: number;
    undepositedCashAmount: number;
    undepositedCashCount: number;
    donorsCount: number;
    prospectsCount: number;
    employeesCount: number;
    countersCount: number;
  };
  byFundType: Array<{ fundTypeId: number; code: string; name: string; category: string; totalAmount: number; count: number }>;
  byCounter: Array<{ counterId: number | null; name: string; branchName: string; totalAmount: number; count: number }>;
  byBranch: Array<{ branchId: number; name: string; totalAmount: number; count: number }>;
  trend: Array<{ label: string; totalAmount: number; count: number }>;
  recentDonations: Array<{
    id: number;
    receiptNumber: string;
    donationDate: string;
    totalAmount: string;
    isAnonymous: boolean;
    donor: { name: string; donorCode: string } | null;
    counter: { name: string } | null;
    branch: { name: string };
    items: Array<{ fundType: { name: string } }>;
  }>;
}

function getJan1ThisYear(): string {
  return `${new Date().getFullYear()}-01-01`;
}

function getFirstDayThisMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function DashboardPage() {
  const [dateFrom, setDateFrom] = useState(getJan1ThisYear());
  const [dateTo, setDateTo] = useState(todayIso());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const load = async (from = dateFrom, to = dateTo) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/dashboard/summary', {
        params: {
          ...(from ? { dateFrom: from } : {}),
          ...(to ? { dateTo: to } : {}),
        },
      });
      if (reqId !== reqIdRef.current) return;
      setData(res.data);
    } catch (err: any) {
      if (reqId !== reqIdRef.current) return;
      const status = err?.response?.status;
      const serverMsg = err?.response?.data?.message || err?.response?.data?.error;
      if (status === 403) {
        setError(serverMsg || 'Anda tidak memiliki izin (dashboard.view) untuk melihat Dashboard.');
      } else if (serverMsg) {
        setError(`${serverMsg}${status ? ` (HTTP ${status})` : ''}`);
      } else if (status) {
        setError(`Gagal memuat ringkasan penghimpunan dari server (HTTP ${status}).`);
      } else {
        setError('Tidak dapat terhubung ke server API. Periksa koneksi atau status layanan backend.');
      }
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    load(dateFrom, dateTo);
  }, []);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load(dateFrom, dateTo);
  };

  const applyPreset = (from: string, to: string) => {
    setDateFrom(from);
    setDateTo(to);
    load(from, to);
  };

  const formatYAxis = (v: number) => {
    if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}M`;
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}jt`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(0)}rb`;
    return String(v);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Eksekutif Penghimpunan</h1>
          <p className="text-sm text-slate-500">
            Periode aktif:{' '}
            <b className="text-slate-800">
              {dateFrom || dateTo
                ? `${dateFrom ? formatDate(dateFrom) : 'Awal'} s/d ${dateTo ? formatDate(dateTo) : 'Sekarang'}`
                : 'Semua Periode (Historis Penuh)'}
            </b>
          </p>
        </div>

        {/* Filter Rentang Tanggal */}
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs">
          <div className="flex items-center gap-1.5 pl-1 text-xs font-medium text-slate-500">
            <CalendarRange className="h-4 w-4 text-orange-600" />
            <span className="hidden sm:inline">Periode:</span>
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
          >
            Terapkan
          </button>
          <div className="h-4 w-px bg-slate-200 hidden sm:block" />
          <button
            type="button"
            onClick={() => applyPreset(getJan1ThisYear(), todayIso())}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Tahun Ini
          </button>
          <button
            type="button"
            onClick={() => applyPreset(getFirstDayThisMonth(), todayIso())}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => applyPreset('', '')}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Semua Periode
          </button>
        </form>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Memuat ringkasan penghimpunan...</div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-red-900">Gagal Memuat Dashboard</div>
            <p className="text-xs text-red-700">{error}</p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => load(dateFrom, dateTo)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
            </button>
          </div>
        </div>
      ) : !data ? (
        <div className="py-16 text-center text-sm text-slate-500">Data ringkasan penghimpunan belum tersedia.</div>
      ) : (
        <>
          {/* Alert Antrean Approval Void & Settle */}
          {(data.kpis.pendingVoidCount > 0 || data.kpis.pendingSettleCount > 0) && (
            <div className="flex flex-wrap gap-3">
              {data.kpis.pendingVoidCount > 0 && (
                <Link
                  to="/donations"
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <span>⚠️ {data.kpis.pendingVoidCount} transaksi menunggu <b>Approval Void</b></span>
                </Link>
              )}
              {data.kpis.pendingSettleCount > 0 && (
                <Link
                  to="/deposits"
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  <span>📦 {data.kpis.pendingSettleCount} transaksi berstatus <b>Request Settle</b> menunggu verifikasi Keuangan</span>
                </Link>
              )}
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Donasi Aktif (Tanpa VOID)</span>
                <div className="rounded-xl bg-orange-50 p-2 text-orange-600"><HeartHandshake className="h-5 w-5" /></div>
              </div>
              <div className="mt-3 text-xl font-bold text-slate-900">{formatRupiah(data.kpis.totalDonationsAmount)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {formatNumber(data.kpis.totalDonationsCount)} trx • Sudah Settle: <b className="text-emerald-700">{formatRupiah(data.kpis.settledAmount)}</b>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mutasi Bank Unmatched</span>
                <div className="rounded-xl bg-amber-50 p-2 text-amber-600"><Landmark className="h-5 w-5" /></div>
              </div>
              <div className="mt-3 text-xl font-bold text-amber-700">{formatRupiah(data.kpis.unmatchedMutationAmount)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {formatNumber(data.kpis.unmatchedMutationCount)} mutasi menunggu konfirmasi/alokasi
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kas Tunai Belum Disetor</span>
                <div className="rounded-xl bg-blue-50 p-2 text-blue-600"><Wallet className="h-5 w-5" /></div>
              </div>
              <div className="mt-3 text-xl font-bold text-slate-900">{formatRupiah(data.kpis.undepositedCashAmount)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {formatNumber(data.kpis.undepositedCashCount)} transaksi tunai di counter/kasir
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Basis Donatur & Prospek</span>
                <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600"><Users className="h-5 w-5" /></div>
              </div>
              <div className="mt-3 text-xl font-bold text-slate-900">{formatNumber(data.kpis.donorsCount)} Donatur</div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <UserPlus className="h-3.5 w-3.5" /> {formatNumber(data.kpis.prospectsCount)} Prospek •{' '}
                <Building2 className="h-3.5 w-3.5" /> {data.kpis.countersCount} Counter
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-base font-semibold text-slate-900">
                {data.period.trendMode === 'monthly'
                  ? 'Tren Penghimpunan Bulanan'
                  : 'Tren Penghimpunan per Tahun'}
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={formatYAxis} />
                    <Tooltip formatter={(value: number) => formatRupiah(value)} />
                    <Bar dataKey="totalAmount" name="Total Donasi" fill="#EA580C" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-base font-semibold text-slate-900">Rekap per Akad (PSAK 109)</h2>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {data.byFundType.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    Belum ada transaksi donasi pada rentang tanggal ini. Klik <b>Semua Periode</b> untuk melihat data historis.
                  </div>
                ) : (
                  data.byFundType.map((ft) => {
                    const pct =
                      data.kpis.totalDonationsAmount > 0
                        ? (ft.totalAmount / data.kpis.totalDonationsAmount) * 100
                        : 0;
                    return (
                      <div key={ft.fundTypeId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {ft.name} <span className="text-slate-400">({formatNumber(ft.count)} trx)</span>
                          </span>
                          <span className="font-semibold text-slate-900">{formatRupiah(ft.totalAmount)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Counter Snapshot & Recent Donations */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Performa per Counter (Snapshot Historis)</h2>
              <div className="divide-y divide-slate-100">
                {data.byCounter.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">Belum ada transaksi pada periode ini</div>
                ) : (
                  data.byCounter.map((c, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2.5 text-sm">
                      <div className="min-w-0 pr-3">
                        <div className="font-medium text-slate-800 truncate">{c.name}</div>
                        <div className="text-xs text-slate-400">{formatNumber(c.count)} transaksi</div>
                      </div>
                      <div className="font-semibold text-slate-900 whitespace-nowrap">{formatRupiah(c.totalAmount)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Transaksi Donasi Terbaru (Periode Terpilih)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                      <th className="py-2 pr-3">Kwitansi</th>
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Donatur</th>
                      <th className="py-2 pr-3">Akad</th>
                      <th className="py-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentDonations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                          Belum ada transaksi pada periode ini
                        </td>
                      </tr>
                    ) : (
                      data.recentDonations.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{d.receiptNumber}</td>
                          <td className="py-2.5 pr-3 text-xs text-slate-600">{formatDate(d.donationDate)}</td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">
                            {d.isAnonymous ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Hamba Allah</span>
                            ) : (
                              d.donor?.name || '-'
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-slate-600">
                            {d.items.map((i) => i.fundType.name).join(', ')}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-slate-900">{formatRupiah(d.totalAmount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
