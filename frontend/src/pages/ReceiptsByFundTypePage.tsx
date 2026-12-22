import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function money(n: any) {
  return Number(n || 0).toLocaleString('id-ID');
}

export function ReceiptsByFundTypePage() {
  const [from, setFrom] = useState(new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/reports/summary', { params: { from, to } });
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Rincian Penerimaan per Jenis Dana</h1>
        <p className="text-sm text-slate-500">Penerimaan donasi berdasarkan jenis dana dan kategori.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium">Dari Tanggal</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Sampai Tanggal</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button onClick={load} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">Tampilkan</button>
      </div>

      {loading && <div className="text-sm text-slate-500">Memuat...</div>}

      {data && !loading && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-900">
            Total Penerimaan: {money(data.totals.receipts)}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Per Kategori Dana</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.receiptsByCategory.map((r: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.category}</td>
                      <td className="px-4 py-3 text-right">{money(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Per Jenis Dana</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Jenis Dana</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.receiptsByFundType.map((r: any) => (
                    <tr key={r.fundTypeId}>
                      <td className="px-4 py-3 font-mono text-xs">{r.fundTypeCode}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.fundTypeName}</td>
                      <td className="px-4 py-3">{r.category}</td>
                      <td className="px-4 py-3 text-right">{money(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}