import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatRupiah } from '../utils/format';

function money(n: any) {
  return Number(n || 0).toLocaleString('id-ID');
}

export function ReclassifyApprovalsPage() {
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState('PENDING');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [donorSearch, setDonorSearch] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectNotes, setRejectNotes] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/donations/reclassify-requests', {
        params: { status, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, donor: donorSearch || undefined },
      });
      setItems(res.data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [status]);

  const approve = async (id: number) => {
    if (!confirm('Setujui reklasifikasi ini?')) return;
    try {
      await api.post(`/donations/reclassify-requests/${id}/approve`);
      load();
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Gagal menyetujui');
    }
  };

  const reject = async () => {
    if (!rejectTarget) return;
    try {
      await api.post(`/donations/reclassify-requests/${rejectTarget.id}/reject`, { notes: rejectNotes });
      setRejectTarget(null);
      setRejectNotes('');
      load();
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Gagal menolak');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Approval Reklasifikasi Dana</h1>
        <p className="text-sm text-slate-500">Persetujuan pengajuan perubahan jenis dana donasi dari CRM.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {['PENDING', 'APPROVED', 'REJECTED', ''].map((s) => (
          <button
            key={s || 'ALL'}
            onClick={() => setStatus(s)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${status === s ? 'bg-orange-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {s || 'Semua'}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Tanggal Dari</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Tanggal Sampai</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600">Nama Donatur</label>
          <input value={donorSearch} onChange={(e) => setDonorSearch(e.target.value)} placeholder="Cari nama donatur..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button onClick={() => load()} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Terapkan</button>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {!loading && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Donasi</th>
                  <th className="px-4 py-3">Donatur</th>
                  <th className="px-4 py-3">Jenis Dana Baru</th>
                  <th className="px-4 py-3">Alasan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs">{new Date(r.createdAt).toLocaleDateString('id-ID')}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold">{r.donation?.receiptNumber}</div>
                      <div className="text-xs text-slate-500">{formatRupiah(r.donation?.totalAmount)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{r.donation?.isAnonymous ? 'Hamba Allah' : r.donation?.donor?.name}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{r.newFundType?.name}</td>
                    <td className="px-4 py-3 text-xs max-w-[200px] truncate" title={r.reason}>{r.reason}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${r.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700' : r.status === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status === 'PENDING' && hasPermission('journal.post') && (
                        <div className="inline-flex gap-1.5">
                          <button onClick={() => approve(r.id)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                          </button>
                          <button onClick={() => { setRejectTarget(r); setRejectNotes(''); }} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                            <XCircle className="h-3.5 w-3.5" /> Tolak
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">Tidak ada pengajuan.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Tolak Pengajuan</h3>
            <textarea
              rows={3}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              placeholder="Alasan penolakan..."
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setRejectTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button onClick={reject} disabled={rejectNotes.trim().length < 3} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Tolak</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}