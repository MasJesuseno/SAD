import { Router } from 'express';
import nodemailer, { type Transporter } from 'nodemailer';
import { z } from 'zod';
import { DonationStatus, EmailBatchStatus, EmailItemStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { formatRupiah } from '../../utils/helpers';
import { fmtLongIdDate, generateDonorStatementPdf } from '../../utils/donorStatementPdf';
import { generateDonationReceiptPdf } from '../../utils/donationReceiptPdf';

const router = Router();
router.use(authenticate);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEFAULT_EMAIL_SUBJECT = 'Laporan Donasi Periode {periode} — {nama_organisasi}';
const DEFAULT_EMAIL_BODY = `Assalamu'alaikum warahmatullahi wabarakatuh,

Yth. Bapak/Ibu/Sdr/i {nama_donatur} (ID Donatur: {kode_donatur}),

Terlampir kami sampaikan Laporan Donasi Anda untuk periode {periode} dengan total donasi sebesar {total_donasi} ({jumlah_transaksi} transaksi).

Jazaakumullah Khairan Katsiran atas kepercayaan dan amanah sedekah (zakat, infak, shodaqoh, waqaf) yang telah ditunaikan melalui {nama_organisasi}. Semoga Allah SWT melipatgandakan pahala dan keberkahan bagi Bapak/Ibu beserta keluarga.

Apabila terdapat ketidaksesuaian data, mohon kesediaannya untuk menghubungi layanan Customer Service kami.

Wassalamu'alaikum warahmatullahi wabarakatuh,
{nama_organisasi}`;

const DEFAULT_RECEIPT_SUBJECT = 'Kuitansi Donasi #{no_kuitansi} — {nama_organisasi}';
const DEFAULT_RECEIPT_BODY = `Assalamu'alaikum warahmatullahi wabarakatuh,

Yth. Bapak/Ibu/Sdr/i {nama_donatur} (ID Donatur: {kode_donatur}),

Jazaakumullah Khairan Katsiran atas amanah donasi yang telah Bapak/Ibu tunaikan pada tanggal {tanggal_donasi} dengan nomor kuitansi {no_kuitansi}:

{rincian_donasi}

Total Donasi : {total_donasi} ({terbilang})

Terlampir kami kirimkan Kuitansi / Bukti Setor Zakat (BSZ) digital dalam format PDF sebagai arsip resmi Anda. Semoga Allah SWT memberikan pahala atas apa yang telah ditunaikan, menjadikannya penyuci harta, dan melimpahkan keberkahan atas sisa harta yang dimiliki.

Wassalamu'alaikum warahmatullahi wabarakatuh,
{nama_organisasi}`;

const runningBatches = new Set<number>();

function isValidEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return EMAIL_REGEX.test(email.trim());
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function interpolateTemplate(
  template: string,
  vars: {
    nama_donatur: string;
    kode_donatur: string;
    periode: string;
    total_donasi: string;
    jumlah_transaksi: string;
    nama_organisasi: string;
  }
): string {
  return template
    .replace(/\{nama_donatur\}/gi, vars.nama_donatur)
    .replace(/\{kode_donatur\}/gi, vars.kode_donatur)
    .replace(/\{periode\}/gi, vars.periode)
    .replace(/\{total_donasi\}/gi, vars.total_donasi)
    .replace(/\{jumlah_transaksi\}/gi, vars.jumlah_transaksi)
    .replace(/\{nama_organisasi\}/gi, vars.nama_organisasi);
}

function interpolateReceiptTemplate(
  template: string,
  vars: {
    nama_donatur: string;
    kode_donatur: string;
    no_kuitansi: string;
    tanggal_donasi: string;
    rincian_donasi: string;
    total_donasi: string;
    terbilang: string;
    nama_organisasi: string;
  }
): string {
  return template
    .replace(/\{nama_donatur\}/gi, vars.nama_donatur)
    .replace(/\{kode_donatur\}/gi, vars.kode_donatur)
    .replace(/\{no_kuitansi\}/gi, vars.no_kuitansi)
    .replace(/\{tanggal_donasi\}/gi, vars.tanggal_donasi)
    .replace(/\{rincian_donasi\}/gi, vars.rincian_donasi)
    .replace(/\{total_donasi\}/gi, vars.total_donasi)
    .replace(/\{terbilang\}/gi, vars.terbilang)
    .replace(/\{nama_organisasi\}/gi, vars.nama_organisasi);
}

function buildHtmlEmail(plainBody: string, orgName: string, subject: string): string {
  const htmlParagraphs = escapeHtml(plainBody).replace(/\r?\n/g, '<br/>');
  return `<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#ea580c;padding:18px 24px;color:#ffffff;">
      <div style="font-size:16px;font-weight:700;">${escapeHtml(orgName)}</div>
      <div style="font-size:12px;opacity:0.9;margin-top:2px;">${escapeHtml(subject)}</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.65;color:#1e293b;">
      ${htmlParagraphs}
    </div>
    <div style="background:#fff7ed;border-top:1px solid #fed7aa;padding:14px 24px;font-size:11px;color:#9a3412;">
      Email ini dikirim otomatis oleh Sistem Manajemen Donasi ${escapeHtml(orgName)}. Mohon simpan lampiran PDF sebagai arsip donasi Anda.
    </div>
  </div>
</body>
</html>`;
}

async function getOrCreateEmailSettings() {
  let settings = await prisma.emailSetting.findUnique({ where: { id: 1 } });
  if (!settings) {
    settings = await prisma.emailSetting.create({
      data: {
        id: 1,
        defaultSubject: DEFAULT_EMAIL_SUBJECT,
        defaultBody: DEFAULT_EMAIL_BODY,
        receiptSubject: DEFAULT_RECEIPT_SUBJECT,
        receiptBody: DEFAULT_RECEIPT_BODY,
      },
    });
  }
  return settings;
}

function createTransporter(cfg: {
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser?: string | null;
  smtpPass?: string | null;
}, pooled = false) {
  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure,
    ...(cfg.smtpUser
      ? {
          auth: {
            user: cfg.smtpUser,
            pass: cfg.smtpPass || '',
          },
        }
      : {}),
    ...(pooled ? { pool: true, maxConnections: 1, maxMessages: Infinity } : {}),
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processEmailBatch(batchId: number) {
  if (runningBatches.has(batchId)) return;
  runningBatches.add(batchId);

  let transporter: Transporter | null = null;
  try {
    const [batch, settings, org] = await Promise.all([
      prisma.emailBatch.findUnique({ where: { id: batchId } }),
      getOrCreateEmailSettings(),
      prisma.organizationSetting.findUnique({ where: { id: 1 } }),
    ]);

    if (!batch) return;
    if (!settings.smtpHost || !settings.fromEmail) {
      await prisma.emailBatch.update({
        where: { id: batchId },
        data: { status: EmailBatchStatus.FAILED, finishedAt: new Date() },
      });
      return;
    }

    await prisma.emailBatch.update({
      where: { id: batchId },
      data: { status: EmailBatchStatus.RUNNING, startedAt: batch.startedAt ?? new Date(), finishedAt: null },
    });

    const pendingItems = await prisma.emailBatchItem.findMany({
      where: { batchId, status: EmailItemStatus.PENDING },
      orderBy: { id: 'asc' },
    });

    let fundTypeIds: number[] = [];
    if (batch.fundTypeIdsJson) {
      try {
        const parsed = JSON.parse(batch.fundTypeIdsJson);
        if (Array.isArray(parsed)) fundTypeIds = parsed.map(Number).filter((n) => Number.isFinite(n) && n > 0);
      } catch {
        fundTypeIds = [];
      }
    }

    const dateFromStr = batch.dateFrom.toISOString().slice(0, 10);
    const dateToStr = batch.dateTo.toISOString().slice(0, 10);
    const orgName = org?.organizationName || settings.fromName || 'LAZISMU';
    const fromHeader = settings.fromName ? `"${settings.fromName.replace(/"/g, '')}" <${settings.fromEmail}>` : settings.fromEmail;
    const delayMs = Math.min(Math.max(settings.delayMs || 1000, 200), 10000);

    transporter = createTransporter(
      {
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpSecure: settings.smtpSecure,
        smtpUser: settings.smtpUser,
        smtpPass: settings.smtpPass,
      },
      true
    );

    for (let i = 0; i < pendingItems.length; i++) {
      const item = pendingItems[i];
      try {
        const pdf = await generateDonorStatementPdf(item.donorId, {
          dateFrom: dateFromStr,
          dateTo: dateToStr,
          fundTypeIds: fundTypeIds.length > 0 ? fundTypeIds : undefined,
        });

        const vars = {
          nama_donatur: item.donorName,
          kode_donatur: item.donorCode,
          periode: pdf.periodLabel,
          total_donasi: formatRupiah(pdf.totalAmount),
          jumlah_transaksi: String(pdf.donationCount),
          nama_organisasi: orgName,
        };

        const subject = interpolateTemplate(batch.subjectTemplate, vars);
        const plainBody = interpolateTemplate(batch.bodyTemplate, vars);
        const htmlBody = buildHtmlEmail(plainBody, orgName, subject);

        const info = await transporter.sendMail({
          from: fromHeader,
          ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
          to: item.recipientEmail,
          subject,
          text: plainBody,
          html: htmlBody,
          attachments: [
            {
              filename: pdf.filename,
              content: pdf.buffer,
              contentType: 'application/pdf',
            },
          ],
        });

        await prisma.emailBatchItem.update({
          where: { id: item.id },
          data: {
            status: EmailItemStatus.SENT,
            messageId: info.messageId ? String(info.messageId).slice(0, 200) : null,
            errorMessage: null,
            sentAt: new Date(),
          },
        });
      } catch (sendErr: any) {
        const msg = (sendErr?.message || 'Gagal mengirim email').slice(0, 490);
        await prisma.emailBatchItem.update({
          where: { id: item.id },
          data: {
            status: EmailItemStatus.FAILED,
            errorMessage: msg,
          },
        });
      }

      // Refresh counters setiap selesai 1 penerima agar progress bar real-time akurat
      const [sentCount, failedCount] = await Promise.all([
        prisma.emailBatchItem.count({ where: { batchId, status: EmailItemStatus.SENT } }),
        prisma.emailBatchItem.count({ where: { batchId, status: EmailItemStatus.FAILED } }),
      ]);
      await prisma.emailBatch.update({
        where: { id: batchId },
        data: { sentCount, failedCount },
      });

      if (i < pendingItems.length - 1) {
        await sleep(delayMs);
      }
    }

    await prisma.emailBatch.update({
      where: { id: batchId },
      data: { status: EmailBatchStatus.COMPLETED, finishedAt: new Date() },
    });
  } catch (err) {
    console.error(`Error processing EmailBatch #${batchId}:`, err);
    await prisma.emailBatch
      .update({
        where: { id: batchId },
        data: { status: EmailBatchStatus.FAILED, finishedAt: new Date() },
      })
      .catch(() => {});
  } finally {
    if (transporter) {
      try {
        transporter.close();
      } catch {
        // ignore
      }
    }
    runningBatches.delete(batchId);
  }
}

// ============================================================
// 1. PENGATURAN SMTP & TEMPLATE EMAIL
// ============================================================

// Konfigurasi ringkas & aman (tanpa kredensial SMTP) untuk halaman Email Laporan Donasi Massal
router.get('/config', requirePermission('email_reports.view'), async (_req, res, next) => {
  try {
    const s = await getOrCreateEmailSettings();
    res.json({
      isConfigured: Boolean(s.smtpHost && s.fromEmail),
      fromName: s.fromName,
      defaultSubject: s.defaultSubject || DEFAULT_EMAIL_SUBJECT,
      defaultBody: s.defaultBody || DEFAULT_EMAIL_BODY,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requirePermission('system.settings'), async (_req, res, next) => {
  try {
    const s = await getOrCreateEmailSettings();
    res.json({
      id: s.id,
      smtpHost: s.smtpHost || '',
      smtpPort: s.smtpPort,
      smtpSecure: s.smtpSecure,
      smtpUser: s.smtpUser || '',
      hasPassword: Boolean(s.smtpPass),
      fromName: s.fromName,
      fromEmail: s.fromEmail || '',
      replyTo: s.replyTo || '',
      delayMs: s.delayMs,
      defaultSubject: s.defaultSubject || DEFAULT_EMAIL_SUBJECT,
      defaultBody: s.defaultBody || DEFAULT_EMAIL_BODY,
      receiptSubject: s.receiptSubject || DEFAULT_RECEIPT_SUBJECT,
      receiptBody: s.receiptBody || DEFAULT_RECEIPT_BODY,
      isConfigured: Boolean(s.smtpHost && s.fromEmail),
      updatedAt: s.updatedAt,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requirePermission('system.settings'), async (req, res, next) => {
  try {
    const body = z
      .object({
        smtpHost: z.string().max(150).optional().nullable(),
        smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
        smtpSecure: z.boolean().default(false),
        smtpUser: z.string().max(150).optional().nullable(),
        smtpPass: z.string().max(255).optional().nullable(),
        clearPassword: z.boolean().optional(),
        fromName: z.string().min(1).max(120).default('LAZISMU'),
        fromEmail: z.string().max(150).optional().nullable(),
        replyTo: z.string().max(150).optional().nullable(),
        delayMs: z.coerce.number().int().min(200).max(10000).default(1000),
        defaultSubject: z.string().min(3).max(250).default(DEFAULT_EMAIL_SUBJECT),
        defaultBody: z.string().max(5000).optional().nullable(),
        receiptSubject: z.string().min(3).max(250).default(DEFAULT_RECEIPT_SUBJECT),
        receiptBody: z.string().max(5000).optional().nullable(),
      })
      .parse(req.body);

    const existing = await getOrCreateEmailSettings();
    let nextPass = existing.smtpPass;
    if (body.clearPassword) {
      nextPass = null;
    } else if (body.smtpPass && body.smtpPass.trim() !== '') {
      nextPass = body.smtpPass;
    }

    const updated = await prisma.emailSetting.upsert({
      where: { id: 1 },
      update: {
        smtpHost: body.smtpHost?.trim() || null,
        smtpPort: body.smtpPort,
        smtpSecure: body.smtpSecure,
        smtpUser: body.smtpUser?.trim() || null,
        smtpPass: nextPass,
        fromName: body.fromName.trim(),
        fromEmail: body.fromEmail?.trim() || null,
        replyTo: body.replyTo?.trim() || null,
        delayMs: body.delayMs,
        defaultSubject: body.defaultSubject.trim(),
        defaultBody: body.defaultBody ?? DEFAULT_EMAIL_BODY,
        receiptSubject: body.receiptSubject.trim(),
        receiptBody: body.receiptBody ?? DEFAULT_RECEIPT_BODY,
      },
      create: {
        id: 1,
        smtpHost: body.smtpHost?.trim() || null,
        smtpPort: body.smtpPort,
        smtpSecure: body.smtpSecure,
        smtpUser: body.smtpUser?.trim() || null,
        smtpPass: nextPass,
        fromName: body.fromName.trim(),
        fromEmail: body.fromEmail?.trim() || null,
        replyTo: body.replyTo?.trim() || null,
        delayMs: body.delayMs,
        defaultSubject: body.defaultSubject.trim(),
        defaultBody: body.defaultBody ?? DEFAULT_EMAIL_BODY,
        receiptSubject: body.receiptSubject.trim(),
        receiptBody: body.receiptBody ?? DEFAULT_RECEIPT_BODY,
      },
    });

    await recordAudit({
      req,
      action: 'UPDATE_EMAIL_SETTINGS',
      entityType: 'EmailSetting',
      entityId: 1,
      summary: `Update pengaturan SMTP (${updated.smtpHost || '-'}) & template email laporan`,
    });

    res.json({
      id: updated.id,
      smtpHost: updated.smtpHost || '',
      smtpPort: updated.smtpPort,
      smtpSecure: updated.smtpSecure,
      smtpUser: updated.smtpUser || '',
      hasPassword: Boolean(updated.smtpPass),
      fromName: updated.fromName,
      fromEmail: updated.fromEmail || '',
      replyTo: updated.replyTo || '',
      delayMs: updated.delayMs,
      defaultSubject: updated.defaultSubject,
      defaultBody: updated.defaultBody || DEFAULT_EMAIL_BODY,
      receiptSubject: updated.receiptSubject || DEFAULT_RECEIPT_SUBJECT,
      receiptBody: updated.receiptBody || DEFAULT_RECEIPT_BODY,
      isConfigured: Boolean(updated.smtpHost && updated.fromEmail),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/settings/test-connection', requirePermission('system.settings'), async (req, res, next) => {
  try {
    const saved = await getOrCreateEmailSettings();
    const override = z
      .object({
        smtpHost: z.string().optional(),
        smtpPort: z.coerce.number().int().optional(),
        smtpSecure: z.boolean().optional(),
        smtpUser: z.string().optional(),
        smtpPass: z.string().optional(),
      })
      .parse(req.body || {});

    const host = (override.smtpHost ?? saved.smtpHost ?? '').trim();
    const port = override.smtpPort ?? saved.smtpPort ?? 587;
    const secure = override.smtpSecure ?? saved.smtpSecure ?? false;
    const user = (override.smtpUser ?? saved.smtpUser ?? '').trim() || null;
    const pass = override.smtpPass && override.smtpPass.trim() !== '' ? override.smtpPass : saved.smtpPass;

    if (!host) {
      res.status(400).json({ message: 'SMTP Host belum diisi.' });
      return;
    }

    const transporter = createTransporter({ smtpHost: host, smtpPort: port, smtpSecure: secure, smtpUser: user, smtpPass: pass });
    try {
      await transporter.verify();
      res.json({ ok: true, message: `Koneksi SMTP ke ${host}:${port} berhasil diverifikasi!` });
    } catch (verifyErr: any) {
      res.status(400).json({
        ok: false,
        message: `Koneksi SMTP gagal: ${verifyErr?.message || 'Tidak dapat terhubung ke server SMTP'}`,
      });
    }
  } catch (err) {
    next(err);
  }
});

router.post('/settings/test-send', requirePermission('system.settings'), async (req, res, next) => {
  try {
    const body = z
      .object({
        testEmail: z.string().email('Alamat email tujuan uji coba tidak valid'),
        donorId: z.coerce.number().int().positive().optional(),
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
        fundTypeIds: z.array(z.coerce.number().int().positive()).optional(),
        subjectTemplate: z.string().optional(),
        bodyTemplate: z.string().optional(),
      })
      .parse(req.body);

    const [settings, org] = await Promise.all([
      getOrCreateEmailSettings(),
      prisma.organizationSetting.findUnique({ where: { id: 1 } }),
    ]);

    if (!settings.smtpHost || !settings.fromEmail) {
      res.status(400).json({
        message: 'Pengaturan SMTP belum lengkap. Silakan lengkapi SMTP Host & Email Pengirim di menu SISTEM → Pengaturan Email (SMTP).',
      });
      return;
    }

    const orgName = org?.organizationName || settings.fromName || 'LAZISMU';
    const fromHeader = settings.fromName ? `"${settings.fromName.replace(/"/g, '')}" <${settings.fromEmail}>` : settings.fromEmail;

    const transporter = createTransporter({
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpSecure: settings.smtpSecure,
      smtpUser: settings.smtpUser,
      smtpPass: settings.smtpPass,
    });

    let subject = `[TEST] Uji Coba SMTP — ${orgName}`;
    let plainBody = `Assalamu'alaikum,\n\nIni adalah email uji coba dari sistem manajemen donasi ${orgName}. Jika Anda menerima email ini, maka konfigurasi SMTP (${settings.smtpHost}:${settings.smtpPort}) telah berfungsi dengan baik.`;
    const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];

    if (body.donorId) {
      const pdf = await generateDonorStatementPdf(body.donorId, {
        dateFrom: body.dateFrom,
        dateTo: body.dateTo,
        fundTypeIds: body.fundTypeIds && body.fundTypeIds.length > 0 ? body.fundTypeIds : undefined,
      });
      const vars = {
        nama_donatur: pdf.donorName,
        kode_donatur: pdf.donorCode,
        periode: pdf.periodLabel,
        total_donasi: formatRupiah(pdf.totalAmount),
        jumlah_transaksi: String(pdf.donationCount),
        nama_organisasi: orgName,
      };
      subject = `[TEST] ${interpolateTemplate(body.subjectTemplate || settings.defaultSubject || DEFAULT_EMAIL_SUBJECT, vars)}`;
      plainBody = interpolateTemplate(body.bodyTemplate || settings.defaultBody || DEFAULT_EMAIL_BODY, vars);
      attachments.push({
        filename: pdf.filename,
        content: pdf.buffer,
        contentType: 'application/pdf',
      });
    }

    try {
      const info = await transporter.sendMail({
        from: fromHeader,
        ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
        to: body.testEmail.trim(),
        subject,
        text: plainBody,
        html: buildHtmlEmail(plainBody, orgName, subject),
        attachments,
      });

      res.json({
        ok: true,
        messageId: info.messageId,
        message: `Email uji coba${attachments.length ? ' beserta lampiran PDF Laporan Donasi' : ''} berhasil dikirim ke ${body.testEmail}.`,
      });
    } catch (sendErr: any) {
      res.status(400).json({
        ok: false,
        message: `Gagal mengirim email uji coba: ${sendErr?.message || 'Error SMTP'}`,
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================
// 2. CARI / PREVIEW DATA DONATUR SEBELUM KIRIM MASSAL
// ============================================================

router.post('/search', requirePermission('email_reports.view'), async (req, res, next) => {
  try {
    const body = z
      .object({
        dateFrom: z.string().min(8),
        dateTo: z.string().min(8),
        fundTypeIds: z.array(z.coerce.number().int().positive()).default([]),
        branchId: z.coerce.number().int().positive().optional().nullable(),
        onlyWithEmail: z.boolean().default(false),
        search: z.string().max(120).optional(),
      })
      .parse(req.body);

    const branchId = getBranchFilter(req, body.branchId ?? undefined);
    const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE];
    const dateFrom = new Date(`${body.dateFrom}T00:00:00.000Z`);
    const dateTo = new Date(`${body.dateTo}T23:59:59.999Z`);
    const ftIds = body.fundTypeIds;
    const ftSet = ftIds.length > 0 ? new Set(ftIds) : null;

    // Ambil semua transaksi aktif dalam periode & jenis donasi terpilih (yang punya donorId)
    const donations = await prisma.donation.findMany({
      where: {
        donorId: { not: null },
        isAnonymous: false,
        status: { in: activeStatuses },
        donationDate: { gte: dateFrom, lte: dateTo },
        ...(branchId ? { branchId } : {}),
        ...(ftIds.length > 0 ? { items: { some: { fundTypeId: { in: ftIds } } } } : {}),
      },
      select: {
        id: true,
        donorId: true,
        donationDate: true,
        donor: {
          select: {
            id: true,
            donorCode: true,
            name: true,
            email: true,
            phone: true,
            branch: { select: { id: true, name: true } },
          },
        },
        items: {
          select: {
            fundTypeId: true,
            amount: true,
            fundType: { select: { name: true } },
          },
        },
      },
    });

    type DonorAgg = {
      donorId: number;
      donorCode: string;
      donorName: string;
      email: string | null;
      isEmailValid: boolean;
      phone: string | null;
      branchName: string;
      donationCount: number;
      itemCount: number;
      totalAmount: number;
      fundTypes: Set<string>;
      lastDonationDate: Date;
    };

    const map = new Map<number, DonorAgg>();

    for (const d of donations) {
      if (!d.donor || !d.donorId) continue;
      let matchingSum = 0;
      let matchingItems = 0;
      const matchedNames: string[] = [];

      for (const it of d.items) {
        if (ftSet && !ftSet.has(it.fundTypeId)) continue;
        matchingSum += Number(it.amount || 0);
        matchingItems++;
        matchedNames.push(it.fundType.name);
      }
      if (matchingItems === 0) continue;

      let entry = map.get(d.donorId);
      if (!entry) {
        entry = {
          donorId: d.donor.id,
          donorCode: d.donor.donorCode,
          donorName: d.donor.name,
          email: d.donor.email ? d.donor.email.trim() : null,
          isEmailValid: isValidEmail(d.donor.email),
          phone: d.donor.phone,
          branchName: d.donor.branch?.name || '-',
          donationCount: 0,
          itemCount: 0,
          totalAmount: 0,
          fundTypes: new Set<string>(),
          lastDonationDate: d.donationDate,
        };
        map.set(d.donorId, entry);
      }

      entry.donationCount += 1;
      entry.itemCount += matchingItems;
      entry.totalAmount += matchingSum;
      matchedNames.forEach((n) => entry!.fundTypes.add(n));
      if (d.donationDate > entry.lastDonationDate) entry.lastDonationDate = d.donationDate;
    }

    // Ambil tanggal pengiriman email terakhir per donor (jika pernah dikirimi)
    const donorIds = Array.from(map.keys());
    const lastSentMap = new Map<number, Date>();
    if (donorIds.length > 0) {
      const lastSentRows = await prisma.emailBatchItem.groupBy({
        by: ['donorId'],
        where: { donorId: { in: donorIds }, status: EmailItemStatus.SENT },
        _max: { sentAt: true },
      });
      for (const row of lastSentRows) {
        if (row._max.sentAt) lastSentMap.set(row.donorId, row._max.sentAt);
      }
    }

    const q = (body.search || '').trim().toLowerCase();
    let list = Array.from(map.values()).map((e) => ({
      donorId: e.donorId,
      donorCode: e.donorCode,
      donorName: e.donorName,
      email: e.email,
      isEmailValid: e.isEmailValid,
      phone: e.phone,
      branchName: e.branchName,
      donationCount: e.donationCount,
      itemCount: e.itemCount,
      totalAmount: e.totalAmount,
      fundTypes: Array.from(e.fundTypes),
      lastDonationDate: e.lastDonationDate,
      lastSentAt: lastSentMap.get(e.donorId) ?? null,
    }));

    if (q) {
      list = list.filter(
        (x) =>
          x.donorName.toLowerCase().includes(q) ||
          x.donorCode.toLowerCase().includes(q) ||
          (x.email || '').toLowerCase().includes(q)
      );
    }

    const allValidCount = list.filter((x) => x.isEmailValid).length;
    const allMissingCount = list.length - allValidCount;

    if (body.onlyWithEmail) {
      list = list.filter((x) => x.isEmailValid);
    }

    list.sort((a, b) => b.totalAmount - a.totalAmount);

    const totalAmount = list.reduce((s, x) => s + x.totalAmount, 0);
    const totalDonations = list.reduce((s, x) => s + x.donationCount, 0);

    res.json({
      periodLabel: `${fmtLongIdDate(new Date(`${body.dateFrom}T00:00:00`))} s/d ${fmtLongIdDate(new Date(`${body.dateTo}T00:00:00`))}`,
      summary: {
        totalDonors: list.length,
        validEmailCount: body.onlyWithEmail ? list.length : allValidCount,
        missingEmailCount: body.onlyWithEmail ? 0 : allMissingCount,
        totalAmount,
        totalDonations,
      },
      items: list,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// 3. BUAT BATCH KIRIM MASSAL, MONITOR PROGRESS & RETRY GAGAL
// ============================================================

router.post('/batches', requirePermission('email_reports.view'), requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        dateFrom: z.string().min(8),
        dateTo: z.string().min(8),
        fundTypeIds: z.array(z.coerce.number().int().positive()).default([]),
        branchId: z.coerce.number().int().positive().optional().nullable(),
        donorIds: z.array(z.coerce.number().int().positive()).min(1, 'Pilih minimal 1 donatur untuk dikirim'),
        subjectTemplate: z.string().min(3).max(250).optional(),
        bodyTemplate: z.string().min(5).max(5000).optional(),
      })
      .parse(req.body);

    const settings = await getOrCreateEmailSettings();
    if (!settings.smtpHost || !settings.fromEmail) {
      res.status(400).json({
        message: 'Pengaturan SMTP belum dikonfigurasi. Lengkapi SMTP Host & Email Pengirim di SISTEM → Pengaturan Email (SMTP) terlebih dahulu.',
      });
      return;
    }

    const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE];
    const dateFrom = new Date(`${body.dateFrom}T00:00:00.000Z`);
    const dateTo = new Date(`${body.dateTo}T23:59:59.999Z`);
    const ftSet = body.fundTypeIds.length > 0 ? new Set(body.fundTypeIds) : null;

    // Verifikasi ulang donatur & hitung ringkasan per donor
    const [donors, selectedFundTypes] = await Promise.all([
      prisma.donor.findMany({
        where: { id: { in: body.donorIds } },
        select: {
          id: true,
          donorCode: true,
          name: true,
          email: true,
          donations: {
            where: {
              status: { in: activeStatuses },
              donationDate: { gte: dateFrom, lte: dateTo },
            },
            select: {
              id: true,
              items: { select: { fundTypeId: true, amount: true } },
            },
          },
        },
      }),
      body.fundTypeIds.length > 0
        ? prisma.fundType.findMany({ where: { id: { in: body.fundTypeIds } }, select: { name: true } })
        : Promise.resolve([]),
    ]);

    const validTargets = donors
      .filter((d) => isValidEmail(d.email))
      .map((d) => {
        let amt = 0;
        let trxCount = 0;
        for (const don of d.donations) {
          let hasMatch = false;
          for (const it of don.items) {
            if (ftSet && !ftSet.has(it.fundTypeId)) continue;
            amt += Number(it.amount || 0);
            hasMatch = true;
          }
          if (hasMatch) trxCount++;
        }
        return {
          donorId: d.id,
          donorCode: d.donorCode,
          donorName: d.name,
          recipientEmail: d.email!.trim(),
          donationCount: trxCount,
          totalAmount: amt,
        };
      });

    if (validTargets.length === 0) {
      res.status(400).json({ message: 'Tidak ada donatur terpilih yang memiliki alamat email valid.' });
      return;
    }

    const fundTypeSummary =
      selectedFundTypes.length > 0
        ? selectedFundTypes.map((f) => f.name).join(', ').slice(0, 290)
        : 'Semua Jenis Donasi';

    const batch = await prisma.emailBatch.create({
      data: {
        dateFrom: new Date(`${body.dateFrom}T00:00:00.000Z`),
        dateTo: new Date(`${body.dateTo}T00:00:00.000Z`),
        fundTypeIdsJson: body.fundTypeIds.length > 0 ? JSON.stringify(body.fundTypeIds) : null,
        fundTypeSummary,
        branchId: body.branchId ?? null,
        subjectTemplate: body.subjectTemplate?.trim() || settings.defaultSubject || DEFAULT_EMAIL_SUBJECT,
        bodyTemplate: body.bodyTemplate?.trim() || settings.defaultBody || DEFAULT_EMAIL_BODY,
        status: EmailBatchStatus.QUEUED,
        totalRecipients: validTargets.length,
        createdById: req.user!.id,
        items: {
          create: validTargets.map((t) => ({
            donorId: t.donorId,
            donorCode: t.donorCode,
            donorName: t.donorName,
            recipientEmail: t.recipientEmail,
            donationCount: t.donationCount,
            totalAmount: t.totalAmount,
            status: EmailItemStatus.PENDING,
          })),
        },
      },
    });

    await recordAudit({
      req,
      action: 'CREATE_EMAIL_BATCH',
      entityType: 'EmailBatch',
      entityId: batch.id,
      summary: `Kirim email laporan donasi massal Batch #${batch.id} (${validTargets.length} donatur, ${body.dateFrom} s/d ${body.dateTo})`,
    });

    // Jalankan pengiriman di background secara non-blocking
    setImmediate(() => {
      void processEmailBatch(batch.id);
    });

    res.status(201).json(batch);
  } catch (err) {
    next(err);
  }
});

router.get('/batches', requirePermission('email_reports.view'), async (_req, res, next) => {
  try {
    const batches = await prisma.emailBatch.findMany({
      include: {
        createdBy: { select: { id: true, username: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json(batches);
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id', requirePermission('email_reports.view'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const batch = await prisma.emailBatch.findUniqueOrThrow({
      where: { id },
      include: {
        createdBy: { select: { id: true, username: true, fullName: true } },
        items: { orderBy: [{ status: 'asc' }, { id: 'asc' }] },
      },
    });
    res.json(batch);
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/retry-failed', requirePermission('email_reports.view'), requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (runningBatches.has(id)) {
      res.status(400).json({ message: 'Batch ini sedang berjalan, tunggu hingga selesai.' });
      return;
    }

    const failedCount = await prisma.emailBatchItem.count({
      where: { batchId: id, status: EmailItemStatus.FAILED },
    });
    if (failedCount === 0) {
      res.status(400).json({ message: 'Tidak ada item gagal untuk dikirim ulang pada batch ini.' });
      return;
    }

    await prisma.emailBatchItem.updateMany({
      where: { batchId: id, status: EmailItemStatus.FAILED },
      data: { status: EmailItemStatus.PENDING, errorMessage: null },
    });

    const updated = await prisma.emailBatch.update({
      where: { id },
      data: { status: EmailBatchStatus.QUEUED, failedCount: 0, finishedAt: null },
    });

    await recordAudit({
      req,
      action: 'RETRY_EMAIL_BATCH',
      entityType: 'EmailBatch',
      entityId: id,
      summary: `Kirim ulang ${failedCount} email gagal pada Batch #${id}`,
    });

    setImmediate(() => {
      void processEmailBatch(id);
    });

    res.json({ message: `Mengirim ulang ${failedCount} email gagal di background.`, batch: updated });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// 4. KIRIM EMAIL KUITANSI / BSZ PDF PER TRANSAKSI
// ============================================================

router.post('/donations/:id/send-receipt', requirePermission('donations.view'), async (req, res, next) => {
  try {
    const donationId = Number(req.params.id);
    const body = z
      .object({
        toEmail: z.string().email('Alamat email tujuan tidak valid').optional(),
      })
      .parse(req.body || {});

    const [settings, receipt] = await Promise.all([
      getOrCreateEmailSettings(),
      generateDonationReceiptPdf(donationId),
    ]);

    if (!settings.smtpHost || !settings.fromEmail) {
      res.status(400).json({
        message: 'Pengaturan SMTP belum dikonfigurasi. Lengkapi SMTP di SISTEM → Pengaturan Email (SMTP) terlebih dahulu.',
      });
      return;
    }

    const targetEmail = (body.toEmail || receipt.donorEmail || '').trim();
    if (!isValidEmail(targetEmail)) {
      res.status(400).json({
        message: 'Donatur belum memiliki alamat email valid. Masukkan alamat email tujuan secara manual.',
      });
      return;
    }

    const vars = {
      nama_donatur: receipt.donorName,
      kode_donatur: receipt.donorCode,
      no_kuitansi: receipt.receiptNumber,
      tanggal_donasi: receipt.donationDateFormatted,
      rincian_donasi: receipt.itemsSummary,
      total_donasi: formatRupiah(receipt.totalAmount),
      terbilang: receipt.terbilang,
      nama_organisasi: receipt.organizationName,
    };

    const subject = interpolateReceiptTemplate(settings.receiptSubject || DEFAULT_RECEIPT_SUBJECT, vars);
    const plainBody = interpolateReceiptTemplate(settings.receiptBody || DEFAULT_RECEIPT_BODY, vars);
    const htmlBody = buildHtmlEmail(plainBody, receipt.organizationName, subject);
    const fromHeader = settings.fromName
      ? `"${settings.fromName.replace(/"/g, '')}" <${settings.fromEmail}>`
      : settings.fromEmail;

    const transporter = createTransporter({
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpSecure: settings.smtpSecure,
      smtpUser: settings.smtpUser,
      smtpPass: settings.smtpPass,
    });

    const info = await transporter.sendMail({
      from: fromHeader,
      ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
      to: targetEmail,
      subject,
      text: plainBody,
      html: htmlBody,
      attachments: [
        {
          filename: receipt.filename,
          content: receipt.buffer,
          contentType: 'application/pdf',
        },
      ],
    });

    await recordAudit({
      req,
      action: 'SEND_RECEIPT_EMAIL',
      entityType: 'Donation',
      entityId: donationId,
      summary: `Kirim email Kuitansi ${receipt.receiptNumber} ke ${targetEmail}`,
    });

    res.json({
      ok: true,
      messageId: info.messageId,
      message: `Kuitansi ${receipt.receiptNumber} berhasil dikirim ke ${targetEmail}.`,
    });
  } catch (err: any) {
    if (err?.message?.includes('VOID')) {
      res.status(400).json({ message: err.message });
      return;
    }
    next(err);
  }
});

export default router;
