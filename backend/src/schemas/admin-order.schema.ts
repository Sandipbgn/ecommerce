import { z } from 'zod';

export const exportOrdersQuerySchema = z.object({
  status: z.enum(['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded']).optional(),
  search: z.string().trim().optional(),
  from: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid from date')
    .optional(),
  to: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid to date')
    .optional(),
});

export type ExportOrdersQuery = z.infer<typeof exportOrdersQuerySchema>;
