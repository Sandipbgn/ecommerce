import { z } from 'zod';

export const paymentIdParamSchema = z.object({
  id: z.string().uuid('Invalid payment ID'),
});

export const userPaymentsQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  status: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['pending', 'completed', 'failed', 'refunded']).optional(),
  ),
});

export type PaymentIdParams = z.infer<typeof paymentIdParamSchema>;
export type UserPaymentsQuery = z.infer<typeof userPaymentsQuerySchema>;
