import React, { useEffect, useState } from 'react';
import { Plus, Search, Eye, PhoneCall, Pencil, HeartHandshake, Trash2, Upload, Printer, Mail, FileSpreadsheet } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatNumber, formatRupiah, todayIso } from '../utils/format';

interface DonorItem {
  id: number;
  donorCode: string;
  name: string;
  donorType: 'INDIVIDUAL' | 'CORPORATE';
  phone: string | null;
  email: string | null;
  homeCity: string | null;
  npwz: string | null;
  bankTagging?: string | null;
  emailOptOut?: boolean;
  branch?: { id: number; name: string };
  priority?: { code: string; name: string } | null;
  _count: { donations: number; interactionLogs: number };
}

const DONATION_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  NEW: { label: 'NEW', cls: 'bg-sky-100 text-sky-800' },
  REQUEST_VOID: { label: 'REQUEST VOID', cls: 'bg-amber-100 text-amber-800' },
  VOID: { label: 'VOID', cls: 'bg-red-100 text-red-700' },
  REQUEST_SETTLE: { label: 'REQUEST SETTLE', cls: 'bg-indigo-100 text-indigo-800' },
  SETTLE: { label: 'SETTLE', cls: 'bg-emerald-100 text-emerald-700' },
  REQUEST_RECLASSIFY: { label: 'Menunggu Approval RikLas', cls: 'bg-purple-100 text-purple-800' },
};

const EMPTY_DONOR_FORM = {
  name: '',
  donorType: 'INDIVIDUAL',
  phone: '',
  email: '',
  homeAddress: '',
  homeCity: '',
  npwz: '',
  npwp: '',
  bankTagging: '',
  emailOptOut: false,
  branchId: '',
  priorityId: '',
  dataSourceId: '',
};

export function DonorsPage() {
  const { user, hasPermission } = useAuth();
  const canImportDonor = hasPermission('import.excel');
  const [items, setItems] = useState<DonorItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Create / Edit Donor Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingDonor, setEditingDonor] = useState<DonorItem | null>(null);
  const [form, setForm] = useState(EMPTY_DONOR_FORM);
  const [duplicates, setDuplicates] = useState<any[]>([]);

  // Quick Donate Modal
  const [donateDonor, setDonateDonor] = useState<DonorItem | null>(null);
  const [donForm, setDonForm] = useState({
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

  // Profile 360 Modal
  const [profile, setProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileFilter, setProfileFilter] = useState({
    dateFrom: `${new Date().getFullYear()}-01-01`,
    dateTo: todayIso(),
    fundTypeId: '',
    campaignId: '',
  });
  const [logText, setLogText] = useState('');
  const [receiptEmailSendingId, setReceiptEmailSendingId] = useState<number | null>(null);

  // Cetak Kuitansi Thermal modal (dari Profil 360)
  const [thermalTarget, setThermalTarget] = useState<any>(null);
  const [thermalWidth, setThermalWidth] = useState<'80' | '58'>('80');

  // Import CSV Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importForm, setImportForm] = useState({
    branchId: '',
    dataSourceId: '',
    skipDuplicatePhone: true,
    csvText: 'nama,tipe,hp,email,kota,alamat,npwz\nAhmad Fauzi,INDIVIDUAL,081234560001,ahmad@example.com,Jakarta,Jl. Menteng Raya No. 1,\nPT Amanah Sejahtera,CORPORATE,081234560002,csr@amanah.co.id,Bandung,Jl. Asia Afrika No. 10,',
  });
  const [importResult, setImportResult] = useState<any>(null);

  const [masters, setMasters] = useState<any>({
    branches: [],
    counters: [],
    priorities: [],
    dataSources: [],
    fundTypes: [],
    campaigns: [],
    paymentChannels: [],
    bankAccounts: [],
    employees: [],
  });

  const load = async (p = page, q = search) => {
    setLoading(true);
    try {
      const res = await api.get('/donors', { params: { page: p, limit: 20, search: q } });
      setItems(res.data.items);
      setTotal(res.data.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/masters/all').then((res) => {
      setMasters(res.data);
      const defChannel = res.data.paymentChannels?.[0]?.id?.toString() || '';
      const defFund = res.data.fundTypes?.[0]?.id?.toString() || '';
      setDonForm((f) => ({
        ...f,
        paymentChannelId: defChannel,
        fundraiserId: user?.employee?.id?.toString() || '',
        counterId: (user?.currentCounter?.id ?? user?.employee?.currentCounterId)?.toString() || '',
      }));
      setLineItems([{ fundTypeId: defFund, campaignId: '', amount: '', notes: '' }]);
    });
    load(1, '');
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load(1, search);
  };

  const checkDup = async (phone: string) => {
    if (phone.replace(/\D/g, '').length < 8) {
      setDuplicates([]);
      return;
    }
    const res = await api.get('/donors/check-duplicate', { params: { phone } });
    const list = (res.data.duplicates || []).filter((dup: any) => dup.id !== editingDonor?.id);
    setDuplicates(list);
  };

  const openCreateModal = () => {
    setEditingDonor(null);
    setForm(EMPTY_DONOR_FORM);
    setDuplicates([]);
    setFormOpen(true);
  };

  const openEditModal = async (d: DonorItem) => {
    const res = await api.get(`/donors/${d.id}`);
    const full = res.data.donor;
    setEditingDonor(d);
    setDuplicates([]);
    setForm({
      name: full.name || '',
      donorType: full.donorType || 'INDIVIDUAL',
      phone: full.phone || '',
      email: full.email || '',
      homeAddress: full.homeAddress || '',
      homeCity: full.homeCity || '',
      npwz: full.npwz || '',
      npwp: full.npwp || '',
      bankTagging: full.bankTagging || '',
      emailOptOut: Boolean(full.emailOptOut),
      branchId: full.branchId ? String(full.branchId) : '',
      priorityId: full.priorityId ? String(full.priorityId) : '',
      dataSourceId: full.dataSourceId ? String(full.dataSourceId) : '',
    });
    setFormOpen(true);
  };

  const handleSaveDonor = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      branchId: form.branchId ? Number(form.branchId) : undefined,
      priorityId: form.priorityId ? Number(form.priorityId) : null,
      dataSourceId: form.dataSourceId ? Number(form.dataSourceId) : null,
    };

    if (editingDonor) {
      await api.put(`/donors/${editingDonor.id}`, payload);
    } else {
      await api.post('/donors', payload);
    }
    setFormOpen(false);
    setEditingDonor(null);
    setForm(EMPTY_DONOR_FORM);
    setDuplicates([]);
    load(editingDonor ? page : 1, search);
  };

  const openDonateModal = (d: DonorItem) => {
    setDonateDonor(d);
    setDonForm({
      donationDate: todayIso(),
      paymentChannelId: masters.paymentChannels?.[0]?.id?.toString() || '',
      bankAccountId: '',
      fundraiserId: user?.employee?.id?.toString() || '',
      counterId: user?.employee?.currentCounterId?.toString() || '',
      proofNumber: '',
      notes: '',
    });
    setLineItems([
      { fundTypeId: masters.fundTypes?.[0]?.id?.toString() || '', campaignId: '', amount: '', notes: '' },
    ]);
  };

  const handleFundraiserChange = (empId: string) => {
    const emp = masters.employees.find((e: any) => String(e.id) === empId);
    setDonForm((f) => ({
      ...f,
      fundraiserId: empId,
      counterId: emp?.currentCounterId ? String(emp.currentCounterId) : f.counterId,
    }));
  };

  const handleCreateDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donateDonor) return;
    const res = await api.post('/donations', {
      donorId: donateDonor.id,
      isAnonymous: false,
      donationDate: donForm.donationDate,
      paymentChannelId: Number(donForm.paymentChannelId),
      bankAccountId: donForm.bankAccountId ? Number(donForm.bankAccountId) : null,
      fundraiserId: donForm.fundraiserId ? Number(donForm.fundraiserId) : null,
      counterId: donForm.counterId ? Number(donForm.counterId) : null,
      proofNumber: donForm.proofNumber || null,
      notes: donForm.notes || null,
      items: lineItems.map((it) => ({
        fundTypeId: Number(it.fundTypeId),
        campaignId: it.campaignId ? Number(it.campaignId) : null,
        amount: Number(it.amount),
        notes: it.notes || null,
      })),
    });
    setDonateDonor(null);
    load(page, search);
    if (confirm(`Donasi berhasil disimpan (${res.data.receiptNumber}). Cetak Kuitansi Thermal sekarang?`)) {
      setThermalTarget(res.data);
      setThermalWidth('80');
    }
  };

  const fetchProfile = async (
    id: number,
    flt: { dateFrom: string; dateTo: string; fundTypeId: string; campaignId: string }
  ) => {
    setProfileLoading(true);
    try {
      const res = await api.get(`/donors/${id}`, {
        params: {
          ...(flt.dateFrom ? { dateFrom: flt.dateFrom } : {}),
          ...(flt.dateTo ? { dateTo: flt.dateTo } : {}),
          ...(flt.fundTypeId ? { fundTypeId: flt.fundTypeId } : {}),
          ...(flt.campaignId ? { campaignId: flt.campaignId } : {}),
        },
      });
      setProfile(res.data);
    } finally {
      setProfileLoading(false);
    }
  };

  const openProfile = async (id: number) => {
    const defaultFlt = {
      dateFrom: `${new Date().getFullYear()}-01-01`,
      dateTo: todayIso(),
      fundTypeId: '',
      campaignId: '',
    };
    setProfileFilter(defaultFlt);
    await fetchProfile(id, defaultFlt);
  };

  const addInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !logText.trim()) return;
    await api.post(`/donors/${profile.donor.id}/interactions`, {
      channel: 'WHATSAPP',
      activity: 'Follow-up Donatur',
      result: logText,
    });
    setLogText('');
    fetchProfile(profile.donor.id, profileFilter);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/donors/import-csv', {
      branchId: importForm.branchId ? Number(importForm.branchId) : undefined,
      dataSourceId: importForm.dataSourceId ? Number(importForm.dataSourceId) : null,
      skipDuplicatePhone: importForm.skipDuplicatePhone,
      csvText: importForm.csvText,
    });
    setImportResult(res.data);
    load(1, search);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportForm((f) => ({ ...f, csvText: reader.result as string }));
      }
    };
    reader.readAsText(file);
  };

  const openDonorStatementPdf = () => {
    if (!profile) return;
    const token = localStorage.getItem('lazismu_token') || '';
    const params = new URLSearchParams({ token });
    if (profileFilter.dateFrom) params.set('dateFrom', profileFilter.dateFrom);
    if (profileFilter.dateTo) params.set('dateTo', profileFilter.dateTo);
    if (profileFilter.fundTypeId) params.set('fundTypeId', profileFilter.fundTypeId);
    if (profileFilter.campaignId) params.set('campaignId', profileFilter.campaignId);
    window.open(`/api/donors/${profile.donor.id}/statement.pdf?${params.toString()}`, '_blank');
  };

  const grandTotal = lineItems.reduce((s, it) => s + Number(it.amount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Donatur</h1>
          <p className="text-sm text-slate-500">Total {formatNumber(total)} donatur terdaftar dengan profil 360° & riwayat transaksi</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('export.excel') && (
            <button
              type="button"
              onClick={() => {
                const token = localStorage.getItem('lazismu_token') || '';
                const params = new URLSearchParams({ token });
                if (search.trim()) params.set('search', search.trim());
                window.open(`/api/donors/export.xlsx?${params.toString()}`, '_blank');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" /> Export Excel
            </button>
          )}
          {canImportDonor && (
            <button
              onClick={() => {
                setImportResult(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" /> Impor CSV
            </button>
          )}
          {hasPermission('donors.manage') && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-orange-700"
            >
              <Plus className="h-4 w-4" /> Tambah Donatur
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, kode donatur, HP, email, NPWZ, tagging bank..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-orange-500 focus:outline-none"
          />
        </div>
        <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800">
          Cari
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Donatur</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">HP / Email</th>
                <th className="px-4 py-3">Kota / Cabang</th>
                <th className="px-4 py-3 text-center">Donasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">Memuat data donatur...</td>
                </tr>
              ) : (
                items.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{d.donorCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{d.name}</div>
                      {d.npwz && <div className="text-xs text-slate-400">NPWZ: {d.npwz}</div>}
                      {d.bankTagging && (
                        <div className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800 border border-orange-200/70">
                          Tag Bank: {d.bankTagging}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          d.donorType === 'CORPORATE'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {d.donorType === 'CORPORATE' ? 'Korporasi' : 'Perorangan'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{d.phone || '-'}</div>
                      <div className="text-slate-400">{d.email || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{d.homeCity || '-'}</div>
                      <div className="text-slate-400">{d.branch?.name}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                        {d._count.donations}x
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {hasPermission('donations.create') && (
                          <button
                            onClick={() => openDonateModal(d)}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                          >
                            <HeartHandshake className="h-3.5 w-3.5" /> Donasi
                          </button>
                        )}
                        {hasPermission('donors.manage') && (
                          <button
                            onClick={() => openEditModal(d)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                        )}
                        <button
                          onClick={() => openProfile(d.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> Profil 360°
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>Halaman {page} • Total {formatNumber(total)} data</span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
                load(page - 1, search);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              disabled={page * 20 >= total}
              onClick={() => {
                setPage(page + 1);
                load(page + 1, search);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Modal Tambah / Edit Donatur */}
      <Modal
        open={formOpen}
        title={editingDonor ? `Edit Donatur — ${editingDonor.donorCode}` : 'Tambah Donatur Baru'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveDonor} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap / Lembaga *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tipe Donatur</label>
              <select
                value={form.donorType}
                onChange={(e) => setForm({ ...form, donorType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="INDIVIDUAL">Perorangan</option>
                <option value="CORPORATE">Korporasi / Lembaga</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">No. HP / WhatsApp</label>
              <input
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value });
                  checkDup(e.target.value);
                }}
                placeholder="0812..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {duplicates.length > 0 && (
              <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <div className="font-semibold">Peringatan Potensi Duplikat HP:</div>
                {duplicates.map((dup) => (
                  <div key={dup.id}>• {dup.donorCode} — {dup.name} ({dup.phone})</div>
                ))}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.emailOptOut}
                  onChange={(e) => setForm({ ...form, emailOptOut: e.target.checked })}
                />
                Berhenti berlangganan email (opt-out)
              </label>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kota</label>
              <input
                value={form.homeCity}
                onChange={(e) => setForm({ ...form, homeCity: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">NPWZ</label>
              <input
                value={form.npwz}
                onChange={(e) => setForm({ ...form, npwz: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">NPWP</label>
              <input
                value={form.npwp}
                onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Cabang</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Cabang default user</option>
                {masters.branches.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Prioritas / Kategori</label>
              <select
                value={form.priorityId}
                onChange={(e) => setForm({ ...form, priorityId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Prioritas --</option>
                {masters.priorities.map((p: any) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tagging Mutasi Bank (untuk Suggest Matching Otomatis)
              </label>
              <input
                value={form.bankTagging}
                onChange={(e) => setForm({ ...form, bankTagging: e.target.value })}
                placeholder="Contoh: DELTASINDO, PT DELTA, SITI AMINAH (pisahkan dengan koma)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Isi nama singkat / berita transfer / nama rekening pengirim yang sering muncul di mutasi bank (minimal 3 huruf per tag, pisahkan dengan koma).
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Rumah</label>
              <textarea
                rows={2}
                value={form.homeAddress}
                onChange={(e) => setForm({ ...form, homeAddress: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
              Batal
            </button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
              {editingDonor ? 'Simpan Perubahan' : 'Simpan Donatur'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Input Donasi Langsung dari Baris Donatur */}
      <Modal
        open={Boolean(donateDonor)}
        title={donateDonor ? `Input Donasi — ${donateDonor.name}` : ''}
        onClose={() => setDonateDonor(null)}
        maxWidth="max-w-3xl"
      >
        {donateDonor && (
          <form onSubmit={handleCreateDonation} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
              <div>
                Donatur: <b className="text-sm">{donateDonor.name}</b>{' '}
                <span className="font-mono text-emerald-700">({donateDonor.donorCode})</span>
              </div>
              <div className="text-emerald-700">{donateDonor.phone || '-'}</div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Tanggal Donasi *</label>
                <input
                  type="date"
                  required
                  value={donForm.donationDate}
                  onChange={(e) => setDonForm({ ...donForm, donationDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Metode / Kanal Pembayaran *</label>
                <select
                  required
                  value={donForm.paymentChannelId}
                  onChange={(e) => setDonForm({ ...donForm, paymentChannelId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {masters.paymentChannels.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Rekening Bank Tujuan (jika transfer)</label>
                <select
                  value={donForm.bankAccountId}
                  onChange={(e) => setDonForm({ ...donForm, bankAccountId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Tidak ada / Tunai --</option>
                  {masters.bankAccounts.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Petugas / Fundraiser</label>
                <select
                  value={donForm.fundraiserId}
                  onChange={(e) => handleFundraiserChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Default User Login --</option>
                  {masters.employees.map((e: any) => (
                    <option key={e.id} value={e.id}>{e.fullName} ({e.nip})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Snapshot Lokasi Counter</label>
                <select
                  value={donForm.counterId}
                  onChange={(e) => setDonForm({ ...donForm, counterId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Non-Counter / Transfer Langsung --</option>
                  {masters.counters.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.branch?.name})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">No. Bukti / Referensi</label>
                <input
                  value={donForm.proofNumber}
                  onChange={(e) => setDonForm({ ...donForm, proofNumber: e.target.value })}
                  placeholder="INV-... / No. Kwitansi Fisik"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-slate-600">Rincian Akad / Program (Multi-Akad)</span>
                <button
                  type="button"
                  onClick={() =>
                    setLineItems([
                      ...lineItems,
                      { fundTypeId: masters.fundTypes?.[0]?.id?.toString() || '', campaignId: '', amount: '', notes: '' },
                    ])
                  }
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
              <button type="button" onClick={() => setDonateDonor(null)} className="rounded-xl border px-4 py-2 text-sm">
                Batal
              </button>
              <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
                Simpan Donasi
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Impor CSV Donatur */}
      <Modal
        open={importOpen}
        title="Impor Data Donatur (CSV) — Auto Kode YYYY000001"
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={handleImportCsv} className="space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
            Setiap donatur yang diimpor otomatis mendapat <b>Kode Donatur berurutan</b> sesuai tahun berjalan (format <code>YYYY000001</code>, misal <code>{new Date().getFullYear()}000001</code>).
          </div>
          {importResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="font-semibold">Hasil Impor:</div>
              <div>• Berhasil masuk: <b>{importResult.importedCount}</b> donatur</div>
              {importResult.firstCode && (
                <div>• Rentang kode donatur: <code className="font-mono font-bold">{importResult.firstCode}</code> s/d <code className="font-mono font-bold">{importResult.lastCode}</code></div>
              )}
              <div>• Dilewati karena duplikat HP: <b>{importResult.skippedDuplicate}</b> baris</div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Cabang</label>
              <select
                value={importForm.branchId}
                onChange={(e) => setImportForm({ ...importForm, branchId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Cabang default user</option>
                {masters.branches.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Upload File .csv (opsional)</label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={importForm.skipDuplicatePhone}
              onChange={(e) => setImportForm({ ...importForm, skipDuplicatePhone: e.target.checked })}
            />
            Lewati otomatis jika nomor HP sudah terdaftar
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium">Isi CSV (kolom: nama, tipe, hp, email, kota, alamat, npwz, npwp, tagging)</label>
            <textarea
              rows={6}
              required
              value={importForm.csvText}
              onChange={(e) => setImportForm({ ...importForm, csvText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className="rounded-xl border px-4 py-2 text-sm">
              Tutup
            </button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
              Mulai Impor CSV
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Profil 360 Donatur */}
      <Modal
        open={Boolean(profile)}
        title={profile ? `Profil 360° — ${profile.donor.name}` : ''}
        onClose={() => setProfile(null)}
        maxWidth="max-w-4xl"
      >
        {profile && (
          <div className="space-y-5">
            {/* Filter Profil 360: Range Tanggal (default Tahun Berjalan), Akad, Program */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchProfile(profile.donor.id, profileFilter);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Dari Tanggal</label>
                  <input
                    type="date"
                    value={profileFilter.dateFrom}
                    onChange={(e) => setProfileFilter({ ...profileFilter, dateFrom: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Sampai Tanggal</label>
                  <input
                    type="date"
                    value={profileFilter.dateTo}
                    onChange={(e) => setProfileFilter({ ...profileFilter, dateTo: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Akad (PSAK 109)</label>
                  <select
                    value={profileFilter.fundTypeId}
                    onChange={(e) =>
                      setProfileFilter({ ...profileFilter, fundTypeId: e.target.value, campaignId: '' })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Semua Akad</option>
                    {masters.fundTypes.map((ft: any) => (
                      <option key={ft.id} value={ft.id}>{ft.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Program / Campaign</label>
                  <select
                    value={profileFilter.campaignId}
                    onChange={(e) => setProfileFilter({ ...profileFilter, campaignId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Semua Program</option>
                    {masters.campaigns
                      .filter((c: any) => !profileFilter.fundTypeId || String(c.fundTypeId) === profileFilter.fundTypeId)
                      .map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const flt = {
                        dateFrom: `${new Date().getFullYear()}-01-01`,
                        dateTo: todayIso(),
                        fundTypeId: profileFilter.fundTypeId,
                        campaignId: profileFilter.campaignId,
                      };
                      setProfileFilter(flt);
                      fetchProfile(profile.donor.id, flt);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Tahun Berjalan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const flt = { dateFrom: '', dateTo: '', fundTypeId: '', campaignId: '' };
                      setProfileFilter(flt);
                      fetchProfile(profile.donor.id, flt);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Semua Periode & Program
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openDonorStatementPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                  >
                    <Printer className="h-3.5 w-3.5" /> Cetak Laporan Donasi (PDF)
                  </button>
                  <button
                    type="submit"
                    disabled={profileLoading}
                    className="rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    {profileLoading ? 'Memuat...' : 'Terapkan Filter'}
                  </button>
                </div>
              </div>
            </form>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-orange-50 p-4">
                <div className="text-xs text-orange-700">Total Donasi (Sesuai Filter)</div>
                <div className="mt-1 text-lg font-bold text-orange-900">{formatRupiah(profile.summary.totalAmount)}</div>
                {profile.lifetimeSummary && (
                  <div className="mt-1 text-[11px] text-orange-700/80">
                    Sepanjang masa: <b>{formatRupiah(profile.lifetimeSummary.totalAmount)}</b>
                  </div>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Frekuensi Donasi (Filter)</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{profile.summary.donationCount} transaksi</div>
                {profile.lifetimeSummary && (
                  <div className="mt-1 text-[11px] text-slate-400">
                    Total historis: {profile.lifetimeSummary.donationCount}x
                  </div>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Donasi Terakhir (Filter)</div>
                <div className="mt-1 text-lg font-bold text-slate-900">{formatDate(profile.summary.lastDonationDate)}</div>
                {profile.lifetimeSummary?.lastDonationDate && (
                  <div className="mt-1 text-[11px] text-slate-400">
                    Terakhir keseluruhan: {formatDate(profile.lifetimeSummary.lastDonationDate)}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 text-xs sm:grid-cols-4">
              <div><span className="text-slate-400 block">Kode Donatur</span><b>{profile.donor.donorCode}</b></div>
              <div><span className="text-slate-400 block">HP / WA</span><b>{profile.donor.phone || '-'}</b></div>
              <div><span className="text-slate-400 block">Email</span><b>{profile.donor.email || '-'}</b></div>
              <div><span className="text-slate-400 block">NPWZ</span><b>{profile.donor.npwz || '-'}</b></div>
              {profile.donor.bankTagging && (
                <div className="col-span-2 sm:col-span-4 border-t border-slate-100 pt-2">
                  <span className="text-slate-400 block">Tagging Mutasi Bank</span>
                  <span className="mt-0.5 inline-block rounded-lg bg-orange-50 px-2 py-0.5 font-semibold text-orange-800 border border-orange-200">
                    {profile.donor.bankTagging}
                  </span>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-800">Riwayat Donasi Terbaru</h4>
              <div className="max-h-52 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Kwitansi</th>
                      <th className="px-3 py-2">Tanggal</th>
                      <th className="px-3 py-2">Akad / Program</th>
                      <th className="px-3 py-2">Counter / Kanal</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Nominal</th>
                      <th className="px-3 py-2 text-right">Kuitansi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.recentDonations.map((d: any) => {
                      const badge = DONATION_STATUS_BADGE[d.status] || {
                        label: d.status,
                        cls: 'bg-slate-100 text-slate-700',
                      };
                      const isVoid = d.status === 'VOID';
                      return (
                        <tr key={d.id} className={isVoid ? 'opacity-65 bg-red-50/30' : ''}>
                          <td className="px-3 py-2 font-mono">{d.receiptNumber}</td>
                          <td className="px-3 py-2">{formatDate(d.donationDate)}</td>
                          <td className="px-3 py-2">{d.items.map((i: any) => i.campaign?.name || i.fundType.name).join(', ')}</td>
                          <td className="px-3 py-2">{d.counter?.name || d.paymentChannel?.name}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                              title={d.voidReason || undefined}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className={`px-3 py-2 text-right font-semibold ${isVoid ? 'line-through text-red-500' : ''}`}>
                            {formatRupiah(d.totalAmount)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {!isVoid ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const token = localStorage.getItem('lazismu_token') || '';
                                    window.open(`/api/donations/${d.id}/receipt.pdf?token=${encodeURIComponent(token)}`, '_blank');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-medium text-orange-700 hover:bg-orange-100"
                                  title="Cetak Kuitansi 1/2 A4 (PDF)"
                                >
                                  <Printer className="h-3 w-3" /> PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setThermalTarget(d);
                                    setThermalWidth('80');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                                  title="Cetak Kuitansi Mode Thermal Printer"
                                >
                                  <Printer className="h-3 w-3" /> Thermal
                                </button>
                                <button
                                  type="button"
                                  disabled={receiptEmailSendingId === d.id}
                                  onClick={async () => {
                                    const targetEmail = prompt(
                                      `Kirim Kuitansi ${d.receiptNumber} ke email:`,
                                      profile.donor.email || ''
                                    );
                                    if (!targetEmail || !targetEmail.trim()) return;
                                    setReceiptEmailSendingId(d.id);
                                    try {
                                      const res = await api.post(`/email-reports/donations/${d.id}/send-receipt`, {
                                        toEmail: targetEmail.trim(),
                                      });
                                      alert(res.data.message);
                                    } catch (err: any) {
                                      alert(err?.response?.data?.message || 'Gagal mengirim email kuitansi');
                                    } finally {
                                      setReceiptEmailSendingId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                  title="Kirim Kuitansi PDF ke Email Donatur"
                                >
                                  <Mail className="h-3 w-3" /> {receiptEmailSendingId === d.id ? '...' : 'Email'}
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {profile.recentDonations.length === 0 && (
                      <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-400">Belum ada transaksi donasi</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <PhoneCall className="h-4 w-4 text-orange-600" /> Catat & Riwayat Interaksi CRM
              </h4>
              <form onSubmit={addInteraction} className="mb-3 flex gap-2">
                <input
                  value={logText}
                  onChange={(e) => setLogText(e.target.value)}
                  placeholder="Catat hasil komunikasi / follow-up dengan donatur..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button type="submit" className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white">
                  Simpan Log
                </button>
              </form>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {profile.interactions.map((lg: any) => (
                  <div key={lg.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <div className="flex justify-between text-slate-500">
                      <span>{lg.channel} • {lg.employee?.fullName || lg.legacyOfficer || 'Petugas'}</span>
                      <span>{formatDate(lg.interactionAt)}</span>
                    </div>
                    <div className="mt-0.5 text-slate-800">{lg.result || lg.activity}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Cetak Kuitansi Thermal (dari Profil 360) */}
      <Modal
        open={Boolean(thermalTarget)}
        title={thermalTarget ? `Cetak Kuitansi Thermal — ${thermalTarget.receiptNumber}` : ''}
        onClose={() => setThermalTarget(null)}
      >
        {thermalTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div><b>Donatur:</b> {thermalTarget.isAnonymous ? 'Hamba Allah (Anonim)' : profile?.donor?.name || thermalTarget.donor?.name || '-'}</div>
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
                onClick={() => {
                  const token = localStorage.getItem('lazismu_token') || '';
                  window.open(
                    `/api/donations/${thermalTarget.id}/receipt-thermal.pdf?width=${thermalWidth}&token=${encodeURIComponent(token)}`,
                    '_blank'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                <Printer className="h-3.5 w-3.5" /> Buka &amp; Cetak
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
