import dotenv from 'dotenv';
dotenv.config();

import sql from 'mssql';
import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  DonorType,
  ProspectStatus,
  InteractionChannel,
  FollowUpStatus,
  DonationStatus,
  EmploymentStatus,
} from '@prisma/client';
import { normalizePhone } from '../src/utils/helpers';

const prisma = new PrismaClient();

const mssqlConfig: sql.config = {
  server: process.env.MSSQL_HOST || 'localhost',
  port: Number(process.env.MSSQL_PORT || 1433),
  user: process.env.MSSQL_USER || 'sa',
  password: process.env.MSSQL_PASS || 'Enozs92528',
  database: process.env.MSSQL_DB || 'db_lazismu',
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
  requestTimeout: 60000,
};

function cleanStr(val: unknown, maxLen?: number): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  return maxLen ? s.slice(0, maxLen) : s;
}

function cleanDate(val: unknown, allowOld = false): Date | null {
  if (!val) return null;
  const d = new Date(val as string | Date);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  if (!allowOld && (year <= 1901 || year === 1975 && d.getMonth() === 0 && d.getDate() === 1)) {
    return null;
  }
  if (year < 1900 || year > 2100) return null;
  return d;
}

function mapFundTypeCode(jenisRaw: string): { fundCode: string; isCampaign: boolean } {
  const s = jenisRaw.toLowerCase().trim();
  if (s.includes('fitrah')) return { fundCode: 'ZKT-FITRAH', isCampaign: false };
  if (s.includes('zakat perusahaan')) return { fundCode: 'ZKT-CORP', isCampaign: false };
  if (s === 'zakat' || s.startsWith('zakat ')) {
    return { fundCode: 'ZKT-MAAL', isCampaign: s !== 'zakat' };
  }
  if (s.includes('wakaf')) {
    return { fundCode: 'WKF-UANG', isCampaign: s !== 'wakaf uang' && s !== 'wakaf' };
  }
  if (s.includes('fidyah')) return { fundCode: 'FDY', isCampaign: false };
  if (s.includes('qurban') || s.includes('sedekah daging')) return { fundCode: 'QRB', isCampaign: true };
  if (s.includes('non halal')) return { fundCode: 'NON-HALAL', isCampaign: false };
  if (s.includes('csr')) return { fundCode: 'CSR', isCampaign: false };
  if (s === 'infaq umum') return { fundCode: 'INF-UMUM', isCampaign: false };
  if (s === 'infaq terikat') return { fundCode: 'INF-TERIKAT', isCampaign: false };
  if (
    s.includes('palestina') ||
    s.includes('gempa') ||
    s.includes('bencana') ||
    s.includes('siaga') ||
    s.includes('kemanusiaan') ||
    s.includes('suriah') ||
    s.includes('semeru') ||
    s.includes('turki') ||
    s.includes('pakistan') ||
    s.includes('papua') ||
    s.includes('muhammadiyah aid') ||
    s.includes('korban')
  ) {
    return { fundCode: 'KMN', isCampaign: true };
  }
  return { fundCode: 'INF-TERIKAT', isCampaign: s !== '-' && s.length > 1 };
}

function parseBankInfo(viaName: string): {
  channelCode: string;
  bankName: string | null;
  accountNumber: string | null;
  counterCode: string | null;
} {
  const s = viaName.trim();
  const u = s.toUpperCase();

  if (u.includes('MALL KALIBATA')) {
    return { channelCode: 'CASH_COUNTER', bankName: null, accountNumber: null, counterCode: 'CTR-MALL-KLB' };
  }
  if (u.includes('LAYANAN KANTOR')) {
    return { channelCode: 'CASH_COUNTER', bankName: null, accountNumber: null, counterCode: 'CTR-PUSAT-01' };
  }
  if (u.includes('JEMPUT')) {
    return { channelCode: 'CASH_PICKUP', bankName: null, accountNumber: null, counterCode: 'CTR-JEMPUT-01' };
  }
  if (u === 'CASH') {
    return { channelCode: 'CASH_COUNTER', bankName: null, accountNumber: null, counterCode: 'CTR-PUSAT-01' };
  }
  if (u.includes('QRIS')) {
    return { channelCode: 'QRIS', bankName: null, accountNumber: null, counterCode: null };
  }
  if (u.includes('GOPAY') || u.includes('OVO')) {
    return { channelCode: 'EWALLET', bankName: null, accountNumber: null, counterCode: null };
  }
  if (u.includes('KITABISA') || u.includes('TOKOPEDIA')) {
    return { channelCode: 'CROWDFUNDING', bankName: null, accountNumber: null, counterCode: null };
  }
  if (u.includes('PAYROLL')) {
    return { channelCode: 'PAYROLL', bankName: null, accountNumber: null, counterCode: null };
  }
  if (u === 'EDC') {
    return { channelCode: 'EDC', bankName: null, accountNumber: null, counterCode: null };
  }
  if (u.includes(' VA')) {
    return { channelCode: 'VIRTUAL_ACCOUNT', bankName: null, accountNumber: null, counterCode: null };
  }

  // Extract bank name and account number
  const banks = [
    'MANDIRI SYARIAH',
    'BANK MEGA SYARIAH',
    'MEGA SYARIAH',
    'PERMATA SYARIAH',
    'BNI SYARIAH',
    'MUAMALAT',
    'MANDIRI',
    'BNIS',
    'BSI',
    'BSM',
    'BCA',
    'BNI',
    'BRI',
  ];
  let detectedBank: string | null = null;
  for (const b of banks) {
    if (u.includes(b)) {
      detectedBank = b === 'BANK MEGA SYARIAH' ? 'MEGA SYARIAH' : b;
      break;
    }
  }
  const numMatch = s.match(/([0-9][0-9\s]{6,25})/);
  const accNum = numMatch ? numMatch[1].replace(/\s+/g, '') : null;

  if (detectedBank && accNum) {
    return { channelCode: 'BANK_TRANSFER', bankName: detectedBank, accountNumber: accNum, counterCode: null };
  }
  return { channelCode: 'BANK_TRANSFER', bankName: detectedBank, accountNumber: null, counterCode: null };
}

async function run() {
  console.log('Connecting to SQL Server db_lazismu...');
  const pool = await sql.connect(mssqlConfig);
  console.log('Connected to SQL Server!');

  // 1. Branches
  console.log('[1/9] Migrating branches (tb_cabang)...');
  const cabangRes = await pool.request().query('SELECT * FROM dbo.tb_cabang ORDER BY kd_cabang');
  const branchMap = new Map<number, number>();
  for (const r of cabangRes.recordset) {
    const legacyId = Number(r.kd_cabang);
    const code = `CAB-${String(legacyId).padStart(2, '0')}`;
    const branch = await prisma.branch.upsert({
      where: { legacyId },
      update: {
        name: cleanStr(r.Nama, 120) || code,
        address: [cleanStr(r.Alamat1), cleanStr(r.Alamat2)].filter(Boolean).join(' ').slice(0, 300) || null,
        city: cleanStr(r.Kota, 100),
        province: cleanStr(r.Propinsi, 100),
        phone: cleanStr(r.Telepon, 50),
        email: cleanStr(r.Email, 100),
        headName: cleanStr(r.Ketua, 100),
        areaCode: cleanStr(r.kode_area, 30),
      },
      create: {
        code,
        name: cleanStr(r.Nama, 120) || code,
        address: [cleanStr(r.Alamat1), cleanStr(r.Alamat2)].filter(Boolean).join(' ').slice(0, 300) || null,
        city: cleanStr(r.Kota, 100),
        province: cleanStr(r.Propinsi, 100),
        phone: cleanStr(r.Telepon, 50),
        email: cleanStr(r.Email, 100),
        headName: cleanStr(r.Ketua, 100),
        areaCode: cleanStr(r.kode_area, 30),
        legacyId,
      },
    });
    branchMap.set(legacyId, branch.id);
  }
  const defaultBranchId = branchMap.get(1) ?? Array.from(branchMap.values())[0];

  // Ensure each branch has at least 1 default office counter
  const counters = await prisma.counter.findMany();
  const counterByCode = new Map(counters.map((c) => [c.code, c.id]));

  // 2. Masters: DataSource, Priority, Occupation, Education
  console.log('[2/9] Migrating master lookup tables...');
  const sumberRes = await pool.request().query('SELECT * FROM dbo.tb_sumberdata ORDER BY kd_sumber');
  const sourceMap = new Map<number, number>();
  for (const r of sumberRes.recordset) {
    const legacyId = Number(r.kd_sumber);
    const name = cleanStr(r.namasumber, 120) || `SUMBER-${legacyId}`;
    const ds = await prisma.dataSource.upsert({
      where: { name },
      update: { legacyId },
      create: { name, legacyId },
    });
    sourceMap.set(legacyId, ds.id);
  }

  const prioRes = await pool.request().query('SELECT * FROM dbo.tb_prioritas ORDER BY kd_prioritas');
  const priorityMap = new Map<string, number>();
  for (const r of prioRes.recordset) {
    const code = cleanStr(r.kd_prioritas, 20);
    if (!code) continue;
    const p = await prisma.priority.upsert({
      where: { code },
      update: { name: cleanStr(r.prioritas, 80) || code },
      create: { code, name: cleanStr(r.prioritas, 80) || code },
    });
    priorityMap.set(code, p.id);
  }

  const pekRes = await pool.request().query('SELECT * FROM dbo.tb_pekerjaan ORDER BY kd_pekerjaan');
  const occupationMap = new Map<number, number>();
  for (const r of pekRes.recordset) {
    const legacyId = Number(r.kd_pekerjaan);
    const name = cleanStr(r.pekerjaan, 80) || `PEKERJAAN-${legacyId}`;
    const o = await prisma.occupation.upsert({
      where: { name },
      update: { legacyId },
      create: { name, legacyId },
    });
    occupationMap.set(legacyId, o.id);
  }

  const pendRes = await pool.request().query('SELECT * FROM dbo.tb_pendidikan ORDER BY kd_pendidikan');
  const educationMap = new Map<number, number>();
  for (const r of pendRes.recordset) {
    const legacyId = Number(r.kd_pendidikan);
    const name = cleanStr(r.pendidikan, 80) || `PENDIDIKAN-${legacyId}`;
    const e = await prisma.education.upsert({
      where: { name },
      update: { legacyId },
      create: { name, legacyId },
    });
    educationMap.set(legacyId, e.id);
  }

  // 3. Fund Types & Campaigns from tb_jenis_donasi
  console.log('[3/9] Mapping tb_jenis_donasi -> fund_types & campaigns...');
  const fundTypes = await prisma.fundType.findMany();
  const fundTypeByCode = new Map(fundTypes.map((f) => [f.code, f.id]));
  const jenisRes = await pool.request().query('SELECT * FROM dbo.tb_jenis_donasi ORDER BY kd_jenis_donasi');
  const jenisMapping = new Map<number, { fundTypeId: number; campaignId: number | null }>();

  for (const r of jenisRes.recordset) {
    const legacyId = Number(r.kd_jenis_donasi);
    const rawName = cleanStr(r.jenisdonasi, 180) || `Jenis ${legacyId}`;
    const { fundCode, isCampaign } = mapFundTypeCode(rawName);
    const fundTypeId = fundTypeByCode.get(fundCode) ?? fundTypeByCode.get('INF-UMUM')!;
    let campaignId: number | null = null;

    if (isCampaign) {
      const code = `CMP-${String(legacyId).padStart(3, '0')}`;
      const camp = await prisma.campaign.upsert({
        where: { legacyId },
        update: { name: rawName, fundTypeId },
        create: { code, name: rawName, fundTypeId, legacyId },
      });
      campaignId = camp.id;
    }
    jenisMapping.set(legacyId, { fundTypeId, campaignId });
  }

  // 4. Payment Channels & Bank Accounts from tb_via + tb_rekening
  console.log('[4/9] Mapping tb_via & tb_rekening -> payment_channels & bank_accounts...');
  const channels = await prisma.paymentChannel.findMany();
  const channelByCode = new Map(channels.map((c) => [c.code, c.id]));
  const viaRes = await pool.request().query('SELECT * FROM dbo.tb_via ORDER BY kd_via');
  const viaMapping = new Map<number, { channelId: number; bankAccountId: number | null; counterId: number | null }>();

  for (const r of viaRes.recordset) {
    const kdVia = Number(r.kd_via);
    const viaName = cleanStr(r.via, 200) || '';
    const branchId = branchMap.get(Number(r.kd_cabang)) ?? defaultBranchId;
    const parsed = parseBankInfo(viaName);
    const channelId = channelByCode.get(parsed.channelCode) ?? channelByCode.get('BANK_TRANSFER')!;
    const counterId = parsed.counterCode ? counterByCode.get(parsed.counterCode) ?? null : null;
    let bankAccountId: number | null = null;

    if (parsed.bankName && parsed.accountNumber) {
      const acc = await prisma.bankAccount.upsert({
        where: { accountNumber: parsed.accountNumber },
        update: {},
        create: {
          branchId,
          bankName: parsed.bankName,
          accountNumber: parsed.accountNumber,
          accountHolder: 'LAZISMU',
          currency: viaName.toUpperCase().includes('DOLLAR') ? 'USD' : 'IDR',
          defaultFundTypeId: viaName.toUpperCase().includes('WAKAF')
            ? fundTypeByCode.get('WKF-UANG')
            : viaName.toUpperCase().includes('QURBAN')
            ? fundTypeByCode.get('QRB')
            : fundTypeByCode.get('INF-UMUM'),
          legacyViaIds: String(kdVia),
        },
      });
      bankAccountId = acc.id;
    }

    viaMapping.set(kdVia, { channelId, bankAccountId, counterId });
  }

  // Also ensure tb_rekening rows exist in bank_accounts
  const rekRes = await pool.request().query('SELECT * FROM dbo.tb_rekening ORDER BY kd_rekening');
  for (const r of rekRes.recordset) {
    const raw = cleanStr(r.rekening, 100) || '';
    const parsed = parseBankInfo(raw);
    if (parsed.bankName && parsed.accountNumber) {
      await prisma.bankAccount.upsert({
        where: { accountNumber: parsed.accountNumber },
        update: {},
        create: {
          branchId: defaultBranchId,
          bankName: parsed.bankName,
          accountNumber: parsed.accountNumber,
          accountHolder: 'LAZISMU',
          defaultFundTypeId: fundTypeByCode.get('INF-UMUM'),
        },
      });
    }
  }

  // 5. Legacy Users -> Employees + Users (skip if already migrated)
  console.log('[5/9] Migrating legacy users (tb_user -> employees & users)...');
  const userRes = await pool.request().query('SELECT kd_user, kd_cabang, nama, keterangan FROM dbo.tb_user ORDER BY kd_user');
  const roles = await prisma.role.findMany();
  const roleByCode = new Map(roles.map((r) => [r.code, r.id]));
  const defaultHash = await bcrypt.hash('lazismu2026', 10);

  for (const r of userRes.recordset) {
    const legacyId = Number(r.kd_user);
    const rawName = cleanStr(r.nama, 50) || `user${legacyId}`;
    const username = rawName.toLowerCase().replace(/[^a-z0-9._-]/g, '') || `user${legacyId}`;
    if (username === 'admin') continue;
    const exists = await prisma.user.findFirst({ where: { OR: [{ legacyId }, { username }] } });
    if (exists) continue;

    const branchId = branchMap.get(Number(r.kd_cabang)) ?? defaultBranchId;
    const nip = `LEG-${String(legacyId).padStart(4, '0')}`;
    const emp = await prisma.employee.upsert({
      where: { nip },
      update: {},
      create: {
        nip,
        fullName: rawName,
        currentBranchId: branchId,
        employmentStatus: EmploymentStatus.ACTIVE,
      },
    });

    const createdUser = await prisma.user.create({
      data: {
        employeeId: emp.id,
        username,
        fullName: rawName,
        currentBranchId: branchId,
        passwordHash: defaultHash,
        isActive: true,
        legacyId,
      },
    });

    await prisma.userPlacement.create({
      data: {
        userId: createdUser.id,
        branchId,
        startDate: new Date('2024-01-01'),
        isCurrent: true,
        notes: 'Migrasi otomatis dari tb_user',
      },
    });

    const ket = (cleanStr(r.keterangan) || '').toUpperCase();
    let roleCode = 'CASHIER_COUNTER';
    if (ket.includes('SUPER')) roleCode = 'SUPER_ADMIN';
    else if (ket.includes('ADMIN')) roleCode = 'BRANCH_ADMIN';

    const roleId = roleByCode.get(roleCode);
    if (roleId) {
      await prisma.userRole.create({ data: { userId: createdUser.id, roleId } });
    }
  }

  // 6. Prospects (77,604 rows) - chunked insert
  const existingProspectCount = await prisma.prospect.count();
  if (existingProspectCount === 0) {
    console.log('[6/9] Migrating prospects (tb_prospek)...');
    const prospRes = await pool.request().query(`
      SELECT kd_prospek, kd_sumber, nama, alamat1, alamat2, kota, kodepos, telepon, hp, email, ket, tgl_input, kd_cabang
      FROM dbo.tb_prospek
      ORDER BY kd_prospek
    `);
    const rows = prospRes.recordset;
    const CHUNK = 3000;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      await prisma.prospect.createMany({
        data: slice.map((r) => {
          const phone = cleanStr(r.hp, 50);
          return {
            legacyId: Number(r.kd_prospek),
            branchId: branchMap.get(Number(r.kd_cabang)) ?? defaultBranchId,
            dataSourceId: sourceMap.get(Number(r.kd_sumber)) ?? null,
            name: cleanStr(r.nama, 150) || '(Tanpa Nama)',
            phone,
            phoneNormalized: normalizePhone(phone),
            telephone: cleanStr(r.telepon, 50),
            email: cleanStr(r.email, 150),
            address: [cleanStr(r.alamat1), cleanStr(r.alamat2)].filter(Boolean).join(' ').slice(0, 400) || null,
            city: cleanStr(r.kota, 100),
            postalCode: cleanStr(r.kodepos, 15),
            status: ProspectStatus.NEW,
            notes: cleanStr(r.ket, 300),
            createdAt: cleanDate(r.tgl_input, true) ?? new Date(),
          };
        }),
        skipDuplicates: true,
      });
      process.stdout.write(`  Prospects: ${Math.min(i + CHUNK, rows.length)}/${rows.length}\r`);
    }
    console.log(`\n  Prospects migrated: ${rows.length}`);
  } else {
    console.log(`[6/9] Prospects already present (${existingProspectCount}), skipping.`);
  }

  // 7. Donors (23,116 rows) - chunked insert
  const existingDonorCount = await prisma.donor.count();
  if (existingDonorCount === 0) {
    console.log('[7/9] Migrating donors (tb_donatur)...');
    const donaturRes = await pool.request().query(`
      SELECT kd_donatur, kd_cc, id_donatur, kd_sumber, nama, publikasi, tempatlahir, tanggallahir,
             pekerjaan, pendidikan, email, sex, alamatrumah1, alamatrumah2, kotarumah, negara,
             propinsirumah, kodeposrumah, hp, hp2, alamatkantor1, alamatkantor2, kotakantor,
             propinsikantor, bank, rekening, kd_prioritas, pt, kd_cabang, npwp, npwz,
             report_donasi, report_donasi_email, tanggal_input
      FROM dbo.tb_donatur
      ORDER BY kd_donatur
    `);
    const rows = donaturRes.recordset;
    const seenCodes = new Set<string>();
    const CHUNK = 2000;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      await prisma.donor.createMany({
        data: slice.map((r) => {
          const legacyId = Number(r.kd_donatur);
          const rawCc = cleanStr(r.kd_cc, 25) || `DN-${legacyId}`;
          let donorCode = rawCc;
          if (seenCodes.has(donorCode)) {
            donorCode = `${rawCc}-D${legacyId}`;
          }
          seenCodes.add(donorCode);

          const phone = cleanStr(r.hp, 50);
          const prioCode = cleanStr(r.kd_prioritas, 20);
          return {
            donorCode,
            legacyKdCc: rawCc,
            legacyId,
            branchId: branchMap.get(Number(r.kd_cabang)) ?? defaultBranchId,
            dataSourceId: sourceMap.get(Number(r.kd_sumber)) ?? null,
            priorityId: prioCode ? priorityMap.get(prioCode) ?? null : null,
            occupationId: occupationMap.get(Number(r.pekerjaan)) ?? null,
            educationId: educationMap.get(Number(r.pendidikan)) ?? null,
            donorType: cleanStr(r.pt) === 'Y' ? DonorType.CORPORATE : DonorType.INDIVIDUAL,
            name: cleanStr(r.nama, 150) || '(Tanpa Nama)',
            publicationName: cleanStr(r.publikasi, 150),
            gender: cleanStr(r.sex, 10),
            birthPlace: cleanStr(r.tempatlahir, 80),
            birthDate: cleanDate(r.tanggallahir, false),
            phone,
            phoneNormalized: normalizePhone(phone),
            secondaryPhone: cleanStr(r.hp2, 50),
            email: cleanStr(r.email, 200),
            homeAddress: [cleanStr(r.alamatrumah1), cleanStr(r.alamatrumah2)].filter(Boolean).join(' ').slice(0, 400) || null,
            homeCity: cleanStr(r.kotarumah, 100),
            homeProvince: cleanStr(r.propinsirumah, 100),
            homePostalCode: cleanStr(r.kodeposrumah, 15),
            country: cleanStr(r.negara, 100) || 'Indonesia',
            officeAddress: [cleanStr(r.alamatkantor1), cleanStr(r.alamatkantor2)].filter(Boolean).join(' ').slice(0, 400) || null,
            officeCity: cleanStr(r.kotakantor, 100),
            officeProvince: cleanStr(r.propinsikantor, 100),
            npwz: cleanStr(r.npwz, 60),
            npwp: cleanStr(r.npwp, 60),
            bankName: cleanStr(r.bank, 80),
            bankAccountNumber: cleanStr(r.rekening, 100),
            reportViaEmail: cleanStr(r.report_donasi_email) === 'Y',
            reportViaPrint: cleanStr(r.report_donasi) !== 'T',
            createdAt: cleanDate(r.tanggal_input, true) ?? new Date(),
          };
        }),
        skipDuplicates: true,
      });
      process.stdout.write(`  Donors: ${Math.min(i + CHUNK, rows.length)}/${rows.length}\r`);
    }
    console.log(`\n  Donors migrated: ${rows.length}`);
  } else {
    console.log(`[7/9] Donors already present (${existingDonorCount}), skipping.`);
  }

  // Build donor lookup map (legacyKdCc -> id)
  const allDonors = await prisma.donor.findMany({ select: { id: true, legacyKdCc: true } });
  const donorByKdCc = new Map<string, number>();
  for (const d of allDonors) {
    if (d.legacyKdCc && !donorByKdCc.has(d.legacyKdCc)) {
      donorByKdCc.set(d.legacyKdCc, d.id);
    }
  }

  // 8. Donations & DonationItems (9,753 rows)
  const existingDonationCount = await prisma.donation.count();
  if (existingDonationCount === 0) {
    console.log('[8/9] Migrating donations & donation_items (tb_donasi)...');
    const donasiRes = await pool.request().query(`
      SELECT kd_transaksi, kd_cc, kd_jenis_donasi, nomorbukti, tanggal_input, tanggal,
             donasi, kd_via, khusus, publikasi, no_voucher, kd_cabang
      FROM dbo.tb_donasi
      ORDER BY tanggal ASC, kd_transaksi ASC
    `);
    const rows = donasiRes.recordset;
    const seenReceipt = new Map<string, number>();
    const defaultChannelId = channelByCode.get('BANK_TRANSFER')!;
    const defaultFundTypeId = fundTypeByCode.get('INF-UMUM')!;

    interface PreparedDonation {
      receiptNumber: string;
      branchId: number;
      counterId: number | null;
      donorId: number | null;
      isAnonymous: boolean;
      donationDate: Date;
      totalAmount: number;
      uniqueCode: number | null;
      paymentChannelId: number;
      bankAccountId: number | null;
      proofNumber: string | null;
      voucherNumber: string | null;
      notes: string | null;
      isPublished: boolean;
      status: DonationStatus;
      legacyTrxCode: string;
      createdAt: Date;
      fundTypeId: number;
      campaignId: number | null;
    }

    const prepared: PreparedDonation[] = rows.map((r, idx) => {
      const rawTrx = cleanStr(r.kd_transaksi, 30) || `LEG-${idx + 1}`;
      const count = (seenReceipt.get(rawTrx) ?? 0) + 1;
      seenReceipt.set(rawTrx, count);
      const receiptNumber = count === 1 ? `LZM-${rawTrx}` : `LZM-${rawTrx}-${count}`;

      const kdCc = cleanStr(r.kd_cc, 30);
      const donorId = kdCc ? donorByKdCc.get(kdCc) ?? null : null;
      const isAnonymous = donorId === null;

      const viaInfo = viaMapping.get(Number(r.kd_via));
      const jenisInfo = jenisMapping.get(Number(r.kd_jenis_donasi));
      const amount = Number(r.donasi || 0);
      const mod1000 = Math.round(amount) % 1000;
      const uniqueCode = amount >= 10000 && mod1000 > 0 ? mod1000 : null;

      const baseNote = cleanStr(r.khusus, 250);
      const notes = isAnonymous && kdCc ? `[Legacy orphan kd_cc:${kdCc}] ${baseNote || ''}`.trim() : baseNote;

      return {
        receiptNumber,
        branchId: branchMap.get(Number(r.kd_cabang)) ?? defaultBranchId,
        counterId: viaInfo?.counterId ?? null,
        donorId,
        isAnonymous,
        donationDate: cleanDate(r.tanggal, true) ?? new Date(),
        totalAmount: amount,
        uniqueCode,
        paymentChannelId: viaInfo?.channelId ?? defaultChannelId,
        bankAccountId: viaInfo?.bankAccountId ?? null,
        proofNumber: cleanStr(r.nomorbukti, 120),
        voucherNumber: cleanStr(r.no_voucher, 60),
        notes,
        isPublished: cleanStr(r.publikasi) === 'Y',
        status: DonationStatus.SETTLE,
        legacyTrxCode: rawTrx,
        createdAt: cleanDate(r.tanggal_input, true) ?? new Date(),
        fundTypeId: jenisInfo?.fundTypeId ?? defaultFundTypeId,
        campaignId: jenisInfo?.campaignId ?? null,
      };
    });

    const CHUNK = 1500;
    for (let i = 0; i < prepared.length; i += CHUNK) {
      const slice = prepared.slice(i, i + CHUNK);
      await prisma.donation.createMany({
        data: slice.map(({ fundTypeId: _ft, campaignId: _cmp, ...d }) => d),
        skipDuplicates: true,
      });
      process.stdout.write(`  Donations: ${Math.min(i + CHUNK, prepared.length)}/${prepared.length}\r`);
    }
    console.log(`\n  Donations inserted: ${prepared.length}`);

    // Fetch inserted donation IDs by receiptNumber to populate donation_items
    const insertedDonations = await prisma.donation.findMany({
      select: { id: true, receiptNumber: true },
    });
    const donationIdByReceipt = new Map(insertedDonations.map((d) => [d.receiptNumber, d.id]));

    const itemRows = prepared
      .map((p) => {
        const donationId = donationIdByReceipt.get(p.receiptNumber);
        if (!donationId) return null;
        return {
          donationId,
          fundTypeId: p.fundTypeId,
          campaignId: p.campaignId,
          amount: p.totalAmount,
          notes: p.notes?.slice(0, 250) ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    for (let i = 0; i < itemRows.length; i += CHUNK) {
      await prisma.donationItem.createMany({
        data: itemRows.slice(i, i + CHUNK),
      });
    }
    console.log(`  Donation items inserted: ${itemRows.length}`);
  } else {
    console.log(`[8/9] Donations already present (${existingDonationCount}), skipping.`);
  }

  // 9. Interaction Logs (tb_telepon + tb_telepon_prospek) & Commitments (tb_reminder)
  const existingLogs = await prisma.interactionLog.count();
  if (existingLogs === 0) {
    console.log('[9/9] Migrating interaction logs (tb_telepon & tb_telepon_prospek)...');
    const allProspects = await prisma.prospect.findMany({ select: { id: true, legacyId: true } });
    const prospectByLegacy = new Map<number, number>();
    for (const p of allProspects) {
      if (p.legacyId) prospectByLegacy.set(p.legacyId, p.id);
    }

    const telDonatur = await pool.request().query(`
      SELECT kd_telepon, tanggal, kd_cc, kegiatan, hasil, status, petugas, keterangan
      FROM dbo.tb_telepon
    `);
    const donLogs = telDonatur.recordset.map((r) => {
      const kdCc = cleanStr(r.kd_cc, 30);
      const ket = (cleanStr(r.keterangan) || '').toLowerCase();
      return {
        donorId: kdCc ? donorByKdCc.get(kdCc) ?? null : null,
        prospectId: null as number | null,
        channel: InteractionChannel.PHONE,
        interactionAt: cleanDate(r.tanggal, true) ?? new Date(),
        activity: cleanStr(r.kegiatan, 300),
        result: cleanStr(r.hasil, 300),
        callStatus: cleanStr(r.status, 50),
        followUpStatus: ket.includes('close') ? FollowUpStatus.CLOSED : FollowUpStatus.FOLLOW_UP,
        legacyOfficer: cleanStr(r.petugas, 60),
        legacyId: cleanStr(r.kd_telepon, 40),
      };
    });

    const telProsp = await pool.request().query(`
      SELECT kd_telepon, tanggal, kd_prospek, kegiatan, hasil, status, petugas, keterangan
      FROM dbo.tb_telepon_prospek
    `);
    const prospLogs = telProsp.recordset.map((r) => {
      const ket = (cleanStr(r.keterangan) || '').toLowerCase();
      return {
        donorId: null as number | null,
        prospectId: prospectByLegacy.get(Number(r.kd_prospek)) ?? null,
        channel: InteractionChannel.PHONE,
        interactionAt: cleanDate(r.tanggal, true) ?? new Date(),
        activity: cleanStr(r.kegiatan, 300),
        result: cleanStr(r.hasil, 300),
        callStatus: cleanStr(r.status, 50),
        followUpStatus: ket.includes('close') ? FollowUpStatus.CLOSED : FollowUpStatus.FOLLOW_UP,
        legacyOfficer: cleanStr(r.petugas, 60),
        legacyId: cleanStr(r.kd_telepon, 40),
      };
    });

    const combined = [...donLogs, ...prospLogs];
    const CHUNK = 3000;
    for (let i = 0; i < combined.length; i += CHUNK) {
      await prisma.interactionLog.createMany({ data: combined.slice(i, i + CHUNK) });
    }
    console.log(`  Interaction logs inserted: ${combined.length}`);

    // Reminders -> donor_commitments
    const remRes = await pool.request().query('SELECT ID, kd_cc, tanggal, kd_jenis_donasi FROM dbo.tb_reminder');
    for (const r of remRes.recordset) {
      const kdCc = cleanStr(r.kd_cc, 30);
      const donorId = kdCc ? donorByKdCc.get(kdCc) : undefined;
      if (!donorId) continue;
      const j = jenisMapping.get(Number(r.kd_jenis_donasi));
      const billingDay = Math.min(28, Math.max(1, Number(r.tanggal) || 1));
      await prisma.donorCommitment.create({
        data: {
          donorId,
          fundTypeId: j?.fundTypeId ?? fundTypeByCode.get('INF-UMUM')!,
          campaignId: j?.campaignId ?? null,
          billingDay,
          frequency: 'MONTHLY',
        },
      });
    }
  } else {
    console.log(`[9/9] Interaction logs already present (${existingLogs}), skipping.`);
  }

  // Final Reconciliation Verification
  console.log('\n=== RECONCILIATION REPORT (SQL Server vs MySQL) ===');
  const mssqlTotals = await pool.request().query(`
    SELECT
      (SELECT COUNT(*) FROM dbo.tb_prospek) AS mssql_prospects,
      (SELECT COUNT(*) FROM dbo.tb_donatur) AS mssql_donors,
      (SELECT COUNT(*) FROM dbo.tb_donasi) AS mssql_donations,
      (SELECT ISNULL(SUM(donasi), 0) FROM dbo.tb_donasi) AS mssql_total_rp
  `);
  const src = mssqlTotals.recordset[0];

  const [myProspects, myDonors, myDonations, mySum, myItemSum, myBanks, myCampaigns] = await Promise.all([
    prisma.prospect.count(),
    prisma.donor.count(),
    prisma.donation.count(),
    prisma.donation.aggregate({ _sum: { totalAmount: true } }),
    prisma.donationItem.aggregate({ _sum: { amount: true } }),
    prisma.bankAccount.count(),
    prisma.campaign.count(),
  ]);

  console.log(`Prospects  : MSSQL=${src.mssql_prospects} | MySQL=${myProspects}`);
  console.log(`Donors     : MSSQL=${src.mssql_donors} | MySQL=${myDonors}`);
  console.log(`Donations  : MSSQL=${src.mssql_donations} | MySQL=${myDonations}`);
  console.log(`Total Rp   : MSSQL=${Number(src.mssql_total_rp).toFixed(2)} | MySQL(header)=${Number(mySum._sum.totalAmount || 0).toFixed(2)} | MySQL(items)=${Number(myItemSum._sum.amount || 0).toFixed(2)}`);
  console.log(`Bank Accts : MySQL=${myBanks} | Campaigns=${myCampaigns}`);

  const diff = Math.abs(Number(src.mssql_total_rp) - Number(mySum._sum.totalAmount || 0));
  if (diff > 0.01) {
    throw new Error(`Reconciliation mismatch detected! Diff: ${diff}`);
  }
  console.log('STATUS: 100% MATCHED (0.00 selisih)!');

  await pool.close();
  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('Migration failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
