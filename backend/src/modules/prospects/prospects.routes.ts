import { Router } from 'express';
import { z } from 'zod';
import { DonorType, FollowUpStatus, InteractionChannel, ProspectStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { normalizePhone, parsePagination } from '../../utils/helpers';
import { allocateSingleDonorCode } from '../../utils/donorCode';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('prospects.view'), async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const status = req.query.status ? (String(req.query.status) as ProspectStatus) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';

    const where = {
      ...(branchId ? { branchId } : {}),
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { phone: { contains: search } },
              { phoneNormalized: { contains: normalizePhone(search) || search } },
              { email: { contains: search } },
              { city: { contains: search } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.prospect.findMany({
        where,
        include: {
          branch: { select: { id: true, name: true } },
          counter: { select: { id: true, name: true } },
          dataSource: { select: { id: true, name: true } },
          assignedEmployee: { select: { id: true, fullName: true } },
          convertedDonor: { select: { id: true, donorCode: true, name: true } },
          _count: { select: { interactionLogs: true } },
        },
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      prisma.prospect.count({ where }),
    ]);

    res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('prospects.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      counterId: z.coerce.number().int().positive().optional().nullable(),
      dataSourceId: z.coerce.number().int().positive().optional().nullable(),
      assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
      name: z.string().min(2).max(150),
      phone: z.string().max(50).optional().nullable(),
      telephone: z.string().max(50).optional().nullable(),
      email: z.string().max(150).optional().nullable(),
      address: z.string().max(400).optional().nullable(),
      city: z.string().max(100).optional().nullable(),
      status: z.nativeEnum(ProspectStatus).default(ProspectStatus.NEW),
      notes: z.string().max(300).optional().nullable(),
    });
    const body = schema.parse(req.body);
    const branchId = body.branchId ?? req.user!.branchId ?? 1;
    const counterId = body.counterId !== undefined ? body.counterId : req.user!.counterId;

    const created = await prisma.prospect.create({
      data: {
        ...body,
        branchId,
        counterId,
        assignedEmployeeId: body.assignedEmployeeId ?? req.user!.employeeId,
        phoneNormalized: normalizePhone(body.phone),
      },
    });

    await recordAudit({
      req,
      action: 'CREATE',
      entityType: 'Prospect',
      entityId: created.id,
      summary: `Tambah prospek ${created.name}`,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('prospects.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      name: z.string().min(2).max(150).optional(),
      phone: z.string().max(50).optional().nullable(),
      email: z.string().max(150).optional().nullable(),
      address: z.string().max(400).optional().nullable(),
      city: z.string().max(100).optional().nullable(),
      dataSourceId: z.coerce.number().int().positive().optional().nullable(),
      assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
      status: z.nativeEnum(ProspectStatus).optional(),
      notes: z.string().max(300).optional().nullable(),
    });
    const body = schema.parse(req.body);
    const updated = await prisma.prospect.update({
      where: { id },
      data: {
        ...body,
        ...(body.phone !== undefined ? { phoneNormalized: normalizePhone(body.phone) } : {}),
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Tambah log interaksi/telepon prospek (snapshot counter aktif petugas)
router.post('/:id/interactions', requirePermission('prospects.manage'), async (req, res, next) => {
  try {
    const prospectId = Number(req.params.id);
    const schema = z.object({
      channel: z.nativeEnum(InteractionChannel).default(InteractionChannel.PHONE),
      activity: z.string().max(300).optional().nullable(),
      result: z.string().min(1).max(300),
      callStatus: z.string().max(50).optional().nullable(),
      followUpStatus: z.nativeEnum(FollowUpStatus).default(FollowUpStatus.FOLLOW_UP),
      nextFollowUpAt: z.string().optional().nullable(),
      updateProspectStatus: z.nativeEnum(ProspectStatus).optional(),
    });
    const body = schema.parse(req.body);

    const log = await prisma.$transaction(async (tx) => {
      const created = await tx.interactionLog.create({
        data: {
          prospectId,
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

      if (body.updateProspectStatus) {
        await tx.prospect.update({
          where: { id: prospectId },
          data: { status: body.updateProspectStatus },
        });
      } else {
        await tx.prospect.updateMany({
          where: { id: prospectId, status: ProspectStatus.NEW },
          data: { status: ProspectStatus.CONTACTED },
        });
      }
      return created;
    });

    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/interactions', requirePermission('prospects.view'), async (req, res, next) => {
  try {
    const prospectId = Number(req.params.id);
    const logs = await prisma.interactionLog.findMany({
      where: { prospectId },
      include: {
        employee: { select: { id: true, fullName: true } },
        counter: { select: { id: true, name: true } },
      },
      orderBy: { interactionAt: 'desc' },
      take: 50,
    });
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// 1-KLIK KONVERSI PROSPEK -> DONATUR
router.post('/:id/convert', requirePermission('prospects.manage'), async (req, res, next) => {
  try {
    const prospectId = Number(req.params.id);
    const body = z
      .object({
        donorType: z.nativeEnum(DonorType).default(DonorType.INDIVIDUAL),
        priorityId: z.coerce.number().int().positive().optional().nullable(),
      })
      .parse(req.body || {});

    const prospect = await prisma.prospect.findUniqueOrThrow({
      where: { id: prospectId },
      include: { convertedDonor: true },
    });

    if (prospect.convertedDonor) {
      res.status(409).json({
        message: 'Prospek ini sudah pernah dikonversi menjadi donatur',
        donor: prospect.convertedDonor,
      });
      return;
    }

    const donor = await prisma.$transaction(async (tx) => {
      const donorCode = await allocateSingleDonorCode(tx, new Date());
      const created = await tx.donor.create({
        data: {
          donorCode,
          prospectId: prospect.id,
          branchId: prospect.branchId,
          dataSourceId: prospect.dataSourceId,
          priorityId: body.priorityId ?? null,
          donorType: body.donorType,
          name: prospect.name,
          phone: prospect.phone,
          phoneNormalized: prospect.phoneNormalized,
          email: prospect.email,
          homeAddress: prospect.address,
          homeCity: prospect.city,
          homePostalCode: prospect.postalCode,
        },
      });

      await tx.prospect.update({
        where: { id: prospect.id },
        data: { status: ProspectStatus.CONVERTED },
      });

      // Tautkan juga riwayat interaksi prospek agar tampil di profil 360 donatur
      await tx.interactionLog.updateMany({
        where: { prospectId: prospect.id, donorId: null },
        data: { donorId: created.id },
      });

      return created;
    });

    await recordAudit({
      req,
      action: 'CONVERT_PROSPECT',
      entityType: 'Prospect',
      entityId: prospectId,
      summary: `Konversi prospek ${prospect.name} menjadi donatur ${donor.donorCode}`,
      newValues: { donorId: donor.id, donorCode: donor.donorCode },
    });

    res.status(201).json(donor);
  } catch (err) {
    next(err);
  }
});

export default router;
