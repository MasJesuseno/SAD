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
import mutationsRoutes from './modules/mutations/mutations.routes';
import depositsRoutes from './modules/deposits/deposits.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import emailReportsRoutes from './modules/email-reports/email-reports.routes';
import rfmRoutes from './modules/rfm/rfm.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import leavesRoutes from './modules/leaves/leaves.routes';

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

app.use('/api/auth', authRoutes);
app.use('/api/organization', organizationRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/masters', mastersRoutes);
app.use('/api/prospects', prospectsRoutes);
app.use('/api/donors', donorsRoutes);
app.use('/api/donations', donationsRoutes);
app.use('/api/mutations', mutationsRoutes);
app.use('/api/deposits', depositsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/email-reports', emailReportsRoutes);
app.use('/api/rfm', rfmRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leavesRoutes);

app.use(errorHandler);

export default app;
