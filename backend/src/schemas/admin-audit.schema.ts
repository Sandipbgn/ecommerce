import { z } from 'zod';

export const listAuditLogsQuerySchema = z.object({
  actorId: z.string().uuid('Invalid actorId').optional(),
  entity: z.string().trim().min(1).optional(),
  action: z.string().trim().min(1).optional(),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
