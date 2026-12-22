import React, { useEffect, useState } from 'react';
import { Plus, Eye, Check, X as XIcon } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

export function JournalsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [coa, setCoa] = useState<any[]>([]);
  const [lines, setLines] = useState<any[]>([{ coaAccountId: '', debit: '', credit: '', description: '' }]);
  const [form, setForm] = useState({ entryDate: new Date().toISOString().slice(0, 10), description: '' });

  const load = async () => {
    const params: any = { page, limit: 20 };
    if (statusFilter) params.status = statusFilter;
    const res = await api.get('/finance/journals', { params });
    setItems(res.data.items);
    setTotal(res.data.total);
  };

  const loadCoa = async () => {
    const res = await api.get('/finance/coa');
    setCoa(res.data.filter((c: any) => c.isActive));
  };

  useEffect(() => {
    load();
  }, [page, statusFilter]);

  useEffect(() => {
    loadCoa();
  }, []);

  const openCreate = () => {
    setLines([{ coaAccountId: '', debit: '', credit: '', description: '' }]);
    setForm({ entryDate: new Date().toISOString().slice(0, 10), description: '' });
    setModalOpen(true);
  };

  const addLine = () => setLines([...lines, { coaAccountId: '', debit: '', credit: '', description: '' }]);
  const removeLine = (i: number) => setLines(lines.filter((_, idx) => idx !== i));
  const updateLine = (i: number, field: string, val: any) => {
    const next = [...lines];
    next[i] = { ...next[i], [field]: val };
    setLines(next);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      entryDate: form.entryDate,
      description: form.description || null,
      lines: lines.map((l) => ({
        coaAccountId: Number(l.coaAccountId),
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        description: l.description || null,
      })),
    };
    await api.post('/finance/journals', payload);
    setModalOpen(false);
    load();
  };

  const postJournal = async (id: number) => {
    await api.patch(`/finance/journals/${id}/post`);
    load();
    if (detail?.id === id) {
      const res = await api.get(`/finance/journals/${id}`);
      setDetail(res.data);
    }
  };

  const voidJournal = async (id: number) => {
    await api.patch(`/finance/journals/${id}/void`);
    load();
    if (detail?.id === id) setDetail(null);
  };

  const openDetail = async (r: any) => {
    const res = await api.get(`/finance/journals/${r.id}`);
    setDetail(res.data);
  };

  const totalDebit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daftar Jurnal Akuntansi</h1>
          <p className="text-sm text-slate-500">Jurnal otomatis dari donasi masuk dan jurnal manual.</p>
        </div>
        {hasPermission('journal.post') && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Jurnal Manual
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
          <option value="">Semua Status</option>
          <option value="DRAFT">DRAFT</option>
          <option value="POSTED">POSTED</option>
          <option value="VOIDED">VOIDED</option>
        </select>
        <span className="text-xs text-slate-500">Total: {total}</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">No. Jurnal</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3">Sumber</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.entryNumber}</td>
                  <td className="px-4 py-3">{new Date(r.entryDate).toLocaleDateString('id-ID')}</td>
                  <td className="px-4 py-3">{r.description || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{r.sourceType || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.status === 'POSTED' ? 'bg-emerald-100 text-emerald-700' : r.status === 'VOIDED' ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openDetail(r)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                        <Eye className="h-3.5 w-3.5" /> Detail
                      </button>
                      {hasPermission('journal.post') && r.status === 'DRAFT' && (
                        <button onClick={() => postJournal(r.id)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50">
                          <Check className="h-3.5 w-3.5" /> Post
                        </button>
                      )}
                      {hasPermission('journal.post') && r.status !== 'VOIDED' && (
                        <button onClick={() => voidJournal(r.id)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                          <XIcon className="h-3.5 w-3.5" /> Void
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50">Prev</button>
        <span className="text-xs text-slate-500">Halaman {page}</span>
        <button disabled={page * 20 >= total} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50">Next</button>
      </div>

      <Modal open={modalOpen} title="Jurnal Manual (Draft)" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal *</label>
              <input type="date" required value={form.entryDate} onChange={(e) => setForm({ ...form, entryDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Keterangan</label>
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Baris Jurnal</span>
              <button type="button" onClick={addLine} className="text-xs font-medium text-orange-600">+ Tambah Baris</button>
            </div>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <select value={l.coaAccountId} onChange={(e) => updateLine(i, 'coaAccountId', e.target.value)} className="col-span-4 rounded-xl border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="">Pilih Akun</option>
                  {coa.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
                </select>
                <input placeholder="Debit" value={l.debit} onChange={(e) => updateLine(i, 'debit', e.target.value)} className="col-span-2 rounded-xl border border-slate-300 px-2 py-1.5 text-xs" />
                <input placeholder="Kredit" value={l.credit} onChange={(e) => updateLine(i, 'credit', e.target.value)} className="col-span-2 rounded-xl border border-slate-300 px-2 py-1.5 text-xs" />
                <input placeholder="Ket" value={l.description} onChange={(e) => updateLine(i, 'description', e.target.value)} className="col-span-3 rounded-xl border border-slate-300 px-2 py-1.5 text-xs" />
                <button type="button" onClick={() => removeLine(i)} className="col-span-1 text-red-600 text-xs">x</button>
              </div>
            ))}
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>Total Debit: {totalDebit.toLocaleString('id-ID')}</span>
              <span>Total Kredit: {totalCredit.toLocaleString('id-ID')}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan Draft</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!detail} title={detail ? `Detail Jurnal — ${detail.entryNumber}` : ''} onClose={() => setDetail(null)}>
        {detail && (
          <div className="space-y-3">
            <div className="text-sm text-slate-600">
              <div><b>Tanggal:</b> {new Date(detail.entryDate).toLocaleDateString('id-ID')}</div>
              <div><b>Status:</b> {detail.status}</div>
              <div><b>Sumber:</b> {detail.sourceType || '-'}</div>
              {detail.donation && <div><b>Donasi:</b> {detail.donation.receiptNumber}</div>}
              {detail.donation?.paymentChannel && <div><b>Metode Pembayaran:</b> {detail.donation.paymentChannel.name}</div>}
              {detail.donation?.bankAccount && <div><b>Rekening Bank:</b> {detail.donation.bankAccount.bankName} {detail.donation.bankAccount.accountNumber}</div>}
              <div><b>Keterangan:</b> {detail.description || '-'}</div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-2 py-2">Akun</th>
                  <th className="px-2 py-2 text-right">Debit</th>
                  <th className="px-2 py-2 text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.lines.map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-2 py-2">{l.coaAccount.code} {l.coaAccount.name}</td>
                    <td className="px-2 py-2 text-right">{Number(l.debit).toLocaleString('id-ID')}</td>
                    <td className="px-2 py-2 text-right">{Number(l.credit).toLocaleString('id-ID')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hasPermission('journal.post') && detail.status === 'DRAFT' && (
              <div className="flex justify-end">
                <button onClick={() => postJournal(detail.id)} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Post Jurnal</button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
