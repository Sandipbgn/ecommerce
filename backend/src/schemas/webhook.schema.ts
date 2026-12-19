import { z } from 'zod';

export const paypalWebhookEventSchema = z.object({
  id: z.string().min(1),
  event_type: z.string().min(1),
  resource: z.record(z.string(), z.unknown()).optional().default({}),
});

export type PayPalWebhookEventInput = z.infer<typeof paypalWebhookEventSchema>;
