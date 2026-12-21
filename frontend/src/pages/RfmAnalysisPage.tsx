import React, { useEffect, useState } from 'react';
import { Search, RotateCcw, FileSpreadsheet, Users, Wallet, Clock, RefreshCw, BarChart3, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface SegmentItem {
  code: string;
  label: string;
  action: string;
  count: number;
  donorShare: number;
  totalAmount: number;
  amountShare: number;
  avgMonetary: number;
}

interface RfmRow {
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
  segment: string;
  segmentLabel: string;
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  return { from: ymd(from), to: ymd(to) };
}

function rupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n || 0);
}

function number(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n || 0);
}

function scoreBadge(score: number): string {
  if (score >= 5) return 'bg-emerald-100 text-emerald-800';
  if (score === 4) return 'bg-teal-100 text-teal-800';
  if (score === 3) return 'bg-amber-100 text-amber-800';
  if (score === 2) return 'bg-orange-100 text-orange-800';
  return 'bg-rose-100 text-rose-800';
}

function segmentTone(code: string): string {
  switch (code) {
    case 'CHAMPIONS':
    case 'LOYAL':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'POTENTIAL_LOYALIST':
    case 'NEW_DONOR':
    case 'PROMISING':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'NEED_ATTENTION':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'AT_RISK':
    case 'CANNOT_LOSE':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'HIBERNATING':
    case 'LOST':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

const initialRange = defaultRange();

export function RfmAnalysisPage() {
  const { hasPermission } = useAuth();
  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [branchId, setBranchId] = useState('');
  const [fundTypeId, setFundTypeId] = useState('');
  const [segment, setSegment] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('monetary_desc');
  const [page, setPage] = useState(1);

  const [branches, setBranches] = useState<any[]>([]);
  const [fundTypes, setFundTypes] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [items, setItems] = useState<RfmRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const params = (extra: Record<string, unknown> = {}) => {
    const p: Record<string, unknown> = { ...extra };
    if (dateFrom) p.dateFrom = dateFrom;
    if (dateTo) p.dateTo = dateTo;
    if (branchId) p.branchId = branchId;
    if (fundTypeId) p.fundTypeId = fundTypeId;
    return p;
  };

  const loadFilters = async () => {
    try {
      const res = await api.get('/rfm/filters');
      setBranches(res.data.branches || []);
      setFundTypes(res.data.fundTypes || []);
    } catch {
      setBranches([]);
      setFundTypes([]);
    }
  };

  const loadSummary = async () => {
    const res = await api.get('/rfm/summary', { params: params() });
    setSummary(res.data);
  };

  const loadDonors = async (p = page) => {
    const res = await api.get('/rfm/donors', {
      params: params({ segment, search: search.trim(), sort, page: p, limit: 20 }),
    });
    setItems(res.data.items || []);
    setTotal(res.data.total || 0);
    setTotalPages(res.data.totalPages || 1);
  };

  const loadAll = async (p = 1) => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([loadSummary(), loadDonors(p)]);
      setPage(p);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat analisis RFM');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFilters();
    loadAll(1);
  }, []);

  useEffect(() => {
    if (!summary) return;
    const t = setTimeout(() => {
      loadDonors(page).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [segment, search, sort]);

  const exportExcel = () => {
    const token = localStorage.getItem('lazismu_token') || '';
    const p = new URLSearchParams({ token });
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    if (branchId) p.set('branchId', branchId);
    if (fundTypeId) p.set('fundTypeId', fundTypeId);
    if (segment) p.set('segment', segment);
    if (search.trim()) p.set('search', search.trim());
    p.set('sort', sort);
    window.open(`/api/rfm/export.xlsx?${p.toString()}`, '_blank');
  };

  const totals = summary?.totals || { donors: 0, transactions: 0, totalAmount: 0, avgRecencyDays: 0, avgFrequency: 0, avgMonetary: 0 };
  const segments: SegmentItem[] = summary?.segments || [];
  const matrix: Array<{ r: number; f: number; count: number }> = summary?.matrix || [];
  const chartData = segments.filter((s) => s.count > 0).map((s) => ({ name: s.label.split(' (')[0], count: s.count, amount: s.totalAmount }));
  const topSegments = segments.filter((s) => s.count > 0).slice(0, 5);

  const reset = () => {
    const r = defaultRange();
    setDateFrom(r.from);
    setDateTo(r.to);
    setBranchId('');
    setFundTypeId('');
    setSegment('');
    setSearch('');
    setSort('monetary_desc');
    setTimeout(() => loadAll(1), 0);
  };

  const cellCount = (r: number, f: number) => matrix.find((m) => m.r === r && m.f === f)?.count || 0;
  const maxCell = Math.max(1, ...matrix.map((m) => m.count));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analisis Donatur RFM</h1>
          <p className="text-sm text-slate-500">
            Kelompokkan donatur berdasarkan Recency (kapan terakhir berdonasi), Frequency (seberapa sering) dan Monetary (besar donasi).
          </p>
        </div>
        {hasPermission('rfm.view') && (
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Excel
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadAll(1);
        }}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Dari Tanggal</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Sampai Tanggal</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          {branches.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Cabang</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Semua Cabang</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
          {fundTypes.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Akad / Program</label>
              <select value={fundTypeId} onChange={(e) => setFundTypeId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Semua Akad</option>
                {fundTypes.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          )}
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">
            <RotateCcw className="h-3.5 w-3.5" /> Reset 12 Bulan
          </button>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700">
            <Search className="h-3.5 w-3.5" /> Tampilkan
          </button>
        </div>
        {summary && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Metode skor: {summary.method === 'quintile' ? 'Kuintil (5 tingkat dari sebaran data)' : 'Ambang nilai (donatur masih sedikit, di bawah 50)'}.
            Hanya donasi berstatus SETTLE yang dihitung. Donasi Hamba Allah (tanpa data donatur) tidak dihitung.
          </p>
        )}
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Users className="h-4 w-4 text-orange-600" /> Donatur Aktif</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{number(totals.donors)}</div>
          <div className="text-xs text-slate-500">{number(totals.transactions)} transaksi donasi</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Wallet className="h-4 w-4 text-emerald-600" /> Total Donasi</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{rupiah(totals.totalAmount)}</div>
          <div className="text-xs text-slate-500">Rata-rata {rupiah(totals.avgMonetary)} per donatur</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Clock className="h-4 w-4 text-sky-600" /> Rata-rata Recency</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{number(totals.avgRecencyDays)} hari</div>
          <div className="text-xs text-slate-500">Sejak donasi terakhir</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><RefreshCw className="h-4 w-4 text-violet-600" /> Rata-rata Frequency</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totals.avgFrequency.toFixed(1)}x</div>
          <div className="text-xs text-slate-500">Jumlah transaksi per donatur</div>
        </div>
      </div>

      {loading && !summary ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Memuat analisis RFM...</div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-3">
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-800"><BarChart3 className="h-4 w-4 text-orange-600" /> Sebaran Segmen Donatur</h2>
              <p className="mb-3 text-xs text-slate-500">Jumlah donatur pada setiap segmen.</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 8, bottom: 28, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" angle={-20} textAnchor="end" interval={0} tick={{ fontSize: 10 }} height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value: any, key: any) => (key === 'count' ? [`${number(Number(value))} donatur`, 'Jumlah'] : [rupiah(Number(value)), 'Total Donasi'])} />
                    <Bar dataKey="count" fill="#ea580c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-2">
              <h2 className="mb-1 text-sm font-semibold text-slate-800">Aksi per Segmen</h2>
              <p className="mb-3 text-xs text-slate-500">Saran tindak lanjut untuk segmen terbesar.</p>
              <div className="space-y-2">
                {topSegments.map((s) => (
                  <div key={s.code} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${segmentTone(s.code)}`}>{s.label}</span>
                      <span className="text-xs font-semibold text-slate-700">{number(s.count)} donatur</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">{s.action}</p>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {s.donorShare.toFixed(0)}% donatur • {s.amountShare.toFixed(0)}% nilai donasi
                    </div>
                  </div>
                ))}
                {topSegments.length === 0 && <div className="text-sm text-slate-500">Belum ada data donasi pada periode ini.</div>}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-1 text-sm font-semibold text-slate-800">Matriks RFM (Recency x Frequency)</h2>
            <p className="mb-3 text-xs text-slate-500">Warna lebih gelap berarti jumlah donatur lebih banyak. Skor 5 = paling baik.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th className="w-20 px-2 py-1 text-left font-medium text-slate-500">R \ F</th>
                    {[5, 4, 3, 2, 1].map((f) => (
                      <th key={f} className="px-2 py-1 text-center font-medium text-slate-500">F{f}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[5, 4, 3, 2, 1].map((r) => (
                    <tr key={r}>
                      <th className="px-2 py-1 text-left font-medium text-slate-500">R{r}</th>
                      {[5, 4, 3, 2, 1].map((f) => {
                        const c = cellCount(r, f);
                        const intensity = c / maxCell;
                        return (
                          <td
                            key={f}
                            className="rounded-lg border border-slate-200 px-2 py-2 text-center font-semibold text-slate-800"
                            style={{ backgroundColor: c ? `rgba(234, 88, 12, ${0.08 + intensity * 0.5})` : '#f8fafc' }}
                          >
                            {c || '-'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Segmen</label>
                <select value={segment} onChange={(e) => setSegment(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Semua Segmen</option>
                  {segments.map((s) => (
                    <option key={s.code} value={s.code}>{s.label} ({s.count})</option>
                  ))}
                </select>
              </div>
              <div className="min-w-[180px] flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600">Cari Donatur</label>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nama, kode, telepon atau email"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Urutkan</label>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="monetary_desc">Monetary terbesar</option>
                  <option value="amount_desc">Total donasi terbesar</option>
                  <option value="frequency_desc">Frequency terbanyak</option>
                  <option value="recency_asc">Donasi terakhir terbaru</option>
                  <option value="name_asc">Nama A-Z</option>
                </select>
              </div>
              <div className="text-xs text-slate-500">{number(total)} donatur</div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs text-slate-500">
                    <th className="px-3 py-2 font-medium">Donatur</th>
                    <th className="px-3 py-2 font-medium">Cabang</th>
                    <th className="px-3 py-2 text-center font-medium">Donasi Terakhir</th>
                    <th className="px-3 py-2 text-right font-medium">R (hari)</th>
                    <th className="px-3 py-2 text-right font-medium">F (transaksi)</th>
                    <th className="px-3 py-2 text-right font-medium">M (total)</th>
                    <th className="px-3 py-2 text-center font-medium">Skor R/F/M</th>
                    <th className="px-3 py-2 font-medium">Segmen</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.donorId} className="border-t border-slate-100 hover:bg-orange-50/40">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-800">{r.name}</div>
                        <div className="text-xs text-slate-500">{r.donorCode}{r.phone ? ` • ${r.phone}` : ''}</div>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">{r.branchName}</td>
                      <td className="px-3 py-2 text-center text-xs text-slate-600">
                        {new Date(r.lastDonationDate).toLocaleDateString('id-ID')}
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-slate-700">{number(r.recencyDays)}</td>
                      <td className="px-3 py-2 text-right text-xs text-slate-700">{number(r.frequency)}</td>
                      <td className="px-3 py-2 text-right text-xs font-medium text-slate-800">{rupiah(r.monetary)}</td>
                      <td className="px-3 py-2">
                        <div className="flex justify-center gap-1">
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${scoreBadge(r.rScore)}`}>{r.rScore}</span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${scoreBadge(r.fScore)}`}>{r.fScore}</span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${scoreBadge(r.mScore)}`}>{r.mScore}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${segmentTone(r.segment)}`}>
                          {r.segmentLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                        Tidak ada donatur yang cocok dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>Halaman {page} dari {totalPages}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => loadAll(page - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => loadAll(page + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
                  >
                    Berikutnya <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
