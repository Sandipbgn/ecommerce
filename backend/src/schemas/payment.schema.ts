import { z } from 'zod';

export const initiatePaymentBodySchema = z.object({
  orderId: z.string().uuid('Invalid order ID'),
});

export const verifyPaymentStatusQuerySchema = z
  .object({
    token: z.string().trim().min(1).optional(),
    transactionId: z.string().trim().min(1).optional(),
  })
  .refine((val) => Boolean(val.token || val.transactionId), {
    message: 'token or transactionId is required',
  });

export const capturePaymentBodySchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID').optional(),
    transactionId: z.string().trim().min(1).optional(),
  })
  .refine((val) => Boolean(val.orderId || val.transactionId), {
    message: 'orderId or transactionId is required',
  });

export const refundOrderParamSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
});

export const refundOrderBodySchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  restock: z.boolean().default(true),
});

export type InitiatePaymentBody = z.infer<typeof initiatePaymentBodySchema>;
export type VerifyPaymentStatusQuery = z.infer<typeof verifyPaymentStatusQuerySchema>;
export type CapturePaymentBody = z.infer<typeof capturePaymentBodySchema>;
export type RefundOrderParams = z.infer<typeof refundOrderParamSchema>;
export type RefundOrderBody = z.infer<typeof refundOrderBodySchema>;
