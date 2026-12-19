import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Upload, Trash2, PenTool } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export function BranchesPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [sigTarget, setSigTarget] = useState<any>(null);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sigError, setSigError] = useState('');

  const [form, setForm] = useState({
    code: '',
    name: '',
    city: '',
    province: '',
    address: '',
    phone: '',
    headName: '',
    headTitle: '',
    attendanceCheckInDeadline: '08:00',
    attendanceCheckOutStart: '16:00',
    isActive: true,
  });

  const load = async () => {
    const res = await api.get('/organization/branches');
    setItems(res.data);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      city: '',
      province: '',
      address: '',
      phone: '',
      headName: '',
      headTitle: 'Ketua Badan Pengurus',
      attendanceCheckInDeadline: '08:00',
      attendanceCheckOutStart: '16:00',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (b: any) => {
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      city: b.city || '',
      province: b.province || '',
      address: b.address || '',
      phone: b.phone || '',
      headName: b.headName || '',
      headTitle: b.headTitle || '',
      attendanceCheckInDeadline: b.attendanceCheckInDeadline || '08:00',
      attendanceCheckOutStart: b.attendanceCheckOutStart || '16:00',
      isActive: b.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await api.put(`/organization/branches/${editing.id}`, form);
    } else {
      await api.post('/organization/branches', form);
    }
    setModalOpen(false);
    load();
  };

  const openSignatureModal = (b: any) => {
    setSigTarget(b);
    setSigFile(null);
    setSigPreview(b.signatureUrl || null);
    setSigError('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSigError('');
    setSigFile(file);
    setSigPreview(URL.createObjectURL(file));
  };

  const handleUploadSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigTarget || !sigFile) return;
    setUploading(true);
    setSigError('');
    try {
      const fd = new FormData();
      fd.append('signature', sigFile);
      await api.post(`/organization/branches/${sigTarget.id}/signature`, fd);
      setSigTarget(null);
      load();
    } catch (err: any) {
      setSigError(err?.response?.data?.message || 'Gagal mengunggah tanda tangan');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteSignature = async () => {
    if (!sigTarget || !confirm(`Hapus gambar tanda tangan pimpinan cabang ${sigTarget.name}?`)) return;
    await api.delete(`/organization/branches/${sigTarget.id}/signature`);
    setSigTarget(null);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Cabang / Kantor Wilayah</h1>
          <p className="text-sm text-slate-500">
            Pengaturan kantor pusat & cabang LAZISMU, tanda tangan pimpinan untuk E-Kwitansi / BSZ PDF, serta jam kerja & batas absensi ({items.length} cabang)
          </p>
        </div>
        {hasPermission('organization.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Cabang
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Cabang & Pimpinan</th>
                <th className="px-4 py-3">Kota / Provinsi</th>
                <th className="px-4 py-3">Tanda Tangan Pimpinan</th>
                <th className="px-4 py-3">Jam Kerja & Absensi</th>
                <th className="px-4 py-3 text-center">Counter / Karyawan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{b.name}</div>
                    <div className="text-xs text-slate-500">
                      {b.headName ? `${b.headName}${b.headTitle ? ` (${b.headTitle})` : ''}` : 'Pimpinan belum diisi'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{b.city || '-'}, {b.province || '-'}</td>
                  <td className="px-4 py-3">
                    {b.signatureUrl ? (
                      <div className="flex items-center gap-2">
                        <img
                          src={b.signatureUrl}
                          alt={`TTD ${b.name}`}
                          className="h-10 w-24 rounded-lg border border-slate-200 bg-white object-contain p-1"
                        />
                        <span className="text-[11px] font-medium text-emerald-700">Tersedia</span>
                      </div>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-700">Belum diupload</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>Batas absen masuk: <b className="font-mono text-slate-800">{b.attendanceCheckInDeadline || '08:00'}</b></div>
                    <div>Mulai absen pulang: <b className="font-mono text-slate-800">{b.attendanceCheckOutStart || '16:00'}</b></div>
                  </td>
                  <td className="px-4 py-3 text-center text-xs">
                    {b._count?.counters || 0} / {b._count?.currentEmployees || 0}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${b.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {b.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission('organization.manage') && (
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => openSignatureModal(b)}
                          className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                        >
                          <PenTool className="h-3.5 w-3.5" /> TTD Pimpinan
                        </button>
                        <button
                          onClick={() => openEdit(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Cabang */}
      <Modal open={modalOpen} title={editing ? `Edit Cabang — ${editing.code}` : 'Tambah Cabang Baru'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Cabang *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="CAB-08" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Cabang *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Kota</label>
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Provinsi</label>
              <input value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Pimpinan (tampil di Kuitansi)</label>
              <input value={form.headName} onChange={(e) => setForm({ ...form, headName: e.target.value })} placeholder="H. Ahmad ..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jabatan Pimpinan (tampil di Kuitansi)</label>
              <input value={form.headTitle} onChange={(e) => setForm({ ...form, headTitle: e.target.value })} placeholder="Ketua Badan Pengurus / Manajer" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Telepon</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Alamat</label>
              <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2 rounded-xl border border-orange-100 bg-orange-50/50 p-3">
              <div className="mb-2 text-xs font-semibold text-orange-800">Pengaturan Jam Kerja & Absensi Cabang</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Batas Akhir Absen Masuk *</label>
                  <input
                    type="time"
                    required
                    value={form.attendanceCheckInDeadline}
                    onChange={(e) => setForm({ ...form, attendanceCheckInDeadline: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="mt-1 text-[11px] text-slate-500">Lewat jam ini, karyawan wajib isi Permit Kehadiran untuk disetujui atasan.</div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Mulai Absen Pulang *</label>
                  <input
                    type="time"
                    required
                    value={form.attendanceCheckOutStart}
                    onChange={(e) => setForm({ ...form, attendanceCheckOutStart: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="mt-1 text-[11px] text-slate-500">Karyawan baru bisa absen pulang mulai jam ini.</div>
                </div>
              </div>
            </div>
            {editing && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Cabang Aktif
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      {/* Modal Upload Tanda Tangan Pimpinan */}
      <Modal
        open={Boolean(sigTarget)}
        title={sigTarget ? `Upload Tanda Tangan Pimpinan — ${sigTarget.name}` : ''}
        onClose={() => setSigTarget(null)}
      >
        {sigTarget && (
          <form onSubmit={handleUploadSignature} className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              Gambar tanda tangan ini akan otomatis dicetak pada bagian tanda tangan <b>E-Kwitansi / Bukti Setor Zakat (BSZ) PDF</b> untuk seluruh transaksi donasi cabang <b>{sigTarget.name}</b>.
              <br />
              Disarankan format <b>PNG transparan</b> atau JPG latar putih (maks. 2 MB).
            </div>

            {sigError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{sigError}</div>
            )}

            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6">
              {sigPreview ? (
                <div className="text-center">
                  <img
                    src={sigPreview}
                    alt="Preview Tanda Tangan"
                    className="mx-auto max-h-32 max-w-xs rounded-lg border border-slate-200 bg-white object-contain p-2 shadow-xs"
                  />
                  <div className="mt-2 text-xs font-semibold text-slate-800">{sigTarget.headName || sigTarget.name}</div>
                  <div className="text-[11px] text-slate-500">{sigTarget.headTitle || 'Pimpinan Cabang'}</div>
                </div>
              ) : (
                <div className="text-center text-xs text-slate-400">
                  <PenTool className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  Belum ada gambar tanda tangan
                </div>
              )}

              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" />
                <span>{sigFile ? sigFile.name : 'Pilih File Gambar (PNG / JPG)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                {sigTarget.signatureUrl && (
                  <button
                    type="button"
                    onClick={handleDeleteSignature}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus TTD
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setSigTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
                <button
                  type="submit"
                  disabled={!sigFile || uploading}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
                >
                  {uploading ? 'Mengunggah...' : 'Simpan Tanda Tangan'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
