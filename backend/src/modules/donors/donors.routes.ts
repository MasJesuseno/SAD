import { Router } from 'express';
import { z } from 'zod';
import { DonationStatus, DonorType, FollowUpStatus, InteractionChannel } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { normalizePhone, parsePagination, parseSimpleCsv } from '../../utils/helpers';
import { allocateDonorCodes, allocateSingleDonorCode } from '../../utils/donorCode';
import { generateDonorStatementPdf } from '../../utils/donorStatementPdf';
import { sendExcelWorkbook } from '../../utils/excelExport';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('donors.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const search = req.query.search ? String(req.query.search).trim() : '';
    const donorType = req.query.donorType ? (String(req.query.donorType) as DonorType) : undefined;

    const normPhone = normalizePhone(search);
    const where = {
      ...(branchId ? { branchId } : {}),
      ...(donorType ? { donorType } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { donorCode: { contains: search } },
              { legacyKdCc: { contains: search } },
              { phone: { contains: search } },
              ...(normPhone ? [{ phoneNormalized: { contains: normPhone } }] : []),
              { email: { contains: search } },
              { npwz: { contains: search } },
              { bankTagging: { contains: search } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.donor.findMany({
        where,
        include: {
          branch: { select: { id: true, name: true } },
          priority: { select: { id: true, code: true, name: true } },
          dataSource: { select: { id: true, name: true } },
          _count: { select: { donations: true, interactionLogs: true } },
        },
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      prisma.donor.count({ where }),
    ]);

    res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

router.get('/check-duplicate', requirePermission('donors.view'), async (req, res, next) => {
  try {
    const phone = req.query.phone ? String(req.query.phone) : '';
    const norm = normalizePhone(phone);
    if (!norm) {
      res.json({ duplicates: [] });
      return;
    }
    const duplicates = await prisma.donor.findMany({
      where: { phoneNormalized: norm },
      select: { id: true, donorCode: true, name: true, phone: true, homeCity: true },
      take: 5,
    });
    res.json({ duplicates });
  } catch (err) {
    next(err);
  }
});

// EXPORT EXCEL DATA DONATUR (KHUSUS USER DENGAN ROLE EXPORT / IZIN export.excel)
router.get('/export.xlsx', requirePermission('export.excel'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const search = req.query.search ? String(req.query.search).trim() : '';
    const donorType = req.query.donorType ? (String(req.query.donorType) as DonorType) : undefined;
    const normPhone = normalizePhone(search);

    const where = {
      ...(branchId ? { branchId } : {}),
      ...(donorType ? { donorType } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { donorCode: { contains: search } },
              { legacyKdCc: { contains: search } },
              { phone: { contains: search } },
              ...(normPhone ? [{ phoneNormalized: { contains: normPhone } }] : []),
              { email: { contains: search } },
              { npwz: { contains: search } },
              { bankTagging: { contains: search } },
            ],
          }
        : {}),
    };

    const donors = await prisma.donor.findMany({
      where,
      include: {
        branch: { select: { name: true } },
        priority: { select: { code: true, name: true } },
        dataSource: { select: { name: true } },
        _count: { select: { donations: true } },
      },
      orderBy: { id: 'desc' },
      take: 30000,
    });

    const rows = donors.map((d, idx) => ({
      no: idx + 1,
      donorCode: d.donorCode,
      name: d.name,
      donorType: d.donorType === DonorType.CORPORATE ? 'Korporasi' : 'Perorangan',
      phone: d.phone || '',
      email: d.email || '',
      homeAddress: d.homeAddress || '',
      homeCity: d.homeCity || '',
      homeProvince: d.homeProvince || '',
      npwz: d.npwz || '',
      npwp: d.npwp || '',
      bankTagging: d.bankTagging || '',
      branchName: d.branch?.name || '-',
      priority: d.priority ? `${d.priority.code} - ${d.priority.name}` : '-',
      dataSource: d.dataSource?.name || '-',
      donationCount: d._count.donations,
      isActive: d.isActive ? 'Aktif' : 'Nonaktif',
    }));

    await recordAudit({
      req,
      action: 'EXPORT_EXCEL_DONORS',
      entityType: 'Donor',
      entityId: `COUNT-${rows.length}`,
      summary: `Export Excel Data Donatur (${rows.length} donatur)`,
    });

    await sendExcelWorkbook(res, {
      filename: `Data-Donatur-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Data Donatur',
      title: 'LAPORAN MASTER DATA DONATUR',
      subtitle: `Diekspor oleh: ${req.user!.fullName} • Tanggal: ${new Date().toLocaleString('id-ID')} • Jumlah Donatur: ${rows.length}`,
      columns: [
        { header: 'No', key: 'no', width: 6, align: 'center' },
        { header: 'Kode Donatur', key: 'donorCode', width: 15 },
        { header: 'Nama Donatur', key: 'name', width: 30 },
        { header: 'Tipe', key: 'donorType', width: 13, align: 'center' },
        { header: 'HP / WA', key: 'phone', width: 18 },
        { header: 'Email', key: 'email', width: 26 },
        { header: 'Alamat', key: 'homeAddress', width: 38 },
        { header: 'Kota', key: 'homeCity', width: 18 },
        { header: 'Provinsi', key: 'homeProvince', width: 18 },
        { header: 'NPWZ', key: 'npwz', width: 18 },
        { header: 'NPWP', key: 'npwp', width: 18 },
        { header: 'Tagging Mutasi Bank', key: 'bankTagging', width: 28 },
        { header: 'Cabang', key: 'branchName', width: 20 },
        { header: 'Prioritas', key: 'priority', width: 18 },
        { header: 'Sumber Data', key: 'dataSource', width: 18 },
        { header: 'Jml Donasi', key: 'donationCount', width: 12, align: 'center' },
        { header: 'Status', key: 'isActive', width: 11, align: 'center' },
      ],
      rows,
    });
  } catch (err) {
    next(err);
  }
});

// PROFIL 360 DONATUR (mendukung filter dateFrom, dateTo, fundTypeId, campaignId)
router.get('/:id', requirePermission('donors.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const dateFromStr = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateToStr = req.query.dateTo ? String(req.query.dateTo).trim() : '';
    const fundTypeId = req.query.fundTypeId ? Number(req.query.fundTypeId) : undefined;
    const campaignId = req.query.campaignId ? Number(req.query.campaignId) : undefined;

    const dateFilter =
      dateFromStr || dateToStr
        ? {
            ...(dateFromStr ? { gte: new Date(`${dateFromStr}T00:00:00.000Z`) } : {}),
            ...(dateToStr ? { lte: new Date(`${dateToStr}T23:59:59.999Z`) } : {}),
          }
        : undefined;

    const itemMatchFilter =
      fundTypeId || campaignId
        ? {
            ...(fundTypeId ? { fundTypeId } : {}),
            ...(campaignId ? { campaignId } : {}),
          }
        : undefined;

    const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE, DonationStatus.REQUEST_RECLASSIFY];

    const filteredDonationWhere = {
      donorId: id,
      ...(dateFilter ? { donationDate: dateFilter } : {}),
      ...(itemMatchFilter ? { items: { some: itemMatchFilter } } : {}),
    };

    const filteredActiveWhere = {
      ...filteredDonationWhere,
      status: { in: activeStatuses },
    };

    const [donor, stats, itemStats, lifetimeStats, recentDonations, interactions] = await Promise.all([
      prisma.donor.findUniqueOrThrow({
        where: { id },
        include: {
          branch: true,
          dataSource: true,
          priority: true,
          occupation: true,
          education: true,
          prospect: { select: { id: true, createdAt: true, status: true } },
          commitments: { include: { fundType: true, campaign: true } },
        },
      }),
      prisma.donation.aggregate({
        where: filteredActiveWhere,
        _sum: { totalAmount: true },
        _count: { id: true },
        _max: { donationDate: true },
      }),
      itemMatchFilter
        ? prisma.donationItem.aggregate({
            where: {
              ...itemMatchFilter,
              donation: {
                donorId: id,
                status: { in: activeStatuses },
                ...(dateFilter ? { donationDate: dateFilter } : {}),
              },
            },
            _sum: { amount: true },
          })
        : Promise.resolve(null),
      prisma.donation.aggregate({
        where: { donorId: id, status: { in: activeStatuses } },
        _sum: { totalAmount: true },
        _count: { id: true },
        _max: { donationDate: true },
      }),
      prisma.donation.findMany({
        where: filteredDonationWhere,
        include: {
          branch: { select: { id: true, name: true } },
          counter: { select: { id: true, name: true } },
          paymentChannel: { select: { id: true, name: true } },
          bankAccount: { select: { id: true, bankName: true, accountNumber: true } },
          items: { include: { fundType: true, campaign: true } },
        },
        orderBy: { donationDate: 'desc' },
        take: 100,
      }),
      prisma.interactionLog.findMany({
        where: { donorId: id },
        include: {
          employee: { select: { id: true, fullName: true } },
          counter: { select: { id: true, name: true } },
        },
        orderBy: { interactionAt: 'desc' },
        take: 25,
      }),
    ]);

    const filteredAmount = itemStats
      ? Number(itemStats._sum.amount || 0)
      : Number(stats._sum.totalAmount || 0);

    res.json({
      donor,
      filters: {
        dateFrom: dateFromStr || null,
        dateTo: dateToStr || null,
        fundTypeId: fundTypeId ?? null,
        campaignId: campaignId ?? null,
      },
      summary: {
        totalAmount: filteredAmount,
        donationCount: stats._count.id,
        lastDonationDate: stats._max.donationDate,
      },
      lifetimeSummary: {
        totalAmount: Number(lifetimeStats._sum.totalAmount || 0),
        donationCount: lifetimeStats._count.id,
        lastDonationDate: lifetimeStats._max.donationDate,
      },
      recentDonations,
      interactions,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      dataSourceId: z.coerce.number().int().positive().optional().nullable(),
      priorityId: z.coerce.number().int().positive().optional().nullable(),
      occupationId: z.coerce.number().int().positive().optional().nullable(),
      educationId: z.coerce.number().int().positive().optional().nullable(),
      donorType: z.nativeEnum(DonorType).default(DonorType.INDIVIDUAL),
      name: z.string().min(2).max(150),
      publicationName: z.string().max(150).optional().nullable(),
      gender: z.string().max(10).optional().nullable(),
      birthPlace: z.string().max(80).optional().nullable(),
      birthDate: z.string().optional().nullable(),
      phone: z.string().max(50).optional().nullable(),
      secondaryPhone: z.string().max(50).optional().nullable(),
      email: z.string().max(200).optional().nullable(),
      homeAddress: z.string().max(400).optional().nullable(),
      homeCity: z.string().max(100).optional().nullable(),
      homeProvince: z.string().max(100).optional().nullable(),
      npwz: z.string().max(60).optional().nullable(),
      npwp: z.string().max(60).optional().nullable(),
      bankTagging: z.string().max(300).optional().nullable(),
      emailOptOut: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const branchId = body.branchId ?? req.user!.branchId ?? 1;

    const created = await prisma.$transaction(async (tx) => {
      const donorCode = await allocateSingleDonorCode(tx, new Date());
      return tx.donor.create({
        data: {
          ...body,
          donorCode,
          branchId,
          phoneNormalized: normalizePhone(body.phone),
          birthDate: body.birthDate ? new Date(body.birthDate) : null,
        },
      });
    });

    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Donor',
      entityId: created.id,
      summary: `Tambah donatur ${created.name} (${created.donorCode})`,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// IMPOR DONATUR MASSAL CSV (OTOMATIS KODE DONATUR YYYY000001 BERURUTAN)
router.post('/import-csv', requirePermission('import.excel'), async (req, res, next) => {
  try {
    const body = z
      .object({
        branchId: z.coerce.number().int().positive().optional(),
        dataSourceId: z.coerce.number().int().positive().optional().nullable(),
        skipDuplicatePhone: z.boolean().default(true),
        csvText: z.string().min(5),
      })
      .parse(req.body);

    const rows = parseSimpleCsv(body.csvText);
    if (rows.length === 0) {
      res.status(400).json({ message: 'CSV kosong atau header tidak terbaca' });
      return;
    }

    const branchId = body.branchId ?? req.user!.branchId ?? 1;

    // Siapkan baris valid
    const parsedRows = rows
      .map((r) => {
        const name = (r.nama || r.name || r.nama_donatur || '').trim();
        if (!name) return null;
        const phone = (r.hp || r.phone || r.no_hp || r.wa || '').trim() || null;
        const rawType = (r.tipe || r.type || r.donor_type || '').toUpperCase();
        const donorType = rawType.includes('CORP') || rawType.includes('PT') || rawType.includes('LEMBAGA')
          ? DonorType.CORPORATE
          : DonorType.INDIVIDUAL;
        return {
          name: name.slice(0, 150),
          donorType,
          phone: phone ? phone.slice(0, 50) : null,
          phoneNormalized: normalizePhone(phone),
          email: ((r.email || '').trim() || null)?.slice(0, 200) ?? null,
          homeAddress: ((r.alamat || r.address || '').trim() || null)?.slice(0, 400) ?? null,
          homeCity: ((r.kota || r.city || '').trim() || null)?.slice(0, 100) ?? null,
          npwz: ((r.npwz || '').trim() || null)?.slice(0, 60) ?? null,
          npwp: ((r.npwp || '').trim() || null)?.slice(0, 60) ?? null,
          bankTagging: ((r.tagging || r.bank_tagging || r.tag || '').trim() || null)?.slice(0, 300) ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (parsedRows.length === 0) {
      res.status(400).json({ message: 'Tidak ada baris dengan kolom nama yang valid di CSV' });
      return;
    }

    // Filter duplikat HP jika opsi aktif
    let toImport = parsedRows;
    let skippedDuplicate = 0;
    if (body.skipDuplicatePhone) {
      const phones = Array.from(new Set(parsedRows.map((r) => r.phoneNormalized).filter((x): x is string => Boolean(x))));
      const existingPhones = new Set<string>();
      if (phones.length > 0) {
        const found = await prisma.donor.findMany({
          where: { phoneNormalized: { in: phones } },
          select: { phoneNormalized: true },
        });
        found.forEach((f) => {
          if (f.phoneNormalized) existingPhones.add(f.phoneNormalized);
        });
      }
      const seenInBatch = new Set<string>();
      toImport = [];
      for (const r of parsedRows) {
        if (r.phoneNormalized && (existingPhones.has(r.phoneNormalized) || seenInBatch.has(r.phoneNormalized))) {
          skippedDuplicate++;
          continue;
        }
        if (r.phoneNormalized) seenInBatch.add(r.phoneNormalized);
        toImport.push(r);
      }
    }

    if (toImport.length === 0) {
      res.json({
        importedCount: 0,
        skippedDuplicate,
        firstCode: null,
        lastCode: null,
        message: 'Semua baris dilewati karena nomor HP sudah terdaftar',
      });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const codes = await allocateDonorCodes(tx, toImport.length, new Date());
      await tx.donor.createMany({
        data: toImport.map((r, idx) => ({
          donorCode: codes[idx],
          branchId,
          dataSourceId: body.dataSourceId ?? null,
          donorType: r.donorType,
          name: r.name,
          phone: r.phone,
          phoneNormalized: r.phoneNormalized,
          email: r.email,
          homeAddress: r.homeAddress,
          homeCity: r.homeCity,
          npwz: r.npwz,
          npwp: r.npwp,
          bankTagging: r.bankTagging,
        })),
      });
      return { firstCode: codes[0], lastCode: codes[codes.length - 1], count: codes.length };
    });

    await recordAudit({
      req,
      action: 'IMPORT_DONORS_CSV',
      entityType: 'Donor',
      entityId: `${result.firstCode}..${result.lastCode}`,
      summary: `Impor ${result.count} donatur (${result.firstCode} s/d ${result.lastCode}), dilewati duplikat: ${skippedDuplicate}`,
    });

    res.status(201).json({
      importedCount: result.count,
      skippedDuplicate,
      firstCode: result.firstCode,
      lastCode: result.lastCode,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      dataSourceId: z.coerce.number().int().positive().optional().nullable(),
      priorityId: z.coerce.number().int().positive().optional().nullable(),
      occupationId: z.coerce.number().int().positive().optional().nullable(),
      educationId: z.coerce.number().int().positive().optional().nullable(),
      donorType: z.nativeEnum(DonorType).optional(),
      name: z.string().min(2).max(150).optional(),
      publicationName: z.string().max(150).optional().nullable(),
      gender: z.string().max(10).optional().nullable(),
      birthPlace: z.string().max(80).optional().nullable(),
      birthDate: z.string().optional().nullable(),
      phone: z.string().max(50).optional().nullable(),
      secondaryPhone: z.string().max(50).optional().nullable(),
      email: z.string().max(200).optional().nullable(),
      homeAddress: z.string().max(400).optional().nullable(),
      homeCity: z.string().max(100).optional().nullable(),
      homeProvince: z.string().max(100).optional().nullable(),
      npwz: z.string().max(60).optional().nullable(),
      npwp: z.string().max(60).optional().nullable(),
      bankTagging: z.string().max(300).optional().nullable(),
      emailOptOut: z.boolean().optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const updated = await prisma.donor.update({
      where: { id },
      data: {
        ...body,
        ...(body.phone !== undefined ? { phoneNormalized: normalizePhone(body.phone) } : {}),
        ...(body.birthDate !== undefined ? { birthDate: body.birthDate ? new Date(body.birthDate) : null } : {}),
      },
    });

    await recordAudit({
      req,
      action: 'UPDATE',
      entityType: 'Donor',
      entityId: id,
      summary: `Update donatur ${updated.name} (${updated.donorCode})`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/interactions', requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const donorId = Number(req.params.id);
    const body = z
      .object({
        channel: z.nativeEnum(InteractionChannel).default(InteractionChannel.WHATSAPP),
        activity: z.string().max(300).optional().nullable(),
        result: z.string().min(1).max(300),
        callStatus: z.string().max(50).optional().nullable(),
        followUpStatus: z.nativeEnum(FollowUpStatus).default(FollowUpStatus.CLOSED),
        nextFollowUpAt: z.string().optional().nullable(),
      })
      .parse(req.body);

    const log = await prisma.interactionLog.create({
      data: {
        donorId,
        employeeId: req.user!.employeeId,
        counterId: req.user!.counterId, // Snapshot counter aktif petugas
        channel: body.channel,
        activity: body.activity ?? null,
        result: body.result,
        callStatus: body.callStatus ?? null,
        followUpStatus: body.followUpStatus,
        nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : null,
      },
    });
    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
});

// CETAK LAPORAN DONASI DONATUR PER PERIODE (A4 PORTRAIT — TEMA ORANYE LAZISMU)
router.get('/:id/statement.pdf', requirePermission('donors.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom).trim() : undefined;
    const dateTo = req.query.dateTo ? String(req.query.dateTo).trim() : undefined;
    const fundTypeId = req.query.fundTypeId ? Number(req.query.fundTypeId) : undefined;
    const fundTypeIds = req.query.fundTypeIds
      ? String(req.query.fundTypeIds)
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0)
      : undefined;
    const campaignId = req.query.campaignId ? Number(req.query.campaignId) : undefined;

    const result = await generateDonorStatementPdf(id, {
      dateFrom,
      dateTo,
      fundTypeId,
      fundTypeIds,
      campaignId,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${result.filename}"`);
    res.send(result.buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
