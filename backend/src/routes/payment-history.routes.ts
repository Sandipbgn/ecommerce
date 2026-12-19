import { Router } from 'express';
import { getPaymentById, getUserPayments } from '../controllers/payment-history.controller';
import { auth, admin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  paymentIdParamSchema,
  userPaymentsQuerySchema,
} from '../schemas/payment-history.schema';

const router = Router();

/**
 * @route GET /api/payments/user
 * @desc Get user's payment history
 * @access Private
 */
router.get('/user', auth, validate({ query: userPaymentsQuerySchema }), getUserPayments);

/**
 * @route GET /api/payments/:id
 * @desc Get payment details
 * @access Private
 */
router.get('/:id', auth, admin, validate({ params: paymentIdParamSchema }), getPaymentById);

export default router;
