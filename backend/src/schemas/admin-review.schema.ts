import { z } from 'zod';

export const adminReviewIdParamSchema = z.object({
  id: z.string().uuid('Invalid review ID'),
});

export const listAdminReviewsQuerySchema = z.object({
  status: z.enum(['visible', 'hidden']).optional(),
  productId: z.string().uuid('Invalid product ID').optional(),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
});

export const updateReviewStatusBodySchema = z.object({
  status: z.enum(['visible', 'hidden']),
});

export type AdminReviewIdParams = z.infer<typeof adminReviewIdParamSchema>;
export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuerySchema>;
export type UpdateReviewStatusBody = z.infer<typeof updateReviewStatusBodySchema>;
