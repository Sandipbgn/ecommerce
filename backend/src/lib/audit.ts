import type { Request } from 'express';
import prisma, { Prisma } from './prisma';

/**
 * Writes an audit record to the AuditLog table using the provided transaction client or global prisma.
 */
export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId: string,
  meta?: Record<string, unknown>,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const db = tx ?? prisma;
  const serializedMeta = JSON.parse(JSON.stringify(meta ?? {})) as Prisma.InputJsonValue;

  await db.auditLog.create({
    data: {
      actorId: req.user?.id ?? null,
      action,
      entity,
      entityId,
      meta: serializedMeta,
    },
  });
}
