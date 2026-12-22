import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const PLATFORMS = ['Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'X', 'YouTube', 'Lainnya'];

export function SocialMediaAccountsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({
    branchId: '',
    platform: 'Instagram',
    accountName: '',
    accountLink: '',
    username: '',
    accessToken: '',
    webhookSecret: '',
    isActive: true,
    notes: '',
  });

  const loadBranches = async () => {
    try {
      const res = await api.get('/organization/branches');
      setBranches(res.data || []);
    } catch {
      setBranches([]);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/social-media-accounts');
      setItems(res.data || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
    load();
  }, []);

  const resetForm = () => {
    setForm({
      branchId: '',
      platform: 'Instagram',
      accountName: '',
      accountLink: '',
      username: '',
      accessToken: '',
      webhookSecret: '',
      isActive: true,
      notes: '',
    });
    setEditing(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setForm({
      branchId: row.branchId || '',
      platform: row.platform || 'Instagram',
      accountName: row.accountName || '',
      accountLink: row.accountLink || '',
      username: row.username || '',
      accessToken: '',
      webhookSecret: row.webhookSecret || '',
      isActive: row.isActive ?? true,
      notes: row.notes || '',
    });
    setShowForm(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = { ...form };
    if (payload.branchId === '' ) delete payload.branchId;
    if (editing && payload.accessToken === '') delete payload.accessToken;
    try {
      if (editing) {
        await api.put(`/social-media-accounts/${editing.id}`, payload);
      } else {
        await api.post('/social-media-accounts', payload);
      }
      setShowForm(false);
      resetForm();
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menyimpan');
    }
  };

  const remove = async (row: any) => {
    if (!confirm('Hapus akun sosmed ini?')) return;
    try {
      await api.delete(`/social-media-accounts/${row.id}`);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menghapus');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Setting Akun SosMed</h1>
          <p className="text-sm text-slate-500">Kelola akun sosial media per cabang untuk integrasi pesan (token, bukan password).</p>
        </div>
        {hasPermission('masters.manage') && (
          <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
            <Plus className="h-4 w-4" /> Tambah Akun
          </button>
        )}
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {!loading && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Akun</th>
                  <th className="px-4 py-3">Cabang</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Link</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs font-semibold">{r.platform}</td>
                    <td className="px-4 py-3 text-xs">{r.accountName}</td>
                    <td className="px-4 py-3 text-xs">{r.branch?.name || '-'}</td>
                    <td className="px-4 py-3 text-xs">{r.username || '-'}</td>
                    <td className="px-4 py-3 text-xs">{r.accountLink ? <a href={r.accountLink} target="_blank" rel="noreferrer" className="text-orange-600 underline">link</a> : '-'}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${r.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        {r.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission('masters.manage') && (
                        <div className="inline-flex gap-1.5">
                          <button onClick={() => openEdit(r)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => remove(r)} className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">Tidak ada data.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{editing ? 'Edit Akun SosMed' : 'Tambah Akun SosMed'}</h3>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Platform</label>
                  <select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Cabang</label>
                  <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="">-- Pilih Cabang --</option>
                    {branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Nama Akun</label>
                  <input value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Username</label>
                  <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Link Akun</label>
                  <input value={form.accountLink} onChange={(e) => setForm({ ...form, accountLink: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Token / Secret (bukan password)</label>
                  <input type="password" value={form.accessToken} onChange={(e) => setForm({ ...form, accessToken: e.target.value })} placeholder={editing ? 'Kosongkan jika tidak diubah' : 'Token akses'} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Webhook Secret</label>
                  <input value={form.webhookSecret} onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Status</label>
                  <select value={form.isActive ? '1' : '0'} onChange={(e) => setForm({ ...form, isActive: e.target.value === '1' })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="1">Aktif</option>
                    <option value="0">Nonaktif</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-600">Catatan</label>
                  <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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