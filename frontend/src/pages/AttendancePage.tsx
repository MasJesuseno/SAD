import React, { useEffect, useState } from 'react';
import {
  Clock,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  FileText,
  MapPin,
  Timer,
} from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { FaceScannerModal } from '../components/FaceScannerModal';
import { formatDate } from '../utils/format';

function fmtTime(val: string | Date | null | undefined): string {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
}

function nowMinutes(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function hhmmToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

const PERMIT_BADGE: Record<string, { label: string; cls: string }> = {
  NONE: { label: 'Tidak perlu permit', cls: 'bg-slate-100 text-slate-600' },
  PENDING: { label: 'Menunggu Approval', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Permit Disetujui', cls: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { label: 'Permit Ditolak', cls: 'bg-red-100 text-red-700' },
};

export function AttendancePage() {
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState<any>(null);
  const [todayRecord, setTodayRecord] = useState<any>(null);
  const [branch, setBranch] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [clock, setClock] = useState(new Date());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal Permit Kehadiran (wajib saat terlambat)
  const [permitOpen, setPermitOpen] = useState(false);
  const [permitReason, setPermitReason] = useState('');
  const [permitError, setPermitError] = useState('');
  const [pendingPermitReason, setPendingPermitReason] = useState('');

  // Modal Pemindai Wajah (absensi wajib cocok >= 60% dengan foto profil)
  const [scannerAction, setScannerAction] = useState<'check-in' | 'check-out' | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/attendance/today');
      setToday(res.data);
      setBranch(res.data.branch);
      setTodayRecord(res.data.today);
      const hist = await api.get('/attendance/me?limit=31');
      setHistory(hist.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat data absensi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const deadline = branch?.attendanceCheckInDeadline || '08:00';
  const checkoutStart = branch?.attendanceCheckOutStart || '16:00';
  const isLateNow = nowMinutes(clock) > hhmmToMinutes(deadline);
  const canCheckOut = !todayRecord?.checkOutAt && todayRecord?.checkInAt && nowMinutes(clock) >= hhmmToMinutes(checkoutStart);

  const ensureProfilePhoto = () => {
    if (!today?.employee?.photoUrl) {
      setError('Foto profil wajah belum terdaftar. Daftarkan foto wajah di My Profile terlebih dahulu.');
      return false;
    }
    return true;
  };

  const handleCheckInClick = () => {
    setError('');
    setNotice('');
    if (!ensureProfilePhoto()) return;
    if (isLateNow) {
      setPermitError('');
      setPermitOpen(true);
    } else {
      setPendingPermitReason('');
      setScannerAction('check-in');
    }
  };

  const handleSubmitPermit = (e: React.FormEvent) => {
    e.preventDefault();
    if (permitReason.trim().length < 5) {
      setPermitError('Alasan Permit Kehadiran minimal 5 karakter.');
      return;
    }
    setPendingPermitReason(permitReason.trim());
    setPermitOpen(false);
    setScannerAction('check-in');
  };

  const handleFaceVerified = async (pct: number) => {
    const action = scannerAction;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (action === 'check-in') {
        const payload: any = { faceMatchPercent: pct };
        if (pendingPermitReason) payload.permitReason = pendingPermitReason;
        const res = await api.post('/attendance/check-in', payload);
        setNotice(res.data.message || 'Absen masuk berhasil.');
        setPendingPermitReason('');
        setPermitReason('');
      } else {
        const res = await api.post('/attendance/check-out', { faceMatchPercent: pct });
        setNotice(res.data.message || 'Absen pulang berhasil.');
      }
      setScannerAction(null);
      await load();
    } catch (err: any) {
      const data = err?.response?.data;
      setScannerAction(null);
      if (data?.requirePermit) {
        setPermitOpen(true);
        setPermitError(data.message || 'Permit Kehadiran wajib diisi.');
      } else {
        setError(data?.message || 'Gagal memproses absensi');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = () => {
    setError('');
    setNotice('');
    if (!ensureProfilePhoto()) return;
    setPendingPermitReason('');
    setScannerAction('check-out');
  };

  const permitBadge = todayRecord ? PERMIT_BADGE[todayRecord.permitStatus] || PERMIT_BADGE.NONE : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Absensi Karyawan</h1>
          <p className="text-sm text-slate-500">
            Catat absen masuk dan pulang. Jika melewati batas absen masuk, Permit Kehadiran wajib diisi dan disetujui atasan.
          </p>
        </div>
        <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-right">
          <div className="flex items-center justify-end gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-orange-700">
            <Clock className="h-3.5 w-3.5" /> Waktu Sekarang
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900">
            {clock.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/\./g, ':')}
          </div>
          <div className="text-[11px] text-slate-500">
            {clock.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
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

      {loading && !today ? (
        <div className="py-16 text-center text-sm text-slate-400">Memuat data absensi...</div>
      ) : !today ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          {error || 'Akun Anda belum terhubung ke data karyawan. Hubungi admin SDM.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Kartu Identitas & Jam Kerja */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <CalendarDays className="h-4 w-4" /> Hari Ini
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900">{today.employee.fullName}</div>
                <div className="font-mono text-xs text-slate-500">NIP: {today.employee.nip}</div>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-orange-600" />
                  <span>{today.employee.currentBranch?.name}</span>
                  {today.employee.currentCounter?.name ? <span className="text-slate-400">• {today.employee.currentCounter.name}</span> : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5 text-orange-600" />
                  <span>
                    Batas absen masuk <b>{deadline}</b> • Mulai absen pulang <b>{checkoutStart}</b>
                  </span>
                </div>
              </div>
            </div>

            {/* Kartu Absen */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-base font-semibold text-slate-900">Status Kehadiran Hari Ini</div>
                {todayRecord ? (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      todayRecord.status === 'LATE' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {todayRecord.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Belum Absen Masuk</span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Absen Masuk</div>
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900">{fmtTime(todayRecord?.checkInAt)}</div>
                  {todayRecord?.checkInMatchPercent !== null && todayRecord?.checkInMatchPercent !== undefined && (
                    <div className="text-[11px] text-emerald-700">Kecocokan wajah: {Number(todayRecord.checkInMatchPercent).toFixed(1)}%</div>
                  )}
                  {!todayRecord && (
                    <div className={`mt-1 text-[11px] ${isLateNow ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                      {isLateNow
                        ? `Sudah melewati batas ${deadline} — Permit Kehadiran wajib diisi`
                        : `Batas absen masuk pukul ${deadline}`}
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Absen Pulang</div>
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900">{fmtTime(todayRecord?.checkOutAt)}</div>
                  {todayRecord?.checkOutMatchPercent !== null && todayRecord?.checkOutMatchPercent !== undefined && (
                    <div className="text-[11px] text-emerald-700">Kecocokan wajah: {Number(todayRecord.checkOutMatchPercent).toFixed(1)}%</div>
                  )}
                  {todayRecord?.checkInAt && !todayRecord?.checkOutAt && (
                    <div className={`mt-1 text-[11px] ${canCheckOut ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {canCheckOut ? 'Sudah boleh absen pulang' : `Absen pulang mulai pukul ${checkoutStart}`}
                    </div>
                  )}
                </div>
              </div>

              {todayRecord && permitBadge && todayRecord.permitStatus !== 'NONE' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-orange-600" />
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${permitBadge.cls}`}>{permitBadge.label}</span>
                    {todayRecord.permitReviewedBy && (
                      <span className="text-slate-500">
                        oleh {todayRecord.permitReviewedBy.fullName || todayRecord.permitReviewedBy.username}
                      </span>
                    )}
                  </div>
                  {todayRecord.permitReason && (
                    <div>
                      <b>Alasan Permit:</b> {todayRecord.permitReason}
                    </div>
                  )}
                  {todayRecord.permitReviewNotes && (
                    <div>
                      <b>Catatan Atasan:</b> {todayRecord.permitReviewNotes}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
                Absen masuk & pulang menggunakan <b>Pemindai Wajah</b>. Wajah dicocokkan dengan foto profil, kecocokan minimal <b>60%</b>; di bawah itu absen ditolak.
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCheckInClick}
                  disabled={Boolean(todayRecord) || submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <LogIn className="h-4 w-4" /> {todayRecord ? 'Sudah Absen Masuk' : isLateNow ? 'Absen Masuk (Perlu Permit)' : 'Absen Masuk'}
                </button>
                <button
                  type="button"
                  onClick={handleCheckOut}
                  disabled={!todayRecord?.checkInAt || Boolean(todayRecord?.checkOutAt) || nowMinutes(clock) < hhmmToMinutes(checkoutStart) || submitting}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <LogOut className="h-4 w-4" /> {todayRecord?.checkOutAt ? 'Sudah Absen Pulang' : 'Absen Pulang'}
                </button>
              </div>
            </div>
          </div>

          {/* Riwayat Absensi */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Riwayat Kehadiran Saya</h2>
              <p className="text-xs text-slate-500">31 data kehadiran terakhir</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Masuk</th>
                    <th className="px-4 py-3">Pulang</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Permit Kehadiran</th>
                    <th className="px-4 py-3">Catatan Atasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                        Belum ada riwayat kehadiran
                      </td>
                    </tr>
                  )}
                  {history.map((row) => {
                    const badge = PERMIT_BADGE[row.permitStatus] || PERMIT_BADGE.NONE;
                    return (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">{formatDate(row.date)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {fmtTime(row.checkInAt)}
                          {row.checkInMatchPercent !== null && row.checkInMatchPercent !== undefined && (
                            <div className="font-sans text-[10px] text-slate-400">Wajah {Number(row.checkInMatchPercent).toFixed(1)}%</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {fmtTime(row.checkOutAt)}
                          {row.checkOutMatchPercent !== null && row.checkOutMatchPercent !== undefined && (
                            <div className="font-sans text-[10px] text-slate-400">Wajah {Number(row.checkOutMatchPercent).toFixed(1)}%</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              row.status === 'LATE' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {row.status === 'LATE' ? 'Terlambat' : 'Tepat Waktu'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.label}</span>
                          {row.permitReason && <div className="mt-1 max-w-[220px] text-[11px] text-slate-500">{row.permitReason}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{row.permitReviewNotes || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal Pemindai Wajah */}
      <FaceScannerModal
        open={Boolean(scannerAction)}
        action={scannerAction || 'check-in'}
        employeeName={today?.employee?.fullName || ''}
        profilePhotoUrl={today?.employee?.photoUrl}
        onClose={() => setScannerAction(null)}
        onVerified={handleFaceVerified}
      />

      {/* Modal Permit Kehadiran */}
      <Modal open={permitOpen} title="Permit Kehadiran (Terlambat)" onClose={() => setPermitOpen(false)}>
        <form onSubmit={handleSubmitPermit} className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Waktu absen masuk Anda sudah melewati batas <b>{deadline}</b>. Isi alasan Permit Kehadiran. Permit akan dikirim ke atasan untuk disetujui.
          </div>
          {permitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{permitError}</div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Alasan / Keterangan Permit Kehadiran *</label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={permitReason}
              onChange={(e) => setPermitReason(e.target.value)}
              placeholder="Contoh: Terlambat karena melayani donatur di counter / kendala perjalanan"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-1 text-[11px] text-slate-400">Minimal 5 karakter.</div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPermitOpen(false)} className="rounded-xl border px-4 py-2 text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={permitReason.trim().length < 5}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" /> Lanjut Pemindai Wajah
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
