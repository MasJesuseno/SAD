import { Router } from 'express';
import { z } from 'zod';
import { PaymentChannelGroup } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, requirePermission } from '../../middleware/auth';

const router = Router();
router.use(authenticate);

// Combined lookup endpoint for frontend dropdowns
router.get('/all', async (_req, res, next) => {
  try {
    const [
      branches,
      counters,
      directorates,
      departments,
      positions,
      levels,
      fundTypes,
      campaigns,
      paymentChannels,
      bankAccounts,
      dataSources,
      priorities,
      occupations,
      educations,
      employees,
    ] = await Promise.all([
      prisma.branch.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      prisma.counter.findMany({
        where: { isActive: true },
        include: { branch: { select: { id: true, name: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.directorate.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.position.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.level.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      prisma.fundType.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      prisma.campaign.findMany({
        where: { isActive: true },
        include: { fundType: { select: { id: true, code: true, name: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.paymentChannel.findMany({ where: { isActive: true }, include: { coaAccount: { select: { id: true, code: true, name: true } } }, orderBy: { id: 'asc' } }),
      prisma.bankAccount.findMany({
        where: { isActive: true },
        include: {
          branch: { select: { id: true, name: true } },
          defaultFundType: { select: { id: true, name: true } },
          coaAccount: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ bankName: 'asc' }, { accountNumber: 'asc' }],
      }),
      prisma.dataSource.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.priority.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
      prisma.occupation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.education.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.employee.findMany({
        where: { employmentStatus: { in: ['ACTIVE', 'CONTRACT', 'PROBATION'] } },
        select: { id: true, nip: true, fullName: true, currentBranchId: true, currentCounterId: true },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    res.json({
      branches,
      counters,
      directorates,
      departments,
      positions,
      levels,
      fundTypes,
      campaigns,
      paymentChannels,
      bankAccounts,
      dataSources,
      priorities,
      occupations,
      educations,
      employees,
    });
  } catch (err) {
    next(err);
  }
});

// --- FUND TYPES ---
router.get('/fund-types', requirePermission('masters.view'), async (_req, res, next) => {
  try {
    res.json(await prisma.fundType.findMany({ include: { coaAccount: { select: { id: true, code: true, name: true } }, _count: { select: { campaigns: true, donationItems: true } } }, orderBy: { id: 'asc' } }));
  } catch (err) {
    next(err);
  }
});

router.post('/fund-types', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(2).max(30),
        name: z.string().min(2).max(120),
        category: z.string().min(2).max(40),
        description: z.string().max(250).optional().nullable(),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.status(201).json(await prisma.fundType.create({ data: body }));
  } catch (err) {
    next(err);
  }
});

router.put('/fund-types/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(30).optional(),
        name: z.string().min(2).max(120).optional(),
        category: z.string().min(2).max(40).optional(),
        description: z.string().max(250).optional().nullable(),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(await prisma.fundType.update({ where: { id }, data: body }));
  } catch (err) {
    next(err);
  }
});

// --- CAMPAIGNS ---
router.get('/campaigns', requirePermission('masters.view'), async (_req, res, next) => {
  try {
    res.json(
      await prisma.campaign.findMany({
        include: { fundType: true, _count: { select: { donationItems: true } } },
        orderBy: { id: 'desc' },
      })
    );
  } catch (err) {
    next(err);
  }
});

router.post('/campaigns', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(2).max(40),
        fundTypeId: z.coerce.number().int().positive(),
        name: z.string().min(2).max(180),
        targetAmount: z.coerce.number().optional().nullable(),
        startDate: z.string().optional().nullable().or(z.literal('')),
        endDate: z.string().optional().nullable().or(z.literal('')),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.status(201).json(
      await prisma.campaign.create({
        data: {
          ...body,
          startDate: body.startDate ? new Date(body.startDate) : null,
          endDate: body.endDate ? new Date(body.endDate) : null,
        },
        include: { fundType: true },
      })
    );
  } catch (err) {
    next(err);
  }
});

router.put('/campaigns/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(40).optional(),
        fundTypeId: z.coerce.number().int().positive().optional(),
        name: z.string().min(2).max(180).optional(),
        targetAmount: z.coerce.number().optional().nullable(),
        startDate: z.string().optional().nullable().or(z.literal('')),
        endDate: z.string().optional().nullable().or(z.literal('')),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(
      await prisma.campaign.update({
        where: { id },
        data: {
          ...body,
          ...(body.startDate !== undefined ? { startDate: body.startDate ? new Date(body.startDate) : null } : {}),
          ...(body.endDate !== undefined ? { endDate: body.endDate ? new Date(body.endDate) : null } : {}),
        },
        include: { fundType: true },
      })
    );
  } catch (err) {
    next(err);
  }
});

// --- PAYMENT CHANNELS ---
router.get('/payment-channels', requirePermission('masters.view'), async (_req, res, next) => {
  try {
    res.json(await prisma.paymentChannel.findMany({ include: { coaAccount: { select: { id: true, code: true, name: true } } }, orderBy: { id: 'asc' } }));
  } catch (err) {
    next(err);
  }
});

router.post('/payment-channels', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(2).max(40),
        name: z.string().min(2).max(100),
        group: z.nativeEnum(PaymentChannelGroup),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.status(201).json(await prisma.paymentChannel.create({ data: body, include: { coaAccount: { select: { id: true, code: true, name: true } } } }));
  } catch (err) {
    next(err);
  }
});

router.put('/payment-channels/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(2).max(40).optional(),
        name: z.string().min(2).max(100).optional(),
        group: z.nativeEnum(PaymentChannelGroup).optional(),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(await prisma.paymentChannel.update({ where: { id }, data: body, include: { coaAccount: { select: { id: true, code: true, name: true } } } }));
  } catch (err) {
    next(err);
  }
});

// --- BANK ACCOUNTS ---
router.get('/bank-accounts', requirePermission('masters.view'), async (_req, res, next) => {
  try {
    res.json(
      await prisma.bankAccount.findMany({
        include: {
          branch: { select: { id: true, name: true } },
          defaultFundType: { select: { id: true, code: true, name: true } },
          coaAccount: { select: { id: true, code: true, name: true } },
          _count: { select: { donations: true, bankMutations: true } },
        },
        orderBy: [{ bankName: 'asc' }, { accountNumber: 'asc' }],
      })
    );
  } catch (err) {
    next(err);
  }
});

router.post('/bank-accounts', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        branchId: z.coerce.number().int().positive(),
        bankName: z.string().min(2).max(80),
        accountNumber: z.string().min(4).max(60),
        accountHolder: z.string().min(2).max(150).default('LAZISMU'),
        currency: z.string().max(10).default('IDR'),
        defaultFundTypeId: z.coerce.number().int().positive().optional().nullable(),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.status(201).json(await prisma.bankAccount.create({ data: body, include: { branch: { select: { id: true, name: true } }, defaultFundType: { select: { id: true, code: true, name: true } }, coaAccount: { select: { id: true, code: true, name: true } }, _count: { select: { donations: true, bankMutations: true } } } }));
  } catch (err) {
    next(err);
  }
});

router.put('/bank-accounts/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        branchId: z.coerce.number().int().positive().optional(),
        bankName: z.string().min(2).max(80).optional(),
        accountNumber: z.string().min(4).max(60).optional(),
        accountHolder: z.string().min(2).max(150).optional(),
        currency: z.string().max(10).optional(),
        defaultFundTypeId: z.coerce.number().int().positive().optional().nullable(),
        coaAccountId: z.coerce.number().int().positive().optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(await prisma.bankAccount.update({ where: { id }, data: body, include: { branch: { select: { id: true, name: true } }, defaultFundType: { select: { id: true, code: true, name: true } }, coaAccount: { select: { id: true, code: true, name: true } }, _count: { select: { donations: true, bankMutations: true } } } }));
  } catch (err) {
    next(err);
  }
});

// --- DATA SOURCES / PRIORITIES / OCCUPATIONS / EDUCATIONS ---
router.post('/data-sources', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const { name } = z.object({ name: z.string().min(2).max(120) }).parse(req.body);
    res.status(201).json(await prisma.dataSource.create({ data: { name } }));
  } catch (err) {
    next(err);
  }
});

router.post('/priorities', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z.object({ code: z.string().min(1).max(20), name: z.string().min(2).max(80) }).parse(req.body);
    res.status(201).json(await prisma.priority.create({ data: body }));
  } catch (err) {
    next(err);
  }
});

export default router;
