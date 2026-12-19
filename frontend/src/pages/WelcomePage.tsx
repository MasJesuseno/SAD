import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UserPlus,
  Users,
  HeartHandshake,
  Send,
  Landmark,
  Wallet,
  UserCircle2,
  MapPin,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';

interface Shortcut {
  to: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  perm?: string;
  tone: string;
}

const SHORTCUTS: Shortcut[] = [
  { to: '/', label: 'Dashboard', desc: 'Ringkasan data', icon: LayoutDashboard, perm: 'dashboard.view', tone: 'bg-orange-100 text-orange-700' },
  { to: '/prospects', label: 'Prospek', desc: 'Prospek & follow-up', icon: UserPlus, perm: 'prospects.view', tone: 'bg-sky-100 text-sky-700' },
  { to: '/donors', label: 'Data Donatur', desc: 'Cari & kelola donatur', icon: Users, perm: 'donors.view', tone: 'bg-emerald-100 text-emerald-700' },
  { to: '/donations', label: 'Transaksi Donasi', desc: 'Input & riwayat donasi', icon: HeartHandshake, perm: 'donations.view', tone: 'bg-rose-100 text-rose-700' },
  { to: '/email-reports', label: 'Email Laporan', desc: 'Kirim laporan donasi', icon: Send, perm: 'email_reports.view', tone: 'bg-violet-100 text-violet-700' },
  { to: '/mutations', label: 'Mutasi Bank', desc: 'Rekonsiliasi bank', icon: Landmark, perm: 'mutations.view', tone: 'bg-teal-100 text-teal-700' },
  { to: '/deposits', label: 'Setoran Tunai', desc: 'Setoran kasir', icon: Wallet, perm: 'deposits.view', tone: 'bg-amber-100 text-amber-700' },
  { to: '/my-profile', label: 'My Profile', desc: 'Data & foto wajah', icon: UserCircle2, tone: 'bg-indigo-100 text-indigo-700' },
];

function greeting(hour: number) {
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function formatToday(d: Date) {
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function WelcomePage() {
  const { user, hasPermission } = useAuth();
  const { branding } = useBranding();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const shortcuts = SHORTCUTS.filter((s) => !s.perm || hasPermission(s.perm));
  const displayName =
    user?.fullName || user?.employee?.fullName || user?.username || 'Pengguna';
  const counterName =
    user?.currentCounter?.name ||
    user?.currentBranch?.name ||
    user?.employee?.currentBranch?.name ||
    null;
  const canDashboard = hasPermission('dashboard.view');

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Kartu sambutan */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white shadow-lg">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wider text-orange-100">
              {branding.shortName || branding.organizationName}
            </div>
            <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">
              {greeting(now.getHours())}, {displayName}
            </h1>
            <p className="mt-1.5 text-sm text-orange-50">
              Senang melihat Anda kembali. Pilih menu di bawah untuk mulai bekerja.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-orange-50">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {formatToday(now)}
              </span>
              {counterName && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {counterName}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="h-16 w-16 overflow-hidden rounded-2xl border-2 border-white/40 bg-white/20">
              {user?.photoUrl || user?.employee?.photoUrl ? (
                <img
                  src={user.photoUrl || user.employee?.photoUrl || ''}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserCircle2 className="h-full w-full p-2 text-white/80" />
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-white/20 bg-black/10 px-6 py-3 text-xs sm:px-8">
          <span className="font-semibold">Role:</span>
          {(user?.roles || []).map((r) => (
            <span key={r.id} className="rounded-full bg-white/20 px-2.5 py-0.5 font-medium">
              {r.name}
            </span>
          ))}
          {user?.activeUntil && (
            <span className="ml-auto text-orange-50">
              Aktif s/d {new Date(user.activeUntil).toLocaleDateString('id-ID')}
            </span>
          )}
        </div>
      </div>

      {/* Pintasan menu */}
      <div>
        <h2 className="mb-3 px-1 text-sm font-semibold text-slate-700">Menu Cepat</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shortcuts.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              end={s.to === '/'}
              className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md active:scale-[0.98]"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${s.tone}`}>
                <s.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{s.label}</span>
                <span className="block truncate text-[11px] text-slate-500">{s.desc}</span>
              </span>
            </NavLink>
          ))}
        </div>
      </div>

      {canDashboard && (
        <div className="flex justify-end">
          <NavLink
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 transition-colors"
          >
            <span>Buka Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </NavLink>
        </div>
      )}
    </div>
  );
}
