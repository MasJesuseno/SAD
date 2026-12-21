import crypto from 'crypto';
import { env } from '../config/env';

function sign(payload: string): string {
  return crypto.createHmac('sha256', env.jwtSecret).update(payload).digest('base64url');
}

/** Token unsubscribe untuk 1 donatur. Tidak perlu disimpan di database. */
export function createUnsubscribeToken(donorId: number): string {
  const payload = String(donorId);
  return `${payload}.${sign(payload)}`;
}

/** Kembalikan donorId bila token valid, null bila tidak. */
export function verifyUnsubscribeToken(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const id = Number(payload);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** URL publik halaman konfirmasi berhenti berlangganan email. */
export function buildUnsubscribeUrl(publicBase: string | null | undefined, donorId: number): string | null {
  if (!publicBase) return null;
  const base = publicBase.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) return null;
  return `${base}/api/unsubscribe/${createUnsubscribeToken(donorId)}`;
}
