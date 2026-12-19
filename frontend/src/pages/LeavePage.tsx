import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Send,
  Paperclip,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { formatDate } from '../utils/format';

function isoLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function countDays(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00Z`).getTime();
  const e = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Menunggu Approval', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Disetujui', cls: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { label: 'Ditolak', cls: 'bg-red-100 text-red-700' },
};

const TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  CUTI: { label: 'Cuti', cls: 'bg-sky-100 text-sky-800' },
  IZIN: { label: 'Ijin', cls: 'bg-violet-100 text-violet-800' },
};

export function LeavePage() {
  const today = isoLocalDate(new Date());
  const [form, setForm] = useState({
    type: 'CUTI',
    startDate: today,
    endDate: today,
    reason: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/leaves/me');
      setItems(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat riwayat cuti & ijin');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const f = e.target.files?.[0] || null;
    if (!f) {
      setFile(null);
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (!allowed.includes(f.type)) {
      setFileError('Dokumen harus berformat PDF, JPG, atau PNG.');
      setFile(null);
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setFileError('Ukuran dokumen maksimal 5 MB.');
      setFile(null);
      return;
    }
    setFile(f);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (form.endDate < form.startDate) {
      setError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (form.reason.trim().length < 5) {
      setError('Alasan / keterangan minimal 5 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('type', form.type);
      fd.append('startDate', form.startDate);
      fd.append('endDate', form.endDate);
      fd.append('reason', form.reason.trim());
      if (file) fd.append('document', file);
      const res = await api.post('/leaves', fd);
      setNotice(res.data.message || 'Pengajuan berhasil dikirim.');
      setForm({ type: 'CUTI', startDate: today, endDate: today, reason: '' });
      setFile(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mengirim pengajuan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cuti &amp; Ijin</h1>
        <p className="text-sm text-slate-500">
          Ajukan permohonan cuti atau ijin. Pengajuan akan dikirim ke atasan untuk disetujui. Dokumen pendukung (opsional) dapat diunggah.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" /> <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Form Pengajuan */}
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Send className="h-4 w-4 text-orange-600" /> Form Pengajuan
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Jenis Pengajuan *</label>
            <div className="flex gap-2">
              {(['CUTI', 'IZIN'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, type: t })}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    form.type === t
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t === 'CUTI' ? 'Cuti' : 'Ijin'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tanggal Mulai *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => {
                  const startDate = e.target.value;
                  setForm({ ...form, startDate, endDate: form.endDate < startDate ? startDate : form.endDate });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tanggal Selesai *</label>
              <input
                type="date"
                required
                min={form.startDate}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Jumlah hari: <b>{countDays(form.startDate, form.endDate)} hari</b>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Alasan / Keterangan *</label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Contoh: Keperluan keluarga / sakit / dinas luar"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Dokumen Pendukung (Opsional)</label>
            {!file ? (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-600 hover:bg-slate-100">
                <Upload className="h-4 w-4" /> Pilih Dokumen (PDF / JPG / PNG, maks. 5 MB)
                <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={handleFileChange} className="hidden" />
              </label>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="shrink-0 rounded-lg p-1 text-orange-700 hover:bg-orange-100"
                  title="Hapus dokumen"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {fileError && <div className="mt-1 text-[11px] text-red-600">{fileError}</div>}
            <div className="mt-1 text-[11px] text-slate-400">Opsional. Lampirkan surat dokter, surat tugas, atau dokumen pendukung lainnya.</div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> {submitting ? 'Mengirim...' : 'Ajukan'}
            </button>
          </div>
        </form>

        {/* Riwayat Pengajuan */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-3">
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
            <CalendarDays className="h-4 w-4 text-orange-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Riwayat Pengajuan Saya</h2>
              <p className="text-xs text-slate-500">{items.length} pengajuan</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Alasan</th>
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Catatan Atasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">Memuat data...</td>
                  </tr>
                )}
                {!loading && items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">Belum ada pengajuan cuti / ijin.</td>
                  </tr>
                )}
                {items.map((row) => {
                  const sBadge = STATUS_BADGE[row.status] || { label: row.status, cls: 'bg-slate-100 text-slate-600' };
                  const tBadge = TYPE_BADGE[row.type] || { label: row.type, cls: 'bg-slate-100 text-slate-600' };
                  const days = countDays(String(row.startDate).slice(0, 10), String(row.endDate).slice(0, 10));
                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tBadge.cls}`}>{tBadge.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div>{formatDate(row.startDate)}</div>
                        <div className="text-slate-400">s/d {formatDate(row.endDate)} ({days} hari)</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="max-w-[220px] whitespace-pre-wrap">{row.reason}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.documentUrl ? (
                          <a
                            href={row.documentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-medium text-orange-700 hover:bg-orange-100"
                            title={row.documentName || 'Lihat dokumen'}
                          >
                            <FileText className="h-3.5 w-3.5" /> Lihat
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sBadge.cls}`}>{sBadge.label}</span>
                        {row.reviewedBy && (
                          <div className="mt-1 text-[11px] text-slate-400">
                            Oleh: {row.reviewedBy.fullName || row.reviewedBy.username}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{row.reviewNotes || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
