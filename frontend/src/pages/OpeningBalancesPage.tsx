import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function OpeningBalancesPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await api.get('/finance/coa');
    setItems(res.data);
    const v: Record<number, string> = {};
    for (const r of res.data) v[r.id] = String(r.openingBalance ?? 0);
    setValues(v);
  };

  useEffect(() => {
    load();
  }, []);

  const saveAll = async () => {
    setSaving(true);
    setMsg('');
    try {
      for (const r of items) {
        const val = Number(values[r.id] || 0);
        if (val !== Number(r.openingBalance || 0)) {
          await api.put(`/finance/coa/${r.id}`, { openingBalance: val });
        }
      }
      setMsg('Saldo awal tersimpan.');
      load();
    } catch (e: any) {
      setMsg(e?.response?.data?.message || 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Setting Saldo Awal per Akun</h1>
          <p className="text-sm text-slate-500">Input saldo awal untuk setiap akun COA. Digunakan sebagai dasar Buku Besar.</p>
        </div>
        {hasPermission('coa.manage') && (
          <button
            onClick={saveAll}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Semua'}
          </button>
        )}
      </div>

      {msg && <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700">{msg}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Akun</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Saldo Normal</th>
                <th className="px-4 py-3 text-right">Saldo Awal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                  <td className="px-4 py-3">{r.type}</td>
                  <td className="px-4 py-3">{r.normalBalance}</td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      step="0.01"
                      value={values[r.id] ?? ''}
                      onChange={(e) => setValues({ ...values, [r.id]: e.target.value })}
                      disabled={!hasPermission('coa.manage')}
                      className="w-32 rounded-xl border border-slate-300 px-2 py-1.5 text-right text-sm"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}