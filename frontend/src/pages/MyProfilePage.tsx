import React, { useEffect, useState } from 'react';
import {
  UserCircle2,
  Save,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  ScanFace,
  Building2,
  MapPin,
  Briefcase,
  ShieldCheck,
  CalendarClock,
  GraduationCap,
  Trash2,
  Upload,
  FileText,
  Pencil,
  Plus,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CameraPhotoCapture } from '../components/CameraPhotoCapture';
import { formatDate, formatDateTime } from '../utils/format';

export function MyProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Edit personal data form
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Photo state
  const [savingPhoto, setSavingPhoto] = useState(false);

  // Change password form
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  // Education history state
  const EMPTY_EDU = { jenjang: '', institution: '', graduationYear: '', file: null as File | null, removeCertificate: false };
  const [eduForm, setEduForm] = useState(EMPTY_EDU);
  const [editingEduId, setEditingEduId] = useState<number | null>(null);
  const [savingEdu, setSavingEdu] = useState(false);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/auth/profile');
      const p = res.data;
      setProfile(p);
      setForm({
        fullName: p.fullName || '',
        email: p.email || '',
        phone: p.phone || '',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice('');
    setError('');
    try {
      const res = await api.put('/auth/profile', {
        fullName: form.fullName,
        email: form.email || null,
        phone: form.phone || null,
      });
      setNotice(res.data.message || 'Data profil berhasil diperbarui.');
      await Promise.all([load(), refreshUser()]);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memperbarui data profil');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePhoto = async (file: File) => {
    setSavingPhoto(true);
    setNotice('');
    setError('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await api.post('/auth/profile/photo', fd);
      setNotice(res.data.message || 'Foto wajah berhasil diperbarui.');
      await Promise.all([load(), refreshUser()]);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan foto wajah');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!confirm('Hapus foto wajah Anda dari profil?')) return;
    setSavingPhoto(true);
    setNotice('');
    setError('');
    try {
      const res = await api.delete('/auth/profile/photo');
      setNotice(res.data.message || 'Foto wajah dihapus.');
      await Promise.all([load(), refreshUser()]);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menghapus foto wajah');
    } finally {
      setSavingPhoto(false);
    }
  };

  const resetEduForm = () => {
    setEduForm(EMPTY_EDU);
    setEditingEduId(null);
  };

  const handleSaveEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdu(true);
    setNotice('');
    setError('');
    try {
      const fd = new FormData();
      fd.append('jenjang', eduForm.jenjang);
      fd.append('institution', eduForm.institution);
      fd.append('graduationYear', eduForm.graduationYear);
      if (eduForm.file) fd.append('certificate', eduForm.file);
      if (eduForm.removeCertificate) fd.append('removeCertificate', 'true');
      const res = editingEduId
        ? await api.put(`/auth/profile/educations/${editingEduId}`, fd)
        : await api.post('/auth/profile/educations', fd);
      setNotice(res.data.message || 'Riwayat pendidikan berhasil disimpan.');
      resetEduForm();
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan riwayat pendidikan');
    } finally {
      setSavingEdu(false);
    }
  };

  const handleEditEducation = (edu: any) => {
    setEditingEduId(edu.id);
    setEduForm({
      jenjang: edu.jenjang || '',
      institution: edu.institution || '',
      graduationYear: edu.graduationYear ? String(edu.graduationYear) : '',
      file: null,
      removeCertificate: false,
    });
    setNotice('');
    setError('');
  };

  const handleDeleteEducation = async (edu: any) => {
    if (!confirm(`Hapus riwayat pendidikan ${edu.jenjang} — ${edu.institution}?`)) return;
    setNotice('');
    setError('');
    try {
      const res = await api.delete(`/auth/profile/educations/${edu.id}`);
      setNotice(res.data.message || 'Riwayat pendidikan berhasil dihapus.');
      if (editingEduId === edu.id) resetEduForm();
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menghapus riwayat pendidikan');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setSavingPw(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setNotice(res.data.message || 'Password berhasil diperbarui.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengganti password');
    } finally {
      setSavingPw(false);
    }
  };

  if (loading && !profile) {
    return <div className="py-16 text-center text-sm text-slate-400">Memuat data My Profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
          <p className="text-sm text-slate-500">
            Perbarui data pribadi, ganti password, serta daftarkan foto wajah (kamera / upload) untuk Face Recognition absensi
          </p>
        </div>
        {profile?.photoUrl ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ScanFace className="h-4 w-4" /> Foto Wajah Terdaftar (Face Ready)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            <AlertTriangle className="h-4 w-4" /> Belum Ada Foto Wajah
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Kolom Kiri: Foto Wajah (Kamera & Upload) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ScanFace className="h-4 w-4 text-orange-600" />
            <h2 className="text-base font-semibold text-slate-900">Foto Wajah (Face Recognition)</h2>
          </div>

          <CameraPhotoCapture
            currentPhotoUrl={profile?.photoUrl}
            onSaveFile={handleSavePhoto}
            onDeletePhoto={profile?.photoUrl ? handleDeletePhoto : undefined}
            saving={savingPhoto}
          />
        </div>

        {/* Kolom Kanan: Info Kepegawaian + Form Update Data + Ganti Password */}
        <div className="space-y-6 lg:col-span-2">
          {/* Ringkasan Kepegawaian & Penempatan (Read-only dari HR/Admin) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-orange-600" />
                <h2 className="text-base font-semibold text-slate-900">Informasi Kepegawaian &amp; Akses</h2>
              </div>
              <span className="font-mono text-xs text-slate-500">@{profile?.username}</span>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-slate-400">NIP / Status Karyawan</div>
                <div className="mt-1 font-semibold text-slate-900">
                  {profile?.employee ? `${profile.employee.nip} (${profile.employee.employmentStatus})` : 'Non-Karyawan / Kontrak'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-1 text-slate-400">
                  <Building2 className="h-3 w-3" /> Cabang
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {profile?.currentBranch?.name || profile?.employee?.branch?.name || '-'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-1 text-slate-400">
                  <MapPin className="h-3 w-3" /> Counter / Lokasi Kerja
                </div>
                <div className="mt-1 font-semibold text-orange-700">
                  {profile?.currentCounter?.name || 'Umum Cabang'}
                </div>
              </div>
              {profile?.employee && (
                <>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Direktorat</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {profile.employee.directorate?.name || '-'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Divisi &amp; Jabatan</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {[profile.employee.department?.name, profile.employee.position?.name].filter(Boolean).join(' • ') || '-'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Tanggal Masuk / Selesai</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {formatDate(profile.employee.joinDate)}
                      {profile.employee.endDate ? ` — s/d ${formatDate(profile.employee.endDate)}` : ' (Tanpa Batas)'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Atasan Langsung</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {profile.employee.manager ? `${profile.employee.manager.fullName} (${profile.employee.manager.nip})` : '-'}
                    </div>
                  </div>
                </>
              )}
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="flex items-center gap-1 text-slate-400">
                  <ShieldCheck className="h-3 w-3" /> Role Akses
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(profile?.roles || []).map((r: any) => (
                    <span key={r.id} className="rounded-full bg-orange-100 px-2.5 py-0.5 font-semibold text-orange-800">
                      {r.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-1 text-slate-400">
                  <CalendarClock className="h-3 w-3" /> Masa Aktif Login
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {profile?.activeUntil ? `s/d ${formatDate(profile.activeUntil)}` : 'Unlimited'}
                </div>
                <div className="text-[10px] text-slate-400">Login terakhir: {formatDateTime(profile?.lastLoginAt)}</div>
              </div>
            </div>
          </div>

          {/* Form Update Data Pribadi */}
          <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserCircle2 className="h-4 w-4 text-orange-600" />
              <h2 className="text-base font-semibold text-slate-900">Perbarui Data Pribadi</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nama@lazismu.org"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">No. HP / WhatsApp</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0812xxxxxxxx"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}</span>
              </button>
            </div>
          </form>

          {/* Riwayat Pendidikan (diisi sendiri oleh karyawan) */}
          {profile?.employee && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <GraduationCap className="h-4 w-4 text-orange-600" />
                <h2 className="text-base font-semibold text-slate-900">Riwayat Pendidikan</h2>
                <span className="ml-auto text-[11px] text-slate-400">Data diisi sendiri oleh karyawan</span>
              </div>

              {(profile.employee.educations || []).length > 0 ? (
                <div className="space-y-2">
                  {(profile.employee.educations || []).map((edu: any) => (
                    <div
                      key={edu.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800">
                            {edu.jenjang}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">{edu.institution}</span>
                          {edu.graduationYear && (
                            <span className="text-xs text-slate-500">• Lulus {edu.graduationYear}</span>
                          )}
                        </div>
                        {edu.certificateUrl && (
                          <a
                            href={edu.certificateUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" /> Lihat Ijazah{edu.certificateName ? ` (${edu.certificateName})` : ''}
                          </a>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditEducation(edu)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEducation(edu)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Belum ada riwayat pendidikan. Silakan tambahkan di bawah ini.</p>
              )}

              <form onSubmit={handleSaveEducation} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  {editingEduId ? <Pencil className="h-3.5 w-3.5 text-orange-600" /> : <Plus className="h-3.5 w-3.5 text-orange-600" />}
                  <span>{editingEduId ? 'Edit Riwayat Pendidikan' : 'Tambah Riwayat Pendidikan'}</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Jenjang *</label>
                    <select
                      required
                      value={eduForm.jenjang}
                      onChange={(e) => setEduForm({ ...eduForm, jenjang: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Pilih Jenjang --</option>
                      {['SD', 'SMP', 'SMA/SMK', 'D3', 'D4', 'S1', 'S2', 'S3'].map((j) => (
                        <option key={j} value={j}>{j}</option>
                      ))}
                      {eduForm.jenjang && !['SD', 'SMP', 'SMA/SMK', 'D3', 'D4', 'S1', 'S2', 'S3'].includes(eduForm.jenjang) && (
                        <option value={eduForm.jenjang}>{eduForm.jenjang}</option>
                      )}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Asal Kampus / Sekolah *</label>
                    <input
                      required
                      value={eduForm.institution}
                      onChange={(e) => setEduForm({ ...eduForm, institution: e.target.value })}
                      placeholder="misal: Universitas Muhammadiyah Yogyakarta"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Tahun Lulus</label>
                    <input
                      type="number"
                      min={1950}
                      max={2100}
                      value={eduForm.graduationYear}
                      onChange={(e) => setEduForm({ ...eduForm, graduationYear: e.target.value })}
                      placeholder="misal: 2020"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Ijazah <span className="font-normal text-slate-400">(opsional — PDF/JPG/PNG, maks. 5 MB)</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{eduForm.file ? eduForm.file.name : 'Pilih file ijazah'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(e) => setEduForm({ ...eduForm, file: e.target.files?.[0] || null })}
                      />
                    </label>
                    {editingEduId && profile?.employee?.educations?.find((x: any) => x.id === editingEduId)?.certificateUrl && (
                      <label className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                        <input
                          type="checkbox"
                          checked={eduForm.removeCertificate}
                          onChange={(e) => setEduForm({ ...eduForm, removeCertificate: e.target.checked })}
                          className="h-3.5 w-3.5 accent-orange-600"
                        />
                        Hapus ijazah yang sudah diunggah
                      </label>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  {editingEduId && (
                    <button
                      type="button"
                      onClick={resetEduForm}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-100"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingEdu}
                    className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>{savingEdu ? 'Menyimpan...' : editingEduId ? 'Simpan Perubahan' : 'Tambah Pendidikan'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Form Ganti Password */}
          <form onSubmit={handleChangePassword} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <KeyRound className="h-4 w-4 text-orange-600" />
              <h2 className="text-base font-semibold text-slate-900">Keamanan &amp; Ganti Password</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Password Saat Ini *</label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Password Baru (min. 6 karakter) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Konfirmasi Password Baru *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPw}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{savingPw ? 'Memperbarui...' : 'Ubah Password'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
