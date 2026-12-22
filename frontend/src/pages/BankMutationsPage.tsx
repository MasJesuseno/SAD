import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Upload, Link2, UserX, Ban, CheckCircle2, Sparkles, CheckCheck, Landmark, Search, RotateCcw, FileSpreadsheet, Download } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatRupiah, todayIso } from '../utils/format';

const STATUS_STYLE: Record<string, string> = {
  UNMATCHED: 'bg-amber-100 text-amber-800',
  PARTIAL: 'bg-blue-100 text-blue-700',
  MATCHED: 'bg-emerald-100 text-emerald-700',
  IGNORED: 'bg-slate-200 text-slate-600',
};

const DONATION_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  NEW: { label: 'NEW', cls: 'bg-sky-100 text-sky-800' },
  REQUEST_VOID: { label: 'REQ VOID', cls: 'bg-amber-100 text-amber-800' },
  VOID: { label: 'VOID', cls: 'bg-red-100 text-red-700' },
  REQUEST_SETTLE: { label: 'REQ SETTLE', cls: 'bg-indigo-100 text-indigo-800' },
  SETTLE: { label: 'SETTLE', cls: 'bg-emerald-100 text-emerald-700' },
  REQUEST_RECLASSIFY: { label: 'RikLas', cls: 'bg-purple-100 text-purple-800' },
};

export function BankMutationsPage() {
  const { hasPermission } = useAuth();
  const canImport = hasPermission('mutations.import') || hasPermission('import.excel');
  const [activeTab, setActiveTab] = useState<'all' | 'tagging'>('all');
  const [items, setItems] = useState<any[]>([]);
  const [tagItems, setTagItems] = useState<any[]>([]);
  const [tagLoading, setTagLoading] = useState(false);
  const [bulkRows, setBulkRows] = useState<Record<number, { checked: boolean; donorId: string; fundTypeId: string }>>({});
  const [bulkMatching, setBulkMatching] = useState(false);
  const [summary, setSummary] = useState<any>({ unmatchedCount: 0, unmatchedAmount: 0, tagSuggestedCount: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [bankFilter, setBankFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchText, setSearchText] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [masters, setMasters] = useState<any>({ bankAccounts: [], fundTypes: [], campaigns: [] });
  const [loading, setLoading] = useState(true);

  // Modals
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [matchTarget, setMatchTarget] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [donorSuggestions, setDonorSuggestions] = useState<any[]>([]);
  const [defaultBankFundName, setDefaultBankFundName] = useState<string | null>(null);

  // Settle modal (untuk mutasi MATCHED -> ubah status donasi menjadi SETTLE)
  const [settleTarget, setSettleTarget] = useState<any>(null);
  const [settleNotes, setSettleNotes] = useState('');
  const [settleDonorMap, setSettleDonorMap] = useState<Record<number, any>>({});
  const [settleSearchMap, setSettleSearchMap] = useState<Record<number, string>>({});
  const [settleOptionsMap, setSettleOptionsMap] = useState<Record<number, any[]>>({});
  const [settling, setSettling] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [addForm, setAddForm] = useState({ bankAccountId: '', mutationDate: todayIso(), amount: '', description: '', referenceNo: '' });
  const [importTab, setImportTab] = useState<'excel' | 'csv'>('excel');
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelSkipDup, setExcelSkipDup] = useState(true);
  const [excelUploading, setExcelUploading] = useState(false);
  const [excelResult, setExcelResult] = useState<any>(null);
  const [excelError, setExcelError] = useState('');
  const [csvForm, setCsvForm] = useState({
    bankAccountId: '',
    csvText: 'tanggal,nominal,keterangan,referensi\n2026-12-17,500123,TRF INFAQ BPK AHMAD,REF001\n2026-12-17,1250000,TRF ZAKAT MAAL TANPA KONFIRMASI,REF002',
  });

  // Allocate state
  const [matchMode, setMatchMode] = useState<'new' | 'existing'>('new');
  const [donorQuery, setDonorQuery] = useState('');
  const [donorOptions, setDonorOptions] = useState<any[]>([]);
  const [selectedDonor, setSelectedDonor] = useState<any>(null);
  const [allocAmount, setAllocAmount] = useState('');
  const [allocFundTypeId, setAllocFundTypeId] = useState('');
  const [selectedDonationId, setSelectedDonationId] = useState('');

  const initBulkState = (rows: any[], fallbackFundId: string) => {
    const next: Record<number, { checked: boolean; donorId: string; fundTypeId: string }> = {};
    for (const m of rows) {
      const topDonorId = m.tagSuggestions?.[0]?.donorId ? String(m.tagSuggestions[0].donorId) : '';
      const defFund = m.bankAccount?.defaultFundTypeId
        ? String(m.bankAccount.defaultFundTypeId)
        : fallbackFundId;
      next[m.id] = {
        checked: Boolean(m.tagSuggestions?.length === 1 && topDonorId && defFund),
        donorId: topDonorId,
        fundTypeId: defFund,
      };
    }
    setBulkRows(next);
  };

  type FilterOverride = {
    status?: string;
    bankAccountId?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    minAmount?: string;
    maxAmount?: string;
  };

  const buildFilterParams = (ov: FilterOverride = {}) => {
    const ba = ov.bankAccountId !== undefined ? ov.bankAccountId : bankFilter;
    const df = ov.dateFrom !== undefined ? ov.dateFrom : dateFrom;
    const dt = ov.dateTo !== undefined ? ov.dateTo : dateTo;
    const q = ov.search !== undefined ? ov.search : searchText;
    const mn = ov.minAmount !== undefined ? ov.minAmount : minAmount;
    const mx = ov.maxAmount !== undefined ? ov.maxAmount : maxAmount;
    return {
      bankAccountId: ba || undefined,
      dateFrom: df || undefined,
      dateTo: dt || undefined,
      search: q.trim() || undefined,
      minAmount: mn !== '' ? mn : undefined,
      maxAmount: mx !== '' ? mx : undefined,
    };
  };

  const loadTaggingTab = async (ov: FilterOverride = {}, fallbackFundId = masters.fundTypes?.[0]?.id?.toString() || '') => {
    setTagLoading(true);
    try {
      const res = await api.get('/mutations', {
        params: {
          ...buildFilterParams(ov),
          onlySuggested: 'true',
          limit: 250,
        },
      });
      setTagItems(res.data.items || []);
      initBulkState(res.data.items || [], fallbackFundId);
      setSummary((prev: any) => ({ ...prev, tagSuggestedCount: (res.data.items || []).length }));
    } finally {
      setTagLoading(false);
    }
  };

  const load = async (ov: FilterOverride = {}) => {
    setLoading(true);
    try {
      const st = ov.status !== undefined ? ov.status : statusFilter;
      const res = await api.get('/mutations', {
        params: {
          ...buildFilterParams(ov),
          status: st || undefined,
          limit: 50,
        },
      });
      setItems(res.data.items);
      setSummary(res.data.summary);
    } finally {
      setLoading(false);
    }
  };

  const refreshAll = async (ov: FilterOverride = {}, fallbackFundId = masters.fundTypes?.[0]?.id?.toString() || '') => {
    await Promise.all([load(ov), loadTaggingTab(ov, fallbackFundId)]);
  };

  useEffect(() => {
    api.get('/masters/all').then((res) => {
      setMasters(res.data);
      const firstBank = res.data.bankAccounts?.[0]?.id?.toString() || '';
      const firstFund = res.data.fundTypes?.[0]?.id?.toString() || '';
      setAddForm((f) => ({ ...f, bankAccountId: firstBank }));
      setCsvForm((f) => ({ ...f, bankAccountId: firstBank }));
      setAllocFundTypeId(firstFund);
      refreshAll({}, firstFund);
    });
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/mutations', {
      ...addForm,
      bankAccountId: Number(addForm.bankAccountId),
      amount: Number(addForm.amount),
    });
    setAddOpen(false);
    setAddForm({ ...addForm, amount: '', description: '', referenceNo: '' });
    refreshAll();
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/mutations/import-csv', {
      bankAccountId: Number(csvForm.bankAccountId),
      csvText: csvForm.csvText,
    });
    setNotice(`Berhasil mengimpor ${res.data.importedCount} baris mutasi bank dari CSV!`);
    setCsvOpen(false);
    refreshAll();
  };

  const handleImportExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelFile) {
      setExcelError('Pilih file Excel (.xlsx) terlebih dahulu');
      return;
    }
    setExcelUploading(true);
    setExcelError('');
    setExcelResult(null);
    try {
      const fd = new FormData();
      fd.append('file', excelFile);
      fd.append('bankAccountId', csvForm.bankAccountId);
      fd.append('skipDuplicateRef', String(excelSkipDup));
      const res = await api.post('/mutations/import-excel', fd);
      setExcelResult(res.data);
      setExcelFile(null);
      if (res.data.importedCount > 0) {
        setNotice(res.data.message);
      }
      await refreshAll();
    } catch (err: any) {
      setExcelError(err?.response?.data?.message || 'Gagal mengimpor file Excel');
    } finally {
      setExcelUploading(false);
    }
  };

  const downloadExcelTemplate = () => {
    const token = localStorage.getItem('lazismu_token') || '';
    window.open(`/api/mutations/import-template.xlsx?token=${encodeURIComponent(token)}`, '_blank');
  };

  const openMatch = async (m: any, preselectDonor?: { id: number; donorCode: string; name: string }) => {
    setMatchTarget(m);
    const rem = Number(m.amount) - Number(m.allocatedAmount);
    setAllocAmount(String(rem));
    setSelectedDonor(preselectDonor || null);
    setDonorQuery('');
    setSelectedDonationId('');
    setDonorSuggestions([]);
    setDefaultBankFundName(m.bankAccount?.defaultFundType?.name || null);
    if (m.bankAccount?.defaultFundTypeId) {
      setAllocFundTypeId(String(m.bankAccount.defaultFundTypeId));
    } else if (masters.fundTypes?.[0]?.id) {
      setAllocFundTypeId(String(masters.fundTypes[0].id));
    }
    const res = await api.get(`/mutations/${m.id}/suggestions`);
    const existingSugs = res.data.suggestions || [];
    const tagSugs = res.data.donorSuggestions || [];
    setSuggestions(existingSugs);
    setDonorSuggestions(tagSugs);
    if (res.data.defaultFundTypeId) {
      setAllocFundTypeId(String(res.data.defaultFundTypeId));
      setDefaultBankFundName(res.data.defaultFundTypeName || m.bankAccount?.defaultFundType?.name || null);
    }
    if (preselectDonor) {
      setMatchMode('new');
    } else if (existingSugs.length > 0) {
      setMatchMode('existing');
    } else {
      setMatchMode('new');
      if (tagSugs.length === 1) {
        setSelectedDonor({
          id: tagSugs[0].donorId,
          donorCode: tagSugs[0].donorCode,
          name: tagSugs[0].donorName,
        });
      }
    }
  };

  const searchDonors = async (q: string) => {
    setDonorQuery(q);
    if (q.trim().length < 2) {
      setDonorOptions([]);
      return;
    }
    const res = await api.get('/donors', { params: { search: q, limit: 8 } });
    setDonorOptions(res.data.items);
  };

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchTarget) return;
    if (matchMode === 'existing') {
      await api.post(`/mutations/${matchTarget.id}/allocate`, {
        donationId: Number(selectedDonationId),
        allocatedAmount: Number(allocAmount),
      });
    } else {
      if (!selectedDonor) {
        alert('Pilih donatur terlebih dahulu');
        return;
      }
      await api.post(`/mutations/${matchTarget.id}/allocate`, {
        allocatedAmount: Number(allocAmount),
        createDonation: {
          donorId: selectedDonor.id,
          fundTypeId: Number(allocFundTypeId),
        },
      });
    }
    setMatchTarget(null);
    refreshAll();
  };

  const handleAssignHambaAllah = async (m: any) => {
    const rem = Number(m.amount) - Number(m.allocatedAmount);
    if (!confirm(`Tetapkan sisa mutasi sebesar ${formatRupiah(rem)} sebagai Donasi Hamba Allah (Anonim)?\n(Tetap dapat diklaim di menu Donasi bila donatur konfirmasi belakangan.)`)) {
      return;
    }
    await api.post(`/mutations/${m.id}/assign-anonymous`, {});
    refreshAll();
  };

  const handleIgnore = async (m: any) => {
    if (!confirm('Tandai mutasi ini sebagai Non-Donasi (Pindah Buku / Pendapatan Lain) sehingga dikecualikan dari laporan donasi?')) return;
    await api.patch(`/mutations/${m.id}/classify`, { classification: 'INTERNAL_TRANSFER' });
    refreshAll();
  };

  const openSettleModal = (m: any) => {
    setSettleTarget(m);
    setSettleNotes('');
    setSettleDonorMap({});
    setSettleSearchMap({});
    setSettleOptionsMap({});
    setErrorMsg('');
  };

  const searchSettleDonor = async (donationId: number, q: string) => {
    setSettleSearchMap((prev) => ({ ...prev, [donationId]: q }));
    if (q.trim().length < 2) {
      setSettleOptionsMap((prev) => ({ ...prev, [donationId]: [] }));
      return;
    }
    const res = await api.get('/donors', { params: { search: q, limit: 8 } });
    setSettleOptionsMap((prev) => ({ ...prev, [donationId]: res.data.items || [] }));
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    setSettling(true);
    setErrorMsg('');
    setNotice('');
    try {
      const donorAssignments = Object.entries(settleDonorMap)
        .filter(([, donor]) => Boolean(donor?.id))
        .map(([donationId, donor]) => ({
          donationId: Number(donationId),
          donorId: Number(donor.id),
        }));

      const res = await api.post(`/mutations/${settleTarget.id}/settle`, {
        donorAssignments: donorAssignments.length > 0 ? donorAssignments : undefined,
        notes: settleNotes.trim() || undefined,
      });
      setNotice(res.data.message || 'Status donasi berhasil diubah menjadi SETTLE.');
      setSettleTarget(null);
      refreshAll();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Gagal mengesahkan Settle donasi');
    } finally {
      setSettling(false);
    }
  };

  const selectedBulkItems = useMemo(() => {
    return tagItems.filter((m) => {
      const st = bulkRows[m.id];
      return st?.checked && st.donorId && st.fundTypeId;
    });
  }, [tagItems, bulkRows]);

  const selectedBulkTotal = useMemo(() => {
    return selectedBulkItems.reduce((sum, m) => sum + (Number(m.amount) - Number(m.allocatedAmount)), 0);
  }, [selectedBulkItems]);

  const handleBulkMatch = async () => {
    if (selectedBulkItems.length === 0) return;
    if (
      !confirm(
        `Proses Match Massal untuk ${selectedBulkItems.length} mutasi bank (total ${formatRupiah(selectedBulkTotal)})?\n\nStatus mutasi akan menjadi MATCHED dan donasi dibuat dengan status REQUEST SETTLE (siap diverifikasi Settle oleh Keuangan).`
      )
    ) {
      return;
    }
    setBulkMatching(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        items: selectedBulkItems.map((m) => ({
          mutationId: m.id,
          donorId: Number(bulkRows[m.id].donorId),
          fundTypeId: Number(bulkRows[m.id].fundTypeId),
        })),
      };
      const res = await api.post('/mutations/bulk-allocate', payload);
      setNotice(res.data.message);
      await refreshAll();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Gagal memproses Match Massal');
    } finally {
      setBulkMatching(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Buku Mutasi Bank & Rekonsiliasi</h1>
          <p className="text-sm text-slate-500">
            Menampung transaksi rekening koran terpisah dari donasi • Belum teridentifikasi:{' '}
            <b className="text-amber-700">{formatRupiah(summary.unmatchedAmount)}</b> ({summary.unmatchedCount} baris)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('export.excel') && (
            <button
              type="button"
              onClick={() => {
                const token = localStorage.getItem('lazismu_token') || '';
                const params = new URLSearchParams({ token });
                const active = buildFilterParams();
                if (statusFilter) params.set('status', statusFilter);
                Object.entries(active).forEach(([k, v]) => {
                  if (v !== undefined && v !== '') params.set(k, String(v));
                });
                window.open(`/api/mutations/export.xlsx?${params.toString()}`, '_blank');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
          )}
          {canImport && (
            <>
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                title="Unduh file Template Excel (.xlsx) untuk impor mutasi bank"
              >
                <Download className="h-4 w-4 text-orange-600" /> Template Excel
              </button>
              <button
                onClick={() => {
                  setImportTab('excel');
                  setExcelFile(null);
                  setExcelResult(null);
                  setExcelError('');
                  setCsvOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4" /> Impor Excel / CSV
              </button>
            </>
          )}
          <button
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Input Mutasi Manual
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Tabs: Semua Mutasi vs Tab Tagging (Suggest Matching & Match Massal) */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'all'
              ? 'border-orange-600 text-orange-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Landmark className="h-4 w-4" />
          <span>Semua Mutasi Bank</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('tagging');
            loadTaggingTab();
          }}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'tagging'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>Suggest Matching (Tagging)</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              tagItems.length > 0 ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {tagItems.length}
          </span>
        </button>
      </div>

      {/* Panel Filter Terpadu (berlaku untuk Tab Semua Mutasi & Tab Suggest Matching Tagging) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          refreshAll();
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
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Rekening Bank</label>
            <select
              value={bankFilter}
              onChange={(e) => {
                setBankFilter(e.target.value);
                refreshAll({ bankAccountId: e.target.value });
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Semua Rekening Bank</option>
              {masters.bankAccounts.map((b: any) => (
                <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Jumlah Min (Rp)</label>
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
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Jumlah Maks (Rp)</label>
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

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Keterangan / Berita Transfer / No. Referensi</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari keterangan, berita transfer, atau nomor referensi..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          {activeTab === 'all' && (
            <div className="w-full sm:w-56">
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Status Rekonsiliasi</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  load({ status: e.target.value });
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Semua Status</option>
                <option value="UNMATCHED">Unmatched (Belum Teridentifikasi)</option>
                <option value="PARTIAL">Partial (Sebagian Teralokasi)</option>
                <option value="MATCHED">Matched (100% Cocok)</option>
                <option value="IGNORED">Ignored (Non-Donasi)</option>
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" /> Filter
            </button>
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setBankFilter('');
                setSearchText('');
                setMinAmount('');
                setMaxAmount('');
                setStatusFilter('');
                refreshAll({
                  status: '',
                  bankAccountId: '',
                  dateFrom: '',
                  dateTo: '',
                  search: '',
                  minAmount: '',
                  maxAmount: '',
                });
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      </form>

      {activeTab === 'tagging' ? (
        <div className="space-y-4">
          {/* Toolbar Match Massal */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = { ...bulkRows };
                  for (const m of tagItems) {
                    if (next[m.id]?.donorId && next[m.id]?.fundTypeId) {
                      next[m.id] = { ...next[m.id], checked: true };
                    }
                  }
                  setBulkRows(next);
                }}
                className="rounded-lg border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-medium text-purple-800 hover:bg-purple-100"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = { ...bulkRows };
                  for (const m of tagItems) {
                    if (next[m.id]) {
                      next[m.id] = { ...next[m.id], checked: m.tagSuggestions?.length === 1 };
                    }
                  }
                  setBulkRows(next);
                }}
                className="rounded-lg border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-medium text-purple-800 hover:bg-purple-100"
              >
                Pilih Cocok Tunggal
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = { ...bulkRows };
                  for (const m of tagItems) {
                    if (next[m.id]) next[m.id] = { ...next[m.id], checked: false };
                  }
                  setBulkRows(next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Batal Pilih
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs text-purple-950">
                Dipilih: <b>{selectedBulkItems.length}</b> mutasi • Total:{' '}
                <b className="text-purple-800">{formatRupiah(selectedBulkTotal)}</b>
              </div>
              {hasPermission('mutations.reconcile') && (
                <button
                  type="button"
                  disabled={bulkMatching || selectedBulkItems.length === 0}
                  onClick={handleBulkMatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-40"
                >
                  <CheckCheck className="h-4 w-4" />
                  <span>
                    {bulkMatching ? 'Memproses Match Massal...' : `Match Massal (${selectedBulkItems.length} Mutasi)`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Tabel Tab Tagging */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3 w-10 text-center">Pilih</th>
                    <th className="px-4 py-3">Tanggal &amp; Rekening</th>
                    <th className="px-4 py-3">Berita Transfer &amp; Tag Cocok</th>
                    <th className="px-4 py-3 text-right">Sisa Nominal</th>
                    <th className="px-4 py-3">Donatur Saran</th>
                    <th className="px-4 py-3">Akad Donasi (Default Bank)</th>
                    <th className="px-4 py-3 text-right">Manual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {tagLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Memindai mutasi bank terhadap Tagging Donatur...
                      </td>
                    </tr>
                  ) : tagItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        Belum ada mutasi <b>UNMATCHED / PARTIAL</b> yang cocok dengan Tagging Donatur.
                        <br />
                        Tambahkan kata kunci di kolom <b>Tagging Mutasi Bank</b> pada menu <b>Data Donatur</b>.
                      </td>
                    </tr>
                  ) : (
                    tagItems.map((m) => {
                      const rem = Number(m.amount) - Number(m.allocatedAmount);
                      const rowState = bulkRows[m.id] || { checked: false, donorId: '', fundTypeId: '' };
                      const isAmbiguous = (m.tagSuggestions?.length || 0) > 1;
                      const matchedObj = (m.tagSuggestions || []).find(
                        (s: any) => String(s.donorId) === rowState.donorId
                      );

                      return (
                        <tr key={m.id} className={rowState.checked ? 'bg-purple-50/40' : 'hover:bg-slate-50'}>
                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={rowState.checked}
                              disabled={!rowState.donorId || !rowState.fundTypeId}
                              onChange={(e) =>
                                setBulkRows((prev) => ({
                                  ...prev,
                                  [m.id]: { ...rowState, checked: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 accent-purple-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{formatDate(m.mutationDate)}</div>
                            <div className="text-[11px] text-slate-500">
                              {m.bankAccount.bankName} • {m.bankAccount.accountNumber}
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-[260px]">
                            <div className="font-medium text-slate-800">{m.description}</div>
                            {m.referenceNo && (
                              <div className="font-mono text-[10px] text-slate-400">Ref: {m.referenceNo}</div>
                            )}
                            {matchedObj && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                                <Sparkles className="h-2.5 w-2.5" /> Cocok tag: "{matchedObj.matchedTag}"
                              </span>
                            )}
                            {isAmbiguous && (
                              <div className="mt-0.5 text-[10px] font-medium text-amber-700">
                                ⚠ {m.tagSuggestions.length} donatur cocok — pilih donatur lalu centang
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">{formatRupiah(rem)}</td>
                          <td className="px-4 py-3 min-w-[210px]">
                            <select
                              value={rowState.donorId}
                              onChange={(e) =>
                                setBulkRows((prev) => ({
                                  ...prev,
                                  [m.id]: { ...rowState, donorId: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              {(m.tagSuggestions || []).map((sg: any) => (
                                <option key={sg.donorId} value={sg.donorId}>
                                  {sg.donorName} ({sg.donorCode}) — tag: {sg.matchedTag}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 min-w-[180px]">
                            <select
                              value={rowState.fundTypeId}
                              onChange={(e) =>
                                setBulkRows((prev) => ({
                                  ...prev,
                                  [m.id]: { ...rowState, fundTypeId: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              {masters.fundTypes.map((ft: any) => (
                                <option key={ft.id} value={ft.id}>
                                  {ft.name}
                                  {m.bankAccount?.defaultFundTypeId === ft.id ? ' (Default Bank)' : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const sg = (m.tagSuggestions || []).find(
                                  (s: any) => String(s.donorId) === rowState.donorId
                                );
                                openMatch(
                                  m,
                                  sg ? { id: sg.donorId, donorCode: sg.donorCode, name: sg.donorName } : undefined
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              title="Buka modal Match manual / split / cocokkan donasi existing"
                            >
                              <Link2 className="h-3 w-3" /> Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tanggal & Rekening</th>
                <th className="px-4 py-3">Keterangan / Berita Transfer</th>
                <th className="px-4 py-3 text-right">Nominal Mutasi</th>
                <th className="px-4 py-3 text-right">Sisa Unmatched</th>
                <th className="px-4 py-3">Status & Alokasi</th>
                <th className="px-4 py-3 text-right">Aksi Rekonsiliasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">Memuat data mutasi bank...</td></tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    Belum ada data mutasi bank. Klik <b>Input Mutasi Manual</b> atau <b>Impor CSV Mutasi</b> untuk mulai merekonsiliasi.
                  </td>
                </tr>
              ) : (
                items.map((m) => {
                  const rem = Number(m.amount) - Number(m.allocatedAmount);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-slate-900">{formatDate(m.mutationDate)}</div>
                        <div className="text-slate-500">{m.bankAccount.bankName} • {m.bankAccount.accountNumber}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-slate-800">{m.description}</div>
                        {m.referenceNo && <div className="font-mono text-[11px] text-slate-400">Ref: {m.referenceNo}</div>}
                        {m.tagSuggestions?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {m.tagSuggestions.map((sg: any) => (
                              <button
                                key={sg.donorId}
                                type="button"
                                onClick={() =>
                                  openMatch(m, {
                                    id: sg.donorId,
                                    donorCode: sg.donorCode,
                                    name: sg.donorName,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800 hover:bg-purple-100"
                                title={`Klik untuk langsung Match ke ${sg.donorName} (cocok tag: "${sg.matchedTag}")`}
                              >
                                <Sparkles className="h-2.5 w-2.5 text-purple-600" />
                                <span>
                                  Saran: {sg.donorName} <span className="font-normal text-purple-600">({sg.matchedTag})</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatRupiah(m.amount)}</td>
                      <td className="px-4 py-3 text-right font-bold text-amber-700">{formatRupiah(rem)}</td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${STATUS_STYLE[m.reconciliationStatus]}`}>
                          {m.reconciliationStatus}
                        </span>
                        {m.allocations?.map((al: any) => {
                          const donSt = DONATION_STATUS_BADGE[al.donation.status] || {
                            label: al.donation.status,
                            cls: 'bg-slate-100 text-slate-600',
                          };
                          return (
                            <div key={al.id} className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-slate-600">
                              <span>
                                → <span className="font-mono">{al.donation.receiptNumber}</span> (
                                {al.donation.isAnonymous ? 'Hamba Allah' : al.donation.donor?.name})
                              </span>
                              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${donSt.cls}`}>
                                {donSt.label}
                              </span>
                            </div>
                          );
                        })}
                        {m.cashDeposit && (
                          <div className="mt-1 text-[11px] text-emerald-700">→ Batch Tunai {m.cashDeposit.depositNumber}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {(m.reconciliationStatus === 'UNMATCHED' || m.reconciliationStatus === 'PARTIAL') && (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              onClick={() => openMatch(m)}
                              className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                            >
                              <Link2 className="h-3.5 w-3.5" /> Match / Alokasi
                            </button>
                            <button
                              onClick={() => handleAssignHambaAllah(m)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
                              title="Tutup buku sebagai Hamba Allah"
                            >
                              <UserX className="h-3.5 w-3.5" /> Hamba Allah
                            </button>
                            {m.reconciliationStatus === 'UNMATCHED' && (
                              <button
                                onClick={() => handleIgnore(m)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                                title="Tandai Non-Donasi / Pindah Buku"
                              >
                                <Ban className="h-3.5 w-3.5" /> Non-Donasi
                              </button>
                            )}
                          </div>
                        )}
                        {m.reconciliationStatus === 'MATCHED' && m.allocations?.length > 0 && (() => {
                          const activeAllocs = m.allocations.filter((al: any) => al.donation.status !== 'VOID');
                          const hasUnsettled = activeAllocs.some((al: any) => al.donation.status !== 'SETTLE');
                          if (hasUnsettled) {
                            return hasPermission('donations.settle') ? (
                              <button
                                onClick={() => openSettleModal(m)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                                title="Sahkan donasi masuk ke keuangan dan ubah status donasi menjadi SETTLE"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Settle Donasi
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                                Menunggu Settle Keuangan
                              </span>
                            );
                          }
                          return (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Donasi Settled
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Modal Input Manual */}
      <Modal open={addOpen} title="Input Mutasi Kredit Bank" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Rekening Bank *</label>
            <select required value={addForm.bankAccountId} onChange={(e) => setAddForm({ ...addForm, bankAccountId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              {masters.bankAccounts.map((b: any) => (
                <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Mutasi *</label>
              <input type="date" required value={addForm.mutationDate} onChange={(e) => setAddForm({ ...addForm, mutationDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nominal Masuk (Rp) *</label>
              <input type="number" required min={1} value={addForm.amount} onChange={(e) => setAddForm({ ...addForm, amount: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Berita Transfer / Keterangan Bank *</label>
            <input required value={addForm.description} onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">No. Referensi Bank</label>
            <input value={addForm.referenceNo} onChange={(e) => setAddForm({ ...addForm, referenceNo: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan Mutasi</button>
          </div>
        </form>
      </Modal>

      {/* Modal Impor Excel / CSV Mutasi Bank */}
      <Modal open={csvOpen} title="Impor Mutasi Bank (Excel / CSV)" onClose={() => setCsvOpen(false)}>
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setImportTab('excel')}
              className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                importTab === 'excel'
                  ? 'border-orange-600 bg-orange-50 text-orange-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Upload File Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => setImportTab('csv')}
              className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                importTab === 'csv'
                  ? 'border-orange-600 bg-orange-50 text-orange-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Tempel Teks CSV
            </button>
          </div>

          {importTab === 'excel' ? (
            <form onSubmit={handleImportExcel} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900">
                <span>Belum punya format Excel-nya? Unduh template resmi (berisi kolom Tanggal, Nominal, Keterangan, No. Referensi).</span>
                <button
                  type="button"
                  onClick={downloadExcelTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  <Download className="h-3.5 w-3.5" /> Unduh Template (.xlsx)
                </button>
              </div>

              {excelError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {excelError}
                </div>
              )}

              {excelResult && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-0.5">
                  <div className="font-semibold">Hasil Impor Excel ({excelResult.batchCode}):</div>
                  <div>• Berhasil diimpor: <b>{excelResult.importedCount}</b> baris ({formatRupiah(excelResult.totalAmount || 0)})</div>
                  <div>• Duplikat No. Referensi dilewati: <b>{excelResult.skippedDuplicate || 0}</b> baris</div>
                  {excelResult.skippedInvalid > 0 && (
                    <div>• Baris nominal/tanggal tidak valid dilewati: <b>{excelResult.skippedInvalid}</b> baris</div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Rekening Bank Tujuan *</label>
                <select
                  required
                  value={csvForm.bankAccountId}
                  onChange={(e) => setCsvForm({ ...csvForm, bankAccountId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {masters.bankAccounts.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Pilih File Excel (.xlsx, maks. 10 MB) *</label>
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excelSkipDup}
                  onChange={(e) => setExcelSkipDup(e.target.checked)}
                />
                Lewati otomatis jika No. Referensi sudah pernah diimpor pada rekening ini
              </label>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCsvOpen(false)} className="rounded-xl border px-4 py-2 text-sm">
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!excelFile || excelUploading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
                >
                  <Upload className="h-4 w-4" />
                  <span>{excelUploading ? 'Mengimpor Excel...' : 'Impor File Excel'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleImportCsv} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Rekening Bank *</label>
                <select required value={csvForm.bankAccountId} onChange={(e) => setCsvForm({ ...csvForm, bankAccountId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {masters.bankAccounts.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tempel Isi CSV (kolom: tanggal, nominal, keterangan, referensi)</label>
                <textarea rows={7} required value={csvForm.csvText} onChange={(e) => setCsvForm({ ...csvForm, csvText: e.target.value })} className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCsvOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
                <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Impor CSV Sekarang</button>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* Modal Match / Alokasi Mutasi */}
      <Modal open={Boolean(matchTarget)} title="Alokasi / Cocokkan Mutasi Bank ke Donasi" onClose={() => setMatchTarget(null)}>
        {matchTarget && (
          <form onSubmit={handleAllocate} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              <div className="font-semibold text-slate-900">{matchTarget.description}</div>
              <div className="mt-1 text-slate-600">
                Total Mutasi: <b>{formatRupiah(matchTarget.amount)}</b> • Sisa belum teralokasi:{' '}
                <b className="text-amber-700">{formatRupiah(Number(matchTarget.amount) - Number(matchTarget.allocatedAmount))}</b>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMatchMode('new')}
                className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${matchMode === 'new' ? 'border-orange-600 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600'}`}
              >
                Buat Donasi Baru & Alokasi (bisa dipecah / split)
              </button>
              <button
                type="button"
                onClick={() => setMatchMode('existing')}
                className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${matchMode === 'existing' ? 'border-orange-600 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600'}`}
              >
                Cocokkan Donasi Existing ({suggestions.length} saran)
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Nominal yang Dialokasikan (Rp) *</label>
              <input type="number" required min={1} value={allocAmount} onChange={(e) => setAllocAmount(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>

            {matchMode === 'existing' ? (
              <div>
                <label className="mb-1 block text-xs font-medium">Pilih Donasi yang Cocok</label>
                {suggestions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-500">
                    Tidak ada donasi existing dengan nominal persis dalam rentang ±7 hari. Gunakan tab "Buat Donasi Baru".
                  </div>
                ) : (
                  <select required value={selectedDonationId} onChange={(e) => setSelectedDonationId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Pilih Transaksi Donasi --</option>
                    {suggestions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.matchedTag ? `★ [Tag: ${s.matchedTag}] ` : ''}
                        {s.receiptNumber} — {s.donor?.name || 'Hamba Allah'} ({formatRupiah(s.totalAmount)})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {donorSuggestions.length > 0 && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-900">
                      <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                      <span>Suggest Matching dari Tagging Donatur ({donorSuggestions.length} cocok)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {donorSuggestions.map((sg) => {
                        const isPicked = selectedDonor?.id === sg.donorId;
                        return (
                          <button
                            key={sg.donorId}
                            type="button"
                            onClick={() =>
                              setSelectedDonor({
                                id: sg.donorId,
                                donorCode: sg.donorCode,
                                name: sg.donorName,
                              })
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                              isPicked
                                ? 'border-purple-600 bg-purple-600 text-white font-semibold'
                                : 'border-purple-200 bg-white text-purple-900 hover:bg-purple-100'
                            }`}
                          >
                            <div>{sg.donorName} ({sg.donorCode})</div>
                            <div className={`text-[10px] ${isPicked ? 'text-purple-100' : 'text-purple-600'}`}>
                              Cocok tag: "{sg.matchedTag}"
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium">Cari & Pilih Donatur *</label>
                  {selectedDonor ? (
                    <div className="flex justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs">
                      <b>{selectedDonor.name} ({selectedDonor.donorCode})</b>
                      <button type="button" onClick={() => setSelectedDonor(null)} className="text-red-600">Ganti</button>
                    </div>
                  ) : (
                    <div>
                      <input value={donorQuery} onChange={(e) => searchDonors(e.target.value)} placeholder="Ketik nama / kode / HP / tagging donatur..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                      {donorOptions.length > 0 && (
                        <div className="mt-1 max-h-36 overflow-y-auto rounded-xl border bg-white shadow">
                          {donorOptions.map((opt) => (
                            <button key={opt.id} type="button" onClick={() => { setSelectedDonor(opt); setDonorOptions([]); }} className="flex w-full justify-between px-3 py-2 text-left text-xs hover:bg-orange-50">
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
                  <label className="mb-1 block text-xs font-medium">
                    Akad Donasi *
                    {defaultBankFundName && (
                      <span className="ml-1.5 font-normal text-orange-700">
                        (Default rekening bank: {defaultBankFundName})
                      </span>
                    )}
                  </label>
                  <select required value={allocFundTypeId} onChange={(e) => setAllocFundTypeId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    {masters.fundTypes.map((ft: any) => (
                      <option key={ft.id} value={ft.id}>{ft.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMatchTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan Alokasi</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Sahkan & Settle Donasi (dari Mutasi Bank yang sudah MATCHED) */}
      <Modal
        open={Boolean(settleTarget)}
        title="Sahkan & Settle Donasi (Masuk Keuangan)"
        onClose={() => setSettleTarget(null)}
        maxWidth="max-w-2xl"
      >
        {settleTarget && (
          <form onSubmit={handleConfirmSettle} className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-1">
              <div className="font-semibold">
                {settleTarget.bankAccount?.bankName} ({settleTarget.bankAccount?.accountNumber}) — {formatDate(settleTarget.mutationDate)}
              </div>
              <div className="text-emerald-800">{settleTarget.description}</div>
              <div>
                Nominal Mutasi: <b>{formatRupiah(settleTarget.amount)}</b> (Status: <b>MATCHED</b>)
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">Daftar Donasi yang Akan Disahkan ke Status SETTLE:</div>
              {(settleTarget.allocations || [])
                .filter((al: any) => al.donation.status !== 'VOID')
                .map((al: any) => {
                  const don = al.donation;
                  const pickedDonor = settleDonorMap[don.id];
                  const searchVal = settleSearchMap[don.id] || '';
                  const opts = settleOptionsMap[don.id] || [];
                  const badge = DONATION_STATUS_BADGE[don.status] || { label: don.status, cls: 'bg-slate-100 text-slate-600' };

                  return (
                    <div key={al.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-semibold text-slate-900">{don.receiptNumber}</span>
                          <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="ml-2 text-slate-400">→</span>
                          <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            SETTLE
                          </span>
                        </div>
                        <div className="font-bold text-slate-900">{formatRupiah(al.allocatedAmount)}</div>
                      </div>

                      <div className="text-slate-600">
                        Donatur saat ini:{' '}
                        <b>
                          {don.isAnonymous
                            ? 'Hamba Allah (Anonim)'
                            : `${don.donor?.name || '-'} (${don.donor?.donorCode || '-'})`}
                        </b>
                      </div>

                      {don.isAnonymous && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5">
                          <div className="text-[11px] font-medium text-amber-900">
                            Opsional: Pindahkan ke donatur tertentu saat Settle (kosongkan bila tetap Hamba Allah)
                          </div>
                          {pickedDonor ? (
                            <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs">
                              <span>
                                Dipindahkan ke: <b>{pickedDonor.name}</b> ({pickedDonor.donorCode})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettleDonorMap((prev) => {
                                    const copy = { ...prev };
                                    delete copy[don.id];
                                    return copy;
                                  })
                                }
                                className="text-red-600 font-medium"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div>
                              <input
                                value={searchVal}
                                onChange={(e) => searchSettleDonor(don.id, e.target.value)}
                                placeholder="Ketik nama / kode / HP donatur tujuan..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              {opts.length > 0 && (
                                <div className="mt-1 max-h-32 overflow-y-auto rounded-lg border bg-white shadow">
                                  {opts.map((opt: any) => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        setSettleDonorMap((prev) => ({ ...prev, [don.id]: opt }));
                                        setSettleOptionsMap((prev) => ({ ...prev, [don.id]: [] }));
                                      }}
                                      className="flex w-full justify-between px-2.5 py-1.5 text-left text-xs hover:bg-orange-50"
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
                      )}
                    </div>
                  );
                })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Catatan Pengesahan Keuangan (opsional)</label>
              <input
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
                placeholder="Misal: Dana sudah diverifikasi masuk rekening koran BSI"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-xl border px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={settling}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{settling ? 'Mengesahkan...' : 'Sahkan & Ubah Status Jadi SETTLE'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
