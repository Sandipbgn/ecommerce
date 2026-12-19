import { z } from 'zod';

export const addWishlistBodySchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const wishlistProductParamSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export type AddWishlistBody = z.infer<typeof addWishlistBodySchema>;
export type WishlistProductParams = z.infer<typeof wishlistProductParamSchema>;
