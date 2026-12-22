import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function SocialMediaMessagesPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [platform, setPlatform] = useState('');
  const [accountId, setAccountId] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<any>({
    accountId: '',
    platform: 'Instagram',
    senderName: '',
    senderHandle: '',
    messageText: '',
    receivedAt: new Date().toISOString().slice(0, 16),
  });

  const loadAccounts = async () => {
    try {
      const res = await api.get('/social-media-accounts');
      setAccounts(res.data || []);
    } catch {
      setAccounts([]);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      if (platform) params.platform = platform;
      if (accountId) params.accountId = accountId;
      if (search) params.search = search;
      const res = await api.get('/social-media-messages', { params });
      setItems(res.data || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
    load();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/social-media-messages', form);
      setShowForm(false);
      setForm({ accountId: '', platform: 'Instagram', senderName: '', senderHandle: '', messageText: '', receivedAt: new Date().toISOString().slice(0, 16) });
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menyimpan');
    }
  };

  const remove = async (row: any) => {
    if (!confirm('Hapus pesan ini?')) return;
    try {
      await api.delete(`/social-media-messages/${row.id}`);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menghapus');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pesan Dari Sosmed</h1>
          <p className="text-sm text-slate-500">Pesan masuk dari akun sosial media yang terintegrasi.</p>
        </div>
        {hasPermission('masters.manage') && (
          <button onClick={() => setShowForm(true)} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
            <Plus className="h-4 w-4" /> Tambah Pesan
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 items-end">
        <div>
          <label className="text-xs text-slate-500">Dari Tanggal</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Sampai Tanggal</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Kanal Sosmed</label>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Semua</option>
            {Array.from(new Set(accounts.map((a) => a.platform))).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500">Akun</label>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Semua</option>
            {accounts.map((a: any) => (
              <option key={a.id} value={a.id}>{a.platform} - {a.accountName}</option>
            ))}
          </select>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pengirim / pesan..." className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        <button onClick={load} className="rounded-xl bg-orange-600 px-3 py-2 text-sm font-semibold text-white">Terapkan</button>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {!loading && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Pengirim</th>
                  <th className="px-4 py-3">Pesan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs">{new Date(r.receivedAt).toLocaleString('id-ID')}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{r.platform}</td>
                    <td className="px-4 py-3 text-xs">
                      <div>{r.senderName || '-'}</div>
                      <div className="text-slate-500">{r.senderHandle || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[320px]">{r.messageText}</td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission('masters.manage') && (
                        <button onClick={() => remove(r)} className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">Tidak ada pesan.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Tambah Pesan Sosmed</h3>
            <form onSubmit={submit} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Platform</label>
                <input value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Akun</label>
                <select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">-- Tanpa akun --</option>
                  {accounts.map((a: any) => <option key={a.id} value={a.id}>{a.platform} - {a.accountName}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Nama Pengirim</label>
                <input value={form.senderName} onChange={(e) => setForm({ ...form, senderName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Handle</label>
                <input value={form.senderHandle} onChange={(e) => setForm({ ...form, senderHandle: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Pesan</label>
                <textarea value={form.messageText} onChange={(e) => setForm({ ...form, messageText: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Waktu Terima</label>
                <input type="datetime-local" value={form.receivedAt} onChange={(e) => setForm({ ...form, receivedAt: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Batal</button>
                <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}