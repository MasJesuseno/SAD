import React, { useEffect, useState } from 'react';
import { Plus, Pencil, MapPin } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export function CountersPage() {
  const { hasPermission } = useAuth();
  const [counters, setCounters] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [branchFilter, setBranchFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    branchId: '',
    code: '',
    name: '',
    counterType: 'MALL_BOOTH',
    address: '',
    latitude: '',
    longitude: '',
    radiusMeters: '100',
    isActive: true,
  });

  const load = async (brId = branchFilter) => {
    const [cRes, bRes] = await Promise.all([
      api.get('/organization/counters', { params: brId ? { branchId: brId } : undefined }),
      api.get('/organization/branches'),
    ]);
    setCounters(cRes.data);
    setBranches(bRes.data);
  };

  useEffect(() => {
    load('');
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      branchId: branches[0] ? String(branches[0].id) : '',
      code: '',
      name: '',
      counterType: 'MALL_BOOTH',
      address: '',
      latitude: '',
      longitude: '',
      radiusMeters: '100',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (c: any) => {
    setEditing(c);
    setForm({
      branchId: String(c.branchId),
      code: c.code,
      name: c.name,
      counterType: c.counterType,
      address: c.address || '',
      latitude: c.latitude !== null && c.latitude !== undefined ? String(c.latitude) : '',
      longitude: c.longitude !== null && c.longitude !== undefined ? String(c.longitude) : '',
      radiusMeters: String(c.radiusMeters || 100),
      isActive: c.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      branchId: Number(form.branchId),
      code: form.code,
      name: form.name,
      counterType: form.counterType,
      address: form.address || null,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
      radiusMeters: Number(form.radiusMeters || 100),
      isActive: form.isActive,
    };
    if (editing) {
      await api.put(`/organization/counters/${editing.id}`, payload);
    } else {
      await api.post('/organization/counters', payload);
    }
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Counter / Lokasi Kerja</h1>
          <p className="text-sm text-slate-500">
            Kelola gerai, booth mall, layanan kantor & tim jemput donasi (siap geofencing GPS Absensi Fase 2)
          </p>
        </div>
        {hasPermission('organization.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Counter
          </button>
        )}
      </div>

      <div>
        <select
          value={branchFilter}
          onChange={(e) => {
            setBranchFilter(e.target.value);
            load(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Semua Cabang</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode & Nama Counter</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">GPS / Radius (HR Fase 2)</th>
                <th className="px-4 py-3 text-center">User Aktif</th>
                <th className="px-4 py-3 text-center">Transaksi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {counters.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="font-mono text-xs text-slate-400">{c.code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{c.branch?.name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs">{c.counterType}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-orange-600" />
                      {c.latitude && c.longitude ? `${c.latitude}, ${c.longitude}` : 'Belum diset'} (r={c.radiusMeters}m)
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-semibold">{c._count?.currentUsers || 0}</td>
                  <td className="px-4 py-3 text-center font-semibold text-orange-700">{c._count?.donations || 0}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {c.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission('organization.manage') && (
                      <button
                        onClick={() => openEdit(c)}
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

      <Modal open={modalOpen} title={editing ? `Edit Counter — ${editing.code}` : 'Tambah Counter / Lokasi Kerja'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Cabang *</label>
              <select required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Counter *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="CTR-RSI-01" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Nama Counter / Lokasi Kerja *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Gerai RS Islam Cempaka Putih" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tipe Lokasi</label>
              <select value={form.counterType} onChange={(e) => setForm({ ...form, counterType: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="OFFICE">Kantor</option>
                <option value="MALL_BOOTH">Booth Mall</option>
                <option value="HOSPITAL">Rumah Sakit</option>
                <option value="MOSQUE">Masjid</option>
                <option value="MOBILE_PICKUP">Tim Jemput / Mobile</option>
                <option value="EVENT">Event / Temporer</option>
                <option value="OTHER">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Radius Geofence Absensi (meter)</label>
              <input type="number" value={form.radiusMeters} onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Latitude (opsional)</label>
              <input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="-6.2088" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Longitude (opsional)</label>
              <input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="106.8456" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Alamat</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            {editing && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Counter Aktif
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
