import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  HeartHandshake,
  Landmark,
  Wallet,
  Briefcase,
  Building2,
  Landmark as DirIcon,
  Network,
  Award,
  Layers,
  Store,
  UserCog,
  ShieldCheck,
  Settings,
  BookOpen,
  Megaphone,
  CreditCard,
  Banknote,
  History,
  LogOut,
  Menu,
  X,
  MapPin,
  Tag,
  Mail,
  Send,
  UserCircle2,
  UsersRound,
  Smartphone,
  Monitor,
  MonitorSmartphone,
  Wifi,
  SignalHigh,
  BatteryFull,
  Sparkles,
  Clock,
  ClipboardList,
  ClipboardCheck,
  CalendarDays,
  BarChart3,
  ChevronDown,
  Calculator,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { api } from '../api/client';
import { Modal } from './Modal';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  perm?: string;
  end?: boolean;
}

export const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Utama',
    items: [
      { to: '/welcome', label: 'Selamat Datang', icon: Sparkles },
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
      { to: '/my-profile', label: 'My Profile', icon: UserCircle2 },
      { to: '/family', label: 'Keluarga Karyawan', icon: UsersRound },
    ],
  },
  {
    title: 'Data Prospek',
    items: [
      { to: '/prospects', label: 'Prospek & Follow-up', icon: UserPlus, perm: 'prospects.view' },
    ],
  },
  {
    title: 'Penghimpunan & CRM',
    items: [
      { to: '/donors', label: 'Data Donatur', icon: Users, perm: 'donors.view' },
      { to: '/donations', label: 'Transaksi Donasi', icon: HeartHandshake, perm: 'donations.view' },
      { to: '/donation-confirmations', label: 'Konfirmasi Donasi', icon: ClipboardCheck, perm: 'donations.view' },
      { to: '/rfm', label: 'Analisis Donatur RFM', icon: BarChart3, perm: 'rfm.view' },
      { to: '/email-reports', label: 'Email Laporan Donasi dan Campaign', icon: Send, perm: 'email_reports.view' },
    ],
  },
  {
    title: 'SOSMED',
    items: [
      { to: '/social-media-terms', label: 'Syarat & Ketentuan', icon: BookOpen, perm: undefined },
      { to: '/social-media-accounts', label: 'Setting Akun SosMed', icon: Smartphone, perm: 'masters.view' },
      { to: '/social-media-messages', label: 'Pesan Dari Sosmed', icon: Mail, perm: 'masters.view' },
    ],
  },
  {
    title: 'Keuangan & Bank',
    items: [
      { to: '/mutations', label: 'Mutasi Bank & Rekonsiliasi', icon: Landmark, perm: 'mutations.view' },
      { to: '/deposits', label: 'Setoran Tunai Kasir', icon: Wallet, perm: 'deposits.view' },
    ],
  },
  {
    title: 'FINANCE',
    items: [
      { to: '/finance/coa', label: 'Setting COA', icon: BookOpen, perm: 'finance.view' },
      { to: '/finance/journals', label: 'Daftar Jurnal', icon: ClipboardList, perm: 'finance.view' },
      { to: '/finance/ledger', label: 'Buku Besar', icon: Calculator, perm: 'finance.view' },
      { to: '/finance/opening-balances', label: 'Setting Saldo Awal', icon: Wallet, perm: 'finance.view' },
      { to: '/finance/reports', label: 'Laporan LAZ', icon: BarChart3, perm: 'finance.view', end: true },
      { to: '/finance/reports/balance-sheet', label: 'Neraca', icon: BarChart3, perm: 'finance.view' },
      { to: '/finance/reports/income', label: 'Penghasilan Komprehensif', icon: BarChart3, perm: 'finance.view' },
      { to: '/finance/reports/cash-flow', label: 'Arus Kas', icon: BarChart3, perm: 'finance.view' },
      { to: '/finance/reports/receipts', label: 'Rincian Penerimaan', icon: BarChart3, perm: 'finance.view' },
      { to: '/finance/reclassify-requests', label: 'Approval Reklasifikasi', icon: ClipboardList, perm: 'journal.post' },
    ],
  },
  {
    title: 'SDM',
    items: [
      { to: '/attendance', label: 'Absensi Karyawan', icon: Clock, perm: 'attendance.self' },
      { to: '/attendance/records', label: 'Daftar Kehadiran', icon: ClipboardList, perm: 'attendance.view' },
      { to: '/attendance/approvals', label: 'Approval Kehadiran', icon: ClipboardCheck, perm: 'attendance.approve' },
      { to: '/attendance/recap', label: 'Rekap Kehadiran Karyawan', icon: BarChart3, perm: 'attendance.report' },
      { to: '/leave', label: 'Cuti & Ijin', icon: CalendarDays, perm: 'attendance.self' },
      { to: '/leave/approvals', label: 'Approval Cuti & Ijin', icon: ClipboardCheck, perm: 'attendance.approve' },
      { to: '/employees', label: 'Data Karyawan', icon: Briefcase, perm: 'employees.view' },
      { to: '/sdm/branches', label: 'Cabang', icon: Building2, perm: 'organization.view' },
      { to: '/sdm/directorates', label: 'Direktorat', icon: DirIcon, perm: 'organization.view' },
      { to: '/sdm/departments', label: 'Divisi', icon: Network, perm: 'organization.view' },
      { to: '/sdm/positions', label: 'Jabatan', icon: Award, perm: 'organization.view' },
      { to: '/sdm/levels', label: 'Level', icon: Layers, perm: 'organization.view' },
    ],
  },
  {
    title: 'User',
    items: [
      { to: '/users', label: 'User & Mutasi Counter', icon: UserCog, perm: 'users.view' },
    ],
  },
  {
    title: 'Master Data',
    items: [
      { to: '/masters/fund-types', label: 'Akad PSAK 109', icon: BookOpen, perm: 'masters.view' },
      { to: '/masters/campaigns', label: 'Campaign / Program', icon: Megaphone, perm: 'masters.view' },
      { to: '/masters/bank-accounts', label: 'Rekening Bank', icon: Banknote, perm: 'masters.view' },
      { to: '/masters/payment-channels', label: 'Metode Pembayaran', icon: CreditCard, perm: 'masters.view' },
      { to: '/masters/counters', label: 'Counter / Lokasi Kerja', icon: Store, perm: 'organization.view' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { to: '/settings/organization', label: 'Profil & Logo Organisasi', icon: Settings, perm: 'system.settings' },
      { to: '/settings/email', label: 'Pengaturan Email (SMTP)', icon: Mail, perm: 'system.settings' },
      { to: '/roles', label: 'Pengaturan Role', icon: ShieldCheck, perm: 'users.manage' },
      { to: '/audit-logs', label: 'Audit Log', icon: History, perm: 'audit.view' },
    ],
  },
];

type ViewMode = 'auto' | 'mobile' | 'desktop';

const VIEW_MODE_KEY = 'lazismu.viewmode';

const VIEW_MODES: Array<{ value: ViewMode; label: string; title: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'auto', label: 'Otomatis', title: 'Mode Otomatis (ikuti ukuran layar)', icon: MonitorSmartphone },
  { value: 'mobile', label: 'HP', title: 'Mode HP (tampilan mobile)', icon: Smartphone },
  { value: 'desktop', label: 'Desktop', title: 'Mode Desktop', icon: Monitor },
];

const ICON_TONES = [
  'bg-orange-100 text-orange-700',
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-700',
  'bg-teal-100 text-teal-700',
  'bg-indigo-100 text-indigo-700',
];

const MOBILE_NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
  { to: '/prospects', label: 'Prospek', icon: UserPlus, perm: 'prospects.view' },
  { to: '/donors', label: 'Donatur', icon: Users, perm: 'donors.view' },
  { to: '/donations', label: 'Donasi', icon: HeartHandshake, perm: 'donations.view' },
  { to: '/attendance', label: 'Absensi', icon: Clock, perm: 'attendance.self' },
  { to: '/my-profile', label: 'Profil', icon: UserCircle2 },
];

export function Layout() {
  const { user, logout, hasPermission } = useAuth();
  const { branding } = useBranding();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [versionInfo, setVersionInfo] = useState<any>(null);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(VIEW_MODE_KEY) : null;
    return saved === 'mobile' || saved === 'desktop' ? saved : 'auto';
  });
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );
  const [isSmallViewport, setIsSmallViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('menu.collapsedGroups') || '{}');
    } catch {
      return {};
    }
  });
  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem('menu.collapsedGroups', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    api.get('/version').then((res) => setVersionInfo(res.data)).catch(() => {});
  }, []);

  // Ikuti perubahan ukuran layar untuk mode Otomatis
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Layar sempit (HP asli): bingkai Android tidak ditampilkan
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsSmallViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Jam di status bar bingkai Android
  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
    }, 30000);
    return () => clearInterval(id);
  }, []);

  // Terapkan mode tampilan ke halaman & simpan pilihan
  useEffect(() => {
    if (viewMode === 'auto') {
      document.documentElement.removeAttribute('data-viewmode');
    } else {
      document.documentElement.setAttribute('data-viewmode', viewMode);
    }
    localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  const isMobile = viewMode === 'mobile' || (viewMode === 'auto' && isNarrow);
  // Mode HP di layar lebar: tampilkan bingkai HP bergaya Android
  const isPhoneFrame = viewMode === 'mobile' && !isSmallViewport;

  // Tutup drawer HP saat beralih ke tampilan desktop
  useEffect(() => {
    if (!isMobile) setSidebarOpen(false);
  }, [isMobile]);

  // Kunci gulir halaman saat drawer menu HP terbuka
  useEffect(() => {
    document.body.style.overflow = sidebarOpen && isMobile ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [sidebarOpen, isMobile]);

  const mobileNav = MOBILE_NAV.filter((it) => !it.perm || hasPermission(it.perm));

  const appContent = (
    <>
      {/* Sidebar (khusus tampilan desktop) */}
      {!isMobile && (
      <aside className="app-sidebar static flex w-68 shrink-0 flex-col border-r border-orange-100 bg-orange-50/40">
        <div className="flex items-center justify-between border-b border-orange-100 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.organizationName}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-100 bg-white object-contain p-0.5"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-600 font-bold text-white shadow-sm">
                {(branding.shortName || 'LZ').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-slate-900 truncate">
                  {branding.shortName || branding.organizationName}
                </span>
                {versionInfo?.version && (
                  <button
                    onClick={() => setChangelogOpen(true)}
                    title="Lihat catatan versi & pembaruan"
                    className="shrink-0 rounded-md bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-orange-700 hover:bg-orange-200"
                  >
                    v{versionInfo.version}
                  </button>
                )}
              </div>
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {branding.tagline || 'Fase 1 • Donasi & HR-Ready'}
              </div>
            </div>
          </div>
          {isMobile && (
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => {
            const visible = group.items.filter((it) => !it.perm || hasPermission(it.perm));
            if (visible.length === 0) return null;
            const collapsed = !!collapsedGroups[group.title];
            return (
              <div key={group.title}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  className="mb-1.5 flex w-full items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wider text-orange-900/45 hover:text-orange-900"
                  aria-expanded={!collapsed}
                >
                  <span>{group.title}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${collapsed ? '-rotate-90' : ''}`}
                  />
                </button>
                {!collapsed && (
                <div className="space-y-0.5">
                  {visible.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end || item.to === '/' || item.to === '/attendance' || item.to === '/leave'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-orange-600 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-orange-100/70 hover:text-orange-900'
                        }`
                      }
                    >
                      <item.icon className="h-4.5 w-4.5 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-orange-100 p-4">
          <NavLink
            to="/my-profile"
            onClick={() => setSidebarOpen(false)}
            className="mb-3 flex items-center gap-2.5 rounded-xl border border-orange-100 bg-white/80 p-3 text-xs hover:bg-orange-100/60 transition-colors"
            title="Buka My Profile & Foto Wajah"
          >
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white">
              {user?.photoUrl || user?.employee?.photoUrl ? (
                <img
                  src={user.photoUrl || user.employee?.photoUrl || ''}
                  alt={user.fullName || user.username}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserCircle2 className="h-full w-full p-1 text-slate-300" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-slate-900 truncate">
                {user?.fullName || user?.employee?.fullName || user?.username}
              </div>
              <div className="text-slate-500 truncate">
                {user?.roles.map((r) => r.name).join(', ')}
              </div>
              {(user?.currentCounter || user?.currentBranch || user?.employee?.currentBranch) && (
                <div className="mt-1 flex items-center gap-1 text-[11px] text-orange-700">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {user.currentCounter?.name || user.currentBranch?.name || user.employee?.currentBranch?.name}
                  </span>
                </div>
              )}
              {user?.activeUntil && (
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Aktif s/d: <b>{new Date(user.activeUntil).toLocaleDateString('id-ID')}</b>
                </div>
              )}
            </div>
          </NavLink>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
          <button
            onClick={() => setChangelogOpen(true)}
            className="mt-2 flex w-full items-center justify-center gap-1.5 text-[11px] text-slate-400 hover:text-orange-600"
          >
            <Tag className="h-3 w-3" />
            <span>Versi {versionInfo?.version || '1.1.0'} • Catatan Rilis</span>
          </button>
        </div>
      </aside>
      )}

      {/* Menu HP: ikon-ikon aplikasi seperti app drawer Android */}
      {isMobile && sidebarOpen && (
        <div className="fixed inset-0 z-40 flex flex-col bg-slate-100">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-2.5">
              {branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt={branding.organizationName}
                  className="h-8 w-8 shrink-0 rounded-xl border border-slate-100 bg-white object-contain p-0.5"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-xs font-bold text-white">
                  {(branding.shortName || 'LZ').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">
                  {branding.shortName || branding.organizationName}
                </div>
                <div className="truncate text-[11px] text-slate-500">Menu Aplikasi</div>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">
            {NAV_GROUPS.map((group, gi) => {
              const visible = group.items.filter((it) => !it.perm || hasPermission(it.perm));
              if (visible.length === 0) return null;
              const collapsed = !!collapsedGroups[group.title];
              return (
                <div key={group.title} className="mb-5">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    className="mb-2.5 flex w-full items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                    aria-expanded={!collapsed}
                  >
                    <span>{group.title}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${collapsed ? '-rotate-90' : ''}`}
                    />
                  </button>
                  {!collapsed && (
                  <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                    {visible.map((item, idx) => {
                      const tone = ICON_TONES[(gi + idx) % ICON_TONES.length];
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end || item.to === '/' || item.to === '/attendance' || item.to === '/leave'}
                          onClick={() => setSidebarOpen(false)}
                          className="flex flex-col items-center gap-1.5"
                        >
                          {({ isActive }) => (
                            <>
                              <span
                                className={`flex h-14 w-14 items-center justify-center rounded-[1.15rem] shadow-sm ring-1 ring-black/5 transition-transform active:scale-95 ${tone} ${
                                  isActive ? 'ring-2 ring-orange-500' : ''
                                }`}
                              >
                                <item.icon className="h-6 w-6" />
                              </span>
                              <span className="line-clamp-2 w-full text-center text-[11px] font-medium leading-tight text-slate-700">
                                {item.label}
                              </span>
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 bg-white px-4 py-3">
            <div className="flex items-center gap-3">
              <NavLink
                to="/my-profile"
                onClick={() => setSidebarOpen(false)}
                className="flex min-w-0 flex-1 items-center gap-2.5"
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white">
                  {user?.photoUrl || user?.employee?.photoUrl ? (
                    <img
                      src={user.photoUrl || user.employee?.photoUrl || ''}
                      alt={user.fullName || user.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserCircle2 className="h-full w-full p-1 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    {user?.fullName || user?.employee?.fullName || user?.username}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {user?.roles.map((r) => r.name).join(', ')}
                  </div>
                </div>
              </NavLink>
              <button
                onClick={logout}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main area */}
      <div className={`flex flex-1 flex-col min-w-0 ${isPhoneFrame ? 'h-full overflow-y-auto' : ''}`}>
        <header className="app-header sticky top-0 z-20 border-b border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              {isMobile && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-full p-2.5 text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                  aria-label="Buka menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={branding.organizationName}
                  className="h-7 w-7 shrink-0 object-contain"
                />
              )}
              <span className="truncate text-[15px] font-semibold text-slate-900">
                {branding.shortName || branding.organizationName}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div
                role="group"
                aria-label="Mode tampilan"
                className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-0.5"
              >
                {VIEW_MODES.map((m) => {
                  const active = viewMode === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setViewMode(m.value)}
                      title={m.title}
                      aria-pressed={active}
                      className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium transition-colors sm:px-2 ${
                        active
                          ? 'bg-orange-600 text-white shadow-sm'
                          : 'text-slate-500 hover:bg-white hover:text-slate-800'
                      }`}
                    >
                      <m.icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <NavLink
                to="/my-profile"
                className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white"
                aria-label="Buka profil"
              >
                {user?.photoUrl || user?.employee?.photoUrl ? (
                  <img
                    src={user.photoUrl || user.employee?.photoUrl || ''}
                    alt={user.fullName || user.username}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserCircle2 className="h-full w-full p-1 text-slate-300" />
                )}
              </NavLink>
            </div>
          </div>
        </header>

        <main
          className={`app-main w-full max-w-[1600px] mx-auto flex-1 ${
            isMobile ? 'p-4 pb-24' : 'p-6 lg:p-8'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* Navigasi bawah khusus HP (gaya Android / Material) */}
      {isMobile && (
        <nav className="app-bottomnav fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-[0_-1px_4px_rgba(15,23,42,0.06)]">
          <div className="flex items-stretch px-1 pt-1">
            {mobileNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/' || item.to === '/attendance'}
                className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                        isActive ? 'bg-orange-100 text-orange-700' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <item.icon className="h-5 w-5 shrink-0" />
                    </span>
                    <span
                      className={`w-full truncate text-center ${
                        isActive ? 'font-semibold text-orange-700' : 'text-slate-500'
                      }`}
                    >
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
          {isPhoneFrame ? (
            <div className="mx-auto my-1.5 h-1 w-28 rounded-full bg-slate-300" />
          ) : (
            <div className="pb-safe" />
          )}
        </nav>
      )}

      {/* Modal Catatan Versi / Changelog */}
      <Modal
        open={changelogOpen}
        title={`Catatan Versi — ${versionInfo?.name || 'LAZISMU SAD'} (v${versionInfo?.version || '1.1.0'})`}
        onClose={() => setChangelogOpen(false)}
      >
        <div className="space-y-5">
          {(versionInfo?.releases || []).map((rel: any) => (
            <div key={rel.version} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-orange-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    v{rel.version}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{rel.title}</span>
                </div>
                <span className="text-xs text-slate-400">{rel.date}</span>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                {(rel.changes || []).map((ch: any, idx: number) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        ch.type === 'added'
                          ? 'bg-emerald-100 text-emerald-700'
                          : ch.type === 'fixed'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {ch.type === 'added' ? 'Baru' : ch.type === 'fixed' ? 'Perbaikan' : 'Ubah'}
                    </span>
                    <span>{ch.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );

  if (isPhoneFrame) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 sm:p-6">
        <div className="flex h-[860px] max-h-[calc(100vh-2rem)] w-[412px] max-w-full flex-col overflow-hidden rounded-[2.5rem] border-[10px] border-slate-950 bg-slate-50 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)]">
          {/* Status bar Android */}
          <div className="flex h-8 shrink-0 items-center justify-between bg-white px-6 text-[12px] font-semibold text-slate-900">
            <span>{clock}</span>
            <div className="flex items-center gap-1.5">
              <SignalHigh className="h-3.5 w-3.5" />
              <Wifi className="h-3.5 w-3.5" />
              <BatteryFull className="h-4 w-4" />
            </div>
          </div>
          {/* Area layar aplikasi (berlaku sebagai viewport HP) */}
          <div className="relative flex min-h-0 flex-1" style={{ transform: 'translateZ(0)' }}>
            {appContent}
          </div>
        </div>
      </div>
    );
  }

  return <div className="flex min-h-screen bg-slate-50">{appContent}</div>;
}
