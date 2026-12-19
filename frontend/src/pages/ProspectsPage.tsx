import React, { useEffect, useState } from 'react';
import { Plus, Search, ArrowRightCircle, PhoneCall } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { formatDate, formatNumber } from '../utils/format';

const STATUS_BADGE: Record<string, string> = {
  NEW: 'bg-slate-100 text-slate-700',
  CONTACTED: 'bg-blue-100 text-blue-700',
  INTERESTED: 'bg-amber-100 text-amber-800',
  CONVERTED: 'bg-emerald-100 text-emerald-700',
  INVALID: 'bg-red-100 text-red-700',
};

export function ProspectsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', address: '', notes: '' });
  const [logForm, setLogForm] = useState({ channel: 'PHONE', callStatus: 'Tersambung', result: '', updateProspectStatus: 'CONTACTED' });

  const load = async (p = page, q = search, st = statusFilter) => {
    setLoading(true);
    try {
      const res = await api.get('/prospects', { params: { page: p, limit: 20, search: q, status: st || undefined } });
      setItems(res.data.items);
      setTotal(res.data.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1, '', '');
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/prospects', form);
    setCreateOpen(false);
    setForm({ name: '', phone: '', email: '', city: '', address: '', notes: '' });
    load(1, search, statusFilter);
  };

  const openLogs = async (p: any) => {
    setSelected(p);
    const res = await api.get(`/prospects/${p.id}/interactions`);
    setLogs(res.data);
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await api.post(`/prospects/${selected.id}/interactions`, logForm);
    setLogForm({ ...logForm, result: '' });
    openLogs(selected);
    load(page, search, statusFilter);
  };

  const handleConvert = async (p: any) => {
    if (!confirm(`Konversi prospek "${p.name}" menjadi Donatur resmi?`)) return;
    const res = await api.post(`/prospects/${p.id}/convert`, {});
    alert(`Berhasil dikonversi! Kode Donatur baru: ${res.data.donorCode}`);
    load(page, search, statusFilter);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Prospek & Follow-up CRM</h1>
          <p className="text-sm text-slate-500">Total {formatNumber(total)} data prospek • 1-klik konversi ke Donatur dengan relasi utuh</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Tambah Prospek
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          load(1, search, statusFilter);
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, HP, email, kota..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
            load(1, search, e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="NEW">Baru</option>
          <option value="CONTACTED">Dihubungi</option>
          <option value="INTERESTED">Tertarik</option>
          <option value="CONVERTED">Sudah Jadi Donatur</option>
          <option value="INVALID">Tidak Aktif / Invalid</option>
        </select>
        <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
          Filter
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Nama Prospek</th>
                <th className="px-4 py-3">HP / Email</th>
                <th className="px-4 py-3">Kota / Sumber</th>
                <th className="px-4 py-3">Status Pipeline</th>
                <th className="px-4 py-3 text-center">Follow-up</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">Memuat data prospek...</td></tr>
              ) : (
                items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{p.phone || p.telephone || '-'}</div>
                      <div className="text-slate-400">{p.email || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{p.city || '-'}</div>
                      <div className="text-slate-400">{p.dataSource?.name || '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[p.status] || 'bg-slate-100'}`}>
                        {p.status}
                      </span>
                      {p.convertedDonor && (
                        <div className="mt-1 text-[11px] font-mono text-emerald-700">{p.convertedDonor.donorCode}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-slate-600">{p._count.interactionLogs}x</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => openLogs(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100"
                        >
                          <PhoneCall className="h-3.5 w-3.5" /> Log
                        </button>
                        {!p.convertedDonor && (
                          <button
                            onClick={() => handleConvert(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5" /> Jadi Donatur
                          </button>
                        )}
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
            <button disabled={page <= 1} onClick={() => { setPage(page - 1); load(page - 1, search, statusFilter); }} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Sebelumnya</button>
            <button disabled={page * 20 >= total} onClick={() => { setPage(page + 1); load(page + 1, search, statusFilter); }} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Berikutnya</button>
          </div>
        </div>
      </div>

      <Modal open={createOpen} title="Tambah Prospek Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Nama *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">No. HP / WA</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Kota</label>
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} title={selected ? `Follow-up — ${selected.name}` : ''} onClose={() => setSelected(null)}>
        {selected && (
          <div className="space-y-4">
            <form onSubmit={handleAddLog} className="space-y-3 rounded-xl bg-slate-50 p-4">
              <div className="grid grid-cols-2 gap-3">
                <select value={logForm.channel} onChange={(e) => setLogForm({ ...logForm, channel: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                  <option value="PHONE">Telepon</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="VISIT">Kunjungan</option>
                </select>
                <select value={logForm.updateProspectStatus} onChange={(e) => setLogForm({ ...logForm, updateProspectStatus: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                  <option value="CONTACTED">Status: Dihubungi</option>
                  <option value="INTERESTED">Status: Tertarik</option>
                  <option value="INVALID">Status: Tidak Aktif</option>
                </select>
              </div>
              <textarea
                required
                rows={2}
                value={logForm.result}
                onChange={(e) => setLogForm({ ...logForm, result: e.target.value })}
                placeholder="Hasil komunikasi / catatan follow-up..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button type="submit" className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white">Simpan Follow-up</button>
            </form>

            <div className="max-h-60 space-y-2 overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>{l.channel} • {l.employee?.fullName || l.legacyOfficer || 'Petugas'}</span>
                    <span>{formatDate(l.interactionAt)}</span>
                  </div>
                  <div className="mt-1 text-slate-800">{l.result || l.activity}</div>
                </div>
              ))}
              {logs.length === 0 && <div className="py-4 text-center text-xs text-slate-400">Belum ada riwayat interaksi</div>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
