import { z } from 'zod';

const optionalDateParam = z.preprocess(
  (v) => (v === '' ? undefined : v),
  z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), { message: 'Invalid date' })
    .optional(),
);

export const adminPaymentsQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  status: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['pending', 'completed', 'failed', 'refunded']).optional(),
  ),
  from: optionalDateParam,
  to: optionalDateParam,
});

export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;
