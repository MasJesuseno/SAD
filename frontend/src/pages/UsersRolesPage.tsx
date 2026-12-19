import React, { useEffect, useState } from 'react';
import { Plus, ArrowLeftRight, History, MapPin, CalendarClock, Pencil, PenTool, Upload, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { formatDate, formatDateTime, todayIso } from '../utils/format';

const PERIOD_BADGE: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: 'Aktif', cls: 'bg-emerald-100 text-emerald-700' },
  UPCOMING: { label: 'Belum Mulai', cls: 'bg-blue-100 text-blue-700' },
  EXPIRED: { label: 'Masa Aktif Habis', cls: 'bg-red-100 text-red-700' },
  INACTIVE: { label: 'Nonaktif', cls: 'bg-slate-200 text-slate-600' },
};

export function UsersRolesPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [masters, setMasters] = useState<any>({ branches: [], counters: [] });

  // Create / Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [form, setForm] = useState({
    employeeId: '',
    username: '',
    fullName: '',
    email: '',
    password: '',
    roleIds: [] as number[],
    currentBranchId: '',
    currentCounterId: '',
    unlimitedLogin: false,
    activeFrom: '',
    activeUntil: '',
    isActive: true,
  });
  const [formError, setFormError] = useState('');

  // Transfer Counter modal (di User!)
  const [transferTarget, setTransferTarget] = useState<any>(null);
  const [transferForm, setTransferForm] = useState({
    branchId: '',
    counterId: '',
    effectiveDate: todayIso(),
    activeUntil: '',
    notes: '',
  });

  // Placement History modal (di User!)
  const [historyTarget, setHistoryTarget] = useState<any>(null);
  const [placements, setPlacements] = useState<any[]>([]);

  // Signature upload modal (Opsi C Hybrid untuk Kuitansi Digital)
  const [sigTarget, setSigTarget] = useState<any>(null);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [sigUploading, setSigUploading] = useState(false);
  const [sigError, setSigError] = useState('');

  const load = async () => {
    const [u, r, e, m] = await Promise.all([
      api.get('/users'),
      api.get('/users/roles'),
      api.get('/employees'),
      api.get('/masters/all'),
    ]);
    setUsers(u.data);
    setRoles(r.data);
    setEmployees(e.data);
    setMasters(m.data);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreateUser = () => {
    setEditingUser(null);
    setFormError('');
    setForm({
      employeeId: '',
      username: '',
      fullName: '',
      email: '',
      password: '',
      roleIds: roles[0] ? [Number(roles[0].id)] : [],
      currentBranchId: masters.branches?.[0]?.id ? String(masters.branches[0].id) : '',
      currentCounterId: '',
      unlimitedLogin: false,
      activeFrom: todayIso(),
      activeUntil: '',
      isActive: true,
    });
    setUserModalOpen(true);
  };

  const openEditUser = (u: any) => {
    setEditingUser(u);
    setFormError('');
    const isPermEmp = u.employee?.employmentStatus === 'ACTIVE';
    const isUnlimited = Boolean(isPermEmp && !u.activeFrom && !u.activeUntil);
    setForm({
      employeeId: u.employeeId ? String(u.employeeId) : '',
      username: u.username,
      fullName: u.fullName || u.employee?.fullName || '',
      email: u.email || '',
      password: '',
      roleIds: (u.userRoles || []).map((ur: any) => Number(ur.role.id)),
      currentBranchId: u.currentBranchId ? String(u.currentBranchId) : '',
      currentCounterId: u.currentCounterId ? String(u.currentCounterId) : '',
      unlimitedLogin: isUnlimited,
      activeFrom: u.activeFrom ? new Date(u.activeFrom).toISOString().slice(0, 10) : '',
      activeUntil: u.activeUntil ? new Date(u.activeUntil).toISOString().slice(0, 10) : '',
      isActive: u.isActive,
    });
    setUserModalOpen(true);
  };

  const selectedEmployee = employees.find((e) => String(e.id) === form.employeeId);
  const canUnlimited = selectedEmployee?.employmentStatus === 'ACTIVE';

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.roleIds.length === 0) {
      setFormError('Pilih minimal 1 Role Akses untuk user ini.');
      return;
    }
    try {
      if (editingUser) {
        await api.put(`/users/${editingUser.id}`, {
          employeeId: form.employeeId ? Number(form.employeeId) : null,
          fullName: form.fullName || null,
          email: form.email || null,
          password: form.password || undefined,
          roleIds: form.roleIds,
          unlimitedLogin: form.unlimitedLogin && canUnlimited,
          activeFrom: form.unlimitedLogin && canUnlimited ? null : form.activeFrom || null,
          activeUntil: form.unlimitedLogin && canUnlimited ? null : form.activeUntil || null,
          isActive: form.isActive,
        });
      } else {
        await api.post('/users', {
          employeeId: form.employeeId ? Number(form.employeeId) : null,
          username: form.username,
          fullName: form.fullName || null,
          email: form.email || null,
          password: form.password,
          roleIds: form.roleIds,
          currentBranchId: form.currentBranchId ? Number(form.currentBranchId) : null,
          currentCounterId: form.currentCounterId ? Number(form.currentCounterId) : null,
          unlimitedLogin: form.unlimitedLogin && canUnlimited,
          activeFrom: form.unlimitedLogin && canUnlimited ? null : form.activeFrom || null,
          activeUntil: form.unlimitedLogin && canUnlimited ? null : form.activeUntil || null,
          isActive: form.isActive,
        });
      }
      setUserModalOpen(false);
      load();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Gagal menyimpan data user');
    }
  };

  const openTransfer = (u: any) => {
    setTransferTarget(u);
    setTransferForm({
      branchId: u.currentBranchId
        ? String(u.currentBranchId)
        : masters.branches?.[0]?.id
        ? String(masters.branches[0].id)
        : '',
      counterId: u.currentCounterId ? String(u.currentCounterId) : '',
      effectiveDate: todayIso(),
      activeUntil: u.activeUntil ? new Date(u.activeUntil).toISOString().slice(0, 10) : '',
      notes: '',
    });
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    await api.post(`/users/${transferTarget.id}/transfer`, {
      branchId: Number(transferForm.branchId),
      counterId: transferForm.counterId ? Number(transferForm.counterId) : null,
      effectiveDate: transferForm.effectiveDate,
      activeUntil: transferForm.activeUntil || undefined,
      notes: transferForm.notes,
    });
    setTransferTarget(null);
    load();
  };

  const openHistory = async (u: any) => {
    setHistoryTarget(u);
    const res = await api.get(`/users/${u.id}/placements`);
    setPlacements(res.data);
  };

  const openSignatureModal = (u: any) => {
    setSigTarget(u);
    setSigFile(null);
    setSigPreview(u.signatureUrl || null);
    setSigError('');
  };

  const handleUploadSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigTarget || !sigFile) return;
    setSigUploading(true);
    setSigError('');
    try {
      const fd = new FormData();
      fd.append('signature', sigFile);
      const res = await api.post(`/users/${sigTarget.id}/signature`, fd);
      setSigPreview(res.data.signatureUrl);
      setSigFile(null);
      await load();
      setSigTarget((prev: any) => (prev ? { ...prev, signatureUrl: res.data.signatureUrl } : null));
    } catch (err: any) {
      setSigError(err?.response?.data?.message || 'Gagal mengunggah tanda tangan');
    } finally {
      setSigUploading(false);
    }
  };

  const handleDeleteSignature = async () => {
    if (!sigTarget) return;
    if (!confirm(`Hapus tanda tangan digital @${sigTarget.username}? Kuitansi akan otomatis fallback ke TTD Pimpinan Cabang.`)) return;
    setSigUploading(true);
    setSigError('');
    try {
      await api.delete(`/users/${sigTarget.id}/signature`);
      setSigPreview(null);
      setSigFile(null);
      await load();
      setSigTarget((prev: any) => (prev ? { ...prev, signatureUrl: null } : null));
    } catch (err: any) {
      setSigError(err?.response?.data?.message || 'Gagal menghapus tanda tangan');
    } finally {
      setSigUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">User & Mutasi Counter</h1>
          <p className="text-sm text-slate-500">
            Kelola akun petugas tetap maupun kontrak (1–3 bulan), masa aktif login antar tanggal, dan rotasi Counter tanpa mengubah data historis
          </p>
        </div>
        <button
          onClick={openCreateUser}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Buat Akun User
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User & Nama</th>
                  <th className="px-4 py-3">Penempatan Counter Aktif</th>
                  <th className="px-4 py-3">Masa Aktif Login</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const badge = PERIOD_BADGE[u.periodStatus] || PERIOD_BADGE.ACTIVE;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {u.fullName || u.employee?.fullName || u.username}
                        </div>
                        <div className="font-mono text-xs text-slate-400">
                          @{u.username}
                          {u.employee ? ` • NIP ${u.employee.nip}` : ' • Kontrak / Non-Karyawan'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-slate-900">
                          {u.currentBranch?.name || u.employee?.currentBranch?.name || '-'}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 text-orange-700">
                          <MapPin className="h-3 w-3" /> {u.currentCounter?.name || 'Umum Cabang'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {u.unlimitedLogin ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                            Unlimited (Karyawan Tetap)
                          </span>
                        ) : u.activeFrom || u.activeUntil ? (
                          <div className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {u.activeFrom ? formatDate(u.activeFrom) : 'Sekarang'} –{' '}
                              <b>{u.activeUntil ? formatDate(u.activeUntil) : 'Tanpa Batas'}</b>
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Tanpa batas</span>
                        )}
                        <div className="text-[11px] text-slate-400">Login: {formatDateTime(u.lastLoginAt)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.userRoles.map((ur: any) => (
                          <span key={ur.role.id} className="mr-1 rounded-full bg-orange-50 px-2.5 py-0.5 font-medium text-orange-700">
                            {ur.role.name}
                          </span>
                        ))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span className={`inline-block w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {u.signatureUrl ? (
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                              <PenTool className="h-2.5 w-2.5" /> TTD Aktif
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">TTD: Fallback Cabang</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            onClick={() => openSignatureModal(u)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                              u.signatureUrl
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                            title="Upload / lihat tanda tangan digital petugas untuk Kuitansi"
                          >
                            <PenTool className="h-3.5 w-3.5" /> TTD
                          </button>
                          <button
                            onClick={() => openTransfer(u)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" /> Mutasi Counter
                          </button>
                          <button
                            onClick={() => openEditUser(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit / Masa Aktif
                          </button>
                          <button
                            onClick={() => openHistory(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                            title="Riwayat penempatan Counter"
                          >
                            <History className="h-3.5 w-3.5" /> ({u._count?.placements || 0})
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

      {/* Modal Buat / Edit User & Masa Aktif */}
      <Modal
        open={userModalOpen}
        title={editingUser ? `Edit User & Masa Aktif — @${editingUser.username}` : 'Buat Akun User Baru'}
        onClose={() => setUserModalOpen(false)}
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Tautkan ke Data Karyawan (Opsional — kosongkan bila petugas kontrak lapangan)</label>
              <select
                value={form.employeeId}
                onChange={(e) => {
                  const empId = e.target.value;
                  const emp = employees.find((x) => String(x.id) === empId);
                  const isPerm = emp?.employmentStatus === 'ACTIVE';
                  setForm({
                    ...form,
                    employeeId: empId,
                    fullName: emp ? emp.fullName : form.fullName,
                    currentBranchId: emp ? String(emp.currentBranchId) : form.currentBranchId,
                    unlimitedLogin: isPerm,
                    ...(isPerm ? { activeFrom: '', activeUntil: '' } : {}),
                  });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Petugas Kontrak / Non-Karyawan Tetap --</option>
                {employees
                  .filter((e) => !e.user || e.id === editingUser?.employeeId)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.nip}) — {e.employmentStatus === 'ACTIVE' ? 'Karyawan Tetap' : e.employmentStatus}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Lengkap Petugas *</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Username *</label>
              <input
                required
                disabled={Boolean(editingUser)}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {editingUser ? 'Reset Password (kosongkan jika tidak diubah)' : 'Password *'}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium">
                Role Akses * <span className="font-normal text-slate-400">(bisa pilih lebih dari satu, misal gabungkan dengan Role Export)</span>
              </label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                {roles.map((r) => {
                  const rid = Number(r.id);
                  const checked = form.roleIds.includes(rid);
                  const isExport = r.code === 'EXPORT_DATA';
                  return (
                    <label
                      key={r.id}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition ${
                        checked
                          ? isExport
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : 'border-orange-300 bg-orange-50 text-orange-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm((prev) => ({
                            ...prev,
                            roleIds: prev.roleIds.includes(rid)
                              ? prev.roleIds.filter((x) => x !== rid)
                              : [...prev.roleIds, rid],
                          }));
                        }}
                        className="mt-0.5 accent-orange-600"
                      />
                      <div>
                        <div className="font-semibold">{r.name}</div>
                        <div className="text-[10px] text-slate-400">{r.scopeLevel}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {!editingUser && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium">Cabang Penempatan Awal</label>
                  <select
                    value={form.currentBranchId}
                    onChange={(e) => setForm({ ...form, currentBranchId: e.target.value, currentCounterId: '' })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {masters.branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Counter / Lokasi Kerja Awal</label>
                  <select
                    value={form.currentCounterId}
                    onChange={(e) => setForm({ ...form, currentCounterId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">-- Umum Cabang --</option>
                    {masters.counters
                      .filter((c: any) => String(c.branchId) === form.currentBranchId)
                      .map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </>
            )}

            <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-3">
              <label className={`flex items-start gap-2.5 text-xs ${canUnlimited ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                <input
                  type="checkbox"
                  disabled={!canUnlimited}
                  checked={canUnlimited && form.unlimitedLogin}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      unlimitedLogin: e.target.checked,
                      ...(e.target.checked ? { activeFrom: '', activeUntil: '' } : {}),
                    })
                  }
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold text-amber-950">Unlimited Login (Khusus Karyawan Tetap)</div>
                  <div className="text-[11px] text-amber-800">
                    {canUnlimited
                      ? 'Centang agar karyawan tetap ini dapat login tanpa batas tanggal akhir.'
                      : 'Tautkan akun ke Karyawan Tetap (status Aktif) untuk mengaktifkan opsi Unlimited Login.'}
                  </div>
                </div>
              </label>

              {!(canUnlimited && form.unlimitedLogin) && (
                <>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-amber-900">Aktif Mulai Tanggal</label>
                      <input
                        type="date"
                        value={form.activeFrom}
                        onChange={(e) => setForm({ ...form, activeFrom: e.target.value })}
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-amber-900">Aktif Sampai Tanggal *</label>
                      <input
                        type="date"
                        required
                        value={form.activeUntil}
                        onChange={(e) => setForm({ ...form, activeUntil: e.target.value })}
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Jika tanggal hari ini sudah melewati <b>Aktif Sampai Tanggal</b>, akun otomatis diblokir dan tidak bisa login.
                  </div>
                </>
              )}
            </div>

            {editingUser && (
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Status Akun Aktif (matikan centang untuk memblokir paksa segera)
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUserModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan User</button>
          </div>
        </form>
      </Modal>

      {/* Modal Mutasi Counter / Cabang User */}
      <Modal
        open={Boolean(transferTarget)}
        title={transferTarget ? `Mutasi Counter User — ${transferTarget.fullName || transferTarget.username}` : ''}
        onClose={() => setTransferTarget(null)}
      >
        {transferTarget && (
          <form onSubmit={handleTransfer} className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
              Posisi saat ini: <b>{transferTarget.currentBranch?.name || '-'}</b> /{' '}
              <b>{transferTarget.currentCounter?.name || 'Umum Cabang'}</b>.
              <br />
              Seluruh transaksi donasi sebelum mutasi <b>tetap tercatat pada Counter lama</b>.
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Cabang Tujuan *</label>
                <select
                  required
                  value={transferForm.branchId}
                  onChange={(e) => setTransferForm({ ...transferForm, branchId: e.target.value, counterId: '' })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {masters.branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Counter / Lokasi Tujuan</label>
                <select
                  value={transferForm.counterId}
                  onChange={(e) => setTransferForm({ ...transferForm, counterId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Umum Cabang --</option>
                  {masters.counters
                    .filter((c: any) => String(c.branchId) === transferForm.branchId)
                    .map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tanggal Efektif Pindah *</label>
                <input type="date" required value={transferForm.effectiveDate} onChange={(e) => setTransferForm({ ...transferForm, effectiveDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Perpanjang Masa Aktif s/d (opsional)</label>
                <input type="date" value={transferForm.activeUntil} onChange={(e) => setTransferForm({ ...transferForm, activeUntil: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Catatan / Surat Tugas</label>
              <input value={transferForm.notes} onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })} placeholder="Misal: Rotasi gerai Mall Kalibata bulan Ramadhan" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTransferTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Proses Mutasi Counter</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Riwayat Penempatan User */}
      <Modal
        open={Boolean(historyTarget)}
        title={historyTarget ? `Riwayat Penempatan Counter — @${historyTarget.username}` : ''}
        onClose={() => setHistoryTarget(null)}
      >
        <div className="space-y-2.5">
          {placements.map((pl) => (
            <div key={pl.id} className={`rounded-xl border p-3.5 text-xs ${pl.isCurrent ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-white'}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {pl.branch.name} — {pl.counter?.name || 'Umum Cabang'}
                </span>
                {pl.isCurrent && <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-semibold text-white">AKTIF</span>}
              </div>
              <div className="mt-1 text-slate-500">
                Periode: {formatDate(pl.startDate)} s/d {pl.endDate ? formatDate(pl.endDate) : 'Sekarang'}
              </div>
              {pl.notes && <div className="mt-1 text-slate-700">{pl.notes}</div>}
            </div>
          ))}
          {placements.length === 0 && <div className="py-6 text-center text-xs text-slate-400">Belum ada riwayat penempatan</div>}
        </div>
      </Modal>

      {/* Modal Upload Tanda Tangan User (Mode Hybrid untuk Kuitansi 1/2 A4) */}
      <Modal
        open={Boolean(sigTarget)}
        title={sigTarget ? `Tanda Tangan Digital — ${sigTarget.fullName || sigTarget.employee?.fullName || sigTarget.username}` : ''}
        onClose={() => setSigTarget(null)}
      >
        {sigTarget && (
          <form onSubmit={handleUploadSignature} className="space-y-4">
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900">
              <b>Mode Hybrid Aktif:</b> Jika user ini memiliki tanda tangan, maka Kuitansi digital transaksi yang diinputnya akan menampilkan <b>TTD &amp; nama user ini</b>. Jika belum diupload, kuitansi otomatis <b>fallback ke TTD Pimpinan Cabang</b>.
            </div>
            {sigError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {sigError}
              </div>
            )}
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 min-h-[130px]">
              {sigPreview ? (
                <img
                  src={sigPreview}
                  alt="Tanda Tangan User"
                  className="max-h-24 max-w-full object-contain"
                />
              ) : (
                <div className="text-center text-xs text-slate-400">
                  Belum ada tanda tangan user.<br />Saat ini kuitansi akan memakai TTD Pimpinan Cabang.
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Pilih File Tanda Tangan (PNG transparan disarankan / JPG, maks. 2 MB)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setSigFile(f);
                  if (f) setSigPreview(URL.createObjectURL(f));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              {sigTarget.signatureUrl ? (
                <button
                  type="button"
                  disabled={sigUploading}
                  onClick={handleDeleteSignature}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Hapus TTD
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSigTarget(null)}
                  className="rounded-xl border px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!sigFile || sigUploading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
                >
                  <Upload className="h-3.5 w-3.5" /> {sigUploading ? 'Mengunggah...' : 'Simpan TTD'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
