import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function money(n: any) {
  return Number(n || 0).toLocaleString('id-ID');
}

export function BalanceSheetPage() {
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/reports/balance-sheet', { params: { to } });
      setData(res.data);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const section = (title: string, rows: any[]) => (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <tbody className="divide-y divide-slate-100">
            {rows.map((r: any, i: number) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-mono text-xs">{r.code}</td>
                <td className="px-4 py-2.5">{r.name}</td>
                <td className="px-4 py-2.5 text-right">{money(r.balance)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-500">Tidak ada data.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Laporan Posisi Keuangan (Neraca)</h1>
        <p className="text-sm text-slate-500">Posisi aset, kewajiban, dan ekuitas per tanggal tertentu.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium">Per Tanggal</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button onClick={load} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Tampilkan</button>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {data && !loading && (
        <>
          {section('Aset', data.assets)}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-900">
            Total Aset: {money(data.totals.assets)}
          </div>
          {section('Kewajiban', data.liabilities)}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-900">
            Total Kewajiban: {money(data.totals.liabilities)}
          </div>
          {section('Ekuitas', data.equity)}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
            <div>Surplus/Defisit Periode: {money(data.totals.netIncome)}</div>
            <div className="font-semibold text-slate-900">Total Ekuitas (termasuk surplus): {money(data.totals.equity)}</div>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm font-semibold text-orange-800">
            Total Kewajiban + Ekuitas: {money(data.totals.liabilities + data.totals.equity)}
          </div>
        </>
      )}
    </div>
  );
}