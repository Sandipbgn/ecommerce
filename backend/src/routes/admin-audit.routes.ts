import { Router } from 'express';
import { listAuditLogs } from '../controllers/admin-audit.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { listAuditLogsQuerySchema } from '../schemas/admin-audit.schema';

const router = Router();

/**
 * @route GET /api/admin/audit-logs
 * @desc List admin audit logs with filters and pagination (Admin)
 * @access Private
 */
router.get('/', auth, admin, validate({ query: listAuditLogsQuerySchema }), listAuditLogs);

export default router;
