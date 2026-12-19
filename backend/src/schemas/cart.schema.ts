import { z } from 'zod';

export const cartItemIdParamsSchema = z.object({
  id: z.string().uuid('Invalid cart item id'),
});

export const addToCartBodySchema = z.object({
  productId: z.string().uuid('Invalid productId'),
  variantId: z.string().uuid('Invalid variantId').nullable().optional(),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').default(1),
});

export const updateCartItemBodySchema = z.object({
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
});

export type CartItemIdParams = z.infer<typeof cartItemIdParamsSchema>;
export type AddToCartBody = z.infer<typeof addToCartBodySchema>;
export type UpdateCartItemBody = z.infer<typeof updateCartItemBodySchema>;
