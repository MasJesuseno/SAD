import express from 'express';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { errorHandler } from './middleware/errorHandler';
import { ensureUploadDir } from './utils/uploadDirs';
import authRoutes from './modules/auth/auth.routes';
import organizationRoutes from './modules/organization/organization.routes';
import employeesRoutes from './modules/employees/employees.routes';
import usersRoutes from './modules/users/users.routes';
import mastersRoutes from './modules/masters/masters.routes';
import prospectsRoutes from './modules/prospects/prospects.routes';
import donorsRoutes from './modules/donors/donors.routes';
import donationsRoutes from './modules/donations/donations.routes';
import donationConfirmationsRoutes from './modules/donations/donation-confirmations.routes';
import socialMediaRoutes from './modules/social-media/social-media.routes';
import socialMediaMessagesRoutes from './modules/social-media/social-media-messages.routes';
import mutationsRoutes from './modules/mutations/mutations.routes';
import depositsRoutes from './modules/deposits/deposits.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import emailReportsRoutes from './modules/email-reports/email-reports.routes';
import rfmRoutes from './modules/rfm/rfm.routes';
import financeRoutes from './modules/finance/finance.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import leavesRoutes from './modules/leaves/leaves.routes';
import { verifyUnsubscribeToken } from './utils/unsubscribe';

function escapeHtmlHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
const uploadsRoot = path.resolve(__dirname, '../uploads');
ensureUploadDir(uploadsRoot);
app.use('/uploads', express.static(uploadsRoot));

function readVersionInfo() {
  try {
    const p = path.resolve(__dirname, '../../version.json');
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    return { name: 'LAZISMU SAD', version: '1.1.0', phase: 'Fase 1', releaseDate: '', releases: [] };
  }
}

app.get('/api/health', (_req, res) => {
  const v = readVersionInfo();
  res.json({
    status: 'ok',
    service: 'LAZISMU SAD API',
    version: v.version,
    phase: v.phase,
    releaseDate: v.releaseDate,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/version', (_req, res) => {
  res.json(readVersionInfo());
});

// Public branding endpoint (digunakan di halaman Login, Sidebar, Header, Kuitansi & Laporan)
app.get('/api/branding', async (_req, res, next) => {
  try {
    let settings = await prisma.organizationSetting.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.organizationSetting.create({ data: { id: 1 } });
    }
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

// Halaman publik berhenti berlangganan email (link di footer email kampanye)
function unsubscribePage(title: string, message: string, action?: { label: string; token: string }): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const form = action
    ? `<form method="POST" action="/api/unsubscribe/${encodeURIComponent(action.token)}" style="margin-top:20px;"><button type="submit" style="background:#ea580c;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer;">${esc(action.label)}</button></form>`
    : '';
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${esc(title)}</title></head><body style="margin:0;padding:32px 16px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;"><h2 style="margin:0 0 12px;font-size:20px;color:#ea580c;">${esc(title)}</h2><div style="font-size:14px;line-height:1.6;">${message}</div>${form}</div></body></html>`;
}

app.get('/api/unsubscribe/:token', async (req, res, next) => {
  try {
    const donorId = verifyUnsubscribeToken(String(req.params.token || ''));
    if (!donorId) {
      res.status(400).type('html').send(unsubscribePage('Link tidak valid', 'Link berhenti berlangganan tidak valid atau rusak.'));
      return;
    }
    const donor = await prisma.donor.findUnique({ where: { id: donorId }, select: { name: true, email: true, emailOptOut: true } });
    if (!donor) {
      res.status(404).type('html').send(unsubscribePage('Donatur tidak ditemukan', 'Data donatur tidak ditemukan.'));
      return;
    }
    if (donor.emailOptOut) {
      res.type('html').send(unsubscribePage('Sudah berhenti berlangganan', 'Anda sudah berhenti menerima email laporan dan kampanye dari kami.'));
      return;
    }
    res.type('html').send(
      unsubscribePage(
        'Berhenti menerima email?',
        `Halo <b>${escapeHtmlHtml(donor.name)}</b>, tekan tombol di bawah untuk berhenti menerima email laporan dan kampanye.`,
        { label: 'Ya, berhenti berlangganan', token: String(req.params.token) }
      )
    );
  } catch (err) {
    next(err);
  }
});

app.post('/api/unsubscribe/:token', async (req, res, next) => {
  try {
    const donorId = verifyUnsubscribeToken(String(req.params.token || ''));
    if (!donorId) {
      res.status(400).type('html').send(unsubscribePage('Link tidak valid', 'Link berhenti berlangganan tidak valid atau rusak.'));
      return;
    }
    await prisma.donor.update({ where: { id: donorId }, data: { emailOptOut: true } }).catch(() => null);
    res.type('html').send(
      unsubscribePage('Berhasil berhenti berlangganan', 'Anda tidak akan lagi menerima email laporan dan kampanye dari kami. Terima kasih.')
    );
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/organization', organizationRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/masters', mastersRoutes);
app.use('/api/prospects', prospectsRoutes);
app.use('/api/donors', donorsRoutes);
app.use('/api/donations', donationsRoutes);
app.use('/api/donation-confirmations', donationConfirmationsRoutes);
app.use('/api/social-media-accounts', socialMediaRoutes);
app.use('/api/social-media-messages', socialMediaMessagesRoutes);
app.use('/api/mutations', mutationsRoutes);
app.use('/api/deposits', depositsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/email-reports', emailReportsRoutes);
app.use('/api/rfm', rfmRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leavesRoutes);

app.use(errorHandler);

export default app;
