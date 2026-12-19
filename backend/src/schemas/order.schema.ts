import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const orderStatusValues = [
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;

export const orderIdParamsSchema = z.object({
  id: z.string().uuid('Invalid order id'),
});

export const createOrderBodySchema = z.object({
  addressId: z.string().uuid('Invalid addressId'),
  couponCode: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
});

export const userOrdersQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  status: z.preprocess(emptyToUndefined, z.enum(orderStatusValues).optional()),
});

export const adminOrdersQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  status: z.preprocess(emptyToUndefined, z.enum(orderStatusValues).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  from: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid from date')
      .optional(),
  ),
  to: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid to date')
      .optional(),
  ),
});

export const updateOrderStatusBodySchema = z.object({
  status: z.enum(['cancelled', 'shipped', 'delivered']),
  note: z.preprocess(emptyToUndefined, z.string().trim().max(500).optional()),
});

export type OrderIdParams = z.infer<typeof orderIdParamsSchema>;
export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;
export type UserOrdersQuery = z.infer<typeof userOrdersQuerySchema>;
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;
export type UpdateOrderStatusBody = z.infer<typeof updateOrderStatusBodySchema>;
