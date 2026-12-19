import React, { useEffect, useState } from 'react';
import { Plus, MapPin } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';

export function OrganizationPage() {
  const [tab, setTab] = useState<'counters' | 'branches' | 'departments' | 'positions'>('counters');
  const [branches, setBranches] = useState<any[]>([]);
  const [counters, setCounters] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [ctrForm, setCtrForm] = useState({
    branchId: '',
    code: '',
    name: '',
    counterType: 'MALL_BOOTH',
    address: '',
    latitude: '',
    longitude: '',
    radiusMeters: '100',
  });
  const [brForm, setBrForm] = useState({ code: '', name: '', city: '', province: '', address: '' });
  const [simpleForm, setSimpleForm] = useState({ code: '', name: '' });

  const load = async () => {
    const [b, c, d, p] = await Promise.all([
      api.get('/organization/branches'),
      api.get('/organization/counters'),
      api.get('/organization/departments'),
      api.get('/organization/positions'),
    ]);
    setBranches(b.data);
    setCounters(c.data);
    setDepartments(d.data);
    setPositions(p.data);
    if (!ctrForm.branchId && b.data[0]) {
      setCtrForm((f) => ({ ...f, branchId: String(b.data[0].id) }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'counters') {
      await api.post('/organization/counters', {
        ...ctrForm,
        branchId: Number(ctrForm.branchId),
        latitude: ctrForm.latitude ? Number(ctrForm.latitude) : null,
        longitude: ctrForm.longitude ? Number(ctrForm.longitude) : null,
        radiusMeters: Number(ctrForm.radiusMeters || 100),
      });
      setCtrForm({ ...ctrForm, code: '', name: '', address: '', latitude: '', longitude: '' });
    } else if (tab === 'branches') {
      await api.post('/organization/branches', brForm);
      setBrForm({ code: '', name: '', city: '', province: '', address: '' });
    } else if (tab === 'departments') {
      await api.post('/organization/departments', simpleForm);
      setSimpleForm({ code: '', name: '' });
    } else {
      await api.post('/organization/positions', simpleForm);
      setSimpleForm({ code: '', name: '' });
    }
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organisasi, Cabang & Counter / Lokasi Kerja</h1>
          <p className="text-sm text-slate-500">Kelola cabang, counter lapangan (siap geofencing GPS Fase 2), divisi & jabatan</p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Tambah {tab === 'counters' ? 'Counter' : tab === 'branches' ? 'Cabang' : tab === 'departments' ? 'Divisi' : 'Jabatan'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { key: 'counters', label: `Counter / Lokasi (${counters.length})` },
          { key: 'branches', label: `Cabang (${branches.length})` },
          { key: 'departments', label: `Divisi (${departments.length})` },
          { key: 'positions', label: `Jabatan (${positions.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as any)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${tab === t.key ? 'bg-orange-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {tab === 'counters' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode & Nama Counter</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">GPS / Radius (HR Fase 2)</th>
                <th className="px-4 py-3 text-center">Petugas Aktif</th>
                <th className="px-4 py-3 text-center">Transaksi Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {counters.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="font-mono text-xs text-slate-400">{c.code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{c.branch?.name}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs">{c.counterType}</span></td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-orange-600" />
                      {c.latitude && c.longitude ? `${c.latitude}, ${c.longitude}` : 'Belum diset'} (r={c.radiusMeters}m)
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-semibold">{c._count.currentEmployees}</td>
                  <td className="px-4 py-3 text-center font-semibold text-orange-700">{c._count.donations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'branches' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Cabang</th>
                <th className="px-4 py-3">Kota / Provinsi</th>
                <th className="px-4 py-3 text-center">Counter</th>
                <th className="px-4 py-3 text-center">Karyawan</th>
                <th className="px-4 py-3 text-center">Donatur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {branches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                  <td className="px-4 py-3 font-semibold">{b.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{b.city || '-'}, {b.province || '-'}</td>
                  <td className="px-4 py-3 text-center">{b._count.counters}</td>
                  <td className="px-4 py-3 text-center">{b._count.currentEmployees}</td>
                  <td className="px-4 py-3 text-center">{b._count.donors}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {(tab === 'departments' || tab === 'positions') && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3 text-center">Jumlah Karyawan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(tab === 'departments' ? departments : positions).map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-mono text-xs">{row.code}</td>
                  <td className="px-4 py-3 font-semibold">{row.name}</td>
                  <td className="px-4 py-3 text-center">{row._count.employees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={modalOpen} title={`Tambah ${tab}`} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {tab === 'counters' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Cabang *</label>
                <select required value={ctrForm.branchId} onChange={(e) => setCtrForm({ ...ctrForm, branchId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Kode Counter *</label>
                <input required value={ctrForm.code} onChange={(e) => setCtrForm({ ...ctrForm, code: e.target.value })} placeholder="CTR-RSI-01" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Nama Counter / Lokasi Kerja *</label>
                <input required value={ctrForm.name} onChange={(e) => setCtrForm({ ...ctrForm, name: e.target.value })} placeholder="Gerai RS Islam Cempaka Putih" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tipe Lokasi</label>
                <select value={ctrForm.counterType} onChange={(e) => setCtrForm({ ...ctrForm, counterType: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="OFFICE">Kantor</option>
                  <option value="MALL_BOOTH">Booth Mall</option>
                  <option value="HOSPITAL">Rumah Sakit</option>
                  <option value="MOSQUE">Masjid</option>
                  <option value="MOBILE_PICKUP">Tim Jemput / Mobile</option>
                  <option value="EVENT">Event / Temporer</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Radius Geofence Absensi (meter)</label>
                <input type="number" value={ctrForm.radiusMeters} onChange={(e) => setCtrForm({ ...ctrForm, radiusMeters: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Latitude (opsional)</label>
                <input value={ctrForm.latitude} onChange={(e) => setCtrForm({ ...ctrForm, latitude: e.target.value })} placeholder="-6.2088" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Longitude (opsional)</label>
                <input value={ctrForm.longitude} onChange={(e) => setCtrForm({ ...ctrForm, longitude: e.target.value })} placeholder="106.8456" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
          ) : tab === 'branches' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input required placeholder="Kode (CAB-08)" value={brForm.code} onChange={(e) => setBrForm({ ...brForm, code: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input required placeholder="Nama Cabang" value={brForm.name} onChange={(e) => setBrForm({ ...brForm, name: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Kota" value={brForm.city} onChange={(e) => setBrForm({ ...brForm, city: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Provinsi" value={brForm.province} onChange={(e) => setBrForm({ ...brForm, province: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input required placeholder="Kode" value={simpleForm.code} onChange={(e) => setSimpleForm({ ...simpleForm, code: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input required placeholder="Nama" value={simpleForm.name} onChange={(e) => setSimpleForm({ ...simpleForm, name: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
