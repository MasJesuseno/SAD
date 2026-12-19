import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Search } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatRupiah } from '../utils/format';

export function CampaignsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [fundTypes, setFundTypes] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [fundFilter, setFundFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    code: '',
    fundTypeId: '',
    name: '',
    targetAmount: '',
    startDate: '',
    endDate: '',
    isActive: true,
  });

  const load = async () => {
    const [cRes, ftRes] = await Promise.all([api.get('/masters/campaigns'), api.get('/masters/fund-types')]);
    setItems(cRes.data);
    setFundTypes(ftRes.data);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      fundTypeId: fundTypes[0] ? String(fundTypes[0].id) : '',
      name: '',
      targetAmount: '',
      startDate: '',
      endDate: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      code: r.code,
      fundTypeId: String(r.fundTypeId),
      name: r.name,
      targetAmount: r.targetAmount ? String(r.targetAmount) : '',
      startDate: r.startDate ? new Date(r.startDate).toISOString().slice(0, 10) : '',
      endDate: r.endDate ? new Date(r.endDate).toISOString().slice(0, 10) : '',
      isActive: r.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      code: form.code,
      fundTypeId: Number(form.fundTypeId),
      name: form.name,
      targetAmount: form.targetAmount ? Number(form.targetAmount) : null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      isActive: form.isActive,
    };
    if (editing) {
      await api.put(`/masters/campaigns/${editing.id}`, payload);
    } else {
      await api.post('/masters/campaigns', payload);
    }
    setModalOpen(false);
    load();
  };

  const filtered = items.filter((r) => {
    if (fundFilter && String(r.fundTypeId) !== fundFilter) return false;
    if (search && !`${r.code} ${r.name}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Campaign / Program Penghimpunan</h1>
          <p className="text-sm text-slate-500">Daftar program & kampanye tematik yang tertaut pada Akad PSAK 109 ({filtered.length} program)</p>
        </div>
        {hasPermission('masters.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Campaign
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode atau nama campaign..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm"
          />
        </div>
        <select
          value={fundFilter}
          onChange={(e) => setFundFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="">Semua Akad Induk</option>
          {fundTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Program / Campaign</th>
                <th className="px-4 py-3">Akad Induk</th>
                <th className="px-4 py-3">Target & Periode</th>
                <th className="px-4 py-3 text-center">Transaksi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-orange-700">{r.fundType?.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{r.targetAmount ? formatRupiah(r.targetAmount) : '-'}</div>
                    {(r.startDate || r.endDate) && (
                      <div className="text-[11px] text-slate-400">
                        {formatDate(r.startDate)} – {formatDate(r.endDate)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold">{r._count?.donationItems || 0}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {r.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission('masters.manage') && (
                      <button
                        onClick={() => openEdit(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editing ? `Edit Campaign — ${editing.code}` : 'Tambah Campaign / Program'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Campaign *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="CMP-RAMADHAN27" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Akad Induk (PSAK 109) *</label>
              <select required value={form.fundTypeId} onChange={(e) => setForm({ ...form, fundTypeId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {fundTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Nama Program / Campaign *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Target Penghimpunan (Rp, opsional)</label>
              <input type="number" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Mulai</label>
              <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Berakhir</label>
              <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            {editing && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Aktif
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
