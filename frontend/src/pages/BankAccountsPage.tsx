import React, { useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export function BankAccountsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [fundTypes, setFundTypes] = useState<any[]>([]);
  const [coaAccounts, setCoaAccounts] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    branchId: '',
    bankName: '',
    accountNumber: '',
    accountHolder: 'LAZISMU',
    currency: 'IDR',
    defaultFundTypeId: '',
    coaAccountId: '',
    isActive: true,
  });

  const load = async () => {
    const [ba, m] = await Promise.all([api.get('/masters/bank-accounts'), api.get('/masters/all')]);
    setItems(ba.data);
    setBranches(m.data.branches || []);
    setFundTypes(m.data.fundTypes || []);
  };

  const loadCoa = async () => {
    try {
      const res = await api.get('/finance/coa');
      setCoaAccounts(res.data.filter((c: any) => c.isActive && c.type === 'ASSET'));
    } catch {
      setCoaAccounts([]);
    }
  };

  useEffect(() => {
    load();
    loadCoa();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      branchId: branches[0] ? String(branches[0].id) : '',
      bankName: '',
      accountNumber: '',
      accountHolder: 'LAZISMU',
      currency: 'IDR',
      defaultFundTypeId: '',
      coaAccountId: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      branchId: String(r.branchId),
      bankName: r.bankName,
      accountNumber: r.accountNumber,
      accountHolder: r.accountHolder || 'LAZISMU',
      currency: r.currency || 'IDR',
      defaultFundTypeId: r.defaultFundTypeId ? String(r.defaultFundTypeId) : '',
      coaAccountId: r.coaAccountId ? String(r.coaAccountId) : (r.coaAccount?.id ? String(r.coaAccount.id) : ''),
      isActive: r.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      branchId: Number(form.branchId),
      defaultFundTypeId: form.defaultFundTypeId ? Number(form.defaultFundTypeId) : null,
      coaAccountId: form.coaAccountId ? Number(form.coaAccountId) : null,
    };
    if (editing) {
      await api.put(`/masters/bank-accounts/${editing.id}`, payload);
    } else {
      await api.post('/masters/bank-accounts', payload);
    }
    setModalOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Rekening Bank</h1>
          <p className="text-sm text-slate-500">Daftar rekening bank resmi per cabang beserta akad default untuk mutasi Hamba Allah ({items.length} rekening)</p>
        </div>
        {hasPermission('masters.manage') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Tambah Rekening
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bank</th>
                <th className="px-4 py-3">Nomor Rekening</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Akad Default (Hamba Allah)</th>
                <th className="px-4 py-3">Akun COA Debit (Aset)</th>
                <th className="px-4 py-3 text-center">Donasi / Mutasi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.bankName}</div>
                    <div className="text-xs text-slate-400">{r.accountHolder} ({r.currency})</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.accountNumber}</td>
                  <td className="px-4 py-3 text-xs">{r.branch?.name}</td>
                  <td className="px-4 py-3 text-xs font-medium text-orange-700">{r.defaultFundType?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.coaAccount ? `${r.coaAccount.code} ${r.coaAccount.name}` : '-'}</td>
                  <td className="px-4 py-3 text-center text-xs">{r._count?.donations || 0} / {r._count?.bankMutations || 0}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {r.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission('masters.manage') && (
                      <button
                        onClick={() => openEdit(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={editing ? `Edit Rekening — ${editing.bankName}` : 'Tambah Rekening Bank'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Cabang *</label>
              <select required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Bank *</label>
              <input required value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} placeholder="BSI / MANDIRI / BCA" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nomor Rekening *</label>
              <input required value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Atas Nama</label>
              <input value={form.accountHolder} onChange={(e) => setForm({ ...form, accountHolder: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Akad Default (untuk Hamba Allah)</label>
              <select value={form.defaultFundTypeId} onChange={(e) => setForm({ ...form, defaultFundTypeId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Pilih Akad Default --</option>
                {fundTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Akun COA Debit (Aset)</label>
              <select value={form.coaAccountId} onChange={(e) => setForm({ ...form, coaAccountId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Default (Bank 1102) --</option>
                {coaAccounts.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mata Uang</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="IDR">IDR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            {editing && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Aktif
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
