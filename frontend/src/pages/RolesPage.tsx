import React, { useEffect, useState } from 'react';
import { Plus, Shield, Users, Copy, Eye } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { NAV_GROUPS } from '../components/Layout';

const ROLE_TEMPLATES: Record<string, { name: string; codes: string[] }> = {
  KASIR_COUNTER: {
    name: 'Kasir Counter',
    codes: ['dashboard.view', 'donors.view', 'donations.view', 'donations.create', 'donations.request_void', 'deposits.view', 'deposits.create', 'profile.self', 'attendance.self'],
  },
  FRONTLINER_COUNTER: {
    name: 'Frontliner Counter',
    codes: ['dashboard.view', 'prospects.view', 'donors.view', 'donors.manage', 'donations.view', 'donations.create', 'donations.request_void', 'deposits.view', 'deposits.create', 'profile.self', 'attendance.self'],
  },
  CRM_FUNDRAISER: {
    name: 'CRM / Fundraiser',
    codes: ['dashboard.view', 'prospects.view', 'prospects.manage', 'donors.view', 'donors.manage', 'donations.view', 'donations.create', 'rfm.view', 'email_reports.view', 'profile.self', 'attendance.self'],
  },
  TIM_APPROVAL: {
    name: 'Tim Approval',
    codes: ['dashboard.view', 'donations.view', 'donations.approve_void', 'donations.settle', 'journal.post', 'deposits.view', 'deposits.verify', 'attendance.approve', 'profile.self'],
  },
  KEUANGAN: {
    name: 'Keuangan',
    codes: ['dashboard.view', 'finance.view', 'coa.view', 'coa.manage', 'journal.view', 'journal.post', 'mutations.view', 'mutations.import', 'mutations.reconcile', 'deposits.view', 'deposits.verify', 'reports.export', 'profile.self'],
  },
  EXECUTIVE: {
    name: 'Eksekutif / Pimpinan',
    codes: ['dashboard.view', 'donors.view', 'donations.view', 'rfm.view', 'email_reports.view', 'finance.view', 'journal.view', 'reports.export', 'audit.view', 'organization.view', 'employees.view', 'profile.self'],
  },
  HR_ADMIN: {
    name: 'SDM / HR Admin',
    codes: ['dashboard.view', 'employees.view', 'employees.manage', 'organization.view', 'organization.manage', 'attendance.view', 'attendance.update', 'attendance.approve', 'attendance.report', 'profile.self', 'attendance.self'],
  },
};

export function RolesPage() {
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editRole, setEditRole] = useState<any>(null);
  const [selectedPerms, setSelectedPerms] = useState<number[]>([]);
  const [editScope, setEditScope] = useState<string>('BRANCH');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [copyFromRoleId, setCopyFromRoleId] = useState('');
  const [showMenuPreview, setShowMenuPreview] = useState(false);
  const [roleInfoTarget, setRoleInfoTarget] = useState<any>(null);
  const [roleUsersTarget, setRoleUsersTarget] = useState<any>(null);
  const [roleInfoForm, setRoleInfoForm] = useState({ code: '', name: '', description: '', scopeLevel: 'BRANCH' });

  const [newRoleForm, setNewRoleForm] = useState({
    code: '',
    name: '',
    description: '',
    scopeLevel: 'BRANCH',
    permissionIds: [] as number[],
  });

  const load = async () => {
    const [r, p] = await Promise.all([api.get('/users/roles'), api.get('/users/permissions')]);
    setRoles(r.data);
    setPermissions(p.data);
  };

  useEffect(() => {
    load();
  }, []);

  const applyTemplate = (templateKey: string, target: 'edit' | 'create') => {
    const tpl = ROLE_TEMPLATES[templateKey];
    if (!tpl) return;
    const ids = permissions
      .filter((p) => tpl.codes.includes(p.code))
      .map((p) => p.id);
    if (target === 'edit') setSelectedPerms(ids);
    else setNewRoleForm((f) => ({ ...f, permissionIds: ids }));
  };

  const copyPermissionsFromRole = (roleId: string, target: 'edit' | 'create') => {
    const role = roles.find((r) => String(r.id) === roleId);
    if (!role) return;
    const ids = (role.rolePermissions || []).map((rp: any) => rp.permissionId);
    if (target === 'edit') setSelectedPerms(ids);
    else setNewRoleForm((f) => ({ ...f, permissionIds: ids }));
  };

  const openDuplicateRole = (role: any) => {
    setSelectedTemplate('');
    setCopyFromRoleId('');
    setNewRoleForm({
      code: `${role.code}_COPY`,
      name: `${role.name} (Salinan)`,
      description: role.description || '',
      scopeLevel: role.scopeLevel || 'BRANCH',
      permissionIds: (role.rolePermissions || []).map((rp: any) => rp.permissionId),
    });
    setCreateOpen(true);
  };

  const openEditRoleInfo = (role: any) => {
    setRoleInfoTarget(role);
    setRoleInfoForm({
      code: role.code,
      name: role.name,
      description: role.description || '',
      scopeLevel: role.scopeLevel || 'BRANCH',
    });
  };

  const handleSaveRoleInfo = async () => {
    if (!roleInfoTarget) return;
    try {
      await api.put(`/users/roles/${roleInfoTarget.id}`, roleInfoForm);
      setRoleInfoTarget(null);
      load();
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Gagal menyimpan role');
    }
  };

  const openEditPerms = (role: any) => {
    setEditRole(role);
    setEditScope(role.scopeLevel || 'BRANCH');
    setSelectedPerms(role.rolePermissions.map((rp: any) => rp.permissionId));
    setSelectedTemplate('');
    setCopyFromRoleId('');
    setShowMenuPreview(false);
  };

  const handleSavePerms = async () => {
    if (!editRole) return;
    await api.put(`/users/roles/${editRole.id}/permissions`, {
      permissionIds: selectedPerms,
      scopeLevel: editScope,
    });
    setEditRole(null);
    load();
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/users/roles', newRoleForm);
    setCreateOpen(false);
    setNewRoleForm({ code: '', name: '', description: '', scopeLevel: 'BRANCH', permissionIds: [] });
    load();
  };

  // Group permissions by module for neat display
  const permsByModule = permissions.reduce<Record<string, any[]>>((acc, p) => {
    const mod = p.module || 'other';
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(p);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pengaturan Role & Hak Akses (RBAC)</h1>
          <p className="text-sm text-slate-500">
            Atur role pengguna, cakupan wilayah (Nasional / Cabang / Counter), serta izin granular per modul
          </p>
        </div>
        <button
          onClick={() => { setSelectedTemplate(''); setCopyFromRoleId(''); setNewRoleForm({ code: '', name: '', description: '', scopeLevel: 'BRANCH', permissionIds: [] }); setCreateOpen(true); }}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Tambah Role Baru
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {roles.map((r) => (
          <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Shield className="h-4.5 w-4.5 text-orange-600" />
                    <h3 className="font-bold text-slate-900">{r.name}</h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                      {r.scopeLevel}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{r.code}</div>
                  <p className="mt-1.5 text-xs text-slate-500">{r.description || '-'}</p>
                </div>
                <button
                  onClick={() => openEditPerms(r)}
                  className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700"
                >
                  Atur Izin ({r.rolePermissions.length})
                </button>
                <button
                  onClick={() => openEditRoleInfo(r)}
                  className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700"
                >
                  Edit Role
                </button>
                <button
                  onClick={() => openDuplicateRole(r)}
                  className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700"
                  title="Duplikat role ini lalu sesuaikan"
                >
                  <Copy className="inline h-3.5 w-3.5 mr-1" /> Duplikat
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                {r.rolePermissions.slice(0, 10).map((rp: any) => (
                  <span key={rp.permissionId} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                    {rp.permission.code}
                  </span>
                ))}
                {r.rolePermissions.length > 10 && (
                  <span className="text-[11px] text-slate-400">+{r.rolePermissions.length - 10} izin lainnya</span>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <Users className="h-3.5 w-3.5" />
              <button
                type="button"
                onClick={() => setRoleUsersTarget(r)}
                className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-left text-xs text-slate-500 hover:bg-orange-50 hover:text-orange-700"
                title="Klik untuk melihat user"
              >
                <span>Digunakan oleh <b>{r._count?.userRoles || 0}</b> akun user</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Tambah Role Baru */}
      <Modal open={createOpen} title="Tambah Role Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateRole} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Kode Role *</label>
              <input
                required
                value={newRoleForm.code}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })}
                placeholder="COUNTER_SUPERVISOR"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Role *</label>
              <input
                required
                value={newRoleForm.name}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, name: e.target.value })}
                placeholder="Supervisor Counter"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Cakupan Wilayah (Scope)</label>
              <select
                value={newRoleForm.scopeLevel}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, scopeLevel: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="NATIONAL">NATIONAL (Semua Cabang)</option>
                <option value="BRANCH">BRANCH (Khusus Cabangnya)</option>
                <option value="COUNTER">COUNTER (Khusus Counternya)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Deskripsi</label>
              <input
                value={newRoleForm.description}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Template Role (opsional)</label>
              <select
                value={selectedTemplate}
                onChange={(e) => { setSelectedTemplate(e.target.value); applyTemplate(e.target.value, 'create'); }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih template --</option>
                {Object.entries(ROLE_TEMPLATES).map(([key, tpl]) => (
                  <option key={key} value={key}>{tpl.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Salin dari Role (opsional)</label>
              <select
                value={copyFromRoleId}
                onChange={(e) => { setCopyFromRoleId(e.target.value); copyPermissionsFromRole(e.target.value, 'create'); }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih role --</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name} ({r.code})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">Pilih Hak Akses Awal:</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-60 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {permissions.map((p) => {
                const checked = newRoleForm.permissionIds.includes(p.id);
                return (
                  <label key={p.id} className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewRoleForm((f) => ({
                          ...f,
                          permissionIds: checked
                            ? f.permissionIds.filter((x) => x !== p.id)
                            : [...f.permissionIds, p.id],
                        }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-mono font-semibold text-slate-800">{p.code}</div>
                      <div className="text-slate-500">{p.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
            <button type="submit" className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan Role</button>
          </div>
        </form>
      </Modal>

      {/* Modal Atur Hak Akses Role */}
      <Modal
        open={Boolean(editRole)}
        title={editRole ? `Atur Hak Akses — ${editRole.name}` : ''}
        onClose={() => setEditRole(null)}
        maxWidth="max-w-3xl"
      >
        {editRole && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Cakupan Wilayah (Scope Level)</label>
              <select
                value={editScope}
                onChange={(e) => setEditScope(e.target.value)}
                className="w-full max-w-xs rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="NATIONAL">NATIONAL (Semua Cabang)</option>
                <option value="BRANCH">BRANCH (Khusus Cabangnya)</option>
                <option value="COUNTER">COUNTER (Khusus Counternya)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Template Role (opsional)</label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => { setSelectedTemplate(e.target.value); applyTemplate(e.target.value, 'edit'); }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih template --</option>
                  {Object.entries(ROLE_TEMPLATES).map(([key, tpl]) => (
                    <option key={key} value={key}>{tpl.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Salin dari Role (opsional)</label>
                <select
                  value={copyFromRoleId}
                  onChange={(e) => { setCopyFromRoleId(e.target.value); copyPermissionsFromRole(e.target.value, 'edit'); }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih role --</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.code})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700">Hak Akses</div>
              <button type="button" onClick={() => setShowMenuPreview((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:underline">
                <Eye className="h-3.5 w-3.5" /> {showMenuPreview ? 'Sembunyikan' : 'Preview'} Menu
              </button>
            </div>

            {showMenuPreview && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="mb-2 font-semibold text-slate-700">Menu yang akan muncul:</div>
                {NAV_GROUPS.map((group) => {
                  const visible = group.items.filter((it) => !it.perm || permissions.filter((p) => selectedPerms.includes(p.id)).map((p) => p.code).includes(it.perm));
                  if (visible.length === 0) return null;
                  return (
                    <div key={group.title} className="mb-2">
                      <div className="font-bold text-slate-600">{group.title}</div>
                      <div className="ml-3 text-slate-500">{visible.map((v) => v.label).join(', ')}</div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
              {Object.entries(permsByModule).map(([mod, list]) => (
                <div key={mod} className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{mod}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {list.map((p) => {
                      const checked = selectedPerms.includes(p.id);
                      return (
                        <label key={p.id} className="flex items-start gap-2 rounded-lg p-1.5 text-xs cursor-pointer hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedPerms((prev) => (checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                            }
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-mono font-semibold text-slate-800">{p.code}</div>
                            <div className="text-slate-500">{p.description}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setEditRole(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button onClick={handleSavePerms} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan Perubahan Izin</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(roleInfoTarget)} title={roleInfoTarget ? `Edit Role — ${roleInfoTarget.name}` : ''} onClose={() => setRoleInfoTarget(null)}>
        {roleInfoTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Kode Role *</label>
                <input
                  required
                  value={roleInfoForm.code}
                  onChange={(e) => setRoleInfoForm({ ...roleInfoForm, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Nama Role *</label>
                <input
                  required
                  value={roleInfoForm.name}
                  onChange={(e) => setRoleInfoForm({ ...roleInfoForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Cakupan Wilayah</label>
                <select
                  value={roleInfoForm.scopeLevel}
                  onChange={(e) => setRoleInfoForm({ ...roleInfoForm, scopeLevel: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="NATIONAL">NATIONAL</option>
                  <option value="BRANCH">BRANCH</option>
                  <option value="COUNTER">COUNTER</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Deskripsi</label>
                <input
                  value={roleInfoForm.description}
                  onChange={(e) => setRoleInfoForm({ ...roleInfoForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setRoleInfoTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Batal</button>
              <button onClick={handleSaveRoleInfo} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Simpan</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(roleUsersTarget)} title={roleUsersTarget ? `User dengan Role — ${roleUsersTarget.name}` : ''} onClose={() => setRoleUsersTarget(null)}>
        {roleUsersTarget && (
          <div className="space-y-3">
            {(roleUsersTarget.userRoles || []).length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada akun user dengan role ini.</p>
            ) : (
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {(roleUsersTarget.userRoles || []).map((ur: any) => {
                  const u = ur.user;
                  const name = u?.employee?.fullName || u?.fullName || u?.username || 'User';
                  return (
                    <div key={ur.userId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-800">{name}</div>
                        <div className="truncate text-xs text-slate-500">
                          @{u?.username}{u?.employee?.nip ? ` · NIP ${u.employee.nip}` : ''}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${u?.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                        {u?.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex justify-end">
              <button onClick={() => setRoleUsersTarget(null)} className="rounded-xl border px-4 py-2 text-sm">Tutup</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
