import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Camera, ScanFace, UserCircle2, ShieldCheck, Search, RotateCcw, Filter } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { CameraPhotoCapture } from '../components/CameraPhotoCapture';
import { formatDate, todayIso } from '../utils/format';

const EMPTY_FILTERS = {
  search: '',
  branchId: '',
  directorateId: '',
  departmentId: '',
  positionId: '',
  levelId: '',
  employmentStatus: '',
  accountFilter: '', // '' | 'HAS_USER' | 'NO_USER' | 'ROLE:<id>'
  photoStatus: '',   // '' | 'READY' | 'EMPTY'
  endDateStatus: '', // '' | 'UNLIMITED' | 'LIMITED' | 'EXPIRED'
};

const EMPTY_EMP = {
  nip: '',
  fullName: '',
  currentBranchId: '',
  directorateId: '',
  departmentId: '',
  positionId: '',
  levelId: '',
  managerId: '',
  phone: '',
  email: '',
  joinDate: todayIso(),
  endDate: '',
  employmentStatus: 'ACTIVE',
  loginUsername: '',
  loginPassword: '',
  loginRoleIds: [] as number[],
};

export function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [managerOptions, setManagerOptions] = useState<any[]>([]);
  const [masters, setMasters] = useState<any>({ branches: [], directorates: [], departments: [], positions: [], levels: [] });
  const [roles, setRoles] = useState<any[]>([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loadingList, setLoadingList] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState(EMPTY_EMP);
  const [formError, setFormError] = useState('');
  const [photoTarget, setPhotoTarget] = useState<any>(null);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const buildQueryParams = (f: typeof EMPTY_FILTERS) => {
    const params: Record<string, string> = {};
    if (f.search.trim()) params.search = f.search.trim();
    if (f.branchId) params.branchId = f.branchId;
    if (f.directorateId) params.directorateId = f.directorateId;
    if (f.departmentId) params.departmentId = f.departmentId;
    if (f.positionId) params.positionId = f.positionId;
    if (f.levelId) params.levelId = f.levelId;
    if (f.employmentStatus) params.employmentStatus = f.employmentStatus;
    if (f.accountFilter === 'HAS_USER') {
      params.hasAccount = 'yes';
    } else if (f.accountFilter === 'NO_USER') {
      params.hasAccount = 'no';
    } else if (f.accountFilter.startsWith('ROLE:')) {
      params.roleId = f.accountFilter.slice(5);
    }
    if (f.photoStatus) params.photoStatus = f.photoStatus;
    if (f.endDateStatus) params.endDateStatus = f.endDateStatus;
    return params;
  };

  const loadEmployees = async (f: typeof EMPTY_FILTERS = filters) => {
    setLoadingList(true);
    try {
      const eRes = await api.get('/employees', { params: buildQueryParams(f) });
      setEmployees(eRes.data);
    } finally {
      setLoadingList(false);
    }
  };

  const loadAll = async () => {
    const [allEmpRes, mRes, rRes] = await Promise.all([
      api.get('/employees'),
      api.get('/masters/all'),
      api.get('/users/roles').catch(() => ({ data: [] })),
    ]);
    setManagerOptions(allEmpRes.data);
    setMasters(mRes.data);
    setRoles(rRes.data || []);
    const hasFilter = Object.values(filters).some((v) => v !== '');
    if (hasFilter) {
      await loadEmployees(filters);
    } else {
      setEmployees(allEmpRes.data);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEmployees(filters);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters]);

  const activeFilterCount = Object.values(filters).filter((v) => v !== '').length;

  const faceReadyCount = employees.filter((e) => Boolean(e.photoUrl)).length;
  const withAccountCount = employees.filter((e) => Boolean(e.user)).length;

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    const defRole =
      roles.find((r) => r.code === 'EMPLOYEE') ||
      roles.find((r) => r.code === 'CRM_FUNDRAISER') ||
      roles[0];
    setForm({
      ...EMPTY_EMP,
      currentBranchId: masters.branches?.[0]?.id ? String(masters.branches[0].id) : '',
      loginRoleIds: defRole ? [Number(defRole.id)] : [],
    });
    setModalOpen(true);
  };

  const openEdit = (e: any) => {
    setEditing(e);
    setFormError('');
    const defRole =
      roles.find((r) => r.code === 'EMPLOYEE') ||
      roles.find((r) => r.code === 'CRM_FUNDRAISER') ||
      roles[0];
    const existingRoleIds: number[] = (e.user?.userRoles || [])
      .map((ur: any) => Number(ur.role?.id))
      .filter((id: number) => Number.isFinite(id) && id > 0);
    setForm({
      nip: e.nip || '',
      fullName: e.fullName || '',
      currentBranchId: e.currentBranchId ? String(e.currentBranchId) : '',
      directorateId: e.directorateId ? String(e.directorateId) : '',
      departmentId: e.departmentId ? String(e.departmentId) : '',
      positionId: e.positionId ? String(e.positionId) : '',
      levelId: e.levelId ? String(e.levelId) : '',
      managerId: e.managerId ? String(e.managerId) : '',
      phone: e.phone || '',
      email: e.email || '',
      joinDate: e.joinDate ? new Date(e.joinDate).toISOString().slice(0, 10) : '',
      endDate: e.endDate ? new Date(e.endDate).toISOString().slice(0, 10) : '',
      employmentStatus: e.employmentStatus || 'ACTIVE',
      loginUsername: e.user?.username || '',
      loginPassword: '',
      loginRoleIds: existingRoleIds.length > 0 ? existingRoleIds : defRole ? [Number(defRole.id)] : [],
    });
    setModalOpen(true);
  };

  const toggleLoginRole = (roleId: number) => {
    setForm((prev) => {
      const exists = prev.loginRoleIds.includes(roleId);
      return {
        ...prev,
        loginRoleIds: exists
          ? prev.loginRoleIds.filter((id) => id !== roleId)
          : [...prev.loginRoleIds, roleId],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if ((editing?.user || form.loginUsername.trim()) && roles.length > 0 && form.loginRoleIds.length === 0) {
      setFormError('Pilih minimal 1 Role akses untuk akun login karyawan ini.');
      return;
    }
    try {
      const payload = {
        ...form,
        currentBranchId: Number(form.currentBranchId),
        directorateId: form.directorateId ? Number(form.directorateId) : null,
        departmentId: form.departmentId ? Number(form.departmentId) : null,
        positionId: form.positionId ? Number(form.positionId) : null,
        levelId: form.levelId ? Number(form.levelId) : null,
        managerId: form.managerId ? Number(form.managerId) : null,
        joinDate: form.joinDate || null,
        endDate: form.endDate || null,
        loginUsername: form.loginUsername.trim() || null,
        loginPassword: form.loginPassword.trim() || null,
        loginRoleIds: form.loginRoleIds.length > 0 ? form.loginRoleIds : undefined,
      };
      if (editing) {
        await api.put(`/employees/${editing.id}`, payload);
      } else {
        await api.post('/employees', payload);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Gagal menyimpan data karyawan');
    }
  };

  const handleSaveEmployeePhoto = async (file: File) => {
    if (!photoTarget) return;
    setPhotoSaving(true);
    setPhotoError('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await api.post(`/employees/${photoTarget.id}/photo`, fd);
      setPhotoTarget((prev: any) => (prev ? { ...prev, photoUrl: res.data.photoUrl } : null));
      await loadEmployees();
    } catch (err: any) {
      setPhotoError(err?.response?.data?.message || 'Gagal mengunggah foto wajah');
    } finally {
      setPhotoSaving(false);
    }
  };

  const handleDeleteEmployeePhoto = async () => {
    if (!photoTarget) return;
    if (!confirm(`Hapus foto wajah ${photoTarget.fullName}?`)) return;
    setPhotoSaving(true);
    setPhotoError('');
    try {
      await api.delete(`/employees/${photoTarget.id}/photo`);
      setPhotoTarget((prev: any) => (prev ? { ...prev, photoUrl: null } : null));
      await loadEmployees();
    } catch (err: any) {
      setPhotoError(err?.response?.data?.message || 'Gagal menghapus foto wajah');
    } finally {
      setPhotoSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Karyawan (HR)</h1>
          <p className="text-sm text-slate-500">
            Data master SDM / karyawan (fondasi Absensi HR Fase 2) • Pengaturan mutasi Counter & masa aktif petugas lapangan dikelola di menu <b>User, Mutasi & Role</b>
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Tambah Karyawan
        </button>
      </div>

      {/* Panel Filter Data Karyawan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Filter className="h-3.5 w-3.5 text-orange-600" />
            <span>Filter Data Karyawan</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                {activeFilterCount} aktif
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>
              Menampilkan <b className="text-slate-800">{employees.length}</b> karyawan
            </span>
            <span className="text-slate-300">•</span>
            <span>
              Face Ready: <b className="text-emerald-700">{faceReadyCount}</b>
            </span>
            <span className="text-slate-300">•</span>
            <span>
              Punya Akun: <b className="text-orange-700">{withAccountCount}</b>
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => setFilters(EMPTY_FILTERS)}
                className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Cari nama, NIP, email, HP, username..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-orange-500 focus:outline-none"
            />
          </div>
          <select
            value={filters.branchId}
            onChange={(e) => setFilters({ ...filters, branchId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Cabang</option>
            {(masters.branches || []).map((b: any) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select
            value={filters.directorateId}
            onChange={(e) => setFilters({ ...filters, directorateId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Direktorat</option>
            {(masters.directorates || []).map((d: any) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <select
            value={filters.departmentId}
            onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Divisi</option>
            {(masters.departments || []).map((d: any) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={filters.positionId}
            onChange={(e) => setFilters({ ...filters, positionId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Jabatan</option>
            {(masters.positions || []).map((p: any) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            value={filters.levelId}
            onChange={(e) => setFilters({ ...filters, levelId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Level</option>
            {(masters.levels || []).map((l: any) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
          <select
            value={filters.employmentStatus}
            onChange={(e) => setFilters({ ...filters, employmentStatus: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Status Kepegawaian</option>
            <option value="ACTIVE">Tetap / Aktif</option>
            <option value="CONTRACT">Kontrak</option>
            <option value="PROBATION">Probation</option>
            <option value="INACTIVE">Nonaktif</option>
            <option value="RESIGNED">Resign</option>
          </select>
          <select
            value={filters.accountFilter}
            onChange={(e) => setFilters({ ...filters, accountFilter: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Akun &amp; Role</option>
            <option value="HAS_USER">Sudah Punya Akun Login</option>
            <option value="NO_USER">Tanpa Akun Login</option>
            {roles.length > 0 && (
              <optgroup label="Filter Berdasarkan Role">
                {roles.map((r) => (
                  <option key={r.id} value={`ROLE:${r.id}`}>
                    Role: {r.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <select
            value={filters.photoStatus}
            onChange={(e) => setFilters({ ...filters, photoStatus: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Foto Wajah</option>
            <option value="READY">Face Ready (Sudah Foto)</option>
            <option value="EMPTY">Belum Ada Foto Wajah</option>
          </select>
          <select
            value={filters.endDateStatus}
            onChange={(e) => setFilters({ ...filters, endDateStatus: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">Semua Batas Login</option>
            <option value="UNLIMITED">Tanpa Batas Login</option>
            <option value="LIMITED">Memiliki Tanggal Selesai</option>
            <option value="EXPIRED">Melewati Tanggal Selesai</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Foto &amp; NIP / Nama</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Direktorat</th>
                <th className="px-4 py-3">Divisi & Jabatan</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Pendidikan</th>
                <th className="px-4 py-3">Kontak & Tgl Masuk</th>
                <th className="px-4 py-3">Akun User</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoTarget(e);
                          setPhotoError('');
                        }}
                        className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 hover:ring-2 hover:ring-orange-400 transition"
                        title="Klik untuk update foto wajah (Face Recognition)"
                      >
                        {e.photoUrl ? (
                          <img src={e.photoUrl} alt={e.fullName} className="h-full w-full object-cover" />
                        ) : (
                          <UserCircle2 className="h-full w-full p-1.5 text-slate-300" />
                        )}
                      </button>
                      <div>
                        <div className="font-semibold text-slate-900">{e.fullName}</div>
                        <div className="font-mono text-xs text-slate-400">{e.nip}</div>
                        {e.photoUrl ? (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <ScanFace className="h-2.5 w-2.5" /> Face Ready
                          </span>
                        ) : (
                          <span className="mt-0.5 inline-block text-[10px] text-amber-600">Belum ada foto wajah</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">{e.currentBranch?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">{e.directorate?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{e.department?.name || '-'}</div>
                    <div className="text-slate-400">{e.position?.name || '-'}</div>
                    {e.manager && (
                      <div className="mt-0.5 text-[11px] text-orange-700">Atasan: {e.manager.fullName}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">{e.level?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {Array.isArray(e.educations) && e.educations.length > 0 ? (
                      <div>
                        <div className="font-semibold text-slate-800">
                          {e.educations[0].jenjang}
                          {e.educations[0].graduationYear ? ` (${e.educations[0].graduationYear})` : ''}
                        </div>
                        <div className="text-slate-500">{e.educations[0].institution}</div>
                        {e.educations.length > 1 && (
                          <div className="text-[10px] text-slate-400">+{e.educations.length - 1} riwayat lain</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{e.phone || '-'}</div>
                    {e.email && <div className="text-slate-500">{e.email}</div>}
                    <div className="text-slate-400">Masuk: {formatDate(e.joinDate)}</div>
                    {e.endDate ? (
                      <div
                        className={`text-[11px] font-medium ${
                          new Date(e.endDate).toISOString().slice(0, 10) < todayIso()
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        Selesai: {formatDate(e.endDate)}
                      </div>
                    ) : (
                      <div className="text-[10px] text-emerald-700">Batas login: Tanpa batas</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {e.user ? (
                      <div className="space-y-1">
                        <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                          @{e.user.username}
                        </span>
                        {Array.isArray(e.user.userRoles) && e.user.userRoles.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {e.user.userRoles.map((ur: any) => (
                              <span
                                key={ur.role.id}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  ur.role.code === 'EMPLOYEE'
                                    ? 'bg-sky-100 text-sky-700'
                                    : ur.role.code === 'EXPORT_DATA'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-orange-100 text-orange-700'
                                }`}
                              >
                                {ur.role.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">Tanpa akun login</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.employmentStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {e.employmentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setPhotoTarget(e);
                          setPhotoError('');
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                          e.photoUrl
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                        }`}
                        title="Ambil dari kamera atau upload foto wajah untuk Face Recognition absensi"
                      >
                        <Camera className="h-3.5 w-3.5" /> Foto
                      </button>
                      <button
                        onClick={() => openEdit(e)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loadingList && employees.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-400">
                    Tidak ada data karyawan yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Karyawan */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit Karyawan — ${editing.nip}` : 'Tambah Karyawan Baru'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">NIP *</label>
              <input required value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} placeholder="EMP-0025" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Lengkap *</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Cabang *</label>
              <select required value={form.currentBranchId} onChange={(e) => setForm({ ...form, currentBranchId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {masters.branches.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status Kepegawaian</label>
              <select value={form.employmentStatus} onChange={(e) => setForm({ ...form, employmentStatus: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="ACTIVE">Tetap / Aktif</option>
                <option value="CONTRACT">Kontrak</option>
                <option value="PROBATION">Probation</option>
                <option value="INACTIVE">Nonaktif</option>
                <option value="RESIGNED">Resign</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Direktorat</label>
              <select value={form.directorateId} onChange={(e) => setForm({ ...form, directorateId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Pilih Direktorat --</option>
                {(masters.directorates || []).map((dir: any) => <option key={dir.id} value={dir.id}>{dir.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Divisi</label>
              <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Pilih Divisi --</option>
                {masters.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jabatan</label>
              <select value={form.positionId} onChange={(e) => setForm({ ...form, positionId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Pilih Jabatan --</option>
                {masters.positions.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Level</label>
              <select value={form.levelId} onChange={(e) => setForm({ ...form, levelId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Pilih Level --</option>
                {(masters.levels || []).map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Atasan Langsung</label>
              <select value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">-- Tanpa Atasan / Pimpinan Tertinggi --</option>
                {(managerOptions.length > 0 ? managerOptions : employees)
                  .filter((emp) => emp.id !== editing?.id)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.nip})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">No. HP</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email Karyawan</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nama@lazismu.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Masuk</label>
              <input type="date" value={form.joinDate} onChange={(e) => setForm({ ...form, joinDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Tanggal Selesai <span className="font-normal text-slate-400">(Batas Login — opsional)</span>
              </label>
              <div className="flex gap-1.5">
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                {form.endDate && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, endDate: '' })}
                    className="rounded-xl border border-slate-200 px-2.5 text-xs text-slate-500 hover:bg-slate-50"
                    title="Kosongkan agar tanpa batas login"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                Jika diisi, login karyawan dibatasi s/d tanggal ini. Kosongkan untuk tanpa batas login.
              </p>
            </div>

            {/* Pengaturan Akun Login Sistem */}
            <div className="sm:col-span-2 rounded-xl border border-orange-200 bg-orange-50/50 p-3.5 space-y-3 mt-1">
              <div>
                <div className="text-xs font-semibold text-orange-950">
                  Akun Login Sistem ({editing?.user ? `Terhubung: @${editing.user.username}` : 'Opsional — Buat Akun Login'})
                </div>
                <p className="text-[11px] text-orange-800/80">
                  {editing?.user
                    ? 'Ubah username atau isi Password Baru untuk mereset password login karyawan ini. Kosongkan password jika tidak diubah.'
                    : 'Isi Username dan Password (min. 6 karakter) jika karyawan ini akan diberikan akses login ke sistem.'}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Username Login</label>
                  <input
                    value={form.loginUsername}
                    onChange={(e) => setForm({ ...form, loginUsername: e.target.value })}
                    placeholder="misal: ahmad.fauzi"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {editing?.user ? 'Password Baru (opsional)' : 'Password Login (min. 6 karakter)'}
                  </label>
                  <input
                    type="password"
                    minLength={form.loginPassword ? 6 : undefined}
                    value={form.loginPassword}
                    onChange={(e) => setForm({ ...form, loginPassword: e.target.value })}
                    placeholder={editing?.user ? 'Kosongkan jika tidak ganti password' : 'Minimal 6 karakter'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                {roles.length > 0 && (
                  <div className="sm:col-span-2">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <ShieldCheck className="h-3.5 w-3.5 text-orange-600" />
                        Role Akses Karyawan (bisa pilih lebih dari 1)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Dipilih: <b>{form.loginRoleIds.length}</b> role
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 max-h-48 overflow-y-auto rounded-xl border border-orange-200/80 bg-white p-2.5">
                      {roles.map((r) => {
                        const checked = form.loginRoleIds.includes(Number(r.id));
                        const isEmpSelf = r.code === 'EMPLOYEE';
                        const isExport = r.code === 'EXPORT_DATA';
                        return (
                          <label
                            key={r.id}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition ${
                              checked
                                ? isEmpSelf
                                  ? 'border-sky-300 bg-sky-50 text-sky-900'
                                  : isExport
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                  : 'border-orange-300 bg-orange-50 text-orange-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleLoginRole(Number(r.id))}
                              className="mt-0.5 h-3.5 w-3.5 accent-orange-600"
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="font-semibold flex flex-wrap items-center gap-1">
                                <span>{r.name}</span>
                                <span className="rounded bg-slate-100 px-1 py-0.2 font-mono text-[9px] font-normal text-slate-500">
                                  {r.scopeLevel}
                                </span>
                              </div>
                              {r.description && (
                                <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-2">
                                  {r.description}
                                </div>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-[10px] text-orange-900/75">
                      Tips: Pilih <b>Karyawan (Self-Service)</b> untuk karyawan biasa agar hanya mengakses <b>My Profile</b> (dan Absensi HR Fase 2) tanpa akses data donasi/keuangan.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      {/* Modal Foto Wajah Karyawan (Kamera & Upload — Face Recognition Absensi) */}
      <Modal
        open={Boolean(photoTarget)}
        title={photoTarget ? `Foto Wajah (Face Recognition) — ${photoTarget.fullName}` : ''}
        onClose={() => setPhotoTarget(null)}
      >
        {photoTarget && (
          <div className="space-y-3">
            {photoError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {photoError}
              </div>
            )}
            <CameraPhotoCapture
              currentPhotoUrl={photoTarget.photoUrl}
              onSaveFile={handleSaveEmployeePhoto}
              onDeletePhoto={photoTarget.photoUrl ? handleDeleteEmployeePhoto : undefined}
              saving={photoSaving}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
