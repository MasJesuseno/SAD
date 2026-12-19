import React, { useEffect, useState } from 'react';
import { Search, RotateCcw, Users, Clock, AlertTriangle, FileClock, Pencil, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/format';

function toLocalInput(val: string | Date | null | undefined): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function fmtTime(val: string | Date | null | undefined): string {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
}

function isoLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PRESENT: { label: 'Tepat Waktu', cls: 'bg-emerald-100 text-emerald-700' },
  LATE: { label: 'Terlambat', cls: 'bg-amber-100 text-amber-800' },
};

const PERMIT_BADGE: Record<string, { label: string; cls: string }> = {
  NONE: { label: '-', cls: 'text-slate-400' },
  PENDING: { label: 'Menunggu Approval', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Disetujui', cls: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { label: 'Ditolak', cls: 'bg-red-100 text-red-700' },
};

export function AttendanceRecordsPage() {
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission('attendance.update');
  const canDelete = hasPermission('attendance.delete');
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const [dateFrom, setDateFrom] = useState(isoLocalDate(firstDay));
  const [dateTo, setDateTo] = useState(isoLocalDate(now));
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState('');
  const [permitStatus, setPermitStatus] = useState('');
  const [search, setSearch] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState({ total: 0, present: 0, late: 0, pendingPermit: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Modal edit data kehadiran
  const [editTarget, setEditTarget] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    checkInAt: '',
    checkOutAt: '',
    status: 'PRESENT',
    permitStatus: 'NONE',
    permitReason: '',
    permitReviewNotes: '',
  });
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const openEdit = (row: any) => {
    setEditTarget(row);
    setEditError('');
    setEditForm({
      checkInAt: toLocalInput(row.checkInAt),
      checkOutAt: toLocalInput(row.checkOutAt),
      status: row.status,
      permitStatus: row.permitStatus,
      permitReason: row.permitReason || '',
      permitReviewNotes: row.permitReviewNotes || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    setEditError('');
    setNotice('');
    try {
      const res = await api.put(`/attendance/${editTarget.id}`, {
        checkInAt: fromLocalInput(editForm.checkInAt),
        checkOutAt: fromLocalInput(editForm.checkOutAt),
        status: editForm.status,
        permitStatus: editForm.permitStatus,
        permitReason: editForm.permitReason.trim() || null,
        permitReviewNotes: editForm.permitReviewNotes.trim() || null,
      });
      setNotice(res.data.message || 'Data kehadiran berhasil diperbarui.');
      setEditTarget(null);
      await load();
    } catch (err: any) {
      setEditError(err?.response?.data?.message || 'Gagal memperbarui data kehadiran');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: any) => {
    if (!confirm(`Hapus data kehadiran ${row.employee?.fullName || ''} tanggal ${formatDate(row.date)}? Tindakan ini tidak dapat dibatalkan.`)) return;
    setError('');
    setNotice('');
    try {
      const res = await api.delete(`/attendance/${row.id}`);
      setNotice(res.data.message || 'Data kehadiran berhasil dihapus.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menghapus data kehadiran');
    }
  };

  const loadBranches = async () => {
    try {
      const res = await api.get('/organization/branches');
      setBranches(res.data);
    } catch {
      setBranches([]);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params: any = {};
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      if (branchId) params.branchId = branchId;
      if (status) params.status = status;
      if (permitStatus) params.permitStatus = permitStatus;
      if (search.trim()) params.search = search.trim();
      const res = await api.get('/attendance/records', { params });
      setItems(res.data.items || []);
      setSummary(res.data.summary || { total: 0, present: 0, late: 0, pendingPermit: 0 });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat daftar kehadiran');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
    load();
  }, []);

  const resetFilter = () => {
    setDateFrom(isoLocalDate(new Date(now.getFullYear(), now.getMonth(), 1)));
    setDateTo(isoLocalDate(new Date()));
    setBranchId('');
    setStatus('');
    setPermitStatus('');
    setSearch('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Daftar Kehadiran</h1>
        <p className="text-sm text-slate-500">Rekap absen masuk, absen pulang, keterlambatan, dan status Permit Kehadiran karyawan.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Tanggal Dari</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Tanggal Sampai</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Cabang</label>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Status Masuk</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Semua</option>
              <option value="PRESENT">Tepat Waktu</option>
              <option value="LATE">Terlambat</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Permit Kehadiran</label>
            <select value={permitStatus} onChange={(e) => setPermitStatus(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Semua</option>
              <option value="PENDING">Menunggu Approval</option>
              <option value="APPROVED">Disetujui</option>
              <option value="REJECTED">Ditolak</option>
              <option value="NONE">Tidak perlu permit</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Cari Karyawan</label>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama / NIP" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={resetFilter} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700">
            <Search className="h-3.5 w-3.5" /> Tampilkan
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-slate-500"><Users className="h-3.5 w-3.5" /> Total Data</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{summary.total}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-emerald-700"><Clock className="h-3.5 w-3.5" /> Tepat Waktu</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{summary.present}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-amber-700"><AlertTriangle className="h-3.5 w-3.5" /> Terlambat</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">{summary.late}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-orange-700"><FileClock className="h-3.5 w-3.5" /> Menunggu Permit</div>
          <div className="mt-1 text-2xl font-bold text-orange-700">{summary.pendingPermit}</div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <Clock className="h-4 w-4 shrink-0" /> <span>{notice}</span>
        </div>
      )}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Masuk / Pulang</th>
                <th className="px-4 py-3">Status Masuk</th>
                <th className="px-4 py-3">Permit Kehadiran</th>
                {(canUpdate || canDelete) && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 && (
                <tr>
                  <td colSpan={canUpdate || canDelete ? 7 : 6} className="px-4 py-10 text-center text-xs text-slate-400">Memuat data...</td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={canUpdate || canDelete ? 7 : 6} className="px-4 py-10 text-center text-xs text-slate-400">Belum ada data kehadiran pada filter ini.</td>
                </tr>
              )}
              {items.map((row) => {
                const sBadge = STATUS_BADGE[row.status] || { label: row.status, cls: 'bg-slate-100 text-slate-600' };
                const pBadge = PERMIT_BADGE[row.permitStatus] || PERMIT_BADGE.NONE;
                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">{formatDate(row.date)}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-semibold text-slate-900">{row.employee?.fullName || '-'}</div>
                      <div className="font-mono text-[11px] text-slate-400">{row.employee?.nip}</div>
                      {row.employee?.currentCounter?.name && (
                        <div className="text-[11px] text-slate-500">{row.employee.currentCounter.name}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.branch?.name || '-'}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">
                      <div>
                        Masuk: {fmtTime(row.checkInAt)}
                        {row.checkInMatchPercent !== null && row.checkInMatchPercent !== undefined && (
                          <span className="font-sans text-[10px] text-slate-400"> (wajah {Number(row.checkInMatchPercent).toFixed(1)}%)</span>
                        )}
                      </div>
                      <div>
                        Pulang: {fmtTime(row.checkOutAt)}
                        {row.checkOutMatchPercent !== null && row.checkOutMatchPercent !== undefined && (
                          <span className="font-sans text-[10px] text-slate-400"> (wajah {Number(row.checkOutMatchPercent).toFixed(1)}%)</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sBadge.cls}`}>{sBadge.label}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${pBadge.cls}`}>{pBadge.label}</span>
                      {row.permitReason && <div className="mt-1 max-w-[240px] text-[11px] text-slate-500">{row.permitReason}</div>}
                      {row.permitReviewedBy && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Oleh: {row.permitReviewedBy.fullName || row.permitReviewedBy.username}
                        </div>
                      )}
                    </td>
                    {(canUpdate || canDelete) && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700"
                              title="Ubah data kehadiran"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
                              title="Hapus data kehadiran"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Edit Data Kehadiran */}
      <Modal
        open={Boolean(editTarget)}
        title={
          editTarget
            ? `Edit Kehadiran — ${editTarget.employee?.fullName || ''} (${formatDate(editTarget.date)})`
            : ''
        }
        onClose={() => setEditTarget(null)}
        maxWidth="max-w-xl"
      >
        {editTarget && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            {editError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{editError}</div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jam Masuk</label>
                <input
                  type="datetime-local"
                  value={editForm.checkInAt}
                  onChange={(e) => setEditForm({ ...editForm, checkInAt: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Jam Pulang</label>
                <input
                  type="datetime-local"
                  value={editForm.checkOutAt}
                  onChange={(e) => setEditForm({ ...editForm, checkOutAt: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="mt-1 text-[11px] text-slate-400">Kosongkan jika belum absen pulang.</div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Status Masuk</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PRESENT">Tepat Waktu</option>
                  <option value="LATE">Terlambat</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Status Permit Kehadiran</label>
                <select
                  value={editForm.permitStatus}
                  onChange={(e) => setEditForm({ ...editForm, permitStatus: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="NONE">Tidak perlu permit</option>
                  <option value="PENDING">Menunggu Approval</option>
                  <option value="APPROVED">Disetujui</option>
                  <option value="REJECTED">Ditolak</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Alasan Permit Kehadiran</label>
                <textarea
                  rows={2}
                  value={editForm.permitReason}
                  onChange={(e) => setEditForm({ ...editForm, permitReason: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Catatan Atasan</label>
                <textarea
                  rows={2}
                  value={editForm.permitReviewNotes}
                  onChange={(e) => setEditForm({ ...editForm, permitReviewNotes: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500">
              Kecocokan wajah tersimpan: masuk{' '}
              {editTarget.checkInMatchPercent !== null && editTarget.checkInMatchPercent !== undefined
                ? `${Number(editTarget.checkInMatchPercent).toFixed(1)}%`
                : '-'}{' '}
              • pulang{' '}
              {editTarget.checkOutMatchPercent !== null && editTarget.checkOutMatchPercent !== undefined
                ? `${Number(editTarget.checkOutMatchPercent).toFixed(1)}%`
                : '-'}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-xl border px-4 py-2 text-xs">
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
