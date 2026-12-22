import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('masters.view'), async (req, res, next) => {
  try {
    const platform = req.query.platform ? String(req.query.platform).trim() : '';
    const accountId = req.query.accountId ? Number(req.query.accountId) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom).trim() : '';
    const dateTo = req.query.dateTo ? String(req.query.dateTo).trim() : '';

    const where: any = {
      ...(platform ? { platform: { contains: platform } } : {}),
      ...(accountId ? { accountId } : {}),
      ...(dateFrom || dateTo ? { receivedAt: { ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000Z`) } : {}), ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}) } } : {}),
      ...(search ? { OR: [{ senderName: { contains: search } }, { senderHandle: { contains: search } }, { messageText: { contains: search } }] } : {}),
    };

    const items = await prisma.socialMediaMessage.findMany({
      where,
      include: { account: { select: { id: true, platform: true, accountName: true } } },
      orderBy: { receivedAt: 'desc' },
      take: 200,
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
        accountId: z.coerce.number().int().positive().optional().nullable(),
        platform: z.string().min(2).max(40),
        senderName: z.string().max(150).optional().nullable(),
        senderHandle: z.string().max(150).optional().nullable(),
        messageText: z.string().min(1),
        receivedAt: z.string().optional(),
      })
      .parse(req.body);

    const created = await prisma.socialMediaMessage.create({
      data: {
        accountId: body.accountId ?? null,
        platform: body.platform,
        senderName: body.senderName ?? null,
        senderHandle: body.senderHandle ?? null,
        messageText: body.messageText,
        receivedAt: body.receivedAt ? new Date(body.receivedAt) : new Date(),
      },
      include: { account: { select: { id: true, platform: true, accountName: true } } },
    });

    await recordAudit({
      req,
      action: 'CREATE_SOCIAL_MEDIA_MESSAGE',
      entityType: 'SocialMediaMessage',
      entityId: created.id,
      summary: `Pesan masuk ${created.platform} dari ${created.senderName || created.senderHandle || 'unknown'}`,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('masters.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await prisma.socialMediaMessage.delete({ where: { id } });
    res.json({ message: 'Dihapus' });
  } catch (err) {
    next(err);
  }
});

export default router;
