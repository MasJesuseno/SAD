import { useEffect, useState } from 'react';
import { api } from '../api/client';

export function MastersPage() {
  const [tab, setTab] = useState<'fundTypes' | 'campaigns' | 'bankAccounts' | 'paymentChannels'>('fundTypes');
  const [data, setData] = useState<any>({ fundTypes: [], campaigns: [], bankAccounts: [], paymentChannels: [] });

  useEffect(() => {
    Promise.all([
      api.get('/masters/fund-types'),
      api.get('/masters/campaigns'),
      api.get('/masters/bank-accounts'),
      api.get('/masters/payment-channels'),
    ]).then(([ft, cmp, ba, pc]) => {
      setData({ fundTypes: ft.data, campaigns: cmp.data, bankAccounts: ba.data, paymentChannels: pc.data });
    });
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Master Data Penghimpunan</h1>
        <p className="text-sm text-slate-500">Akad PSAK 109 terpisah dari Campaign, serta Kanal Pembayaran terpisah dari Rekening Bank</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'fundTypes', label: `Akad PSAK 109 (${data.fundTypes.length})` },
          { key: 'campaigns', label: `Campaign / Program (${data.campaigns.length})` },
          { key: 'bankAccounts', label: `Rekening Bank (${data.bankAccounts.length})` },
          { key: 'paymentChannels', label: `Metode Pembayaran (${data.paymentChannels.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as any)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${tab === t.key ? 'bg-orange-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        {tab === 'fundTypes' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Akad</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-center">Campaign</th>
                <th className="px-4 py-3 text-center">Item Donasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.fundTypes.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-semibold">{r.name}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">{r.category}</span></td>
                  <td className="px-4 py-3 text-center">{r._count?.campaigns}</td>
                  <td className="px-4 py-3 text-center font-semibold">{r._count?.donationItems}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'campaigns' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Program / Campaign</th>
                <th className="px-4 py-3">Akad Induk</th>
                <th className="px-4 py-3 text-center">Jumlah Transaksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.campaigns.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="px-4 py-3 text-xs text-orange-700 font-semibold">{r.fundType?.name}</td>
                  <td className="px-4 py-3 text-center">{r._count?.donationItems}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'bankAccounts' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bank</th>
                <th className="px-4 py-3">Nomor Rekening</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Akad Default (Hamba Allah)</th>
                <th className="px-4 py-3 text-center">Donasi / Mutasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.bankAccounts.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold">{r.bankName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.accountNumber}</td>
                  <td className="px-4 py-3 text-xs">{r.branch?.name}</td>
                  <td className="px-4 py-3 text-xs">{r.defaultFundType?.name || '-'}</td>
                  <td className="px-4 py-3 text-center text-xs">{r._count?.donations} / {r._count?.bankMutations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'paymentChannels' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Metode</th>
                <th className="px-4 py-3">Grup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.paymentChannels.map((r: any) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-semibold">{r.name}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs">{r.group}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
