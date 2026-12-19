import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error';
import { paypalWebhookEventSchema } from '../schemas/webhook.schema';
import { handleWebhookEvent, verifyWebhook } from '../services/payments';

/**
 * Verifies raw PayPal webhook signature and dispatches the event idempotently.
 */
export const handlePayPalWebhook: RequestHandler = async (req, res) => {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === 'string' ? req.body : '', 'utf8');

  const validSignature = await verifyWebhook(req.headers, rawBody);
  if (!validSignature) {
    throw new HttpError(400, 'Invalid PayPal webhook signature');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid PayPal webhook payload');
  }

  const parsedEvent = paypalWebhookEventSchema.safeParse(parsedJson);
  if (!parsedEvent.success) {
    throw new HttpError(400, 'Invalid PayPal webhook event shape');
  }

  await handleWebhookEvent(parsedEvent.data);

  res.status(200).json({
    message: 'Webhook processed successfully',
    data: { received: true },
  });
};
