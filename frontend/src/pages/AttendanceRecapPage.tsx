import React, { useEffect, useState } from 'react';
import { Search, RotateCcw, Users, Clock, CalendarDays, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function AttendanceRecapPage() {
  const [month, setMonth] = useState(currentMonth());
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState({ totalEmployees: 0, totalAttendance: 0, employeesWithAttendance: 0 });
  const [period, setPeriod] = useState<{ start: string; end: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadBranches = async () => {
    try {
      const res = await api.get('/organization/branches');
      setBranches(res.data || []);
    } catch {
      setBranches([]);
    }
  };

  const load = async (m = month, b = branchId) => {
    setLoading(true);
    setError('');
    try {
      const params: any = { month: m };
      if (b) params.branchId = b;
      const res = await api.get('/attendance/recap', { params });
      setItems(res.data.items || []);
      setSummary(res.data.summary || { totalEmployees: 0, totalAttendance: 0, employeesWithAttendance: 0 });
      setPeriod(res.data.period || null);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal memuat rekap kehadiran');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
    load(month, branchId);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Rekap Kehadiran Karyawan</h1>
        <p className="text-sm text-slate-500">
          Jumlah kehadiran serta rata-rata jam masuk dan jam pulang seluruh karyawan pada periode bulan berjalan / bulan terpilih.
          Kolom Departemen ditampilkan "-" karena data master Departemen belum tersedia di sistem (yang ada: Direktorat, Divisi, Jabatan).
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Periode Bulan</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {branches.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Cabang</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Semua Cabang</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              const m = currentMonth();
              setMonth(m);
              setBranchId('');
              load(m, '');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Bulan Berjalan
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
          >
            <Search className="h-3.5 w-3.5" /> Tampilkan
          </button>
        </div>
        {period && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <CalendarDays className="h-3.5 w-3.5 text-orange-600" />
            Periode: <b>{monthLabel(month)}</b> ({period.start} s/d {period.end})
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5" /> Total Karyawan
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{summary.totalEmployees}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-emerald-700">
            <Clock className="h-3.5 w-3.5" /> Karyawan Hadir
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{summary.employeesWithAttendance}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-orange-700">
            <Clock className="h-3.5 w-3.5" /> Total Kehadiran
          </div>
          <div className="mt-1 text-2xl font-bold text-orange-700">{summary.totalAttendance}</div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" /> <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">No</th>
                <th className="px-4 py-3">No Karyawan</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Direktorat</th>
                <th className="px-4 py-3">Divisi</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Jabatan</th>
                <th className="px-4 py-3 text-center">Jumlah Kehadiran</th>
                <th className="px-4 py-3 text-center">Rata-rata Jam Masuk</th>
                <th className="px-4 py-3 text-center">Rata-rata Jam Pulang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-xs text-slate-400">
                    Memuat rekap kehadiran...
                  </td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-xs text-slate-400">
                    Belum ada data karyawan pada filter ini.
                  </td>
                </tr>
              )}
              {!loading &&
                items.map((row, idx) => (
                  <tr key={row.employeeId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.nip}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                      {row.fullName}
                      {row.branch && row.branch !== '-' && (
                        <div className="font-normal text-slate-400">{row.branch}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.directorate}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.department}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">-</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.position}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex min-w-8 justify-center rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-700">
                        {row.attendanceCount}
                      </span>
                      {row.lateCount > 0 && (
                        <div className="mt-1 text-[10px] text-amber-700">Terlambat: {row.lateCount}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs text-slate-700">{row.avgCheckIn || '-'}</td>
                    <td className="px-4 py-3 text-center font-mono text-xs text-slate-700">{row.avgCheckOut || '-'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
