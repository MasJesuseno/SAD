import React, { useEffect, useState } from 'react';
import { Plus, Upload, Pencil, Trash2, Eye } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatRupiah } from '../utils/format';

const STATUS_LABEL: Record<string, string> = {
  BARU: 'Baru',
  PROSES: 'Proses',
  CLOSE: 'Close',
};

export function DonationConfirmationsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [donationDateFrom, setDonationDateFrom] = useState('');
  const [donationDateTo, setDonationDateTo] = useState('');
  const [viaFilter, setViaFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  const [donors, setDonors] = useState<any[]>([]);
  const [fundTypes, setFundTypes] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);

  const [form, setForm] = useState<any>({
    inputDate: new Date().toISOString().slice(0, 10),
    donorId: '',
    donorName: '',
    phone: '',
    email: '',
    homeAddress: '',
    homeCity: '',
    homeProvince: '',
    npwz: '',
    transferDate: new Date().toISOString().slice(0, 10),
    amount: '',
    fundTypeId: '',
    paymentChannelId: '',
    bankAccountId: '',
    notes: '',
    staffNotes: '',
    status: 'BARU',
  });
  const [file, setFile] = useState<File | null>(null);
  const [donorQuery, setDonorQuery] = useState('');
  const [donorResults, setDonorResults] = useState<any[]>([]);

  const loadMasters = async () => {
    try {
      const [d, f, c, b] = await Promise.all([
        api.get('/donors', { params: { limit: 500 } }).catch(() => ({ data: { items: [] } })),
        api.get('/masters/fund-types').catch(() => ({ data: [] })),
        api.get('/masters/payment-channels').catch(() => ({ data: [] })),
        api.get('/masters/bank-accounts').catch(() => ({ data: [] })),
      ]);
      setDonors(d.data.items || d.data || []);
      setFundTypes(f.data.items || f.data || []);
      setChannels(c.data.items || c.data || []);
      setBankAccounts(b.data.items || b.data || []);
    } catch {
      // ignore
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 100 };
      if (statusFilter) params.status = statusFilter;
      if (search) params.search = search;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      if (donationDateFrom) params.donationDateFrom = donationDateFrom;
      if (donationDateTo) params.donationDateTo = donationDateTo;
      if (viaFilter) params.confirmationVia = viaFilter;
      const res = await api.get('/donation-confirmations', { params });
      setItems(res.data.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMasters();
  }, []);

  useEffect(() => {
    load();
  }, [statusFilter]);

  useEffect(() => {
    const q = donorQuery.trim();
    if (q.length < 2) {
      setDonorResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await api.get('/donors', { params: { search: q, limit: 20 } });
        setDonorResults(res.data.items || []);
      } catch {
        setDonorResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [donorQuery]);

  const resetForm = () => {
    setForm({
      inputDate: new Date().toISOString().slice(0, 10),
      donorId: '',
      donorName: '',
      phone: '',
      email: '',
      homeAddress: '',
      homeCity: '',
      homeProvince: '',
      npwz: '',
      transferDate: new Date().toISOString().slice(0, 10),
      amount: '',
      fundTypeId: '',
      paymentChannelId: '',
      bankAccountId: '',
      notes: '',
      confirmationVia: '',
      staffNotes: '',
      status: 'BARU',
    });
    setFile(null);
    setDonorQuery('');
    setEditing(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setForm({
      inputDate: row.inputDate ? row.inputDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      donorId: row.donorId || '',
      donorName: row.donorName || '',
      phone: row.phone || '',
      email: row.email || '',
      homeAddress: row.homeAddress || '',
      homeCity: row.homeCity || '',
      homeProvince: row.homeProvince || '',
      npwz: row.npwz || '',
      transferDate: row.transferDate ? row.transferDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      amount: row.amount || '',
      fundTypeId: row.fundTypeId || '',
      paymentChannelId: row.paymentChannelId || '',
      bankAccountId: row.bankAccountId || '',
      notes: row.notes || '',
      confirmationVia: row.confirmationVia || '',
      staffNotes: row.staffNotes || '',
      status: row.status || 'BARU',
    });
    setFile(null);
    setShowForm(true);
  };

  const selectDonor = (d: any) => {
    setForm((f: any) => ({
      ...f,
      donorId: d.id,
      donorName: d.name,
      phone: d.phone || f.phone,
      email: d.email || f.email,
      homeAddress: d.homeAddress || f.homeAddress,
      homeCity: d.homeCity || f.homeCity,
      homeProvince: d.homeProvince || f.homeProvince,
      npwz: d.npwz || f.npwz,
    }));
    setDonorQuery('');
    setDonorResults([]);
  };

  const handleDonorChange = (id: string) => {
    setForm((f: any) => ({ ...f, donorId: id }));
    if (id) {
      const d = donors.find((x) => String(x.id) === id) || donorResults.find((x) => String(x.id) === id);
      if (d) selectDonor(d);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) fd.append(k, String(v));
    });
    if (file) fd.append('proof', file);

    try {
      if (editing) {
        await api.put(`/donation-confirmations/${editing.id}`, fd);
      } else {
        await api.post('/donation-confirmations', fd);
      }
      setShowForm(false);
      resetForm();
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menyimpan');
    }
  };

  const remove = async (row: any) => {
    if (!confirm('Hapus konfirmasi ini?')) return;
    try {
      await api.delete(`/donation-confirmations/${row.id}`);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menghapus');
    }
  };

  const q = donorQuery.trim().toLowerCase();
  const filteredDonors = q
    ? donors.filter((d: any) =>
        [d.donorCode, d.name, d.phone, d.email].some((v) => String(v || '').toLowerCase().includes(q))
      ).slice(0, 20)
    : donors.slice(0, 20);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Konfirmasi Donasi</h1>
          <p className="text-sm text-slate-500">Catat konfirmasi donasi yang masuk dari donatur.</p>
        </div>
        {hasPermission('donations.create') && (
          <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
            <Plus className="h-4 w-4" /> Tambah Konfirmasi
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') load(); }}
          placeholder="Cari donatur / kode..."
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <button onClick={load} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">Cari</button>
        {['', 'BARU', 'PROSES', 'CLOSE'].map((s) => (
          <button
            key={s || 'ALL'}
            onClick={() => setStatusFilter(s)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${statusFilter === s ? 'bg-orange-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {s || 'Semua'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <div>
          <label className="text-xs text-slate-500">Tgl Konfirmasi Dari</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Sampai</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Tgl Donasi Dari</label>
          <input type="date" value={donationDateFrom} onChange={(e) => setDonationDateFrom(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Sampai</label>
          <input type="date" value={donationDateTo} onChange={(e) => setDonationDateTo(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Konfirmasi Via</label>
          <input value={viaFilter} onChange={(e) => setViaFilter(e.target.value)} placeholder="Whatsapp, Telepon..." className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button onClick={load} className="rounded-xl bg-orange-600 px-3 py-2 text-sm font-semibold text-white">Terapkan</button>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {!loading && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tgl Input</th>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Donatur</th>
                  <th className="px-4 py-3">Tgl Donasi</th>
                  <th className="px-4 py-3">Kanal</th>
                  <th className="px-4 py-3">Jenis Dana</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3">Konfirmasi Via</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs">{new Date(r.inputDate || r.createdAt).toLocaleDateString('id-ID')}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.confirmationCode}</td>
                    <td className="px-4 py-3 text-xs">{r.donorName}</td>
                    <td className="px-4 py-3 text-xs">{new Date(r.transferDate).toLocaleDateString('id-ID')}</td>
                    <td className="px-4 py-3 text-xs">{r.paymentChannel?.name || r.bankAccount?.bankName || '-'}</td>
                    <td className="px-4 py-3 text-xs">{r.fundType?.name || '-'}</td>
                    <td className="px-4 py-3 text-right text-xs font-semibold">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-3 text-xs">{r.confirmationVia || '-'}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${r.status === 'CLOSE' ? 'bg-emerald-100 text-emerald-700' : r.status === 'PROSES' ? 'bg-sky-100 text-sky-700' : 'bg-amber-100 text-amber-700'}`}>
                        {STATUS_LABEL[r.status] || r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {r.proofFileUrl && (
                          <a href={r.proofFileUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50" title="Lihat bukti">
                            <Eye className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {hasPermission('donations.create') && (
                          <>
                          <button onClick={() => openEdit(r)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => remove(r)} className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-500">Tidak ada data.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{editing ? 'Edit Konfirmasi' : 'Tambah Konfirmasi'}</h3>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Tgl Input</label>
                  <input type="date" value={form.inputDate} onChange={(e) => setForm({ ...form, inputDate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Cari Donatur</label>
                  <input value={donorQuery} onChange={(e) => setDonorQuery(e.target.value)} placeholder="Ketik nama / kode / HP..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  {donorQuery.trim().length >= 2 && (
                    <div className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                      {donorResults.map((d: any) => (
                        <button type="button" key={d.id} onClick={() => selectDonor(d)} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                          {d.donorCode} - {d.name} {d.phone ? `(${d.phone})` : ''}
                        </button>
                      ))}
                      {donorResults.length === 0 && (
                        <div className="px-3 py-2 text-xs text-slate-500">Tidak ditemukan</div>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Donatur Lama</label>
                  <select value={form.donorId} onChange={(e) => handleDonorChange(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Donatur Baru / Pilih --</option>
                    {donors.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.donorCode} - {d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Nama Donatur</label>
                  <input value={form.donorName} onChange={(e) => setForm({ ...form, donorName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">HP</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Email</label>
                  <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Alamat</label>
                  <input value={form.homeAddress} onChange={(e) => setForm({ ...form, homeAddress: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Kota</label>
                  <input value={form.homeCity} onChange={(e) => setForm({ ...form, homeCity: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Provinsi</label>
                  <input value={form.homeProvince} onChange={(e) => setForm({ ...form, homeProvince: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">NPWZ</label>
                  <input value={form.npwz} onChange={(e) => setForm({ ...form, npwz: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Tgl Donasi</label>
                  <input type="date" value={form.transferDate} onChange={(e) => setForm({ ...form, transferDate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Jumlah</label>
                  <input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Jenis Dana</label>
                  <select value={form.fundTypeId} onChange={(e) => setForm({ ...form, fundTypeId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Pilih --</option>
                    {fundTypes.map((f: any) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Via Kanal</label>
                  <select value={form.paymentChannelId} onChange={(e) => setForm({ ...form, paymentChannelId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Pilih --</option>
                    {channels.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Rekening Bank</label>
                  <select value={form.bankAccountId} onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Pilih --</option>
                    {bankAccounts.map((b: any) => (
                      <option key={b.id} value={b.id}>{b.bankName} {b.accountNumber}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="BARU">Baru</option>
                    <option value="PROSES">Proses</option>
                    <option value="CLOSE">Close</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Konfirmasi Via</label>
                  <input value={form.confirmationVia || ''} onChange={(e) => setForm({ ...form, confirmationVia: e.target.value })} placeholder="Whatsapp, Telepon, Email, IG..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Keterangan</label>
                  <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Catatan Petugas</label>
                  <textarea value={form.staffNotes} onChange={(e) => setForm({ ...form, staffNotes: e.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Bukti (upload)</label>
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="mt-1 w-full text-sm" />
                  {editing?.proofFileUrl && (
                    <div className="mt-1 text-xs text-slate-500">
                      Bukti saat ini: <a href={editing.proofFileUrl} target="_blank" rel="noreferrer" className="text-orange-600 underline">lihat</a>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Batal</button>
                <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}