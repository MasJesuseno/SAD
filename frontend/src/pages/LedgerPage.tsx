import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

function money(n: any) {
  return Number(n || 0).toLocaleString('id-ID');
}

export function LedgerPage() {
  const { hasPermission } = useAuth();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/finance/coa').then((res) => setAccounts(res.data.filter((c: any) => c.isActive)));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const url = selectedId
      ? `/finance/ledger/${selectedId}?${params.toString()}`
      : `/finance/ledger/summary?${params.toString()}`;
    api
      .get(url)
      .then((res) => {
        if (selectedId) setDetail(res.data);
        else setSummary(res.data.items || []);
      })
      .catch(() => {
        if (selectedId) setDetail(null);
        else setSummary([]);
      })
      .finally(() => setLoading(false));
  }, [selectedId, from, to]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Buku Besar (General Ledger)</h1>
        <p className="text-sm text-slate-500">Ringkasan dan detail mutasi per akun COA dari jurnal POSTED.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium">Akun COA</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua Akun (Ringkasan)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Dari Tanggal</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Sampai Tanggal</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {!selectedId && !loading && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Akun</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3 text-right">Saldo Awal</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Kredit</th>
                  <th className="px-4 py-3 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((r) => (
                  <tr key={r.coaAccountId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                    <td className="px-4 py-3">{r.type}</td>
                    <td className="px-4 py-3 text-right">{money(r.openingBalance)}</td>
                    <td className="px-4 py-3 text-right">{money(r.debit)}</td>
                    <td className="px-4 py-3 text-right">{money(r.credit)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{money(r.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedId && detail && !loading && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
            <div><b>Akun:</b> {detail.account.code} {detail.account.name} ({detail.account.type})</div>
            <div><b>Saldo Awal Periode:</b> {money(detail.openingBalance)}</div>
            <div><b>Total Debit:</b> {money(detail.totalDebit)} &nbsp; <b>Total Kredit:</b> {money(detail.totalCredit)}</div>
            <div><b>Saldo Akhir:</b> {money(detail.closingBalance)}</div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">No. Jurnal</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="px-4 py-3 text-right">Debit</th>
                    <th className="px-4 py-3 text-right">Kredit</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.items.map((l: any) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">{new Date(l.entryDate).toLocaleDateString('id-ID')}</td>
                      <td className="px-4 py-3 font-mono text-xs">{l.entryNumber}</td>
                      <td className="px-4 py-3">{l.description}</td>
                      <td className="px-4 py-3 text-right">{money(l.debit)}</td>
                      <td className="px-4 py-3 text-right">{money(l.credit)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{money(l.balance)}</td>
                    </tr>
                  ))}
                  {detail.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">Tidak ada mutasi pada periode ini.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}