import React, { useEffect, useState } from 'react';
import {
  Mail,
  Save,
  PlugZap,
  Send,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';

const PLACEHOLDERS = [
  '{nama_donatur}',
  '{kode_donatur}',
  '{periode}',
  '{total_donasi}',
  '{jumlah_transaksi}',
  '{nama_organisasi}',
];

const RECEIPT_PLACEHOLDERS = [
  '{nama_donatur}',
  '{kode_donatur}',
  '{no_kuitansi}',
  '{tanggal_donasi}',
  '{rincian_donasi}',
  '{total_donasi}',
  '{terbilang}',
  '{nama_organisasi}',
];

export function EmailSettingsPage() {
  const [form, setForm] = useState({
    smtpHost: '',
    smtpPort: '587',
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    fromName: 'LAZISMU',
    fromEmail: '',
    replyTo: '',
    delayMs: '1000',
    defaultSubject: '',
    defaultBody: '',
    receiptSubject: '',
    receiptBody: '',
    publicBaseUrl: '',
  });
  const [hasPassword, setHasPassword] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const res = await api.get('/email-reports/settings');
    const s = res.data;
    setForm({
      smtpHost: s.smtpHost || '',
      smtpPort: String(s.smtpPort || 587),
      smtpSecure: Boolean(s.smtpSecure),
      smtpUser: s.smtpUser || '',
      smtpPass: '',
      fromName: s.fromName || 'LAZISMU',
      fromEmail: s.fromEmail || '',
      replyTo: s.replyTo || '',
      delayMs: String(s.delayMs || 1000),
      defaultSubject: s.defaultSubject || '',
      defaultBody: s.defaultBody || '',
      receiptSubject: s.receiptSubject || '',
      receiptBody: s.receiptBody || '',
      publicBaseUrl: s.publicBaseUrl || '',
    });
    setHasPassword(Boolean(s.hasPassword));
    setIsConfigured(Boolean(s.isConfigured));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const res = await api.put('/email-reports/settings', {
        smtpHost: form.smtpHost,
        smtpPort: Number(form.smtpPort) || 587,
        smtpSecure: form.smtpSecure,
        smtpUser: form.smtpUser,
        smtpPass: form.smtpPass || undefined,
        fromName: form.fromName,
        fromEmail: form.fromEmail,
        replyTo: form.replyTo || null,
        delayMs: Number(form.delayMs) || 1000,
        defaultSubject: form.defaultSubject,
        defaultBody: form.defaultBody,
        receiptSubject: form.receiptSubject,
        receiptBody: form.receiptBody,
        publicBaseUrl: form.publicBaseUrl || null,
      });
      setHasPassword(Boolean(res.data.hasPassword));
      setIsConfigured(Boolean(res.data.isConfigured));
      setForm((f) => ({ ...f, smtpPass: '' }));
      setNotice('Pengaturan SMTP & template email berhasil disimpan.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan pengaturan SMTP');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setNotice('');
    setError('');
    try {
      const res = await api.post('/email-reports/settings/test-connection', {
        smtpHost: form.smtpHost,
        smtpPort: Number(form.smtpPort) || 587,
        smtpSecure: form.smtpSecure,
        smtpUser: form.smtpUser,
        smtpPass: form.smtpPass || undefined,
      });
      setNotice(res.data.message);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Koneksi SMTP gagal');
    } finally {
      setTestingConn(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setSendingTest(true);
    setNotice('');
    setError('');
    try {
      const res = await api.post('/email-reports/settings/test-send', {
        testEmail: testEmail.trim(),
      });
      setNotice(res.data.message);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengirim email uji coba');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pengaturan Email (SMTP) & Template</h1>
          <p className="text-sm text-slate-500">
            Konfigurasi server SMTP (misalnya Sumopod SMTP, Google Workspace, atau mail server kantor) untuk pengiriman Laporan Donasi Massal
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isConfigured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {isConfigured ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
          {isConfigured ? 'SMTP Terkonfigurasi' : 'SMTP Belum Disetel'}
        </span>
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

      <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-900 flex items-start gap-2.5">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-orange-600" />
        <div>
          <b>Tips Konfigurasi SMTP (Sumopod / Umum):</b> Gunakan <b>Port 587</b> dengan SSL/TLS langsung <b>tidak dicentang</b> (STARTTLS otomatis), atau <b>Port 465</b> dengan <b>SSL/TLS langsung dicentang</b>. Setelah menyimpan, gunakan tombol <b>Tes Koneksi SMTP</b> dan <b>Kirim Email Uji Coba</b> sebelum melakukan pengiriman massal ke donatur.
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Kiri: Konfigurasi SMTP */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Mail className="h-4 w-4 text-orange-600" />
            <h2 className="text-base font-semibold text-slate-900">Server SMTP & Pengirim</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">SMTP Host *</label>
              <input
                value={form.smtpHost}
                onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                placeholder="smtp.sumopod.com / mail.lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">SMTP Port *</label>
                <input
                  type="number"
                  value={form.smtpPort}
                  onChange={(e) => setForm({ ...form, smtpPort: e.target.value })}
                  placeholder="587"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jeda Kirim (ms)</label>
                <input
                  type="number"
                  min={200}
                  max={10000}
                  value={form.delayMs}
                  onChange={(e) => setForm({ ...form, delayMs: e.target.value })}
                  placeholder="1000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.smtpSecure}
                  onChange={(e) => setForm({ ...form, smtpSecure: e.target.checked })}
                />
                Gunakan SSL/TLS Langsung (centang hanya jika memakai Port 465; biarkan kosong untuk Port 587 STARTTLS)
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">SMTP Username</label>
              <input
                value={form.smtpUser}
                onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
                placeholder="noreply@lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                SMTP Password / App Password {hasPassword && <span className="text-emerald-600">(sudah tersimpan)</span>}
              </label>
              <input
                type="password"
                value={form.smtpPass}
                onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
                placeholder={hasPassword ? 'Kosongkan jika tidak mengubah password' : 'Masukkan password SMTP'}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Pengirim (From Name) *</label>
              <input
                required
                value={form.fromName}
                onChange={(e) => setForm({ ...form, fromName: e.target.value })}
                placeholder="LAZISMU"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email Pengirim (From Email) *</label>
              <input
                type="email"
                value={form.fromEmail}
                onChange={(e) => setForm({ ...form, fromEmail: e.target.value })}
                placeholder="info@lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Reply-To Email (opsional — jika donatur membalas)</label>
              <input
                type="email"
                value={form.replyTo}
                onChange={(e) => setForm({ ...form, replyTo: e.target.value })}
                placeholder="cs@lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                URL Publik Aplikasi (opsional — untuk menampilkan gambar banner Email Kampanye)
              </label>
              <input
                value={form.publicBaseUrl}
                onChange={(e) => setForm({ ...form, publicBaseUrl: e.target.value })}
                placeholder="https://sad.lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Alamat server yang bisa diakses publik dari internet (tanpa garis miring di akhir). Dipakai agar gambar banner tampil di Gmail/email penerima. Jika kosong, dipakai alamat browser saat mengirim.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Template Default Email Laporan Donasi</h3>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>Klik variabel untuk menyisipkan ke isi email:</span>
              {PLACEHOLDERS.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, defaultBody: `${f.defaultBody}${ph}` }))}
                  className="rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-orange-800 hover:bg-orange-100"
                >
                  {ph}
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Subjek Email Default *</label>
              <input
                required
                value={form.defaultSubject}
                onChange={(e) => setForm({ ...form, defaultSubject: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Isi Email Default (Laporan Donasi)</label>
              <textarea
                rows={7}
                value={form.defaultBody}
                onChange={(e) => setForm({ ...form, defaultBody: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm leading-relaxed"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Template Default Pengiriman Kuitansi (BSZ PDF)</h3>
              <p className="text-xs text-slate-500">
                Digunakan saat mengirim Kuitansi 1/2 A4 (PDF) ke email donatur dari menu Transaksi Donasi atau Profil 360° Donatur.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>Klik variabel untuk menyisipkan ke isi email kuitansi:</span>
              {RECEIPT_PLACEHOLDERS.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, receiptBody: `${f.receiptBody}${ph}` }))}
                  className="rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-orange-800 hover:bg-orange-100"
                >
                  {ph}
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Subjek Email Default (Kuitansi) *</label>
              <input
                required
                value={form.receiptSubject}
                onChange={(e) => setForm({ ...form, receiptSubject: e.target.value })}
                placeholder="Kuitansi Donasi #{no_kuitansi} — {nama_organisasi}"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Isi Email Default (Kuitansi)</label>
              <textarea
                rows={7}
                value={form.receiptBody}
                onChange={(e) => setForm({ ...form, receiptBody: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm leading-relaxed"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={testingConn || !form.smtpHost}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <PlugZap className="h-4 w-4 text-orange-600" />
              <span>{testingConn ? 'Menguji Koneksi...' : 'Tes Koneksi SMTP'}</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan SMTP'}</span>
            </button>
          </div>
        </div>

        {/* Kanan: Uji Kirim Email */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Kirim Email Uji Coba</h2>
            <p className="text-xs text-slate-500">
              Simpan pengaturan SMTP terlebih dahulu, lalu kirim email uji coba ke inbox Anda sendiri untuk memastikan email masuk dengan lancar (tidak ditolak server).
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Email Tujuan Uji Coba</label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="nama@emailanda.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={sendingTest || !isConfigured || !testEmail.trim()}
                onClick={handleSendTest}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                <span>{sendingTest ? 'Mengirim Uji Coba...' : 'Kirim Email Uji Coba'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600 space-y-2">
            <div className="font-semibold text-slate-800">Keamanan & Anti-Spam</div>
            <ul className="list-disc pl-4 space-y-1">
              <li>Password SMTP disimpan di database server dan tidak pernah ditampilkan ulang ke browser.</li>
              <li>Pengiriman massal memakai antrean bertahap dengan jeda antar email (default 1.000 ms) untuk menjaga reputasi domain &amp; mencegah batas rate-limit SMTP.</li>
              <li>Setiap email yang gagal tercatat error-nya dan bisa dikirim ulang secara selektif.</li>
            </ul>
          </div>
        </div>
      </form>
    </div>
  );
}
