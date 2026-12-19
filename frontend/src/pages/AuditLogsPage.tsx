import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { formatDateTime } from '../utils/format';

export function AuditLogsPage() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    api.get('/dashboard/audit-logs', { params: { limit: 50 } }).then((res) => setItems(res.data.items));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Audit Log Sistem</h1>
        <p className="text-sm text-slate-500">Jejak audit otomatis untuk input donasi, mutasi counter karyawan, rekonsiliasi bank & klaim donasi anonim</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Waktu</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Aksi</th>
              <th className="px-4 py-3">Entitas</th>
              <th className="px-4 py-3">Ringkasan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                <td className="px-4 py-3 text-xs font-medium">{l.user?.employee?.fullName || l.user?.username || 'System'}</td>
                <td className="px-4 py-3"><span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px]">{l.action}</span></td>
                <td className="px-4 py-3 text-xs text-slate-600">{l.entityType} #{l.entityId}</td>
                <td className="px-4 py-3 text-xs text-slate-800">{l.summary}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada catatan audit</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
