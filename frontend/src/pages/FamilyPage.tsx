import React, { useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Save,
  CheckCircle2,
  AlertTriangle,
  GraduationCap,
} from 'lucide-react';
import { api } from '../api/client';
import { formatDate } from '../utils/format';

const RELATIONS = ['Suami', 'Istri', 'Anak', 'Ayah', 'Ibu'];
const EDUCATION_LEVELS = [
  'Belum Sekolah',
  'TK / PAUD',
  'SD / MI',
  'SMP / MTs',
  'SMA / SMK / MA',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
];

const EMPTY_FORM = {
  fullName: '',
  relation: '',
  gender: '',
  birthDate: '',
  educationLevel: '',
  occupation: '',
};

export function FamilyPage() {
  const [employee, setEmployee] = useState<any>(null);
  const [families, setFamilies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/auth/profile');
      setEmployee(res.data.employee || null);
      setFamilies(res.data.employee?.families || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleEdit = (f: any) => {
    setEditingId(f.id);
    setForm({
      fullName: f.fullName || '',
      relation: f.relation || '',
      gender: f.gender || '',
      birthDate: f.birthDate ? new Date(f.birthDate).toISOString().slice(0, 10) : '',
      educationLevel: f.educationLevel || '',
      occupation: f.occupation || '',
    });
    setNotice('');
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const payload = {
        fullName: form.fullName,
        relation: form.relation,
        gender: form.gender || null,
        birthDate: form.birthDate || null,
        educationLevel: form.educationLevel || null,
        occupation: form.occupation || null,
      };
      const res = editingId
        ? await api.put(`/auth/profile/families/${editingId}`, payload)
        : await api.post('/auth/profile/families', payload);
      setNotice(res.data.message || 'Anggota keluarga berhasil disimpan.');
      resetForm();
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan anggota keluarga');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (f: any) => {
    if (!confirm(`Hapus ${f.fullName} (${f.relation}) dari daftar keluarga?`)) return;
    setNotice('');
    setError('');
    try {
      const res = await api.delete(`/auth/profile/families/${f.id}`);
      setNotice(res.data.message || 'Anggota keluarga berhasil dihapus.');
      if (editingId === f.id) resetForm();
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menghapus anggota keluarga');
    }
  };

  if (loading && !employee) {
    return <div className="py-16 text-center text-sm text-slate-400">Memuat data keluarga...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Keluarga Karyawan</h1>
          <p className="text-sm text-slate-500">
            Tambahkan data anggota keluarga inti Anda (suami/istri, anak, ayah, ibu) beserta tingkat pendidikan.
          </p>
        </div>
        {employee && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800">
            <Users className="h-3.5 w-3.5" /> {employee.fullName} ({employee.nip})
          </span>
        )}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!employee ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM untuk menautkan akun dengan data karyawan.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Form Tambah / Edit Anggota Keluarga */}
          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 lg:col-span-2"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              {editingId ? (
                <Pencil className="h-4 w-4 text-orange-600" />
              ) : (
                <Plus className="h-4 w-4 text-orange-600" />
              )}
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Anggota Keluarga' : 'Tambah Anggota Keluarga'}
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="misal: Siti Aminah"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Hubungan *</label>
                <select
                  required
                  value={form.relation}
                  onChange={(e) => setForm({ ...form, relation: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Hubungan --</option>
                  {RELATIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                  {form.relation && !RELATIONS.includes(form.relation) && (
                    <option value={form.relation}>{form.relation}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jenis Kelamin</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tanggal Lahir</label>
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tingkat Pendidikan</label>
                <select
                  value={form.educationLevel}
                  onChange={(e) => setForm({ ...form, educationLevel: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Pendidikan --</option>
                  {EDUCATION_LEVELS.map((ed) => (
                    <option key={ed} value={ed}>{ed}</option>
                  ))}
                  {form.educationLevel && !EDUCATION_LEVELS.includes(form.educationLevel) && (
                    <option value={form.educationLevel}>{form.educationLevel}</option>
                  )}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Pekerjaan</label>
                <input
                  value={form.occupation}
                  onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                  placeholder="misal: Pelajar / Mahasiswa / Karyawan Swasta"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Anggota'}</span>
              </button>
            </div>
          </form>

          {/* Daftar Anggota Keluarga */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 lg:col-span-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-orange-600" />
                <h2 className="text-base font-semibold text-slate-900">Daftar Keluarga Inti</h2>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {families.length} anggota
              </span>
            </div>

            {families.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada anggota keluarga yang ditambahkan.</p>
            ) : (
              <div className="space-y-2.5">
                {families.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800">
                          {f.relation}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{f.fullName}</span>
                        {f.gender && <span className="text-xs text-slate-500">• {f.gender}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                          Pendidikan: <b className="font-semibold text-slate-800">{f.educationLevel || '-'}</b>
                        </span>
                        <span>Lahir: {formatDate(f.birthDate)}</span>
                        {f.occupation && <span>Pekerjaan: {f.occupation}</span>}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEdit(f)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(f)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
