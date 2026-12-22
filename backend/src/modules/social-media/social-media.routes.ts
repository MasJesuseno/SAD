import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('masters.view'), async (req, res, next) => {
  try {
    const branchId = getBranchFilter(req, req.query.branchId ? Number(req.query.branchId) : undefined);
    const items = await prisma.socialMediaAccount.findMany({
      where: branchId ? { branchId } : {},
      include: { branch: { select: { id: true, name: true, code: true } } },
      orderBy: [{ platform: 'asc' }, { accountName: 'asc' }],
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        branchId: z.coerce.number().int().positive().optional(),
        platform: z.string().min(2).max(40),
        accountName: z.string().min(2).max(150),
        accountLink: z.string().max(300).optional().nullable(),
        username: z.string().max(150).optional().nullable(),
        accessToken: z.string().max(500).optional().nullable(),
        webhookSecret: z.string().max(200).optional().nullable(),
        isActive: z.boolean().optional(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const branchId = body.branchId ?? req.user!.branchId ?? 1;
    const created = await prisma.socialMediaAccount.create({
      data: {
        branchId,
        platform: body.platform,
        accountName: body.accountName,
        accountLink: body.accountLink ?? null,
        username: body.username ?? null,
        accessToken: body.accessToken ?? null,
        webhookSecret: body.webhookSecret ?? null,
        isActive: body.isActive ?? true,
        notes: body.notes ?? null,
        createdById: req.user!.id,
      },
      include: { branch: { select: { id: true, name: true, code: true } } },
    });

    await recordAudit({
      req,
      action: 'CREATE_SOCIAL_MEDIA_ACCOUNT',
      entityType: 'SocialMediaAccount',
      entityId: created.id,
      summary: `Tambah akun sosmed ${created.platform} - ${created.accountName}`,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        branchId: z.coerce.number().int().positive().optional(),
        platform: z.string().min(2).max(40).optional(),
        accountName: z.string().min(2).max(150).optional(),
        accountLink: z.string().max(300).optional().nullable(),
        username: z.string().max(150).optional().nullable(),
        accessToken: z.string().max(500).optional().nullable(),
        webhookSecret: z.string().max(200).optional().nullable(),
        isActive: z.boolean().optional(),
        notes: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    const updated = await prisma.socialMediaAccount.update({
      where: { id },
      data: {
        ...(body.branchId !== undefined ? { branchId: body.branchId } : {}),
        ...(body.platform !== undefined ? { platform: body.platform } : {}),
        ...(body.accountName !== undefined ? { accountName: body.accountName } : {}),
        ...(body.accountLink !== undefined ? { accountLink: body.accountLink } : {}),
        ...(body.username !== undefined ? { username: body.username } : {}),
        ...(body.accessToken !== undefined ? { accessToken: body.accessToken } : {}),
        ...(body.webhookSecret !== undefined ? { webhookSecret: body.webhookSecret } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
      include: { branch: { select: { id: true, name: true, code: true } } },
    });

    await recordAudit({
      req,
      action: 'UPDATE_SOCIAL_MEDIA_ACCOUNT',
      entityType: 'SocialMediaAccount',
      entityId: id,
      summary: `Update akun sosmed ${updated.platform} - ${updated.accountName}`,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.socialMediaAccount.findUniqueOrThrow({ where: { id } });
    await prisma.socialMediaAccount.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE_SOCIAL_MEDIA_ACCOUNT',
      entityType: 'SocialMediaAccount',
      entityId: id,
      summary: `Hapus akun sosmed ${existing.platform} - ${existing.accountName}`,
    });
    res.json({ message: 'Dihapus' });
  } catch (err) {
    next(err);
  }
});

export default router;
