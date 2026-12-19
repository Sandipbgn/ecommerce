import { Router } from 'express';
import {
  capturePayment,
  initiatePayment,
  verifyPaymentStatus,
} from '../controllers/payment.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  capturePaymentBodySchema,
  initiatePaymentBodySchema,
  verifyPaymentStatusQuerySchema,
} from '../schemas/payment.schema';

const router = Router();

/**
 * @route POST /api/checkout/payment
 * @desc Initiate PayPal payment
 * @access Private
 * @body {orderId}
 */
router.post('/payment', auth, validate({ body: initiatePaymentBodySchema }), initiatePayment);

/**
 * @route GET /api/checkout/payment/status
 * @desc Verify payment status
 * @access Public
 */
router.get(
  '/payment/status',
  validate({ query: verifyPaymentStatusQuerySchema }),
  verifyPaymentStatus,
);

/**
 * @route POST /api/checkout/payment/capture
 * @desc Capture and confirm PayPal payment
 * @access Private
 * @body {orderId, transactionId}
 */
router.post(
  '/payment/capture',
  auth,
  validate({ body: capturePaymentBodySchema }),
  capturePayment,
);

export default router;
