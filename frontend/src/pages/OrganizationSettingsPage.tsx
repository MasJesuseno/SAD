import React, { useEffect, useState } from 'react';
import { Upload, Trash2, Save, Image as ImageIcon, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';
import { useBranding } from '../context/BrandingContext';

export function OrganizationSettingsPage() {
  const { branding, refreshBranding } = useBranding();
  const [form, setForm] = useState({
    organizationName: '',
    shortName: '',
    tagline: '',
    address: '',
    phone: '',
    fax: '',
    email: '',
    website: '',
    legalDecree: '',
    receiptDisclaimerText: '',
    reportPrayerText: '',
    reportPrayerSource: '',
    reportThankYouText: '',
    reportCsNote: '',
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const res = await api.get('/organization/settings');
    const s = res.data;
    setForm({
      organizationName: s.organizationName || 'LAZISMU',
      shortName: s.shortName || 'LAZISMU SAD',
      tagline: s.tagline || '',
      address: s.address || '',
      phone: s.phone || '',
      fax: s.fax || '',
      email: s.email || '',
      website: s.website || '',
      legalDecree: s.legalDecree || '',
      receiptDisclaimerText: s.receiptDisclaimerText || '',
      reportPrayerText: s.reportPrayerText || '',
      reportPrayerSource: s.reportPrayerSource || '',
      reportThankYouText: s.reportThankYouText || '',
      reportCsNote: s.reportCsNote || '',
    });
    setLogoPreview(s.logoUrl || null);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await api.put('/organization/settings', form);
      await refreshBranding();
      setNotice('Profil organisasi berhasil disimpan dan diterapkan di seluruh sistem.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan profil organisasi');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logoFile) return;
    setUploading(true);
    setNotice('');
    setError('');
    try {
      const fd = new FormData();
      fd.append('logo', logoFile);
      const res = await api.post('/organization/settings/logo', fd);
      setLogoPreview(res.data.logoUrl);
      setLogoFile(null);
      await refreshBranding();
      setNotice('Logo organisasi berhasil diperbarui — langsung tampil di Login, Sidebar, Kuitansi & Laporan PDF!');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengunggah logo');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteLogo = async () => {
    if (!confirm('Hapus logo organisasi dan kembali ke badge default?')) return;
    await api.delete('/organization/settings/logo');
    setLogoPreview(null);
    setLogoFile(null);
    await refreshBranding();
    setNotice('Logo organisasi dihapus.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profil & Logo Organisasi</h1>
        <p className="text-sm text-slate-500">
          Logo dan identitas di sini digunakan secara terpusat di <b>Halaman Login, Sidebar, E-Kwitansi / BSZ PDF, dan Laporan Donasi PDF</b>
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Card Upload Logo */}
        <form onSubmit={handleUploadLogo} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Logo Organisasi</h2>
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6">
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="Logo Organisasi"
                className="max-h-28 max-w-[200px] rounded-lg object-contain p-1"
              />
            ) : (
              <div className="text-center text-xs text-slate-400">
                <ImageIcon className="mx-auto mb-2 h-10 w-10 text-slate-300" />
                Belum ada logo organisasi
              </div>
            )}

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5" />
              <span>{logoFile ? logoFile.name : 'Pilih Logo (PNG / JPG)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setLogoFile(f);
                  setLogoPreview(URL.createObjectURL(f));
                }}
                className="hidden"
              />
            </label>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Disarankan PNG transparan (maks. 2 MB) agar rapi di web & dokumen PDF.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            {branding.logoUrl && (
              <button
                type="button"
                onClick={handleDeleteLogo}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Hapus Logo
              </button>
            )}
            <button
              type="submit"
              disabled={!logoFile || uploading}
              className="ml-auto rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
            >
              {uploading ? 'Mengunggah...' : 'Simpan Logo'}
            </button>
          </div>
        </form>

        {/* Card Profil Identitas */}
        <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Identitas & Kop Dokumen</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Resmi Organisasi *</label>
              <input
                required
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                placeholder="LAZISMU"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Singkat Aplikasi (Sidebar) *</label>
              <input
                required
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                placeholder="LAZISMU SAD"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Tagline / Subjudul Kop</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="Memberi Untuk Negeri"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Kantor Pusat</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Telepon / Call Center</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Fax (opsional)</label>
              <input value={form.fax} onChange={(e) => setForm({ ...form, fax: e.target.value })} placeholder="-" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email Resmi</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Website</label>
              <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://lazismu.org" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Legalitas / SK Menteri Agama (Tampil di Panel Kiri Atas Kuitansi 1/2 A4)</label>
              <textarea
                rows={3}
                value={form.legalDecree}
                onChange={(e) => setForm({ ...form, legalDecree: e.target.value })}
                placeholder={'Lembaga Zakat Nasional\nSK. Menteri Agama RI\nNo.90 Tahun 2022'}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Catatan / Pernyataan Hukum &amp; Syariah Kuitansi BSZ (Tampil di Kotak Kiri Bawah Kuitansi 1/2 A4)
              </label>
              <textarea
                rows={6}
                value={form.receiptDisclaimerText}
                onChange={(e) => setForm({ ...form, receiptDisclaimerText: e.target.value })}
                placeholder="Pisahkan antar paragraf dengan 1 baris kosong (Enter 2x)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Pisahkan paragraf dengan 1 baris kosong (Enter 2x). Ukuran huruf di kotak kuitansi otomatis menyesuaikan agar tetap rapi di 1 halaman.
              </p>
            </div>

            {/* Pengaturan Teks Laporan Donasi */}
            <div className="sm:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <h3 className="text-sm font-semibold text-slate-900">Pengaturan Teks Laporan Donasi Donatur</h3>
              <p className="text-xs text-slate-500">
                Teks ini otomatis ditampilkan saat mencetak Laporan Donasi per Periode dari Profil 360° Donatur.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Doa / Ayat di Laporan Donasi</label>
              <textarea
                rows={3}
                value={form.reportPrayerText}
                onChange={(e) => setForm({ ...form, reportPrayerText: e.target.value })}
                placeholder='"Perumpamaan orang-orang yang menafkahkan hartanya di jalan Allah..."'
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Sumber Ayat / Doa</label>
              <input
                value={form.reportPrayerSource}
                onChange={(e) => setForm({ ...form, reportPrayerSource: e.target.value })}
                placeholder="( QS. Al Baqarah [2] : 261 )"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Ucapan Terima Kasih di Laporan Donasi</label>
              <textarea
                rows={3}
                value={form.reportThankYouText}
                onChange={(e) => setForm({ ...form, reportThankYouText: e.target.value })}
                placeholder="Jazaakumullah Khairan Katsiran, atas sedekah (zakat, infak, shodaqoh, waqaf)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Catatan Koreksi Nama/Alamat (Customer Service)</label>
              <input
                value={form.reportCsNote}
                onChange={(e) => setForm({ ...form, reportCsNote: e.target.value })}
                placeholder="Apabila terdapat kesalahan nama dan alamat, mohon menghubungi Customer Service kami..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Profil Organisasi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
