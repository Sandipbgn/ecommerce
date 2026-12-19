import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { pageMeta, parsePagination } from '../lib/pagination';
import type { ListAuditLogsQuery } from '../schemas/admin-audit.schema';

/**
 * Lists audit log entries with optional actorId, entity, and action filters and pagination.
 */
export const listAuditLogs: RequestHandler = async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const { actorId, entity, action } = (req.valid?.query ?? {}) as ListAuditLogsQuery;

  const where: Prisma.AuditLogWhereInput = {
    ...(actorId ? { actorId } : {}),
    ...(entity ? { entity } : {}),
    ...(action ? { action } : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    message: 'Audit logs fetched successfully',
    data: logs,
    meta: pageMeta(total, page, limit),
  });
};
