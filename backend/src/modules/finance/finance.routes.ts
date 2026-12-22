import { Router } from 'express';
import { z } from 'zod';
import { CoaAccountType, JournalStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';

const router = Router();
router.use(authenticate);

// ---------- COA ----------
router.get('/coa', requirePermission('coa.view'), async (_req, res, next) => {
  try {
    const items = await prisma.coaAccount.findMany({
      include: { parent: { select: { id: true, code: true, name: true } }, _count: { select: { journalLines: true, children: true } } },
      orderBy: [{ code: 'asc' }],
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/coa', requirePermission('coa.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(1).max(30),
        name: z.string().min(2).max(150),
        type: z.nativeEnum(CoaAccountType),
        normalBalance: z.enum(['DEBIT', 'CREDIT']).default('DEBIT'),
        parentId: z.coerce.number().int().positive().optional().nullable(),
        description: z.string().max(250).optional().nullable(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    const created = await prisma.coaAccount.create({ data: body });
    await recordAudit({ req, action: 'CREATE_COA', entityType: 'CoaAccount', entityId: created.id, summary: `Tambah akun COA ${created.code} - ${created.name}` });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/coa/:id', requirePermission('coa.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = z
      .object({
        code: z.string().min(1).max(30).optional(),
        name: z.string().min(2).max(150).optional(),
        type: z.nativeEnum(CoaAccountType).optional(),
        normalBalance: z.enum(['DEBIT', 'CREDIT']).optional(),
        parentId: z.coerce.number().int().positive().optional().nullable(),
        description: z.string().max(250).optional().nullable(),
        isActive: z.boolean().optional(),
        openingBalance: z.coerce.number().min(0).optional(),
      })
      .parse(req.body);
    const updated = await prisma.coaAccount.update({ where: { id }, data: body });
    await recordAudit({ req, action: 'UPDATE_COA', entityType: 'CoaAccount', entityId: id, summary: `Ubah akun COA ${updated.code}` });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ---------- JOURNALS ----------
router.get('/journals', requirePermission('journal.view'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const status = req.query.status ? (String(req.query.status) as JournalStatus) : undefined;
    const sourceType = req.query.sourceType ? String(req.query.sourceType) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';

    const where: any = {};
    if (status) where.status = status;
    if (sourceType) where.sourceType = sourceType;
    if (search) {
      where.OR = [
        { entryNumber: { contains: search } },
        { description: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.journalEntry.findMany({
        where,
        include: {
          lines: { include: { coaAccount: { select: { id: true, code: true, name: true, type: true } } } },
          createdBy: { select: { id: true, username: true, fullName: true } },
          postedBy: { select: { id: true, username: true, fullName: true } },
          donation: { select: { id: true, receiptNumber: true, totalAmount: true, paymentChannel: { select: { id: true, code: true, name: true, group: true } }, bankAccount: { select: { id: true, bankName: true, accountNumber: true } } } },
        },
        orderBy: [{ entryDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.journalEntry.count({ where }),
    ]);

    res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

router.get('/journals/:id', requirePermission('journal.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await prisma.journalEntry.findUniqueOrThrow({
      where: { id },
      include: {
        lines: { include: { coaAccount: true } },
        createdBy: { select: { id: true, username: true, fullName: true } },
        postedBy: { select: { id: true, username: true, fullName: true } },
        donation: { select: { id: true, receiptNumber: true, totalAmount: true, status: true, paymentChannel: { select: { id: true, code: true, name: true, group: true } }, bankAccount: { select: { id: true, bankName: true, accountNumber: true } } } },
      },
    });
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// Manual journal create (draft)
router.post('/journals', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const body = z
      .object({
        entryDate: z.string().min(1),
        description: z.string().max(300).optional().nullable(),
        lines: z
          .array(
            z.object({
              coaAccountId: z.coerce.number().int().positive(),
              debit: z.coerce.number().min(0).default(0),
              credit: z.coerce.number().min(0).default(0),
              description: z.string().max(250).optional().nullable(),
            })
          )
          .min(2),
      })
      .parse(req.body);

    const totalDebit = body.lines.reduce((s, l) => s + Number(l.debit), 0);
    const totalCredit = body.lines.reduce((s, l) => s + Number(l.credit), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      res.status(400).json({ message: 'Total debit dan kredit harus seimbang' });
      return;
    }

    const entryNumber = `JRN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;
    const created = await prisma.journalEntry.create({
      data: {
        entryNumber,
        entryDate: new Date(body.entryDate),
        description: body.description ?? null,
        status: JournalStatus.DRAFT,
        sourceType: 'MANUAL',
        createdById: req.user!.id,
        lines: {
          create: body.lines.map((l) => ({
            coaAccountId: l.coaAccountId,
            debit: l.debit,
            credit: l.credit,
            description: l.description ?? null,
          })),
        },
      },
      include: { lines: { include: { coaAccount: true } } },
    });
    await recordAudit({ req, action: 'CREATE_JOURNAL', entityType: 'JournalEntry', entityId: created.id, summary: `Buat jurnal manual ${created.entryNumber}` });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/journals/:id/post', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.journalEntry.findUniqueOrThrow({ where: { id } });
    if (existing.status !== JournalStatus.DRAFT) {
      res.status(400).json({ message: `Hanya jurnal DRAFT yang dapat diposting (status saat ini: ${existing.status})` });
      return;
    }
    const updated = await prisma.journalEntry.update({
      where: { id },
      data: { status: JournalStatus.POSTED, postedById: req.user!.id, postedAt: new Date() },
      include: { lines: { include: { coaAccount: true } } },
    });
    await recordAudit({ req, action: 'POST_JOURNAL', entityType: 'JournalEntry', entityId: id, summary: `Posting jurnal ${updated.entryNumber}` });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.patch('/journals/:id/void', requirePermission('journal.post'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.journalEntry.findUniqueOrThrow({ where: { id } });
    if (existing.status === JournalStatus.VOIDED) {
      res.status(400).json({ message: 'Jurnal sudah void' });
      return;
    }
    const updated = await prisma.journalEntry.update({
      where: { id },
      data: { status: JournalStatus.VOIDED, voidedAt: new Date() },
    });
    await recordAudit({ req, action: 'VOID_JOURNAL', entityType: 'JournalEntry', entityId: id, summary: `Void jurnal ${updated.entryNumber}` });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ---------- BUKU BESAR / GENERAL LEDGER ----------
router.get('/ledger/summary', requirePermission('journal.view'), async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;
    const dateFilter: any = {};
    if (from) dateFilter.gte = from;
    if (to) dateFilter.lte = to;

    const accounts = await prisma.coaAccount.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });

    const priorWhere: any = { journalEntry: { status: JournalStatus.POSTED } };
    if (from) priorWhere.journalEntry.entryDate = { lt: from };

    const rangeWhere: any = { journalEntry: { status: JournalStatus.POSTED } };
    if (from || to) rangeWhere.journalEntry.entryDate = {};
    if (from) rangeWhere.journalEntry.entryDate.gte = from;
    if (to) rangeWhere.journalEntry.entryDate.lte = to;

    const [priorLines, rangeLines] = await Promise.all([
      from ? prisma.journalLine.findMany({ where: priorWhere }) : Promise.resolve([]),
      prisma.journalLine.findMany({ where: rangeWhere }),
    ]);

    const priorMap = new Map<number, { debit: number; credit: number }>();
    for (const l of priorLines) {
      const cur = priorMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      priorMap.set(l.coaAccountId, cur);
    }
    const rangeMap = new Map<number, { debit: number; credit: number }>();
    for (const l of rangeLines) {
      const cur = rangeMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      rangeMap.set(l.coaAccountId, cur);
    }

    const items = accounts.map((acc) => {
      const prior = priorMap.get(acc.id) || { debit: 0, credit: 0 };
      const priorMovement =
        acc.normalBalance === 'DEBIT' ? prior.debit - prior.credit : prior.credit - prior.debit;
      const opening = Number(acc.openingBalance) + priorMovement;
      const range = rangeMap.get(acc.id) || { debit: 0, credit: 0 };
      const movement =
        acc.normalBalance === 'DEBIT' ? range.debit - range.credit : range.credit - range.debit;
      const closing = opening + movement;
      return {
        coaAccountId: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        normalBalance: acc.normalBalance,
        openingBalance: opening,
        debit: range.debit,
        credit: range.credit,
        closingBalance: closing,
      };
    });

    res.json({ items, from: from?.toISOString() ?? null, to: to?.toISOString() ?? null });
  } catch (err) {
    next(err);
  }
});

router.get('/ledger/:coaAccountId', requirePermission('journal.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.coaAccountId);
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;

    const account = await prisma.coaAccount.findUniqueOrThrow({ where: { id } });

    const priorAgg = await prisma.journalLine.aggregate({
      where: {
        coaAccountId: id,
        journalEntry: {
          status: JournalStatus.POSTED,
          ...(from ? { entryDate: { lt: from } } : {}),
        },
      },
      _sum: { debit: true, credit: true },
    });
    const priorDebit = Number(priorAgg._sum.debit || 0);
    const priorCredit = Number(priorAgg._sum.credit || 0);
    const priorMovement =
      account.normalBalance === 'DEBIT' ? priorDebit - priorCredit : priorCredit - priorDebit;
    let running = Number(account.openingBalance) + priorMovement;

    const lines = await prisma.journalLine.findMany({
      where: {
        coaAccountId: id,
        journalEntry: {
          status: JournalStatus.POSTED,
          ...(from || to
            ? {
                entryDate: {
                  ...(from ? { gte: from } : {}),
                  ...(to ? { lte: to } : {}),
                },
              }
            : {}),
        },
      },
      include: {
        journalEntry: {
          select: { id: true, entryNumber: true, entryDate: true, description: true, sourceType: true },
        },
      },
      orderBy: [{ journalEntry: { entryDate: 'asc' } }, { journalEntry: { id: 'asc' } }, { id: 'asc' }],
    });

    const items = lines.map((l) => {
      const debit = Number(l.debit);
      const credit = Number(l.credit);
      const movement = account.normalBalance === 'DEBIT' ? debit - credit : credit - debit;
      running += movement;
      return {
        id: l.id,
        journalEntryId: l.journalEntry.id,
        entryNumber: l.journalEntry.entryNumber,
        entryDate: l.journalEntry.entryDate,
        description: l.description || l.journalEntry.description || '-',
        sourceType: l.journalEntry.sourceType,
        debit,
        credit,
        balance: running,
      };
    });

    const totalDebit = items.reduce((s, i) => s + i.debit, 0);
    const totalCredit = items.reduce((s, i) => s + i.credit, 0);

    res.json({
      account: {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        normalBalance: account.normalBalance,
        openingBalance: Number(account.openingBalance),
      },
      from: from?.toISOString() ?? null,
      to: to?.toISOString() ?? null,
      openingBalance: Number(account.openingBalance) + priorMovement,
      totalDebit,
      totalCredit,
      closingBalance: running,
      items,
    });
  } catch (err) {
    next(err);
  }
});

// ---------- LAPORAN LAZ (PSAK 109) ----------
router.get('/reports/summary', requirePermission('finance.view'), async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;

    const donationDateFilter: any = {};
    if (from) donationDateFilter.gte = from;
    if (to) donationDateFilter.lte = to;

    const donationItems = await prisma.donationItem.findMany({
      where: {
        donation: {
          status: { not: 'VOID' },
          ...(from || to ? { donationDate: donationDateFilter } : {}),
        },
      },
      include: { fundType: true },
    });

    const byFundType = new Map<number, { fundTypeId: number; fundTypeCode: string; fundTypeName: string; category: string; amount: number }>();
    const byCategory = new Map<string, number>();
    let totalReceipts = 0;
    for (const it of donationItems) {
      const amt = Number(it.amount);
      totalReceipts += amt;
      const ft = it.fundType;
      const cur = byFundType.get(ft.id) || {
        fundTypeId: ft.id,
        fundTypeCode: ft.code,
        fundTypeName: ft.name,
        category: ft.category,
        amount: 0,
      };
      cur.amount += amt;
      byFundType.set(ft.id, cur);
      byCategory.set(ft.category, (byCategory.get(ft.category) || 0) + amt);
    }

    const journalDateFilter: any = {};
    if (from) journalDateFilter.gte = from;
    if (to) journalDateFilter.lte = to;

    const expenseLines = await prisma.journalLine.findMany({
      where: {
        coaAccount: { type: CoaAccountType.EXPENSE },
        journalEntry: {
          status: JournalStatus.POSTED,
          ...(from || to ? { entryDate: journalDateFilter } : {}),
        },
      },
      include: { coaAccount: true },
    });

    const byExpense = new Map<number, { coaAccountId: number; code: string; name: string; amount: number }>();
    let totalExpenses = 0;
    for (const l of expenseLines) {
      const amt = Number(l.debit) - Number(l.credit);
      totalExpenses += amt;
      const cur = byExpense.get(l.coaAccountId) || {
        coaAccountId: l.coaAccountId,
        code: l.coaAccount.code,
        name: l.coaAccount.name,
        amount: 0,
      };
      cur.amount += amt;
      byExpense.set(l.coaAccountId, cur);
    }

    res.json({
      from: from?.toISOString() ?? null,
      to: to?.toISOString() ?? null,
      receiptsByFundType: [...byFundType.values()].sort((a, b) => b.amount - a.amount),
      receiptsByCategory: [...byCategory.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      expensesByAccount: [...byExpense.values()].sort((a, b) => b.amount - a.amount),
      totals: { receipts: totalReceipts, expenses: totalExpenses },
    });
  } catch (err) {
    next(err);
  }
});

// ---------- LAPORAN POSISI KEUANGAN (NERACA) ----------
router.get('/reports/balance-sheet', requirePermission('finance.view'), async (req, res, next) => {
  try {
    const to = req.query.to ? new Date(String(req.query.to)) : new Date();
    const accounts = await prisma.coaAccount.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
    const lines = await prisma.journalLine.findMany({
      where: { journalEntry: { status: JournalStatus.POSTED, entryDate: { lte: to } } },
    });
    const moveMap = new Map<number, { debit: number; credit: number }>();
    for (const l of lines) {
      const cur = moveMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      moveMap.set(l.coaAccountId, cur);
    }
    const balanceOf = (acc: any) => {
      const m = moveMap.get(acc.id) || { debit: 0, credit: 0 };
      const movement = acc.normalBalance === 'DEBIT' ? m.debit - m.credit : m.credit - m.debit;
      return Number(acc.openingBalance) + movement;
    };
    const assets = accounts.filter((a) => a.type === 'ASSET').map((a) => ({ code: a.code, name: a.name, balance: balanceOf(a) }));
    const liabilities = accounts.filter((a) => a.type === 'LIABILITY').map((a) => ({ code: a.code, name: a.name, balance: balanceOf(a) }));
    const equity = accounts.filter((a) => a.type === 'EQUITY').map((a) => ({ code: a.code, name: a.name, balance: balanceOf(a) }));
    const revenue = accounts.filter((a) => a.type === 'REVENUE').map((a) => ({ code: a.code, name: a.name, balance: balanceOf(a) }));
    const expense = accounts.filter((a) => a.type === 'EXPENSE').map((a) => ({ code: a.code, name: a.name, balance: balanceOf(a) }));
    const totalRevenue = revenue.reduce((s, a) => s + a.balance, 0);
    const totalExpense = expense.reduce((s, a) => s + a.balance, 0);
    const netIncome = totalRevenue - totalExpense;
    const totalAssets = assets.reduce((s, a) => s + a.balance, 0);
    const totalLiabilities = liabilities.reduce((s, a) => s + a.balance, 0);
    const totalEquity = equity.reduce((s, a) => s + a.balance, 0) + netIncome;
    res.json({
      to: to.toISOString(),
      assets,
      liabilities,
      equity,
      revenue,
      expense,
      totals: { assets: totalAssets, liabilities: totalLiabilities, equity: totalEquity, revenue: totalRevenue, expense: totalExpense, netIncome },
    });
  } catch (err) {
    next(err);
  }
});

// ---------- LAPORAN PENGHASILAN KOMPREHENSIF ----------
router.get('/reports/income', requirePermission('finance.view'), async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : new Date();
    const accounts = await prisma.coaAccount.findMany({
      where: { isActive: true, type: { in: [CoaAccountType.REVENUE, CoaAccountType.EXPENSE] } },
      orderBy: { code: 'asc' },
    });
    const lines = await prisma.journalLine.findMany({
      where: {
        coaAccount: { type: { in: [CoaAccountType.REVENUE, CoaAccountType.EXPENSE] } },
        journalEntry: {
          status: JournalStatus.POSTED,
          entryDate: { ...(from ? { gte: from } : {}), lte: to },
        },
      },
    });
    const moveMap = new Map<number, { debit: number; credit: number }>();
    for (const l of lines) {
      const cur = moveMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      moveMap.set(l.coaAccountId, cur);
    }
    const revenue = accounts
      .filter((a) => a.type === 'REVENUE')
      .map((a) => {
        const m = moveMap.get(a.id) || { debit: 0, credit: 0 };
        const amount = a.normalBalance === 'CREDIT' ? m.credit - m.debit : m.debit - m.credit;
        return { code: a.code, name: a.name, amount };
      });
    const expense = accounts
      .filter((a) => a.type === 'EXPENSE')
      .map((a) => {
        const m = moveMap.get(a.id) || { debit: 0, credit: 0 };
        const amount = a.normalBalance === 'DEBIT' ? m.debit - m.credit : m.credit - m.debit;
        return { code: a.code, name: a.name, amount };
      });
    const totalRevenue = revenue.reduce((s, a) => s + a.amount, 0);
    const totalExpense = expense.reduce((s, a) => s + a.amount, 0);
    res.json({
      from: from?.toISOString() ?? null,
      to: to.toISOString(),
      revenue,
      expense,
      totals: { revenue: totalRevenue, expense: totalExpense, netIncome: totalRevenue - totalExpense },
    });
  } catch (err) {
    next(err);
  }
});

// ---------- LAPORAN ARUS KAS ----------
router.get('/reports/cash-flow', requirePermission('finance.view'), async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : new Date();
    const accounts = await prisma.coaAccount.findMany({
      where: { isActive: true, type: 'ASSET' },
      orderBy: { code: 'asc' },
    });
    const cashAccounts = accounts.filter((a) => a.code === '1101' || a.code === '1102' || /kas|bank/i.test(a.name));
    const priorLines = from
      ? await prisma.journalLine.findMany({
          where: { coaAccountId: { in: cashAccounts.map((a) => a.id) }, journalEntry: { status: JournalStatus.POSTED, entryDate: { lt: from } } },
        })
      : [];
    const rangeLines = await prisma.journalLine.findMany({
      where: {
        coaAccountId: { in: cashAccounts.map((a) => a.id) },
        journalEntry: { status: JournalStatus.POSTED, entryDate: { ...(from ? { gte: from } : {}), lte: to } },
      },
    });
    const priorMap = new Map<number, { debit: number; credit: number }>();
    for (const l of priorLines) {
      const cur = priorMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      priorMap.set(l.coaAccountId, cur);
    }
    const rangeMap = new Map<number, { debit: number; credit: number }>();
    for (const l of rangeLines) {
      const cur = rangeMap.get(l.coaAccountId) || { debit: 0, credit: 0 };
      cur.debit += Number(l.debit);
      cur.credit += Number(l.credit);
      rangeMap.set(l.coaAccountId, cur);
    }
    const items = cashAccounts.map((a) => {
      const prior = priorMap.get(a.id) || { debit: 0, credit: 0 };
      const opening = Number(a.openingBalance) + (prior.debit - prior.credit);
      const range = rangeMap.get(a.id) || { debit: 0, credit: 0 };
      const receipts = range.debit;
      const payments = range.credit;
      const closing = opening + receipts - payments;
      return { code: a.code, name: a.name, opening, receipts, payments, closing };
    });
    const totals = items.reduce(
      (s, i) => ({ opening: s.opening + i.opening, receipts: s.receipts + i.receipts, payments: s.payments + i.payments, closing: s.closing + i.closing }),
      { opening: 0, receipts: 0, payments: 0, closing: 0 }
    );
    res.json({ from: from?.toISOString() ?? null, to: to.toISOString(), items, totals });
  } catch (err) {
    next(err);
  }
});

export default router;""
