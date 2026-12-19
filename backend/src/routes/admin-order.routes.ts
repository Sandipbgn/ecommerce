import { Router } from 'express';
import { exportOrdersCsv } from '../controllers/admin-order.controller';
import { refundOrderHandler } from '../controllers/payment.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { exportOrdersQuerySchema } from '../schemas/admin-order.schema';
import { refundOrderBodySchema, refundOrderParamSchema } from '../schemas/payment.schema';

const router = Router();

/**
 * @route GET /api/admin/orders/export.csv
 * @desc Export filtered orders as CSV (Admin)
 * @access Private
 */
router.get('/export.csv', auth, admin, validate({ query: exportOrdersQuerySchema }), exportOrdersCsv);

/**
 * @route POST /api/admin/orders/:id/refund
 * @desc Refund a paid/shipped/delivered order (Admin)
 * @access Private
 * @body {reason, restock}
 */
router.post(
  '/:id/refund',
  auth,
  admin,
  validate({ params: refundOrderParamSchema, body: refundOrderBodySchema }),
  refundOrderHandler,
);

export default router;
