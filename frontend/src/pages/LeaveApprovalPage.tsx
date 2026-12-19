import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  FileClock,
  History,
  CalendarDays,
  AlertTriangle,
  FileText,
  Paperclip,
} from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { formatDate, formatDateTime } from '../utils/format';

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

export function LeaveApprovalPage() {
  const [tab, setTab] = useState<'PENDING' | 'ALL'>('PENDING');
  const [typeFilter, setTypeFilter] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [target, setTarget] = useState<any>(null);
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async (status = tab, type = typeFilter) => {
    setLoading(true);
    setError('');
    try {
      const params: any = { status };
      if (type) params.type = type;
      const res = await api.get('/leaves', { params });
      setItems(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat pengajuan cuti & ijin');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab, typeFilter);
  }, [tab, typeFilter]);

  const openDecision = (row: any, kind: 'approve' | 'reject') => {
    setTarget(row);
    setDecision(kind);
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/leaves/${target.id}/approve`, {
        approve: decision === 'approve',
        notes: notes.trim() || null,
      });
      setNotice(res.data.message || 'Pengajuan diproses.');
      setTarget(null);
      await load(tab, typeFilter);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memproses pengajuan');
      setTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Approval Cuti &amp; Ijin</h1>
          <p className="text-sm text-slate-500">
            Setujui atau tolak pengajuan cuti dan ijin karyawan. Dokumen pendukung dapat dilihat sebelum memberi keputusan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Jenis</option>
            <option value="CUTI">Cuti</option>
            <option value="IZIN">Ijin</option>
          </select>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setTab('PENDING')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'PENDING' ? 'bg-orange-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileClock className="h-3.5 w-3.5" /> Menunggu Approval
            </button>
            <button
              type="button"
              onClick={() => setTab('ALL')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === 'ALL' ? 'bg-orange-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Semua Riwayat
            </button>
          </div>
        </div>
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

      <div className="space-y-3">
        {loading && items.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-400">Memuat data...</div>
        )}
        {!loading && items.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-400">
            {tab === 'PENDING' ? 'Tidak ada pengajuan cuti / ijin yang menunggu approval.' : 'Belum ada riwayat pengajuan cuti / ijin.'}
          </div>
        )}
        {items.map((row) => {
          const sBadge = STATUS_BADGE[row.status] || { label: row.status, cls: 'bg-slate-100 text-slate-600' };
          const tBadge = TYPE_BADGE[row.type] || { label: row.type, cls: 'bg-slate-100 text-slate-600' };
          const days = countDays(String(row.startDate).slice(0, 10), String(row.endDate).slice(0, 10));
          return (
            <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tBadge.cls}`}>{tBadge.label}</span>
                    <div className="text-base font-semibold text-slate-900">{row.employee?.fullName || '-'}</div>
                    <span className="font-mono text-xs text-slate-400">{row.employee?.nip}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sBadge.cls}`}>{sBadge.label}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5 text-orange-600" />
                      {formatDate(row.startDate)} s/d {formatDate(row.endDate)} ({days} hari)
                    </span>
                    <span>Cabang: {row.branch?.name || '-'}</span>
                    {row.employee?.currentCounter?.name && <span>Counter: {row.employee.currentCounter.name}</span>}
                  </div>
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 whitespace-pre-wrap">
                    <b>Alasan / Keterangan:</b> {row.reason || '-'}
                  </div>
                  {row.documentUrl && (
                    <div className="mt-2 text-xs">
                      <a
                        href={row.documentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-100"
                      >
                        <Paperclip className="h-3.5 w-3.5" /> Lihat Dokumen Pendukung
                        {row.documentName ? ` (${row.documentName})` : ''}
                      </a>
                    </div>
                  )}
                  <div className="mt-2 text-[11px] text-slate-400">Diajukan: {formatDateTime(row.createdAt)}</div>
                  {row.status !== 'PENDING' && (
                    <div className="mt-2 text-xs text-slate-500">
                      Diproses oleh <b>{row.reviewedBy?.fullName || row.reviewedBy?.username || '-'}</b>
                      {row.reviewedAt ? ` • ${formatDateTime(row.reviewedAt)}` : ''}
                      {row.reviewNotes ? ` • Catatan: ${row.reviewNotes}` : ''}
                    </div>
                  )}
                </div>
                {row.status === 'PENDING' && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => openDecision(row, 'approve')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision(row, 'reject')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Tolak
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={Boolean(target)}
        title={
          target
            ? `${decision === 'approve' ? 'Setujui' : 'Tolak'} Pengajuan ${target.type === 'CUTI' ? 'Cuti' : 'Ijin'} — ${target.employee?.fullName || ''}`
            : ''
        }
        onClose={() => setTarget(null)}
      >
        {target && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div>
                <b>Karyawan:</b> {target.employee?.fullName} ({target.employee?.nip})
              </div>
              <div>
                <b>Jenis:</b> {target.type === 'CUTI' ? 'Cuti' : 'Ijin'}
              </div>
              <div>
                <b>Tanggal:</b> {formatDate(target.startDate)} s/d {formatDate(target.endDate)} ({countDays(String(target.startDate).slice(0, 10), String(target.endDate).slice(0, 10))} hari)
              </div>
              <div>
                <b>Alasan:</b> {target.reason || '-'}
              </div>
              {target.documentUrl && (
                <div className="pt-1">
                  <a href={target.documentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-orange-700 underline">
                    <FileText className="h-3.5 w-3.5" /> Lihat dokumen pendukung
                  </a>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Catatan Atasan {decision === 'reject' ? '(disarankan diisi alasan penolakan)' : '(opsional)'}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={decision === 'approve' ? 'Contoh: Disetujui' : 'Contoh: Alasan belum cukup'}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTarget(null)} className="rounded-xl border px-4 py-2 text-xs">
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  decision === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {decision === 'approve' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                {submitting ? 'Memproses...' : decision === 'approve' ? 'Setujui Pengajuan' : 'Tolak Pengajuan'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
