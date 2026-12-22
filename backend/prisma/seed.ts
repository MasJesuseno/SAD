import { PrismaClient, ScopeLevel, CounterType, PaymentChannelGroup, EmploymentStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  // Dashboard & Reports
  { code: 'dashboard.view', module: 'dashboard', description: 'Melihat dashboard & ringkasan penghimpunan' },
  { code: 'reports.export', module: 'reports', description: 'Ekspor laporan keuangan & donasi' },
  { code: 'export.excel', module: 'export', description: 'Export data ke Excel (.xlsx) untuk Setoran Bank, Transaksi Donasi & Data Donatur' },
  { code: 'import.excel', module: 'import', description: 'Import data dari Excel/CSV untuk Mutasi Bank & Data Donatur' },
  // Organization & HR Foundation
  { code: 'organization.view', module: 'organization', description: 'Melihat data cabang, counter, divisi & jabatan' },
  { code: 'organization.manage', module: 'organization', description: 'Mengelola cabang, counter, divisi & jabatan' },
  { code: 'employees.view', module: 'employees', description: 'Melihat data karyawan & riwayat penempatan' },
  { code: 'employees.manage', module: 'employees', description: 'Mengelola karyawan & mutasi counter/cabang' },
  // Users & RBAC
  { code: 'users.view', module: 'users', description: 'Melihat daftar user & role' },
  { code: 'users.manage', module: 'users', description: 'Mengelola akun user, role & hak akses' },
  // Masters
  { code: 'masters.view', module: 'masters', description: 'Melihat master akad, campaign, kanal & rekening' },
  { code: 'masters.manage', module: 'masters', description: 'Mengelola master akad, campaign, kanal & rekening' },
  // Prospects & Donors (CRM)
  { code: 'prospects.view', module: 'prospects', description: 'Melihat data prospek & log interaksi' },
  { code: 'prospects.manage', module: 'prospects', description: 'Tambah/ubah prospek, catat follow-up & konversi ke donatur' },
  { code: 'donors.view', module: 'donors', description: 'Melihat data donatur & profil 360' },
  { code: 'donors.manage', module: 'donors', description: 'Tambah/ubah data donatur' },
  // Donations
  { code: 'donations.view', module: 'donations', description: 'Melihat daftar transaksi donasi & e-kwitansi' },
  { code: 'donations.create', module: 'donations', description: 'Menginput transaksi donasi baru (status NEW)' },
  { code: 'donations.manage', module: 'donations', description: 'Mengubah data transaksi donasi' },
  { code: 'donations.request_void', module: 'donations', description: 'Mengajukan pembatalan (Request Void) transaksi berstatus NEW' },
  { code: 'donations.approve_void', module: 'donations', description: 'Menyetujui atau menolak Request Void (Tim Approval)' },
  { code: 'donations.settle', module: 'donations', description: 'Menetapkan status SETTLE transaksi donasi (Tim Keuangan)' },
  { code: 'donations.claim_anonymous', module: 'donations', description: 'Mengklaim/memindahkan donasi Hamba Allah ke donatur' },
  // Email Laporan Donasi
  { code: 'email_reports.view', module: 'email_reports', description: 'Akses menu Email Laporan Donasi (cari donatur, preview & kirim laporan email massal)' },
  // Analisis Donatur RFM
  { code: 'rfm.view', module: 'rfm', description: 'Akses menu Analisis Donatur RFM (skor Recency, Frequency, Monetary & segmen donatur)' },
  // Bank Mutations & Reconciliation
  { code: 'mutations.view', module: 'mutations', description: 'Melihat buku mutasi bank & status rekonsiliasi' },
  { code: 'mutations.import', module: 'mutations', description: 'Input/impor mutasi bank (CSV/manual)' },
  { code: 'mutations.reconcile', module: 'mutations', description: 'Mencocokkan mutasi bank ke donasi & tetapkan Hamba Allah' },
  // Cash Deposits
  { code: 'deposits.view', module: 'deposits', description: 'Melihat batch setoran tunai kasir' },
  { code: 'deposits.create', module: 'deposits', description: 'Membuat batch setoran tunai dari counter/kasir' },
  { code: 'deposits.verify', module: 'deposits', description: 'Memverifikasi setoran tunai kasir dengan mutasi bank' },
  // Audit
  { code: 'audit.view', module: 'audit', description: 'Melihat log audit sistem' },
  // System Settings
  { code: 'system.settings', module: 'system', description: 'Mengelola Profil & Logo Organisasi serta Pengaturan Email (SMTP) & template email' },
  // Finance / Akuntansi (COA & Jurnal)
  { code: 'finance.view', module: 'finance', description: 'Akses grup menu FINANCE (COA & Jurnal)' },
  { code: 'coa.view', module: 'finance', description: 'Melihat Chart of Accounts (COA)' },
  { code: 'coa.manage', module: 'finance', description: 'Mengelola COA (tambah/ubah/nonaktifkan akun)' },
  { code: 'journal.view', module: 'finance', description: 'Melihat daftar jurnal akuntansi' },
  { code: 'journal.post', module: 'finance', description: 'Membuat, memposting, dan membatalkan jurnal akuntansi' },
  // HR Self-Service (Karyawan)
  { code: 'profile.self', module: 'hr_self_service', description: 'Akses My Profile & layanan mandiri karyawan (update data pribadi, foto wajah & absensi)' },
  // Absensi & Kehadiran
  { code: 'attendance.self', module: 'attendance', description: 'Absen masuk/pulang & mengajukan Permit Kehadiran' },
  { code: 'attendance.view', module: 'attendance', description: 'Melihat Daftar Kehadiran karyawan' },
  { code: 'attendance.update', module: 'attendance', description: 'Mengubah data kehadiran karyawan (jam masuk/pulang, status & permit)' },
  { code: 'attendance.delete', module: 'attendance', description: 'Menghapus data kehadiran karyawan' },
  { code: 'attendance.approve', module: 'attendance', description: 'Menyetujui atau menolak Permit Kehadiran karyawan (atasan)' },
  { code: 'attendance.report', module: 'attendance', description: 'Melihat Rekap Kehadiran Karyawan per bulan (jumlah hadir, rata-rata jam masuk & pulang)' },
];

const ROLES: Array<{
  code: string;
  name: string;
  description: string;
  scopeLevel: ScopeLevel;
  permissions: string[];
}> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Akses penuh seluruh cabang, pengaturan HR, RBAC, dan keuangan',
    scopeLevel: ScopeLevel.NATIONAL,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'BRANCH_ADMIN',
    name: 'Admin / Pimpinan Cabang',
    description: 'Mengelola operasional penghimpunan, karyawan & laporan di cabangnya',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: [
      'dashboard.view', 'reports.export',
      'organization.view', 'employees.view', 'employees.manage',
      'masters.view', 'prospects.view', 'prospects.manage',
      'donors.view', 'donors.manage',
      'email_reports.view', 'rfm.view',
      'donations.view', 'donations.create', 'donations.manage',
      'donations.request_void', 'donations.approve_void', 'donations.settle', 'donations.claim_anonymous',
      'mutations.view', 'mutations.import', 'mutations.reconcile',
      'deposits.view', 'deposits.create', 'deposits.verify',
      'audit.view',
      'attendance.self', 'attendance.view', 'attendance.approve',
    ],
  },
  {
    code: 'APPROVAL_TEAM',
    name: 'Tim Approval Void',
    description: 'Meninjau serta menyetujui atau menolak pengajuan pembatalan (Request Void) transaksi donasi',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: [
      'dashboard.view', 'organization.view', 'masters.view', 'donors.view',
      'email_reports.view', 'rfm.view',
      'donations.view', 'donations.approve_void', 'audit.view',
      'attendance.self',
    ],
  },
  {
    code: 'FINANCE_RECON',
    name: 'Keuangan & Rekonsiliasi',
    description: 'Mengelola mutasi bank, pencocokan donasi, verifikasi setoran kasir, settle & tutup buku',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: [
      'dashboard.view', 'reports.export',
      'organization.view', 'masters.view', 'donors.view',
      'email_reports.view', 'rfm.view',
      'donations.view', 'donations.create', 'donations.settle', 'donations.claim_anonymous',
      'mutations.view', 'mutations.import', 'mutations.reconcile',
      'deposits.view', 'deposits.verify',
      'audit.view',
      'attendance.self',
    ],
  },
  {
    code: 'FINANCE_ACCOUNTING',
    name: 'Staf Akuntansi & Jurnal',
    description: 'Mengelola COA, jurnal akuntansi, dan laporan keuangan (Grup FINANCE)',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: [
      'dashboard.view', 'reports.export',
      'organization.view', 'masters.view', 'donors.view',
      'donations.view', 'mutations.view', 'deposits.view',
      'finance.view', 'coa.view', 'coa.manage', 'journal.view', 'journal.post',
      'audit.view',
      'attendance.self',
    ],
  },
  {
    code: 'CASHIER_COUNTER',
    name: 'Kasir / Frontliner Counter',
    description: 'Input donasi donatur (NEW), ajukan Request Void, cetak e-kwitansi & buat batch setoran tunai',
    scopeLevel: ScopeLevel.COUNTER,
    permissions: [
      'dashboard.view', 'organization.view', 'masters.view',
      'donors.view', 'donors.manage',
      'donations.view', 'donations.create', 'donations.request_void',
      'deposits.view', 'deposits.create',
      'attendance.self',
    ],
  },
  {
    code: 'CRM_FUNDRAISER',
    name: 'Staf CRM & Fundraiser',
    description: 'Mengelola prospek, follow-up, konversi donatur, input donasi & ajukan Request Void',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: [
      'dashboard.view', 'organization.view', 'masters.view',
      'prospects.view', 'prospects.manage',
      'donors.view', 'donors.manage',
      'email_reports.view', 'rfm.view',
      'donations.view', 'donations.create', 'donations.request_void',
      'attendance.self',
    ],
  },
  {
    code: 'EXECUTIVE_VIEWER',
    name: 'Eksekutif / Viewer',
    description: 'Akses baca dashboard dan laporan penghimpunan lintas cabang',
    scopeLevel: ScopeLevel.NATIONAL,
    permissions: [
      'dashboard.view', 'reports.export',
      'organization.view', 'employees.view', 'masters.view',
      'donors.view', 'email_reports.view', 'rfm.view', 'donations.view', 'mutations.view', 'deposits.view', 'audit.view',
      'attendance.view',
    ],
  },
  {
    code: 'EXPORT_DATA',
    name: 'Role Export',
    description: 'Hak akses khusus untuk Export Excel (.xlsx) pada Data Setoran Bank (Mutasi Bank), Data Transaksi Donasi, dan Data Donatur',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: ['export.excel'],
  },
  {
    code: 'IMPORT_DATA',
    name: 'Role Import',
    description: 'Hak akses khusus untuk Import Excel/CSV pada Buku Mutasi Bank dan Data Donatur',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: ['import.excel'],
  },
  {
    code: 'ATTENDANCE_ADMIN',
    name: 'Admin Kelola Kehadiran',
    description: 'Mengelola Data Kehadiran karyawan: melihat, mengubah, dan menghapus data kehadiran',
    scopeLevel: ScopeLevel.BRANCH,
    permissions: ['attendance.view', 'attendance.update', 'attendance.delete'],
  },
  {
    code: 'ATTENDANCE_REPORT',
    name: 'Role Rekap Kehadiran',
    description: 'Melihat Rekap Kehadiran Karyawan semua karyawan pada periode bulan berjalan (jumlah hadir, rata-rata jam masuk & pulang)',
    scopeLevel: ScopeLevel.NATIONAL,
    permissions: ['attendance.report'],
  },
  {
    code: 'EMPLOYEE',
    name: 'Karyawan (Self-Service)',
    description: 'Akses khusus karyawan umum: My Profile (update data, foto wajah & ganti password) serta Absensi & Permit Kehadiran tanpa akses data donasi/keuangan',
    scopeLevel: ScopeLevel.COUNTER,
    permissions: ['profile.self', 'attendance.self'],
  },
];

const FUND_TYPES = [
  { code: 'ZKT-MAAL', name: 'Zakat Maal', category: 'ZAKAT', description: 'Zakat harta / penghasilan perorangan (PSAK 109)' },
  { code: 'ZKT-FITRAH', name: 'Zakat Fitrah', category: 'ZAKAT', description: 'Zakat fitrah Ramadhan' },
  { code: 'ZKT-CORP', name: 'Zakat Perusahaan', category: 'ZAKAT', description: 'Zakat badan usaha / korporasi' },
  { code: 'INF-UMUM', name: 'Infaq / Sedekah Tidak Terikat', category: 'INFAQ', description: 'Infaq dan sedekah umum' },
  { code: 'INF-TERIKAT', name: 'Infaq / Sedekah Terikat', category: 'INFAQ', description: 'Infaq terikat untuk program/peruntukan tertentu' },
  { code: 'WKF-UANG', name: 'Wakaf', category: 'WAKAF', description: 'Wakaf uang / wakaf melalui uang' },
  { code: 'FDY', name: 'Fidyah', category: 'INFAQ', description: 'Pembayaran fidyah puasa' },
  { code: 'QRB', name: 'Qurban', category: 'QURBAN', description: 'Program qurban & sedekah daging' },
  { code: 'KMN', name: 'Dana Kemanusiaan & Kebencanaan', category: 'KEMANUSIAAN', description: 'Tanggap darurat, bencana & kemanusiaan' },
  { code: 'CSR', name: 'Dana Sosial Keagamaan / CSR', category: 'CSR', description: 'Dana kemitraan & CSR perusahaan' },
  { code: 'NON-HALAL', name: 'Dana Non Halal', category: 'NON_HALAL', description: 'Penerimaan dana non-halal sesuai PSAK 109' },
];

const PAYMENT_CHANNELS: Array<{ code: string; name: string; group: PaymentChannelGroup }> = [
  { code: 'BANK_TRANSFER', name: 'Transfer Bank', group: PaymentChannelGroup.BANK },
  { code: 'CASH_COUNTER', name: 'Tunai Counter / Kantor', group: PaymentChannelGroup.CASH },
  { code: 'CASH_PICKUP', name: 'Jemput Donasi', group: PaymentChannelGroup.CASH },
  { code: 'QRIS', name: 'QRIS', group: PaymentChannelGroup.DIGITAL },
  { code: 'EWALLET', name: 'E-Wallet (GoPay / OVO / dll)', group: PaymentChannelGroup.DIGITAL },
  { code: 'VIRTUAL_ACCOUNT', name: 'Virtual Account', group: PaymentChannelGroup.BANK },
  { code: 'EDC', name: 'Mesin EDC', group: PaymentChannelGroup.BANK },
  { code: 'CROWDFUNDING', name: 'Crowdfunding / Marketplace (Kitabisa, Tokopedia)', group: PaymentChannelGroup.CROWDFUNDING },
  { code: 'PAYROLL', name: 'Potong Gaji / Payroll', group: PaymentChannelGroup.PAYROLL },
];

async function main() {
  console.log('Seeding permissions...');
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, description: p.description },
      create: p,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  console.log('Seeding roles...');
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description, scopeLevel: r.scopeLevel },
      create: { code: r.code, name: r.name, description: r.description, scopeLevel: r.scopeLevel },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const permIds = r.permissions.map((c) => permByCode.get(c)).filter((x): x is number => Boolean(x));
    if (permIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates: true,
      });
    }
  }

  console.log('Seeding directorates, departments & positions...');
  await prisma.directorate.upsert({
    where: { code: 'DIR-HIMPUN' },
    update: {},
    create: { code: 'DIR-HIMPUN', name: 'Direktorat Penghimpunan & Kerjasama' },
  });
  await prisma.directorate.upsert({
    where: { code: 'DIR-PRG' },
    update: {},
    create: { code: 'DIR-PRG', name: 'Direktorat Program & Pendayagunaan' },
  });
  await prisma.directorate.upsert({
    where: { code: 'DIR-KEU' },
    update: {},
    create: { code: 'DIR-KEU', name: 'Direktorat Keuangan & Akuntansi' },
  });
  await prisma.directorate.upsert({
    where: { code: 'DIR-OPS' },
    update: {},
    create: { code: 'DIR-OPS', name: 'Direktorat SDM & Operasional' },
  });

  const deptFund = await prisma.department.upsert({
    where: { code: 'DEPT-FUND' },
    update: {},
    create: { code: 'DEPT-FUND', name: 'Fundraising & Penghimpunan' },
  });
  await prisma.department.upsert({
    where: { code: 'DEPT-FIN' },
    update: {},
    create: { code: 'DEPT-FIN', name: 'Keuangan & Akuntansi' },
  });
  await prisma.department.upsert({
    where: { code: 'DEPT-CRM' },
    update: {},
    create: { code: 'DEPT-CRM', name: 'Layanan Donatur & CRM' },
  });
  await prisma.department.upsert({
    where: { code: 'DEPT-HR' },
    update: {},
    create: { code: 'DEPT-HR', name: 'SDM & Operasional' },
  });

  const posAdmin = await prisma.position.upsert({
    where: { code: 'POS-SYSADMIN' },
    update: {},
    create: { code: 'POS-SYSADMIN', name: 'Administrator Sistem' },
  });
  await prisma.position.upsert({
    where: { code: 'POS-FRONTLINER' },
    update: {},
    create: { code: 'POS-FRONTLINER', name: 'Frontliner / Petugas Counter' },
  });
  await prisma.position.upsert({
    where: { code: 'POS-FUNDRAISER' },
    update: {},
    create: { code: 'POS-FUNDRAISER', name: 'Fundraiser Lapangan' },
  });
  await prisma.position.upsert({
    where: { code: 'POS-FINANCE' },
    update: {},
    create: { code: 'POS-FINANCE', name: 'Staf Keuangan & Rekonsiliasi' },
  });
  await prisma.position.upsert({
    where: { code: 'POS-MANAGER' },
    update: {},
    create: { code: 'POS-MANAGER', name: 'Manajer Area / Cabang' },
  });

  const defaultLevels = [
    { code: 'LVL-STAFF', name: 'Staff' },
    { code: 'LVL-SPV', name: 'Supervisor' },
    { code: 'LVL-MGR', name: 'Manager' },
    { code: 'LVL-GM', name: 'GM' },
    { code: 'LVL-DIR', name: 'Direktur' },
    { code: 'LVL-PRESDIR', name: 'Presiden Direktur' },
  ];
  for (const lvl of defaultLevels) {
    await prisma.level.upsert({
      where: { code: lvl.code },
      update: {},
      create: lvl,
    });
  }

  console.log('Seeding default branch & counters...');
  const pusat = await prisma.branch.upsert({
    where: { code: 'CAB-01' },
    update: {},
    create: {
      code: 'CAB-01',
      name: 'LAZISMU - PUSAT',
      city: 'Jakarta Pusat',
      province: 'DKI Jakarta',
      areaCode: '3171405',
      legacyId: 1,
    },
  });

  const ctrPusat = await prisma.counter.upsert({
    where: { code: 'CTR-PUSAT-01' },
    update: {},
    create: {
      branchId: pusat.id,
      code: 'CTR-PUSAT-01',
      name: 'Layanan Kantor LAZISMU Pusat',
      counterType: CounterType.OFFICE,
      address: 'Kantor Pusat LAZISMU Jakarta',
      radiusMeters: 150,
    },
  });

  await prisma.counter.upsert({
    where: { code: 'CTR-MALL-KLB' },
    update: {},
    create: {
      branchId: pusat.id,
      code: 'CTR-MALL-KLB',
      name: 'Counter Mall Kalibata',
      counterType: CounterType.MALL_BOOTH,
      address: 'Mall Kalibata, Jakarta Selatan',
      radiusMeters: 100,
    },
  });

  await prisma.counter.upsert({
    where: { code: 'CTR-JEMPUT-01' },
    update: {},
    create: {
      branchId: pusat.id,
      code: 'CTR-JEMPUT-01',
      name: 'Tim Jemput Donasi & Wakaf',
      counterType: CounterType.MOBILE_PICKUP,
      address: 'Mobile / Lapangan Jabodetabek',
      radiusMeters: 500,
    },
  });

  console.log('Seeding fund types & payment channels...');
  for (const ft of FUND_TYPES) {
    await prisma.fundType.upsert({
      where: { code: ft.code },
      update: { name: ft.name, category: ft.category, description: ft.description },
      create: ft,
    });
  }

  for (const pc of PAYMENT_CHANNELS) {
    await prisma.paymentChannel.upsert({
      where: { code: pc.code },
      update: { name: pc.name, group: pc.group },
      create: pc,
    });
  }

  // Pemetaan default Metode Pembayaran -> akun COA aset (debit)
  const coaByCode2 = new Map((await prisma.coaAccount.findMany()).map((a) => [a.code, a.id]));
  const paymentChannels = await prisma.paymentChannel.findMany();
  for (const pc of paymentChannels) {
    const code = pc.group === 'CASH' ? '1101' : '1102';
    const coaId = coaByCode2.get(code);
    if (coaId) {
      await prisma.paymentChannel.update({ where: { id: pc.id }, data: { coaAccountId: coaId } });
    }
  }

  console.log('Seeding COA accounts...');
  const COA_ACCOUNTS = [
    { code: '1101', name: 'Kas', type: 'ASSET', normalBalance: 'DEBIT' },
    { code: '1102', name: 'Bank', type: 'ASSET', normalBalance: 'DEBIT' },
    { code: '1103', name: 'Piutang Donasi', type: 'ASSET', normalBalance: 'DEBIT' },
    { code: '2101', name: 'Hutang Program', type: 'LIABILITY', normalBalance: 'CREDIT' },
    { code: '3101', name: 'Dana Tidak Terikat', type: 'EQUITY', normalBalance: 'CREDIT' },
    { code: '3102', name: 'Dana Terikat', type: 'EQUITY', normalBalance: 'CREDIT' },
    { code: '4100', name: 'Pendapatan Donasi', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4101', name: 'Pendapatan Zakat', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4102', name: 'Pendapatan Infaq/Sedekah', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4103', name: 'Pendapatan Wakaf', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4104', name: 'Pendapatan Kemanusiaan', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4105', name: 'Pendapatan Qurban', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '4106', name: 'Pendapatan Lain-Lain', type: 'REVENUE', normalBalance: 'CREDIT' },
    { code: '5101', name: 'Beban Program', type: 'EXPENSE', normalBalance: 'DEBIT' },
    { code: '5102', name: 'Beban Operasional', type: 'EXPENSE', normalBalance: 'DEBIT' },
  ];
  for (const a of COA_ACCOUNTS) {
    await prisma.coaAccount.upsert({
      where: { code: a.code },
      update: { name: a.name, type: a.type as any, normalBalance: a.normalBalance },
      create: { code: a.code, name: a.name, type: a.type as any, normalBalance: a.normalBalance },
    });
  }

  // Pemetaan default Akad PSAK 109 -> akun COA pendapatan
  const coaByCode = new Map((await prisma.coaAccount.findMany()).map((a) => [a.code, a.id]));
  const fundTypeCoaMap: Record<string, string> = {
    ZAKAT: '4101',
    INFAQ: '4102',
    WAKAF: '4103',
    KEMANUSIAAN: '4104',
    QURBAN: '4105',
    CSR: '4106',
    NON_HALAL: '4106',
  };
  const fundTypes = await prisma.fundType.findMany();
  for (const ft of fundTypes) {
    const code = fundTypeCoaMap[ft.category];
    const coaId = code ? coaByCode.get(code) : coaByCode.get('4100');
    if (coaId) {
      await prisma.fundType.update({ where: { id: ft.id }, data: { coaAccountId: coaId } });
    }
  }

  console.log('Seeding default superadmin employee & user...');
  const adminEmp = await prisma.employee.upsert({
    where: { nip: 'EMP-0001' },
    update: {},
    create: {
      nip: 'EMP-0001',
      fullName: 'Super Administrator LAZ',
      currentBranchId: pusat.id,
      currentCounterId: ctrPusat.id,
      departmentId: deptFund.id,
      positionId: posAdmin.id,
      email: 'admin@lazismu.org',
      joinDate: new Date('2024-01-01'),
      employmentStatus: EmploymentStatus.ACTIVE,
    },
  });

  const passwordHash = await bcrypt.hash('admin123', 10);
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      fullName: 'Super Administrator LAZ',
      currentBranchId: pusat.id,
      currentCounterId: ctrPusat.id,
    },
    create: {
      employeeId: adminEmp.id,
      username: 'admin',
      fullName: 'Super Administrator LAZ',
      email: 'admin@lazismu.org',
      passwordHash,
      currentBranchId: pusat.id,
      currentCounterId: ctrPusat.id,
      isActive: true,
    },
  });

  const existingPlacement = await prisma.userPlacement.findFirst({
    where: { userId: adminUser.id, isCurrent: true },
  });
  if (!existingPlacement) {
    await prisma.userPlacement.create({
      data: {
        userId: adminUser.id,
        branchId: pusat.id,
        counterId: ctrPusat.id,
        startDate: new Date('2024-01-01'),
        isCurrent: true,
        notes: 'Penempatan awal Super Administrator',
      },
    });
  }

  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: superAdminRole.id },
  });

  console.log('Seed completed! Default login: admin / admin123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
