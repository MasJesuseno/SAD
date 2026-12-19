import { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export async function recordAudit(params: {
  req?: Request;
  userId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  oldValues?: unknown;
  newValues?: unknown;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? params.req?.user?.id ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId != null ? String(params.entityId) : null,
        summary: params.summary.slice(0, 300),
        oldValues: params.oldValues !== undefined ? (params.oldValues as Prisma.InputJsonValue) : undefined,
        newValues: params.newValues !== undefined ? (params.newValues as Prisma.InputJsonValue) : undefined,
        ipAddress: params.req?.ip?.slice(0, 60) ?? null,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
