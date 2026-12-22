import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import nodemailer, { type Transporter } from 'nodemailer';
import { z } from 'zod';
import { DonationStatus, EmailBatchStatus, EmailBatchType, EmailItemStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate, getBranchFilter, requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../middleware/audit';
import { ensureUploadDir } from '../../utils/uploadDirs';
import { formatRupiah } from '../../utils/helpers';
import { fmtLongIdDate, generateDonorStatementPdf } from '../../utils/donorStatementPdf';
import { generateDonationReceiptPdf } from '../../utils/donationReceiptPdf';
import { buildUnsubscribeUrl } from '../../utils/unsubscribe';

const router = Router();
router.use(authenticate);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Folder penyimpanan banner & lampiran Email Kampanye (diakses publik via /uploads)
const campaignUploadsDir = path.resolve(__dirname, '../../../uploads/email-campaign');
ensureUploadDir(campaignUploadsDir);
const CAMPAIGN_URL_PREFIX = '/uploads/email-campaign/';
// Content-ID format email-like sesuai rekomendasi Nodemailer/Gmail
const CAMPAIGN_BANNER_CID = 'campaign-banner@lazismu.org';

const BANNER_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const ATTACHMENT_EXT = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip', '.jpg', '.jpeg', '.png', '.webp', '.txt',
];

const campaignUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, campaignUploadsDir),
    filename: (req, file, cb) => {
      const kind = (req.query.kind === 'banner' ? 'banner' : 'lampiran') as string;
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
      const safe = `campaign-${kind}-${req.user?.id ?? 'u'}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext || '.bin'}`;
      cb(null, safe);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const kind = req.query.kind === 'banner' ? 'banner' : 'attachment';
    if (kind === 'banner') {
      if (!BANNER_EXT.includes(ext) || !String(file.mimetype).startsWith('image/')) {
        cb(new Error('Banner harus berupa gambar JPG, PNG, WEBP, atau GIF (maks. 10 MB)'));
        return;
      }
    } else if (!ATTACHMENT_EXT.includes(ext)) {
      cb(new Error('Lampiran harus berupa PDF, Word, Excel, PowerPoint, ZIP, gambar, atau TXT (maks. 10 MB)'));
      return;
    }
    cb(null, true);
  },
});

/**
 * Ubah URL /uploads/email-campaign/<file> menjadi path absolut yang aman.
 * Tolak path traversal dan file di luar folder email-campaign.
 */
/**
 * Tentukan URL publik aplikasi untuk gambar banner yang dimuat Gmail dari internet.
 * Prioritas: pengaturan URL Publik Aplikasi, lalu base URL dari browser (origin).
 */
function resolvePublicBase(...candidates: Array<string | null | undefined>): string | null {
  for (const c of candidates) {
    if (!c) continue;
    const v = c.trim().replace(/\/+$/, '');
    if (/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(v)) return v;
  }
  return null;
}

function resolveCampaignAsset(url: string): { absPath: string; filename: string } | null {
  if (!url || typeof url !== 'string') return null;
  if (!url.startsWith(CAMPAIGN_URL_PREFIX)) return null;
  const rel = url.slice(CAMPAIGN_URL_PREFIX.length);
  if (!rel || rel.includes('/') || rel.includes('\\') || rel.includes('..')) return null;
  const absPath = path.resolve(campaignUploadsDir, rel);
  if (!absPath.startsWith(campaignUploadsDir + path.sep)) return null;
  if (!fs.existsSync(absPath)) return null;
  return { absPath, filename: rel };
}

function buildCampaignHtml(opts: {
  plainBody: string;
  orgName: string;
  subject: string;
  bannerSrc?: string | null;
  unsubscribeUrl?: string | null;
}): string {
  const htmlParagraphs = escapeHtml(opts.plainBody).replace(/\r?\n/g, '<br/>');
  const bannerHtml = opts.bannerSrc
    ? `<div style="padding:0;"><img src="${escapeHtml(opts.bannerSrc)}" alt="Banner" style="display:block;width:100%;max-width:600px;height:auto;border:0;" /></div>`
    : '';
  return `<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#ea580c;padding:18px 24px;color:#ffffff;">
      <div style="font-size:16px;font-weight:700;">${escapeHtml(opts.orgName)}</div>
      <div style="font-size:12px;opacity:0.9;margin-top:2px;">${escapeHtml(opts.subject)}</div>
    </div>
    ${bannerHtml}
    <div style="padding:24px;font-size:14px;line-height:1.65;color:#1e293b;">
      ${htmlParagraphs}
    </div>
    <div style="background:#fff7ed;border-top:1px solid #fed7aa;padding:14px 24px;font-size:11px;color:#9a3412;">
      Email ini dikirim oleh ${escapeHtml(opts.orgName)}.${opts.unsubscribeUrl ? ` Jika Anda tidak ingin menerima email lagi, <a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:#9a3412;">berhenti berlangganan di sini</a>.` : ''}
    </div>
  </div>
</body>
</html>`;
}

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
    let campaignIds: number[] = [];
    if (batch.campaignIdsJson) {
      try {
        const parsed = JSON.parse(batch.campaignIdsJson);
        if (Array.isArray(parsed)) campaignIds = parsed.map(Number).filter((n) => Number.isFinite(n) && n > 0);
      } catch {
        campaignIds = [];
      }
    }

    const dateFromStr = batch.dateFrom ? batch.dateFrom.toISOString().slice(0, 10) : '';
    const dateToStr = batch.dateTo ? batch.dateTo.toISOString().slice(0, 10) : '';
    const periodLabel =
      dateFromStr && dateToStr
        ? `${fmtLongIdDate(new Date(`${dateFromStr}T00:00:00`))} s/d ${fmtLongIdDate(new Date(`${dateToStr}T00:00:00`))}`
        : 'Seluruh Periode';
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

    // Siapkan lampiran & banner untuk mode Kampanye (REPORT memakai PDF laporan)
    const isCampaign = batch.type === EmailBatchType.CAMPAIGN;
    // Banner bisa berupa URL publik absolut (https://.../uploads/...) atau path relatif (fallback inline cid)
    const campaignBannerAbsoluteUrl =
      isCampaign && batch.bannerUrl && /^https?:\/\//i.test(batch.bannerUrl) ? batch.bannerUrl : null;
    // URL publik untuk link berhenti berlangganan
    let campaignPublicBase = resolvePublicBase(settings.publicBaseUrl);
    if (!campaignPublicBase && campaignBannerAbsoluteUrl) {
      try {
        campaignPublicBase = new URL(campaignBannerAbsoluteUrl).origin;
      } catch {
        campaignPublicBase = null;
      }
    }
    const campaignBanner =
      isCampaign && batch.bannerUrl && !campaignBannerAbsoluteUrl ? resolveCampaignAsset(batch.bannerUrl) : null;
    const campaignAttachments: Array<{ filename: string; content: Buffer; contentType?: string }> = [];
    if (isCampaign) {
      let stored: Array<{ url?: string; name?: string }> = [];
      if (batch.attachmentsJson) {
        try {
          const parsed = JSON.parse(batch.attachmentsJson);
          if (Array.isArray(parsed)) stored = parsed;
        } catch {
          stored = [];
        }
      }
      for (const att of stored) {
        const resolved = att?.url ? resolveCampaignAsset(att.url) : null;
        if (!resolved) continue;
        try {
          campaignAttachments.push({
            filename: (att.name || resolved.filename).slice(0, 200),
            content: fs.readFileSync(resolved.absPath),
          });
        } catch {
          // file lampiran hilang; lewati
        }
      }
    }

    for (let i = 0; i < pendingItems.length; i++) {
      const item = pendingItems[i];
      try {
        let subject: string;
        let plainBody: string;
        let htmlBody: string;
        let attachments: Array<{
          filename: string;
          content: Buffer;
          contentType?: string;
          cid?: string;
          contentDisposition?: 'inline' | 'attachment';
          headers?: Record<string, string>;
        }> = [];

        if (isCampaign) {
          const vars = {
            nama_donatur: item.donorName,
            kode_donatur: item.donorCode,
            periode: periodLabel,
            total_donasi: formatRupiah(Number(item.totalAmount || 0)),
            jumlah_transaksi: String(item.donationCount || 0),
            nama_organisasi: orgName,
          };
          subject = interpolateTemplate(batch.subjectTemplate, vars);
          plainBody = interpolateTemplate(batch.bodyTemplate, vars);
          const unsubscribeUrl = buildUnsubscribeUrl(campaignPublicBase, item.donorId);
          htmlBody = buildCampaignHtml({
            plainBody,
            orgName,
            subject,
            bannerSrc: campaignBannerAbsoluteUrl || (campaignBanner ? `cid:${CAMPAIGN_BANNER_CID}` : null),
            unsubscribeUrl,
          });
          attachments = [
            ...(campaignBanner && !campaignBannerAbsoluteUrl
              ? [
                  {
                    filename: campaignBanner.filename,
                    content: fs.readFileSync(campaignBanner.absPath),
                    cid: CAMPAIGN_BANNER_CID,
                    contentDisposition: 'inline' as const,
                    headers: { 'X-Attachment-Id': CAMPAIGN_BANNER_CID },
                  },
                ]
              : []),
            ...campaignAttachments,
          ];
        } else {
          const pdf = await generateDonorStatementPdf(item.donorId, {
            dateFrom: dateFromStr,
            dateTo: dateToStr,
            fundTypeIds: fundTypeIds.length > 0 ? fundTypeIds : undefined,
            campaignIds: campaignIds.length > 0 ? campaignIds : undefined,
          });

          const vars = {
            nama_donatur: item.donorName,
            kode_donatur: item.donorCode,
            periode: pdf.periodLabel,
            total_donasi: formatRupiah(pdf.totalAmount),
            jumlah_transaksi: String(pdf.donationCount),
            nama_organisasi: orgName,
          };

          subject = interpolateTemplate(batch.subjectTemplate, vars);
          plainBody = interpolateTemplate(batch.bodyTemplate, vars);
          htmlBody = buildHtmlEmail(plainBody, orgName, subject);
          attachments = [
            {
              filename: pdf.filename,
              content: pdf.buffer,
              contentType: 'application/pdf',
            },
          ];
        }

        const info = await transporter.sendMail({
          from: fromHeader,
          ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
          to: item.recipientEmail,
          subject,
          text: plainBody,
          html: htmlBody,
          attachments,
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
      publicBaseUrl: s.publicBaseUrl || '',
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
      publicBaseUrl: s.publicBaseUrl || '',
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
        publicBaseUrl: z.string().max(300).optional().nullable(),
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
        publicBaseUrl: resolvePublicBase(body.publicBaseUrl),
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
        publicBaseUrl: resolvePublicBase(body.publicBaseUrl),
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
      publicBaseUrl: updated.publicBaseUrl || '',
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
// 1b. SIMPAN & MUAT SEGMENT FILTER EMAIL
// ============================================================

router.get('/segments', requirePermission('email_reports.view'), async (req, res, next) => {
  try {
    const mode = String(req.query.mode || '').trim().toUpperCase();
    const where = mode === 'REPORT' || mode === 'CAMPAIGN' ? { mode } : {};
    const rows = await prisma.emailSegment.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/segments', requirePermission('email_reports.view'), requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().trim().min(2).max(150),
        mode: z.enum(['REPORT', 'CAMPAIGN']).default('REPORT'),
        criteria: z.record(z.any()),
      })
      .parse(req.body || {});
    const row = await prisma.emailSegment.create({
      data: {
        name: body.name,
        mode: body.mode,
        criteriaJson: JSON.stringify(body.criteria),
        createdById: req.user!.id,
      },
    });
    await recordAudit({
      req,
      action: 'CREATE_EMAIL_SEGMENT',
      entityType: 'EmailSegment',
      entityId: row.id,
      summary: `Simpan segmen email "${row.name}" (${row.mode})`,
    });
    res.status(201).json(row);
  } catch (err) {
    next(err);
  }
});

router.delete('/segments/:id', requirePermission('email_reports.view'), requirePermission('donors.manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ message: 'ID segmen tidak valid.' });
      return;
    }
    await prisma.emailSegment.delete({ where: { id } });
    await recordAudit({
      req,
      action: 'DELETE_EMAIL_SEGMENT',
      entityType: 'EmailSegment',
      entityId: id,
      summary: `Hapus segmen email #${id}`,
    });
    res.status(204).send();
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
        campaignIds: z.array(z.coerce.number().int().positive()).default([]),
        branchId: z.coerce.number().int().positive().optional().nullable(),
        onlyWithEmail: z.boolean().default(false),
        excludeOptOut: z.boolean().default(true),
        excludeBatchId: z.coerce.number().int().positive().optional().nullable(),
        // Kriteria tambahan: donatur harus punya minimal 1 donasi pada rentang tanggal ini (opsional)
        everDateFrom: z.string().min(8).optional().nullable(),
        everDateTo: z.string().min(8).optional().nullable(),
        everFundTypeIds: z.array(z.coerce.number().int().positive()).default([]),
        everCampaignIds: z.array(z.coerce.number().int().positive()).default([]),
        search: z.string().max(120).optional(),
        // Kriteria lanjutan
        donorIds: z.array(z.coerce.number().int().positive()).default([]),
        excludeDonorIds: z.array(z.coerce.number().int().positive()).default([]),
        donorTypes: z.array(z.enum(['INDIVIDUAL', 'CORPORATE'])).default([]),
        genders: z.array(z.string().max(10)).default([]),
        cities: z.array(z.string().max(100)).default([]),
        hasActiveCommitment: z.boolean().optional(),
      })
      .parse(req.body);

    const branchId = getBranchFilter(req, body.branchId ?? undefined);
    const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE, DonationStatus.REQUEST_RECLASSIFY];
    const dateFrom = new Date(`${body.dateFrom}T00:00:00.000Z`);
    const dateTo = new Date(`${body.dateTo}T23:59:59.999Z`);
    const ftIds = body.fundTypeIds;
    const ftSet = ftIds.length > 0 ? new Set(ftIds) : null;
    const campaignIds = body.campaignIds;
    const campaignSet = campaignIds.length > 0 ? new Set(campaignIds) : null;

    // Ambil semua transaksi aktif dalam periode & jenis donasi / campaign terpilih (yang punya donorId)
    const donations = await prisma.donation.findMany({
      where: {
        donorId: { not: null },
        isAnonymous: false,
        status: { in: activeStatuses },
        donationDate: { gte: dateFrom, lte: dateTo },
        ...(branchId ? { branchId } : {}),
        ...(ftIds.length > 0 || campaignIds.length > 0
          ? {
              items: {
                some: {
                  ...(ftIds.length > 0 ? { fundTypeId: { in: ftIds } } : {}),
                  ...(campaignIds.length > 0 ? { campaignId: { in: campaignIds } } : {}),
                },
              },
            }
          : {}),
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
            emailOptOut: true,
            isActive: true,
            donorType: true,
            gender: true,
            homeCity: true,
            branch: { select: { id: true, name: true } },
          },
        },
        items: {
          select: {
            fundTypeId: true,
            campaignId: true,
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
      if (!d.donor.isActive) continue; // donatur nonaktif tidak dikirimi email
      if (body.excludeOptOut && d.donor.emailOptOut) continue;
      let matchingSum = 0;
      let matchingItems = 0;
      const matchedNames: string[] = [];

      for (const it of d.items) {
        if (ftSet && !ftSet.has(it.fundTypeId)) continue;
        if (campaignSet && (!it.campaignId || !campaignSet.has(it.campaignId))) continue;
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

    // Filter "pernah donasi": rentang tanggal dan/atau jenis donasi / campaign tertentu (opsional)
    // Kriteria jenis donasi/campaign diterapkan walaupun tanpa rentang tanggal,
    // sehingga segmen seperti "WAKAF" hanya menampilkan donatur yang pernah berdonasi WAKAF.
    if (body.everDateFrom || body.everDateTo || (body.everFundTypeIds && body.everFundTypeIds.length > 0) || (body.everCampaignIds && body.everCampaignIds.length > 0)) {
      const everFrom = body.everDateFrom ? new Date(`${body.everDateFrom}T00:00:00.000Z`) : undefined;
      const everTo = body.everDateTo ? new Date(`${body.everDateTo}T23:59:59.999Z`) : undefined;
      const everFtIds = body.everFundTypeIds;
      const everCamps = body.everCampaignIds;
      const candidateIds = Array.from(map.keys());
      if (candidateIds.length > 0) {
        const everDonations = await prisma.donation.findMany({
          where: {
            donorId: { in: candidateIds },
            isAnonymous: false,
            status: { in: activeStatuses },
            ...(everFrom || everTo
              ? { donationDate: { ...(everFrom ? { gte: everFrom } : {}), ...(everTo ? { lte: everTo } : {}) } }
              : {}),
            ...(everFtIds.length > 0 || everCamps.length > 0
              ? {
                  items: {
                    some: {
                      ...(everFtIds.length > 0 ? { fundTypeId: { in: everFtIds } } : {}),
                      ...(everCamps.length > 0 ? { campaignId: { in: everCamps } } : {}),
                    },
                  },
                }
              : {}),
          },
          select: { donorId: true },
          distinct: ['donorId'],
        });
        const eligible = new Set<number>();
        for (const row of everDonations) {
          if (row.donorId) eligible.add(row.donorId);
        }
        for (const id of candidateIds) {
          if (!eligible.has(id)) map.delete(id);
        }
      }
    }

    // Filter kriteria lanjutan: per donatur, profil, dan komitmen rutin
    {
      const candidateIds = Array.from(map.keys());
      if (candidateIds.length > 0) {
        // Profil donor (tipe, gender, kota)
        const profileRows = await prisma.donor.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, donorType: true, gender: true, homeCity: true },
        });
        const profileMap = new Map<number, { donorType: string; gender: string | null; homeCity: string | null }>();
        for (const r of profileRows) profileMap.set(r.id, { donorType: r.donorType, gender: r.gender, homeCity: r.homeCity });

        // Komitmen rutin aktif
        let commitmentSet = new Set<number>();
        if (body.hasActiveCommitment !== undefined) {
          const commitRows = await prisma.donorCommitment.findMany({
            where: { donorId: { in: candidateIds }, isActive: true },
            select: { donorId: true },
            distinct: ['donorId'],
          });
          commitmentSet = new Set(commitRows.map((r) => r.donorId));
        }

        for (const id of candidateIds) {
          const p = profileMap.get(id);
          let remove = false;
          if (body.donorIds.length > 0 && !body.donorIds.includes(id)) remove = true;
          if (body.excludeDonorIds.length > 0 && body.excludeDonorIds.includes(id)) remove = true;
          if (body.donorTypes.length > 0 && (!p || !body.donorTypes.includes(p.donorType as any))) remove = true;
          if (body.genders.length > 0 && (!p || !p.gender || !body.genders.includes(p.gender))) remove = true;
          if (body.cities.length > 0 && (!p || !p.homeCity || !body.cities.includes(p.homeCity))) remove = true;
          if (body.hasActiveCommitment === true && !commitmentSet.has(id)) remove = true;
          if (body.hasActiveCommitment === false && commitmentSet.has(id)) remove = true;
          if (remove) map.delete(id);
        }
      }
    }

    // Kecualikan donatur yang sudah pernah dikirimi email pada batch tertentu (opsional)
    if (body.excludeBatchId) {
      const sentRows = await prisma.emailBatchItem.findMany({
        where: { batchId: body.excludeBatchId, status: EmailItemStatus.SENT },
        select: { donorId: true },
      });
      for (const row of sentRows) {
        map.delete(row.donorId);
      }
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
// 2b. EMAIL KAMPAYNE: UPLOAD, PREVIEW, KIRIM UJI, KIRIM MASSAL
// ============================================================

// Unggah banner atau lampiran kampanye (query: ?kind=banner | attachment)
router.post(
  '/campaign/upload',
  requirePermission('email_reports.view'),
  requirePermission('donors.manage'),
  (req, res, next) => {
    campaignUpload.single('file')(req, res, (err: any) => {
      if (err) {
        const msg = err?.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file melebihi batas 10 MB.' : err?.message || 'Gagal mengunggah file';
        res.status(400).json({ message: msg });
        return;
      }
      next();
    });
  },
  async (req, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ message: 'File tidak ditemukan.' });
        return;
      }
      const kind = req.query.kind === 'banner' ? 'banner' : 'attachment';
      // Batasi ukuran banner agar email tidak terpotong di Gmail (batas 102 KB per pesan)
      if (kind === 'banner' && file.size > 90000) {
        try {
          fs.unlinkSync(file.path);
        } catch {
          // ignore
        }
        res.status(400).json({ message: 'Ukuran banner terlalu besar (maks. 90 KB). Kompres gambar terlebih dahulu atau gunakan aplikasi versi terbaru.' });
        return;
      }
      res.status(201).json({
        kind,
        url: `${CAMPAIGN_URL_PREFIX}${file.filename}`,
        name: Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200),
        size: file.size,
        mimeType: file.mimetype,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Pratinjau HTML email kampanye (memakai data donatur sampel bila ada)
router.post('/campaign/preview', requirePermission('email_reports.view'), async (req, res, next) => {
  try {
    const body = z
      .object({
        subjectTemplate: z.string().max(250).default(''),
        bodyTemplate: z.string().max(10000).default(''),
        bannerUrl: z.string().max(500).optional().nullable(),
        attachments: z
          .array(
            z.object({
              url: z.string().max(500),
              name: z.string().max(200).optional(),
              size: z.number().optional(),
            })
          )
          .default([]),
        sampleDonorId: z.coerce.number().int().positive().optional().nullable(),
        dateFrom: z.string().min(8).optional().nullable(),
        dateTo: z.string().min(8).optional().nullable(),
        publicBaseUrl: z.string().max(300).optional().nullable(),
      })
      .parse(req.body || {});

    const [settings, org, sample] = await Promise.all([
      getOrCreateEmailSettings(),
      prisma.organizationSetting.findUnique({ where: { id: 1 } }),
      body.sampleDonorId
        ? prisma.donor.findUnique({ where: { id: body.sampleDonorId }, select: { id: true, name: true, donorCode: true } })
        : Promise.resolve(null),
    ]);
    const orgName = org?.organizationName || settings.fromName || 'LAZISMU';

    const banner = body.bannerUrl ? resolveCampaignAsset(body.bannerUrl) : null;
    const previewBase = resolvePublicBase(settings.publicBaseUrl, body.publicBaseUrl);
    const attachments = body.attachments
      .map((a) => {
        const r = resolveCampaignAsset(a.url);
        return r ? { url: a.url, name: (a.name || r.filename).slice(0, 200) } : null;
      })
      .filter((a): a is { url: string; name: string } => Boolean(a));

    let periodLabel = 'Seluruh Periode';
    if (body.dateFrom && body.dateTo) {
      periodLabel = `${fmtLongIdDate(new Date(`${body.dateFrom}T00:00:00`))} s/d ${fmtLongIdDate(new Date(`${body.dateTo}T00:00:00`))}`;
    }

    const vars = {
      nama_donatur: sample?.name || 'Bapak Ahmad Fauzi',
      kode_donatur: sample?.donorCode || '2026000001',
      periode: periodLabel,
      total_donasi: formatRupiah(0),
      jumlah_transaksi: '0',
      nama_organisasi: orgName,
    };
    const subject = interpolateTemplate(body.subjectTemplate || '(Subjek Email)', vars);
    const plainBody = interpolateTemplate(body.bodyTemplate, vars);
    const html = buildCampaignHtml({
      plainBody,
      orgName,
      subject,
      bannerSrc: banner ? (previewBase ? `${previewBase}${body.bannerUrl}` : body.bannerUrl) : null,
      unsubscribeUrl: sample ? buildUnsubscribeUrl(previewBase, sample.id) : null,
    });

    res.json({ subject, text: plainBody, html, bannerUrl: banner ? body.bannerUrl : null, attachments });
  } catch (err) {
    next(err);
  }
});

// Kirim 1 email uji kampanye (dengan banner & lampiran yang sama)
router.post(
  '/campaign/test-send',
  requirePermission('email_reports.view'),
  requirePermission('donors.manage'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          testEmail: z.string().email('Alamat email tujuan tidak valid'),
          subjectTemplate: z.string().trim().min(1, 'Subjek wajib diisi').max(250),
          bodyTemplate: z.string().trim().min(1, 'Isi email wajib diisi').max(10000),
          bannerUrl: z.string().max(500).optional().nullable(),
          attachments: z
            .array(
              z.object({
                url: z.string().max(500),
                name: z.string().max(200).optional(),
              })
            )
            .default([]),
          sampleDonorId: z.coerce.number().int().positive().optional().nullable(),
          dateFrom: z.string().min(8).optional().nullable(),
          dateTo: z.string().min(8).optional().nullable(),
          publicBaseUrl: z.string().max(300).optional().nullable(),
        })
        .parse(req.body || {});

      const [settings, org, sample] = await Promise.all([
        getOrCreateEmailSettings(),
        prisma.organizationSetting.findUnique({ where: { id: 1 } }),
        body.sampleDonorId
          ? prisma.donor.findUnique({ where: { id: body.sampleDonorId }, select: { id: true, name: true, donorCode: true } })
          : Promise.resolve(null),
      ]);
      if (!settings.smtpHost || !settings.fromEmail) {
        res.status(400).json({ message: 'Pengaturan SMTP belum dikonfigurasi. Lengkapi SMTP di SISTEM → Pengaturan Email (SMTP) terlebih dahulu.' });
        return;
      }
      const orgName = org?.organizationName || settings.fromName || 'LAZISMU';
      const fromHeader = settings.fromName
        ? `"${settings.fromName.replace(/"/g, '')}" <${settings.fromEmail}>`
        : settings.fromEmail;

      const banner = body.bannerUrl ? resolveCampaignAsset(body.bannerUrl) : null;
      const publicBase = resolvePublicBase(settings.publicBaseUrl, body.publicBaseUrl);
      const useHostedBanner = Boolean(banner && publicBase);
      const attachments: Array<{
        filename: string;
        content: Buffer;
        cid?: string;
        contentDisposition?: 'inline' | 'attachment';
        headers?: Record<string, string>;
      }> = [];
      if (banner && !useHostedBanner) {
        attachments.push({
          filename: banner.filename,
          content: fs.readFileSync(banner.absPath),
          cid: CAMPAIGN_BANNER_CID,
          contentDisposition: 'inline',
          headers: { 'X-Attachment-Id': CAMPAIGN_BANNER_CID },
        });
      }
      for (const att of body.attachments) {
        const r = resolveCampaignAsset(att.url);
        if (!r) continue;
        attachments.push({ filename: (att.name || r.filename).slice(0, 200), content: fs.readFileSync(r.absPath) });
      }

      let periodLabel = 'Seluruh Periode';
      if (body.dateFrom && body.dateTo) {
        periodLabel = `${fmtLongIdDate(new Date(`${body.dateFrom}T00:00:00`))} s/d ${fmtLongIdDate(new Date(`${body.dateTo}T00:00:00`))}`;
      }
      const vars = {
        nama_donatur: sample?.name || 'Bapak Ahmad Fauzi',
        kode_donatur: sample?.donorCode || '2026000001',
        periode: periodLabel,
        total_donasi: formatRupiah(0),
        jumlah_transaksi: '0',
        nama_organisasi: orgName,
      };
      const subject = `[TEST] ${interpolateTemplate(body.subjectTemplate, vars)}`;
      const plainBody = interpolateTemplate(body.bodyTemplate, vars);
      const htmlBody = buildCampaignHtml({
        plainBody,
        orgName,
        subject,
        bannerSrc: useHostedBanner ? `${publicBase}${body.bannerUrl}` : banner ? `cid:${CAMPAIGN_BANNER_CID}` : null,
        unsubscribeUrl: sample ? buildUnsubscribeUrl(publicBase, sample.id) : null,
      });

      const transporter = createTransporter({
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpSecure: settings.smtpSecure,
        smtpUser: settings.smtpUser,
        smtpPass: settings.smtpPass,
      });
      try {
        const info = await transporter.sendMail({
          from: fromHeader,
          ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
          to: body.testEmail.trim(),
          subject,
          text: plainBody,
          html: htmlBody,
          attachments,
        });
        res.json({
          ok: true,
          messageId: info.messageId,
          message: `Email uji kampanye berhasil dikirim ke ${body.testEmail}${attachments.length ? ` dengan ${attachments.length} lampiran` : ''}.`,
        });
      } catch (sendErr: any) {
        res.status(400).json({ ok: false, message: `Gagal mengirim email uji: ${sendErr?.message || 'Error SMTP'}` });
      }
    } catch (err) {
      next(err);
    }
  }
);

// Buat batch kirim massal Email Kampanye
router.post(
  '/campaign/batches',
  requirePermission('email_reports.view'),
  requirePermission('donors.manage'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          subjectTemplate: z.string().trim().min(1, 'Subjek wajib diisi').max(250),
          bodyTemplate: z.string().trim().min(1, 'Isi email wajib diisi').max(10000),
          bannerUrl: z.string().max(500).optional().nullable(),
          attachments: z
            .array(
              z.object({
                url: z.string().max(500),
                name: z.string().max(200).optional(),
                size: z.number().optional(),
              })
            )
            .max(10, 'Maksimal 10 lampiran')
            .default([]),
          donorIds: z.array(z.coerce.number().int().positive()).min(1, 'Pilih minimal 1 donatur untuk dikirim'),
          dateFrom: z.string().min(8).optional().nullable(),
          dateTo: z.string().min(8).optional().nullable(),
          publicBaseUrl: z.string().max(300).optional().nullable(),
        })
        .parse(req.body || {});

      const settings = await getOrCreateEmailSettings();
      if (!settings.smtpHost || !settings.fromEmail) {
        res.status(400).json({
          message: 'Pengaturan SMTP belum dikonfigurasi. Lengkapi SMTP Host & Email Pengirim di SISTEM → Pengaturan Email (SMTP) terlebih dahulu.',
        });
        return;
      }

      if (body.bannerUrl && !resolveCampaignAsset(body.bannerUrl)) {
        res.status(400).json({ message: 'File banner tidak valid atau sudah tidak tersedia. Unggah ulang banner.' });
        return;
      }
      // Jika URL publik aplikasi tersedia, banner dimuat dari URL (lebih andal di Gmail daripada inline cid)
      const publicBase = resolvePublicBase(settings.publicBaseUrl, body.publicBaseUrl);
      const storedBannerUrl = body.bannerUrl ? (publicBase ? `${publicBase}${body.bannerUrl}` : body.bannerUrl) : null;
      const validAttachments = body.attachments
        .map((a) => {
          const r = resolveCampaignAsset(a.url);
          return r ? { url: a.url, name: (a.name || r.filename).slice(0, 200), size: a.size ?? 0 } : null;
        })
        .filter((a): a is { url: string; name: string; size: number } => Boolean(a));
      if (validAttachments.length !== body.attachments.length) {
        res.status(400).json({ message: 'Sebagian file lampiran tidak valid atau sudah tidak tersedia. Unggah ulang lampiran.' });
        return;
      }

      const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE, DonationStatus.REQUEST_RECLASSIFY];
      const hasPeriod = Boolean(body.dateFrom && body.dateTo);
      const dateFrom = hasPeriod ? new Date(`${body.dateFrom}T00:00:00.000Z`) : undefined;
      const dateTo = hasPeriod ? new Date(`${body.dateTo}T23:59:59.999Z`) : undefined;

      // Verifikasi ulang donatur (opt-out & email tidak valid selalu dilewati)
      const donors = await prisma.donor.findMany({
        where: { id: { in: body.donorIds }, emailOptOut: false, isActive: true },
        select: {
          id: true,
          donorCode: true,
          name: true,
          email: true,
          donations: {
            where: {
              status: { in: activeStatuses },
              ...(hasPeriod && dateFrom && dateTo ? { donationDate: { gte: dateFrom, lte: dateTo } } : {}),
            },
            select: { id: true, items: { select: { amount: true } } },
          },
        },
      });

      const validTargets = donors
        .filter((d) => isValidEmail(d.email))
        .map((d) => {
          let amt = 0;
          for (const don of d.donations) {
            for (const it of don.items) amt += Number(it.amount || 0);
          }
          return {
            donorId: d.id,
            donorCode: d.donorCode,
            donorName: d.name,
            recipientEmail: d.email!.trim(),
            donationCount: d.donations.length,
            totalAmount: amt,
          };
        });

      if (validTargets.length === 0) {
        res.status(400).json({ message: 'Tidak ada donatur terpilih yang memiliki alamat email valid.' });
        return;
      }

      const batch = await prisma.emailBatch.create({
        data: {
          type: EmailBatchType.CAMPAIGN,
          dateFrom: hasPeriod ? new Date(`${body.dateFrom}T00:00:00.000Z`) : null,
          dateTo: hasPeriod ? new Date(`${body.dateTo}T00:00:00.000Z`) : null,
          fundTypeSummary: 'Email Kampanye',
          subjectTemplate: body.subjectTemplate,
          bodyTemplate: body.bodyTemplate,
          bannerUrl: storedBannerUrl,
          attachmentsJson: validAttachments.length > 0 ? JSON.stringify(validAttachments) : null,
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
        action: 'CREATE_EMAIL_CAMPAIGN_BATCH',
        entityType: 'EmailBatch',
        entityId: batch.id,
        summary: `Kirim email kampanye Batch #${batch.id} (${validTargets.length} donatur) — ${body.subjectTemplate.slice(0, 120)}`,
      });

      setImmediate(() => {
        void processEmailBatch(batch.id);
      });

      res.status(201).json(batch);
    } catch (err) {
      next(err);
    }
  }
);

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
        campaignIds: z.array(z.coerce.number().int().positive()).default([]),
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

    const activeStatuses = [DonationStatus.NEW, DonationStatus.REQUEST_SETTLE, DonationStatus.SETTLE, DonationStatus.REQUEST_RECLASSIFY];
    const dateFrom = new Date(`${body.dateFrom}T00:00:00.000Z`);
    const dateTo = new Date(`${body.dateTo}T23:59:59.999Z`);
    const ftSet = body.fundTypeIds.length > 0 ? new Set(body.fundTypeIds) : null;
    const campaignSet = body.campaignIds.length > 0 ? new Set(body.campaignIds) : null;

    // Verifikasi ulang donatur & hitung ringkasan per donor (donatur opt-out selalu dilewati)
    const [donors, selectedFundTypes] = await Promise.all([
      prisma.donor.findMany({
        where: { id: { in: body.donorIds }, emailOptOut: false, isActive: true },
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
              items: { select: { fundTypeId: true, campaignId: true, amount: true } },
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
            if (campaignSet && (!it.campaignId || !campaignSet.has(it.campaignId))) continue;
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
        campaignIdsJson: body.campaignIds.length > 0 ? JSON.stringify(body.campaignIds) : null,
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
