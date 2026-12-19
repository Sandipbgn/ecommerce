import { Router } from 'express';
import { handlePayPalWebhook } from '../controllers/webhook.controller';

const router = Router();

/**
 * @route POST /api/webhooks/paypal
 * @desc Handle PayPal webhook notifications
 * @access Public
 */
router.post('/', handlePayPalWebhook);

export default router;
