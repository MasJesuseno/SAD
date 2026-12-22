import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  FileText,
  UserCheck,
  Trash2,
  Printer,
  Ban,
  CheckCircle2,
  ShieldAlert,
  Mail,
  RotateCcw,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatNumber, formatRupiah, todayIso } from '../utils/format';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  NEW: { label: 'NEW', cls: 'bg-sky-100 text-sky-800' },
  REQUEST_VOID: { label: 'REQUEST VOID', cls: 'bg-amber-100 text-amber-800' },
  VOID: { label: 'VOID', cls: 'bg-red-100 text-red-700' },
  REQUEST_SETTLE: { label: 'REQUEST SETTLE', cls: 'bg-indigo-100 text-indigo-800' },
  SETTLE: { label: 'SETTLE', cls: 'bg-emerald-100 text-emerald-700' },
  REQUEST_RECLASSIFY: { label: 'Menunggu Approval RikLas', cls: 'bg-purple-100 text-purple-800' },
};

export function DonationsPage() {
  const { user, hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({
    NEW: 0,
    REQUEST_VOID: 0,
    VOID: 0,
    REQUEST_SETTLE: 0,
    SETTLE: 0,
    REQUEST_RECLASSIFY: 0,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [anonFilter, setAnonFilter] = useState('');
  const [counterFilter, setCounterFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [fundCategoryFilter, setFundCategoryFilter] = useState('');
  const [fundTypeFilter, setFundTypeFilter] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [masters, setMasters] = useState<any>({
    branches: [],
    counters: [],
    fundTypes: [],
    campaigns: [],
    paymentChannels: [],
    bankAccounts: [],
    priorities: [],
    employees: [],
  });

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [donorQuery, setDonorQuery] = useState('');
  const [donorOptions, setDonorOptions] = useState<any[]>([]);
  const [selectedDonor, setSelectedDonor] = useState<any>(null);
  const [form, setForm] = useState({
    isAnonymous: false,
    donationDate: todayIso(),
    paymentChannelId: '',
    bankAccountId: '',
    fundraiserId: '',
    counterId: '',
    proofNumber: '',
    notes: '',
  });
  const [lineItems, setLineItems] = useState<Array<{ fundTypeId: string; campaignId: string; amount: string; notes: string }>>([
    { fundTypeId: '', campaignId: '', amount: '', notes: '' },
  ]);

  // Claim anonymous modal
  const [claimTarget, setClaimTarget] = useState<any>(null);
  const [claimDonor, setClaimDonor] = useState<any>(null);
  const [claimNotes, setClaimNotes] = useState('');

  // Request Void modal
  const [reqVoidTarget, setReqVoidTarget] = useState<any>(null);
  const [voidReason, setVoidReason] = useState('');

  // Approve / Reject Void modal
  const [appVoidTarget, setAppVoidTarget] = useState<any>(null);
  const [appVoidNotes, setAppVoidNotes] = useState('');

  // Cetak Kuitansi Thermal modal
  const [thermalTarget, setThermalTarget] = useState<any>(null);
  const [thermalWidth, setThermalWidth] = useState<'80' | '58'>('80');

  // Kirim Email Kuitansi modal
  const [emailTarget, setEmailTarget] = useState<any>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Reklasifikasi jenis dana
  const [reclassifyTarget, setReclassifyTarget] = useState<any>(null);
  const [reclassifyFundTypeId, setReclassifyFundTypeId] = useState('');
  const [reclassifyReason, setReclassifyReason] = useState('');
  const [reclassifySaving, setReclassifySaving] = useState(false);

  type FilterOverrides = {
    search?: string;
    status?: string;
    isAnonymous?: string;
    counterId?: string;
    dateFrom?: string;
    dateTo?: string;
    fundCategory?: string;
    fundTypeId?: string;
    campaignId?: string;
    minAmount?: string;
    maxAmount?: string;
  };

  const buildParams = (ov: FilterOverrides = {}) => {
    const q = ov.search !== undefined ? ov.search : search;
    const st = ov.status !== undefined ? ov.status : statusFilter;
    const an = ov.isAnonymous !== undefined ? ov.isAnonymous : anonFilter;
    const ctr = ov.counterId !== undefined ? ov.counterId : counterFilter;
    const df = ov.dateFrom !== undefined ? ov.dateFrom : dateFrom;
    const dt = ov.dateTo !== undefined ? ov.dateTo : dateTo;
    const fc = ov.fundCategory !== undefined ? ov.fundCategory : fundCategoryFilter;
    const ft = ov.fundTypeId !== undefined ? ov.fundTypeId : fundTypeFilter;
    const cp = ov.campaignId !== undefined ? ov.campaignId : campaignFilter;
    const mn = ov.minAmount !== undefined ? ov.minAmount : minAmount;
    const mx = ov.maxAmount !== undefined ? ov.maxAmount : maxAmount;
    return {
      search: q.trim() || undefined,
      status: st || undefined,
      isAnonymous: an || undefined,
      counterId: ctr || undefined,
      dateFrom: df || undefined,
      dateTo: dt || undefined,
      fundCategory: fc || undefined,
      fundTypeId: ft || undefined,
      campaignId: cp || undefined,
      minAmount: mn !== '' ? mn : undefined,
      maxAmount: mx !== '' ? mx : undefined,
    };
  };

  const load = async (p = page, ov: FilterOverrides = {}) => {
    setLoading(true);
    try {
      const res = await api.get('/donations', {
        params: {
          page: p,
          limit: 20,
          ...buildParams(ov),
        },
      });
      setItems(res.data.items);
      setTotal(res.data.total);
      setTotalAmount(res.data.totalAmount);
      if (res.data.statusCounts) setStatusCounts(res.data.statusCounts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/masters/all').then((res) => {
      setMasters(res.data);
      const defChannel = res.data.paymentChannels?.[0]?.id?.toString() || '';
      const defFund = res.data.fundTypes?.[0]?.id?.toString() || '';
      setForm((f) => ({
        ...f,
        paymentChannelId: defChannel,
        fundraiserId: user?.employee?.id?.toString() || '',
        counterId: (user?.currentCounter?.id ?? user?.employee?.currentCounterId)?.toString() || '',
      }));
      setLineItems([{ fundTypeId: defFund, campaignId: '', amount: '', notes: '' }]);
    });
    load(1);
  }, []);

  const searchDonors = async (q: string) => {
    setDonorQuery(q);
    if (q.trim().length < 2) {
      setDonorOptions([]);
      return;
    }
    const res = await api.get('/donors', { params: { search: q, limit: 8 } });
    setDonorOptions(res.data.items);
  };

  const handleFundraiserChange = (empId: string) => {
    const emp = masters.employees.find((e: any) => String(e.id) === empId);
    setForm((f) => ({
      ...f,
      fundraiserId: empId,
      counterId: emp?.currentCounterId ? String(emp.currentCounterId) : f.counterId,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.isAnonymous && !selectedDonor) {
      alert('Pilih donatur terlebih dahulu atau centang Hamba Allah (Anonim).');
      return;
    }
    const res = await api.post('/donations', {
      donorId: form.isAnonymous ? null : selectedDonor?.id,
      isAnonymous: form.isAnonymous,
      donationDate: form.donationDate,
      paymentChannelId: Number(form.paymentChannelId),
      bankAccountId: form.bankAccountId ? Number(form.bankAccountId) : null,
      fundraiserId: form.fundraiserId ? Number(form.fundraiserId) : null,
      counterId: form.counterId ? Number(form.counterId) : null,
      proofNumber: form.proofNumber || null,
      notes: form.notes || null,
      items: lineItems.map((it) => ({
        fundTypeId: Number(it.fundTypeId),
        campaignId: it.campaignId ? Number(it.campaignId) : null,
        amount: Number(it.amount),
        notes: it.notes || null,
      })),
    });
    setCreateOpen(false);
    setSelectedDonor(null);
    setDonorQuery('');
    setLineItems([{ fundTypeId: masters.fundTypes?.[0]?.id?.toString() || '', campaignId: '', amount: '', notes: '' }]);
    load(1);
    if (confirm(`Donasi berhasil disimpan (${res.data.receiptNumber}). Cetak Kuitansi Thermal sekarang?`)) {
      setThermalTarget(res.data);
      setThermalWidth('80');
    }
  };

  const handleRequestVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqVoidTarget) return;
    await api.post(`/donations/${reqVoidTarget.id}/request-void`, { reason: voidReason });
    setReqVoidTarget(null);
    setVoidReason('');
    load(page);
  };

  const handleApproveVoid = async (approve: boolean) => {
    if (!appVoidTarget) return;
    await api.post(`/donations/${appVoidTarget.id}/approve-void`, {
      approve,
      notes: appVoidNotes || undefined,
    });
    setAppVoidTarget(null);
    setAppVoidNotes('');
    load(page);
  };

  const handleDirectSettle = async (d: any) => {
    if (!confirm(`Tetapkan status SETTLE untuk transaksi ${d.receiptNumber} (${formatRupiah(d.totalAmount)})?`)) return;
    await api.post(`/donations/${d.id}/settle`, {});
    load(page);
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTarget || !claimDonor) return;
    await api.post(`/donations/${claimTarget.id}/claim-anonymous`, {
      donorId: claimDonor.id,
      claimNotes,
    });
    setClaimTarget(null);
    setClaimDonor(null);
    setClaimNotes('');
    setDonorQuery('');
    load(page);
  };

  const openReceiptPdf = (id: number) => {
    const token = localStorage.getItem('lazismu_token') || '';
    window.open(`/api/donations/${id}/receipt.pdf?token=${encodeURIComponent(token)}`, '_blank');
  };

  const openThermalPdf = (id: number, width: '80' | '58') => {
    const token = localStorage.getItem('lazismu_token') || '';
    window.open(`/api/donations/${id}/receipt-thermal.pdf?width=${width}&token=${encodeURIComponent(token)}`, '_blank');
  };

  const openReportPdf = () => {
    const token = localStorage.getItem('lazismu_token') || '';
    const params = new URLSearchParams({ token });
    const active = buildParams();
    Object.entries(active).forEach(([k, v]) => {
      if (v !== undefined && v !== '') params.set(k, String(v));
    });
    window.open(`/api/donations/report.pdf?${params.toString()}`, '_blank');
  };

  const handleExportExcel = () => {
    const token = localStorage.getItem('lazismu_token') || '';
    const params = new URLSearchParams({ token });
    const active = buildParams();
    Object.entries(active).forEach(([k, v]) => {
      if (v !== undefined && v !== '') params.set(k, String(v));
    });
    window.open(`/api/donations/export.xlsx?${params.toString()}`, '_blank');
  };

  const fundCategories: string[] = Array.from(
    new Set((masters.fundTypes || []).map((ft: any) => String(ft.category || '').toUpperCase()).filter(Boolean))
  );
  const filteredFundTypes = (masters.fundTypes || []).filter(
    (ft: any) => !fundCategoryFilter || String(ft.category || '').toUpperCase() === fundCategoryFilter
  );
  const filteredCampaigns = (masters.campaigns || []).filter((c: any) => {
    if (fundTypeFilter) return String(c.fundTypeId) === fundTypeFilter;
    if (fundCategoryFilter) {
      const ft = (masters.fundTypes || []).find((f: any) => f.id === c.fundTypeId);
      return ft && String(ft.category || '').toUpperCase() === fundCategoryFilter;
    }
    return true;
  });

  const grandTotal = lineItems.reduce((s, it) => s + Number(it.amount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transaksi Donasi</h1>
          <p className="text-sm text-slate-500">
            {formatNumber(total)} transaksi • Total ({statusFilter || 'Aktif tanpa VOID'}):{' '}
            <b className="text-slate-900">{formatRupiah(totalAmount)}</b>
          </p>
          {user?.roles.some((r) => r.code === 'CASHIER_COUNTER') &&
            !user.roles.some((r) =>
              ['SUPER_ADMIN', 'BRANCH_ADMIN', 'FINANCE_RECON', 'APPROVAL_TEAM', 'EXECUTIVE_VIEWER'].includes(r.code)
            ) && (
              <p className="mt-1 text-xs text-orange-700">
                Menampilkan hanya donasi yang Anda input sendiri.
              </p>
            )}
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('export.excel') && (
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
          )}
          <button
            onClick={openReportPdf}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Cetak Laporan PDF
          </button>
          {hasPermission('donations.create') && (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              <Plus className="h-4 w-4" /> Input Donasi Baru
            </button>
          )}
        </div>
      </div>

      {/* Status Workflow Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'Semua Status', count: Object.values(statusCounts).reduce((a, b) => a + b, 0) },
          { key: 'NEW', label: 'NEW', count: statusCounts.NEW || 0 },
          { key: 'REQUEST_VOID', label: 'REQUEST VOID', count: statusCounts.REQUEST_VOID || 0 },
          { key: 'REQUEST_SETTLE', label: 'REQUEST SETTLE', count: statusCounts.REQUEST_SETTLE || 0 },
          { key: 'REQUEST_RECLASSIFY', label: 'Menunggu Approval RikLas', count: statusCounts.REQUEST_RECLASSIFY || 0 },
          { key: 'SETTLE', label: 'SETTLE', count: statusCounts.SETTLE || 0 },
          { key: 'VOID', label: 'VOID', count: statusCounts.VOID || 0 },
        ].map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              onClick={() => {
                setStatusFilter(pill.key);
                setPage(1);
                load(1, { status: pill.key });
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{pill.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                  active
                    ? 'bg-orange-700 text-white'
                    : pill.key === 'REQUEST_VOID' && pill.count > 0
                    ? 'bg-amber-100 text-amber-800'
                    : pill.key === 'REQUEST_SETTLE' && pill.count > 0
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {formatNumber(pill.count)}
              </span>
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          load(1);
        }}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Donatur / No. Kwitansi / Bukti</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama donatur, Hamba Allah, kode, no. kwitansi..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Donasi Min (Rp)</label>
            <input
              type="number"
              min={0}
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Donasi Maks (Rp)</label>
            <input
              type="number"
              min={0}
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              placeholder="Tanpa batas"
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Jenis Donasi</label>
            <select
              value={fundCategoryFilter}
              onChange={(e) => {
                const next = e.target.value;
                setFundCategoryFilter(next);
                setFundTypeFilter('');
                setCampaignFilter('');
                setPage(1);
                load(1, { fundCategory: next, fundTypeId: '', campaignId: '' });
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Semua Jenis Donasi</option>
              {fundCategories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Akad (PSAK 109)</label>
            <select
              value={fundTypeFilter}
              onChange={(e) => {
                const next = e.target.value;
                setFundTypeFilter(next);
                setCampaignFilter('');
                setPage(1);
                load(1, { fundTypeId: next, campaignId: '' });
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Semua Akad</option>
              {filteredFundTypes.map((ft: any) => (
                <option key={ft.id} value={ft.id}>{ft.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Campaign / Program</label>
            <select
              value={campaignFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCampaignFilter(next);
                setPage(1);
                load(1, { campaignId: next });
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Semua Campaign</option>
              {filteredCampaigns.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Counter &amp; Tipe</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={counterFilter}
                onChange={(e) => {
                  setCounterFilter(e.target.value);
                  setPage(1);
                  load(1, { counterId: e.target.value });
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
                title="Filter Counter"
              >
                <option value="">Counter</option>
                {masters.counters.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={anonFilter}
                onChange={(e) => {
                  setAnonFilter(e.target.value);
                  setPage(1);
                  load(1, { isAnonymous: e.target.value });
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
                title="Tipe Donatur"
              >
                <option value="">Tipe</option>
                <option value="false">Terdaftar</option>
                <option value="true">Anonim</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" /> Filter
            </button>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
                setAnonFilter('');
                setCounterFilter('');
                setDateFrom('');
                setDateTo('');
                setFundCategoryFilter('');
                setFundTypeFilter('');
                setCampaignFilter('');
                setMinAmount('');
                setMaxAmount('');
                setPage(1);
                load(1, {
                  search: '',
                  status: '',
                  isAnonymous: '',
                  counterId: '',
                  dateFrom: '',
                  dateTo: '',
                  fundCategory: '',
                  fundTypeId: '',
                  campaignId: '',
                  minAmount: '',
                  maxAmount: '',
                });
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title="Reset semua filter"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kwitansi & Tanggal</th>
                <th className="px-4 py-3">Donatur</th>
                <th className="px-4 py-3">Akad & Campaign</th>
                <th className="px-4 py-3">Lokasi Counter / Kanal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Memuat data donasi...</td></tr>
              ) : (
                items.map((d) => {
                  const badge = STATUS_BADGE[d.status] || { label: d.status, cls: 'bg-slate-100 text-slate-700' };
                  const isVoid = d.status === 'VOID';
                  return (
                    <tr key={d.id} className={`hover:bg-slate-50 ${isVoid ? 'opacity-65 bg-red-50/30' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-800">{d.receiptNumber}</div>
                        <div className="text-xs text-slate-400">{formatDate(d.donationDate)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {d.isAnonymous ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Hamba Allah (Anonim)
                          </span>
                        ) : (
                          <>
                            <div className="font-medium text-slate-900">{d.donor?.name}</div>
                            <div className="font-mono text-[11px] text-slate-400">{d.donor?.donorCode}</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {d.items.map((it: any) => (
                          <div key={it.id} className="text-slate-700">
                            <b>{it.fundType.name}</b>
                            {it.campaign ? ` — ${it.campaign.name}` : ''}
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="font-medium">{d.counter?.name || d.branch?.name}</div>
                        <div className="text-slate-400">
                          {d.paymentChannel?.name}
                          {d.bankAccount ? ` (${d.bankAccount.bankName})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {d.cashDepositItem?.cashDeposit && (
                          <div className="mt-1 font-mono text-[10px] text-indigo-700">
                            Batch: {d.cashDepositItem.cashDeposit.depositNumber}
                          </div>
                        )}
                        {(d.status === 'REQUEST_VOID' || d.status === 'VOID') && d.voidReason && (
                          <div className="mt-1 max-w-[180px] truncate text-[10px] text-red-600" title={d.voidReason}>
                            Alasan: {d.voidReason}
                          </div>
                        )}
                      </td>
                      <td className={`px-4 py-3 text-right font-bold ${isVoid ? 'line-through text-red-500' : 'text-slate-900'}`}>
                        {formatRupiah(d.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {!isVoid && (
                            <>
                              <button
                                onClick={() => openReceiptPdf(d.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
                                title="Cetak E-Kwitansi / BSZ PDF"
                              >
                                <FileText className="h-3.5 w-3.5" /> BSZ
                              </button>
                              <button
                                onClick={() => {
                                  setThermalTarget(d);
                                  setThermalWidth('80');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
                                title="Cetak Kuitansi Mode Thermal Printer"
                              >
                                <Printer className="h-3.5 w-3.5" /> Thermal
                              </button>
                              <button
                                onClick={() => {
                                  setEmailTarget(d);
                                  setEmailTo(d.isAnonymous ? '' : d.donor?.email || '');
                                  setEmailFeedback(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100"
                                title="Kirim Kuitansi PDF ke Email Donatur"
                              >
                                <Mail className="h-3.5 w-3.5" /> Email
                              </button>
                            </>
                          )}

                          {d.status === 'NEW' && hasPermission('donations.request_void') && (
                            <button
                              onClick={() => {
                                setReqVoidTarget(d);
                                setVoidReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              <Ban className="h-3.5 w-3.5" /> Req Void
                            </button>
                          )}

                          {d.status === 'NEW' && hasPermission('donations.settle') && d.paymentChannel?.group !== 'CASH' && (
                            <button
                              onClick={() => handleDirectSettle(d)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              title="Verifikasi Settle oleh Tim Keuangan"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Settle
                            </button>
                          )}

                          {d.status === 'REQUEST_VOID' && hasPermission('donations.approve_void') && (
                            <button
                              onClick={() => {
                                setAppVoidTarget(d);
                                setAppVoidNotes('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" /> Review Void
                            </button>
                          )}

                          {d.isAnonymous && !isVoid && hasPermission('donations.claim_anonymous') && (
                            <button
                              onClick={() => {
                                setClaimTarget(d);
                                setClaimDonor(null);
                                setDonorOptions([]);
                                setDonorQuery('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                            >
                              <UserCheck className="h-3.5 w-3.5" /> Klaim
                            </button>
                          )}

                          {!isVoid && d.status !== 'REQUEST_RECLASSIFY' && hasPermission('donations.view') && (
                            <button
                              onClick={() => {
                                setReclassifyTarget(d);
                                setReclassifyFundTypeId(d.items?.[0]?.fundType?.id?.toString() || '');
                                setReclassifyReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              title="Ajukan reklasifikasi jenis dana"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Ajukan Reklas
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>Halaman {page} • Total {formatNumber(total)} transaksi</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => { setPage(page - 1); load(page - 1); }} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Sebelumnya</button>
            <button disabled={page * 20 >= total} onClick={() => { setPage(page + 1); load(page + 1); }} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Berikutnya</button>
          </div>
        </div>
      </div>

      {/* Modal Input Donasi Multi-Akad */}
      <Modal open={createOpen} title="Input Transaksi Donasi (Status Awal: NEW)" onClose={() => setCreateOpen(false)} maxWidth="max-w-3xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800">
            Transaksi baru otomatis berstatus <b>NEW</b> dengan <i>snapshot</i> lokasi Counter permanen. Untuk menjadi <b>SETTLE</b>, transaksi tunai disetor melalui <b>Batch Setoran Kasir</b> atau transaksi transfer dicocokkan di <b>Mutasi Bank</b>.
          </div>

          <div className="flex items-center gap-2">
            <input
              id="isAnon"
              type="checkbox"
              checked={form.isAnonymous}
              onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })}
            />
            <label htmlFor="isAnon" className="text-sm font-medium text-slate-700">
              Catat sebagai Hamba Allah (Anonim / Tanpa Identitas Donatur)
            </label>
          </div>

          {!form.isAnonymous && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Cari & Pilih Donatur *</label>
              {selectedDonor ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
                  <div>
                    <b>{selectedDonor.name}</b> <span className="font-mono text-xs text-slate-500">({selectedDonor.donorCode})</span>
                  </div>
                  <button type="button" onClick={() => setSelectedDonor(null)} className="text-xs font-semibold text-red-600">Ganti</button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    value={donorQuery}
                    onChange={(e) => searchDonors(e.target.value)}
                    placeholder="Ketik minimal 2 huruf nama / kode / HP donatur..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {donorOptions.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-48 overflow-y-auto">
                      {donorOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSelectedDonor(opt);
                            setDonorOptions([]);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-orange-50"
                        >
                          <span className="font-medium text-slate-900">{opt.name}</span>
                          <span className="font-mono text-slate-400">{opt.donorCode} • {opt.phone || '-'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Donasi *</label>
              <input type="date" required value={form.donationDate} onChange={(e) => setForm({ ...form, donationDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Metode / Kanal Pembayaran *</label>
              <select required value={form.paymentChannelId} onChange={(e) => setForm({ ...form, paymentChannelId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {masters.paymentChannels.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Rekening Bank Tujuan (jika transfer)</label>
              <select value={form.bankAccountId} onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Tidak ada / Tunai --</option>
                {masters.bankAccounts.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Petugas / Fundraiser</label>
              <select value={form.fundraiserId} onChange={(e) => handleFundraiserChange(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Default User Login --</option>
                {masters.employees.map((e: any) => (
                  <option key={e.id} value={e.id}>{e.fullName} ({e.nip})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Snapshot Lokasi Counter</label>
              <select value={form.counterId} onChange={(e) => setForm({ ...form, counterId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Non-Counter / Transfer Langsung --</option>
                {masters.counters.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.branch?.name})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">No. Bukti / Referensi</label>
              <input value={form.proofNumber} onChange={(e) => setForm({ ...form, proofNumber: e.target.value })} placeholder="INV-... / No. Kwitansi Fisik" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-600">Rincian Akad / Program (Bisa Multi-Akad)</span>
              <button
                type="button"
                onClick={() => setLineItems([...lineItems, { fundTypeId: masters.fundTypes?.[0]?.id?.toString() || '', campaignId: '', amount: '', notes: '' }])}
                className="text-xs font-semibold text-orange-600 hover:underline"
              >
                + Tambah Baris Akad
              </button>
            </div>
            {lineItems.map((it, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                <select
                  required
                  value={it.fundTypeId}
                  onChange={(e) => {
                    const copy = [...lineItems];
                    copy[idx].fundTypeId = e.target.value;
                    setLineItems(copy);
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {masters.fundTypes.map((ft: any) => (
                    <option key={ft.id} value={ft.id}>{ft.name}</option>
                  ))}
                </select>
                <select
                  value={it.campaignId}
                  onChange={(e) => {
                    const copy = [...lineItems];
                    copy[idx].campaignId = e.target.value;
                    setLineItems(copy);
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="">-- Umum / Tanpa Campaign --</option>
                  {masters.campaigns
                    .filter((c: any) => !it.fundTypeId || String(c.fundTypeId) === it.fundTypeId)
                    .map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Nominal Rp"
                  value={it.amount}
                  onChange={(e) => {
                    const copy = [...lineItems];
                    copy[idx].amount = e.target.value;
                    setLineItems(copy);
                  }}
                  className="sm:col-span-3 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                {lineItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLineItems(lineItems.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 flex justify-center text-red-500 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            <div className="flex justify-end border-t border-slate-100 pt-2 text-sm font-bold text-slate-900">
              Total Kwitansi: <span className="ml-2 text-orange-600">{formatRupiah(grandTotal)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
              Simpan Donasi (NEW)
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ajukan Request Void */}
      <Modal
        open={Boolean(reqVoidTarget)}
        title={reqVoidTarget ? `Ajukan Pembatalan (Request Void) — ${reqVoidTarget.receiptNumber}` : ''}
        onClose={() => setReqVoidTarget(null)}
      >
        {reqVoidTarget && (
          <form onSubmit={handleRequestVoid} className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Transaksi <b>{reqVoidTarget.receiptNumber}</b> senilai <b>{formatRupiah(reqVoidTarget.totalAmount)}</b> akan berubah menjadi <b>REQUEST VOID</b> dan dikunci sambil menunggu persetujuan <b>Tim Approval</b>.
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Alasan Pembatalan *</label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Jelaskan alasan pembatalan (misal: salah input nominal / duplikat input)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReqVoidTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
                Kirim Request Void
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Review Approval Void (Tim Approval) */}
      <Modal
        open={Boolean(appVoidTarget)}
        title={appVoidTarget ? `Persetujuan Void — ${appVoidTarget.receiptNumber}` : ''}
        onClose={() => setAppVoidTarget(null)}
      >
        {appVoidTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
              <div>Donatur: <b>{appVoidTarget.isAnonymous ? 'Hamba Allah' : appVoidTarget.donor?.name}</b></div>
              <div>Nominal: <b>{formatRupiah(appVoidTarget.totalAmount)}</b> ({formatDate(appVoidTarget.donationDate)})</div>
              <div>Diajukan oleh: <b>{appVoidTarget.voidRequestedBy?.fullName || appVoidTarget.voidRequestedBy?.username || '-'}</b></div>
              <div>Alasan Petugas: <b>{appVoidTarget.voidReason || '-'}</b></div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Catatan Tim Approval (opsional)</label>
              <textarea
                rows={2}
                value={appVoidNotes}
                onChange={(e) => setAppVoidNotes(e.target.value)}
                placeholder="Catatan persetujuan atau alasan penolakan..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleApproveVoid(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Tolak (Kembalikan ke NEW)
              </button>
              <button
                type="button"
                onClick={() => handleApproveVoid(true)}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Setujui VOID
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Klaim Donasi Hamba Allah */}
      <Modal
        open={Boolean(claimTarget)}
        title={claimTarget ? `Klaim Donasi Anonim — ${claimTarget.receiptNumber}` : ''}
        onClose={() => setClaimTarget(null)}
      >
        {claimTarget && (
          <form onSubmit={handleClaim} className="space-y-4">
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              Nominal: <b>{formatRupiah(claimTarget.totalAmount)}</b> • Tanggal: <b>{formatDate(claimTarget.donationDate)}</b>.
              Proses klaim ini akan memindahkan kepemilikan dari <i>Hamba Allah</i> ke donatur asli dan tercatat permanen di <b>Audit Log</b>.
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Cari Donatur Pemilik Asli *</label>
              {claimDonor ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
                  <b>{claimDonor.name} ({claimDonor.donorCode})</b>
                  <button type="button" onClick={() => setClaimDonor(null)} className="text-xs text-red-600">Ganti</button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    value={donorQuery}
                    onChange={(e) => searchDonors(e.target.value)}
                    placeholder="Ketik nama / HP / kode donatur..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {donorOptions.length > 0 && (
                    <div className="mt-1 rounded-xl border border-slate-200 bg-white shadow max-h-44 overflow-y-auto">
                      {donorOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setClaimDonor(opt);
                            setDonorOptions([]);
                          }}
                          className="flex w-full justify-between px-3 py-2 text-left text-xs hover:bg-orange-50"
                        >
                          <span>{opt.name}</span>
                          <span className="font-mono text-slate-400">{opt.donorCode}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Alasan / Referensi Bukti Transfer *</label>
              <textarea
                required
                rows={2}
                value={claimNotes}
                onChange={(e) => setClaimNotes(e.target.value)}
                placeholder="Misal: Donatur mengirim bukti transfer BSI via WA tgl ..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setClaimTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button type="submit" disabled={!claimDonor} className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
                Pindahkan ke Donatur
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Cetak Kuitansi Thermal */}
      <Modal
        open={Boolean(thermalTarget)}
        title={thermalTarget ? `Cetak Kuitansi Thermal — ${thermalTarget.receiptNumber}` : ''}
        onClose={() => setThermalTarget(null)}
      >
        {thermalTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div><b>Donatur:</b> {thermalTarget.isAnonymous ? 'Hamba Allah (Anonim)' : thermalTarget.donor?.name || '-'}</div>
              <div><b>Nominal:</b> {formatRupiah(thermalTarget.totalAmount)}</div>
              <div><b>Format:</b> Kuitansi ringkas 1 kolom sesuai lebar kertas printer thermal.</div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Lebar Kertas Printer</label>
              <div className="flex gap-2">
                {(['80', '58'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setThermalWidth(w)}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      thermalWidth === w
                        ? 'border-orange-500 bg-orange-50 text-orange-700'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {w} mm (Thermal)
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Setelah halaman PDF terbuka, pilih printer thermal dan atur ukuran kertas sesuai lebar yang dipilih.
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setThermalTarget(null)} className="rounded-xl border px-4 py-2 text-xs">
                Tutup
              </button>
              <button
                type="button"
                onClick={() => openThermalPdf(thermalTarget.id, thermalWidth)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                <Printer className="h-3.5 w-3.5" /> Buka &amp; Cetak
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Kirim Email Kuitansi (BSZ PDF) */}
      <Modal
        open={Boolean(emailTarget)}
        title={emailTarget ? `Kirim Email Kuitansi — ${emailTarget.receiptNumber}` : ''}
        onClose={() => setEmailTarget(null)}
      >
        {emailTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEmailSending(true);
              setEmailFeedback(null);
              try {
                const res = await api.post(`/email-reports/donations/${emailTarget.id}/send-receipt`, {
                  toEmail: emailTo.trim(),
                });
                setEmailFeedback({ type: 'ok', text: res.data.message });
              } catch (err: any) {
                setEmailFeedback({
                  type: 'err',
                  text: err?.response?.data?.message || 'Gagal mengirim email kuitansi',
                });
              } finally {
                setEmailSending(false);
              }
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div><b>Donatur:</b> {emailTarget.isAnonymous ? 'Hamba Allah (Anonim)' : emailTarget.donor?.name || '-'}</div>
              <div><b>Nominal:</b> {formatRupiah(emailTarget.totalAmount)}</div>
              <div><b>Lampiran:</b> Kuitansi-{emailTarget.receiptNumber}.pdf (menggunakan Template Default Kuitansi)</div>
            </div>
            {emailFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  emailFeedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {emailFeedback.text}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Email Tujuan *</label>
              <input
                type="email"
                required
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="email.donatur@domain.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEmailTarget(null)} className="rounded-xl border px-4 py-2 text-xs">
                Tutup
              </button>
              <button
                type="submit"
                disabled={emailSending || !emailTo.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Mail className="h-3.5 w-3.5" /> {emailSending ? 'Mengirim...' : 'Kirim Kuitansi'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Reklasifikasi Jenis Dana */}
      <Modal
        open={Boolean(reclassifyTarget)}
        title={reclassifyTarget ? `Ubah Jenis Dana — ${reclassifyTarget.receiptNumber}` : ''}
        onClose={() => setReclassifyTarget(null)}
      >
        {reclassifyTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
              Nominal: <b>{formatRupiah(reclassifyTarget.totalAmount)}</b>. Perubahan akan membuat jurnal penyesuaian dan memperbarui jenis dana donasi.
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jenis Dana Baru *</label>
              <select
                value={reclassifyFundTypeId}
                onChange={(e) => setReclassifyFundTypeId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {masters.fundTypes.map((ft: any) => (
                  <option key={ft.id} value={ft.id}>{ft.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Alasan *</label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={reclassifyReason}
                onChange={(e) => setReclassifyReason(e.target.value)}
                placeholder="Contoh: Donatur mengonfirmasi donasi seharusnya Infak, bukan Zakat."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReclassifyTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button
                type="button"
                disabled={reclassifySaving || !reclassifyFundTypeId || reclassifyReason.trim().length < 3}
                onClick={async () => {
                  if (!reclassifyTarget) return;
                  setReclassifySaving(true);
                  try {
                    await api.post(`/donations/${reclassifyTarget.id}/reclassify-requests`, {
                      newFundTypeId: Number(reclassifyFundTypeId),
                      reason: reclassifyReason,
                    });
                    setReclassifyTarget(null);
                    load(page);
                  } catch (e: any) {
                    alert(e?.response?.data?.message || 'Gagal reklasifikasi');
                  } finally {
                    setReclassifySaving(false);
                  }
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {reclassifySaving ? 'Menyimpan...' : 'Simpan Reklasifikasi'}
              </button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  );
}
