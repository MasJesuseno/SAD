import React, { useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = ['ZAKAT', 'INFAQ', 'WAKAF', 'KEMANUSIAAN', 'QURBAN', 'CSR', 'NON_HALAL'];

export function FundTypesPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [coaAccounts, setCoaAccounts] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ code: '', name: '', category: 'ZAKAT', description: '', coaAccountId: '', isActive: true });

  const load = async () => {
    const res = await api.get('/masters/fund-types');
    setItems(res.data);
  };

  const loadCoa = async () => {
    try {
      const res = await api.get('/finance/coa');
      setCoaAccounts(res.data.filter((c: any) => c.isActive && c.type === 'REVENUE'));
    } catch {
      setCoaAccounts([]);
    }
  };

  useEffect(() => {
    load();
    loadCoa();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: '', name: '', category: 'ZAKAT', description: '', coaAccountId: '', isActive: true });
    setModalOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      code: r.code,
      name: r.name,
      category: r.category,
      description: r.description || '',
      coaAccountId: r.coaAccountId ? String(r.coaAccountId) : (r.coaAccount?.id ? String(r.coaAccount.id) : ''),
      isActive: r.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, coaAccountId: form.coaAccountId ? Number(form.coaAccountId) : null };
    if (editing) {
      await api.put(`/masters/fund-types/${editing.id}`, payload);
    } else {
      await api.post('/masters/fund-types', payload);
    }
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Akad PSAK 109</h1>
          <p className="text-sm text-slate-500">Klasifikasi akad syariah baku (Zakat, Infaq, Wakaf, Kemanusiaan, Qurban, CSR, Non-Halal)</p>
        </div>
        {hasPermission('masters.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Akad
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Akad</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Akun COA Pendapatan</th>
                <th className="px-4 py-3 text-center">Campaign</th>
                <th className="px-4 py-3 text-center">Item Donasi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    {r.description && <div className="text-xs text-slate-400">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
                      {r.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.coaAccount ? `${r.coaAccount.code} ${r.coaAccount.name}` : '-'}</td>
                  <td className="px-4 py-3 text-center">{r._count?.campaigns || 0}</td>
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

      <Modal open={modalOpen} title={editing ? `Edit Akad — ${editing.code}` : 'Tambah Akad PSAK 109'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Akad *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="ZKT-PROF" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Kategori *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Nama Akad *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Akun COA Pendapatan</label>
              <select value={form.coaAccountId} onChange={(e) => setForm({ ...form, coaAccountId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Default by kategori --</option>
                {coaAccounts.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Keterangan</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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
