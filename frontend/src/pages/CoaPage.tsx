import React, { useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

const TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];

export function CoaPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ code: '', name: '', type: 'ASSET', normalBalance: 'DEBIT', parentId: '', description: '', isActive: true });

  const load = async () => {
    const res = await api.get('/finance/coa');
    setItems(res.data);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: '', name: '', type: 'ASSET', normalBalance: 'DEBIT', parentId: '', description: '', isActive: true });
    setModalOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      code: r.code,
      name: r.name,
      type: r.type,
      normalBalance: r.normalBalance,
      parentId: r.parentId ? String(r.parentId) : '',
      description: r.description || '',
      isActive: r.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      code: form.code,
      name: form.name,
      type: form.type,
      normalBalance: form.normalBalance,
      parentId: form.parentId ? Number(form.parentId) : null,
      description: form.description || null,
      isActive: form.isActive,
    };
    if (editing) {
      await api.put(`/finance/coa/${editing.id}`, payload);
    } else {
      await api.post('/finance/coa', payload);
    }
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Setting COA (Chart of Accounts)</h1>
          <p className="text-sm text-slate-500">Daftar akun akuntansi yang digunakan untuk proses jurnal otomatis donasi masuk.</p>
        </div>
        {hasPermission('coa.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Akun
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Akun</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Saldo Normal</th>
                <th className="px-4 py-3">Parent</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">{r.type}</span>
                  </td>
                  <td className="px-4 py-3">{r.normalBalance}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{r.parent ? `${r.parent.code} ${r.parent.name}` : '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {r.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission('coa.manage') && (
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

      <Modal open={modalOpen} title={editing ? `Edit Akun COA — ${editing.code}` : 'Tambah Akun COA'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Akun *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tipe *</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Nama Akun *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Saldo Normal *</label>
              <select value={form.normalBalance} onChange={(e) => setForm({ ...form, normalBalance: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="DEBIT">DEBIT</option>
                <option value="CREDIT">CREDIT</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Parent ID (opsional)</label>
              <input value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })} placeholder="ID akun parent" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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
