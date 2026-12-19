import React, { useEffect, useState } from 'react';
import { CheckCircle2, Wallet, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatRupiah, todayIso } from '../utils/format';

export function CashDepositsPage() {
  const { user, hasPermission } = useAuth();
  const [undeposited, setUndeposited] = useState<any[]>([]);
  const [totalUndep, setTotalUndep] = useState(0);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [bankAccountId, setBankAccountId] = useState('');
  const [depositDate, setDepositDate] = useState(todayIso());
  const [notes, setNotes] = useState('');

  const load = async () => {
    const [uRes, dRes, mRes] = await Promise.all([
      api.get('/deposits/undeposited'),
      api.get('/deposits'),
      api.get('/masters/all'),
    ]);
    setUndeposited(uRes.data.items);
    setTotalUndep(uRes.data.totalUndeposited);
    setDeposits(dRes.data);
    setBankAccounts(mRes.data.bankAccounts || []);
    if (!bankAccountId && mRes.data.bankAccounts?.[0]) {
      setBankAccountId(String(mRes.data.bankAccounts[0].id));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleId = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedSum = undeposited
    .filter((u) => selectedIds.includes(u.id))
    .reduce((s, u) => s + Number(u.totalAmount), 0);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    await api.post('/deposits', {
      bankAccountId: Number(bankAccountId),
      depositDate,
      donationIds: selectedIds,
      notes,
    });
    setSelectedIds([]);
    setNotes('');
    load();
  };

  const handleVerify = async (id: number) => {
    if (!confirm('Verifikasi batch setoran tunai ini sudah diterima di rekening bank?\nSeluruh transaksi donasi dalam batch otomatis berubah menjadi SETTLE.')) return;
    await api.post(`/deposits/${id}/verify`, {});
    load();
  };

  const handleReject = async (id: number) => {
    const reason = prompt('Masukkan alasan penolakan batch setoran (seluruh donasi akan dikembalikan ke status NEW):');
    if (!reason || reason.trim().length < 3) return;
    await api.post(`/deposits/${id}/reject`, { reason: reason.trim() });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Setoran Tunai Kasir / Counter</h1>
        <p className="text-sm text-slate-500">
          Buat batch setoran untuk mengubah status donasi tunai <b>NEW → REQUEST SETTLE</b>, lalu Tim Keuangan verifikasi menjadi <b>SETTLE</b> • Kas belum disetor:{' '}
          <b className="text-orange-700">{formatRupiah(totalUndep)}</b> ({undeposited.length} transaksi NEW)
        </p>
        {user?.roles.some((r) => r.code === 'CASHIER_COUNTER') &&
          !user.roles.some((r) =>
            ['SUPER_ADMIN', 'BRANCH_ADMIN', 'FINANCE_RECON', 'APPROVAL_TEAM', 'EXECUTIVE_VIEWER'].includes(r.code)
          ) && (
            <p className="mt-1 text-xs text-orange-700">
              Menampilkan hanya donasi tunai yang Anda input sendiri.
            </p>
          )}
      </div>

      {/* Buat Batch Setoran Baru */}
      <form onSubmit={handleCreateBatch} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Wallet className="h-4.5 w-4.5 text-orange-600" /> Donasi Tunai Belum Disetor
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
              {bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>{b.bankName} — {b.accountNumber}</option>
              ))}
            </select>
            <input type="date" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan slip setor..." className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <button
              type="submit"
              disabled={selectedIds.length === 0}
              className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
            >
              Buat Batch Setoran ({selectedIds.length} • {formatRupiah(selectedSum)})
            </button>
          </div>
        </div>

        <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5 w-10">Pilih</th>
                <th className="px-3 py-2.5">Kwitansi</th>
                <th className="px-3 py-2.5">Tanggal</th>
                <th className="px-3 py-2.5">Donatur</th>
                <th className="px-3 py-2.5">Counter</th>
                <th className="px-3 py-2.5 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {undeposited.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={selectedIds.includes(u.id)} onChange={() => toggleId(u.id)} />
                  </td>
                  <td className="px-3 py-2 font-mono">{u.receiptNumber}</td>
                  <td className="px-3 py-2">{formatDate(u.donationDate)}</td>
                  <td className="px-3 py-2 font-medium">{u.donor?.name || 'Hamba Allah'}</td>
                  <td className="px-3 py-2">{u.counter?.name || u.branch?.name}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatRupiah(u.totalAmount)}</td>
                </tr>
              ))}
              {undeposited.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-400">Semua donasi tunai sudah masuk batch setoran.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </form>

      {/* Daftar Batch Setoran */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Riwayat Batch Setoran Tunai</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">No. Setoran</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Counter / Penyetor</th>
                <th className="px-4 py-3">Rekening Tujuan</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deposits.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{d.depositNumber}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(d.depositDate)}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium">{d.counter?.name || d.branch?.name}</div>
                    <div className="text-slate-400">{d.depositedBy?.fullName || '-'} ({d._count.items} kwitansi)</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{d.bankAccount.bankName} — {d.bankAccount.accountNumber}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatRupiah(d.totalAmount)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      d.status === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : d.status === 'REJECTED'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}>
                      {d.status === 'VERIFIED' ? 'SETTLE / VERIFIED' : d.status === 'REJECTED' ? 'REJECTED' : 'REQUEST SETTLE'}
                    </span>
                    {d.rejectionReason && (
                      <div className="mt-1 text-[11px] text-red-600">{d.rejectionReason}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {d.status === 'SUBMITTED' && hasPermission('deposits.verify') && (
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => handleVerify(d.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Settle / Verifikasi
                        </button>
                        <button
                          onClick={() => handleReject(d.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Tolak
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {deposits.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Belum ada riwayat batch setoran</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
