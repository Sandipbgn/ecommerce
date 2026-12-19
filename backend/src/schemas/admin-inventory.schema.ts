import { z } from 'zod';

const booleanQueryParam = z
  .enum(['true', 'false', '1', '0'])
  .transform((val) => val === 'true' || val === '1');

export const listInventoryQuerySchema = z.object({
  search: z.string().trim().optional(),
  lowStock: booleanQueryParam.optional(),
});

export const adjustInventoryBodySchema = z.object({
  productId: z.string().uuid('Invalid productId'),
  variantId: z.string().uuid('Invalid variantId').nullable().optional(),
  delta: z
    .number()
    .int('delta must be an integer')
    .refine((n) => n !== 0, 'delta must be non-zero'),
  reason: z.enum(['restock', 'adjustment']),
  note: z.string().trim().max(500).optional(),
});

export const listMovementsQuerySchema = z.object({
  productId: z.string().uuid('Invalid productId').optional(),
  variantId: z.string().uuid('Invalid variantId').optional(),
});

export type ListInventoryQuery = z.infer<typeof listInventoryQuerySchema>;
export type AdjustInventoryBody = z.infer<typeof adjustInventoryBodySchema>;
export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;
