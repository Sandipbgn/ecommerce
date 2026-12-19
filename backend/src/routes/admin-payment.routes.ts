import { Router } from 'express';
import { getAdminPayments } from '../controllers/admin-payment.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { adminPaymentsQuerySchema } from '../schemas/admin-payment.schema';

const router = Router();

/**
 * @route GET /api/admin/payments
 * @desc List all payments with optional status and date filters (Admin)
 * @access Private
 */
router.get('/', auth, admin, validate({ query: adminPaymentsQuerySchema }), getAdminPayments);

export default router;
