import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import path from 'path';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      message: 'Validasi data gagal',
      errors: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        message: 'Data duplikat terdeteksi pada kolom unik',
        meta: err.meta,
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Data yang diminta tidak ditemukan' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({ message: 'Referensi data terkait tidak valid atau masih digunakan' });
      return;
    }
  }

  if (err && typeof err === 'object' && (err as any).code === 'EACCES') {
    const p = (err as any).path || '';
    res.status(500).json({
      message: `Server tidak memiliki izin menulis ke folder upload (${p}). Hubungi admin server untuk menjalankan: chown -R <user-proses> ${p ? path.dirname(p) : 'backend/uploads'} && chmod -R 775 ${p ? path.dirname(p) : 'backend/uploads'}`,
    });
    console.error('[ERROR]', err);
    return;
  }

  const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal server';
  console.error('[ERROR]', err);
  res.status(500).json({ message });
}
