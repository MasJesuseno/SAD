import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, FileClock, History, Clock, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { formatDate, formatDateTime } from '../utils/format';

function fmtTime(val: string | Date | null | undefined): string {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
}

const PERMIT_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Menunggu Approval', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Disetujui', cls: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { label: 'Ditolak', cls: 'bg-red-100 text-red-700' },
};

export function AttendanceApprovalPage() {
  const [tab, setTab] = useState<'PENDING' | 'ALL'>('PENDING');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [target, setTarget] = useState<any>(null);
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async (status = tab) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/attendance/approvals', { params: { status } });
      setItems(res.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat data approval kehadiran');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab);
  }, [tab]);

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
      const res = await api.post(`/attendance/${target.id}/approve`, {
        approve: decision === 'approve',
        notes: notes.trim() || null,
      });
      setNotice(res.data.message || 'Permit kehadiran diproses.');
      setTarget(null);
      await load(tab);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memproses permit kehadiran');
      setTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Approval Kehadiran</h1>
          <p className="text-sm text-slate-500">
            Setujui atau tolak Permit Kehadiran karyawan yang terlambat melewati batas absen masuk.
          </p>
        </div>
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
            {tab === 'PENDING' ? 'Tidak ada Permit Kehadiran yang menunggu approval.' : 'Belum ada riwayat Permit Kehadiran.'}
          </div>
        )}
        {items.map((row) => {
          const badge = PERMIT_BADGE[row.permitStatus] || { label: row.permitStatus, cls: 'bg-slate-100 text-slate-600' };
          return (
            <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-base font-semibold text-slate-900">{row.employee?.fullName || '-'}</div>
                    <span className="font-mono text-xs text-slate-400">{row.employee?.nip}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.label}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-orange-600" /> {formatDate(row.date)} • Masuk {fmtTime(row.checkInAt)}
                    </span>
                    <span>Cabang: {row.branch?.name || '-'}</span>
                    {row.employee?.currentCounter?.name && <span>Counter: {row.employee.currentCounter.name}</span>}
                  </div>
                  <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    <b>Alasan Permit:</b> {row.permitReason || '-'}
                  </div>
                  {row.permitStatus !== 'PENDING' && (
                    <div className="mt-2 text-xs text-slate-500">
                      Diproses oleh <b>{row.permitReviewedBy?.fullName || row.permitReviewedBy?.username || '-'}</b>
                      {row.permitReviewedAt ? ` • ${formatDateTime(row.permitReviewedAt)}` : ''}
                      {row.permitReviewNotes ? ` • Catatan: ${row.permitReviewNotes}` : ''}
                    </div>
                  )}
                </div>
                {row.permitStatus === 'PENDING' && (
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
            ? `${decision === 'approve' ? 'Setujui' : 'Tolak'} Permit Kehadiran — ${target.employee?.fullName || ''}`
            : ''
        }
        onClose={() => setTarget(null)}
      >
        {target && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <div><b>Karyawan:</b> {target.employee?.fullName} ({target.employee?.nip})</div>
              <div><b>Tanggal:</b> {formatDate(target.date)} • Masuk {fmtTime(target.checkInAt)}</div>
              <div><b>Alasan Permit:</b> {target.permitReason || '-'}</div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Catatan Atasan {decision === 'reject' ? '(disarankan diisi alasan penolakan)' : '(opsional)'}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={decision === 'approve' ? 'Contoh: Disetujui, ada tugas counter di luar kantor' : 'Contoh: Alasan belum cukup'}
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
                {submitting ? 'Memproses...' : decision === 'approve' ? 'Setujui Permit' : 'Tolak Permit'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
