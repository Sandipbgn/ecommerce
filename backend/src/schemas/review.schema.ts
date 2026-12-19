import { z } from 'zod';

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .nullable()
    .optional()
    .transform((val) => (val === '' ? null : val));

const ratingSchema = z
  .number()
  .int('Rating must be an integer')
  .min(1, 'Rating must be between 1 and 5')
  .max(5, 'Rating must be between 1 and 5');

export const productIdParamSchema = z.object({
  id: z.string().uuid('Invalid product ID'),
});

export const reviewIdParamSchema = z.object({
  id: z.string().uuid('Invalid review ID'),
});

export const listProductReviewsQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
});

export const createReviewBodySchema = z.object({
  rating: ratingSchema,
  title: optionalTrimmedText(200),
  body: optionalTrimmedText(5000),
});

export const updateReviewBodySchema = z.object({
  rating: ratingSchema.optional(),
  title: optionalTrimmedText(200),
  body: optionalTrimmedText(5000),
});

export type ProductIdParams = z.infer<typeof productIdParamSchema>;
export type ReviewIdParams = z.infer<typeof reviewIdParamSchema>;
export type CreateReviewBody = z.infer<typeof createReviewBodySchema>;
export type UpdateReviewBody = z.infer<typeof updateReviewBodySchema>;
