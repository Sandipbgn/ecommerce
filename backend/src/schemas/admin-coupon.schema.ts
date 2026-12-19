import { z } from 'zod';

const MAX_MONEY = 99_999_999.99;

const numericValue = z.union([
  z.number().finite(),
  z
    .string()
    .trim()
    .min(1, 'Must be a valid number')
    .refine((s) => !Number.isNaN(Number(s)), 'Must be a valid number')
    .transform((s) => Number(s)),
]);

const requiredPositiveMoney = numericValue
  .refine((v) => v > 0, 'Value must be greater than 0')
  .refine((v) => v <= MAX_MONEY, `Value must not exceed ${MAX_MONEY}`);

function optionalNullableMoney(opts: { positive?: boolean; label: string }) {
  return z.preprocess(
    (val) => (val === '' ? null : val),
    z
      .union([z.null(), numericValue])
      .refine(
        (v) => v === null || (opts.positive ? v > 0 : v >= 0),
        opts.positive
          ? `${opts.label} must be greater than 0`
          : `${opts.label} must be at least 0`,
      )
      .refine((v) => v === null || v <= MAX_MONEY, `${opts.label} must not exceed ${MAX_MONEY}`)
      .optional(),
  );
}

const optionalNullableInt = (label: string) =>
  z.preprocess(
    (val) => (val === '' ? null : val),
    z
      .union([
        z.null(),
        z.number().int(`${label} must be an integer`).min(1, `${label} must be at least 1`),
        z
          .string()
          .trim()
          .min(1)
          .refine((s) => /^\d+$/.test(s), `${label} must be a positive integer`)
          .transform((s) => Number(s))
          .refine((n) => n >= 1, `${label} must be at least 1`),
      ])
      .optional(),
  );

const optionalNullableDate = (label: string) =>
  z.preprocess(
    (val) => (val === '' ? null : val),
    z
      .union([
        z.null(),
        z.date(),
        z
          .string()
          .trim()
          .min(1)
          .refine((s) => !Number.isNaN(Date.parse(s)), `${label} must be a valid date`)
          .transform((s) => new Date(s)),
      ])
      .refine((d) => d === null || !Number.isNaN(d.getTime()), `${label} must be a valid date`)
      .optional(),
  );

const couponCodeSchema = z
  .string()
  .trim()
  .min(1, 'Code is required')
  .max(64, 'Code must be at most 64 characters')
  .transform((s) => s.toUpperCase());

export const couponIdParamsSchema = z.object({
  id: z.string().uuid('Invalid coupon id'),
});

export const listAdminCouponsQuerySchema = z.object({
  page: z.union([z.string(), z.number()]).optional(),
  limit: z.union([z.string(), z.number()]).optional(),
  search: z.string().trim().optional(),
  isActive: z
    .union([
      z.boolean(),
      z.enum(['true', 'false']).transform((v) => v === 'true'),
    ])
    .optional(),
});

export const createAdminCouponSchema = z
  .object({
    code: couponCodeSchema,
    type: z.enum(['percent', 'fixed']),
    value: requiredPositiveMoney,
    minSubtotal: optionalNullableMoney({ positive: false, label: 'minSubtotal' }),
    maxDiscount: optionalNullableMoney({ positive: true, label: 'maxDiscount' }),
    startsAt: optionalNullableDate('startsAt'),
    expiresAt: optionalNullableDate('expiresAt'),
    usageLimit: optionalNullableInt('usageLimit'),
    perUserLimit: optionalNullableInt('perUserLimit'),
    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'percent' && data.value > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Percentage discount cannot exceed 100',
      });
    }
    if (data.startsAt && data.expiresAt && data.expiresAt <= data.startsAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'Expiration date must be after start date',
      });
    }
  });

export const updateAdminCouponSchema = z
  .object({
    code: couponCodeSchema.optional(),
    type: z.enum(['percent', 'fixed']).optional(),
    value: requiredPositiveMoney.optional(),
    minSubtotal: optionalNullableMoney({ positive: false, label: 'minSubtotal' }),
    maxDiscount: optionalNullableMoney({ positive: true, label: 'maxDiscount' }),
    startsAt: optionalNullableDate('startsAt'),
    expiresAt: optionalNullableDate('expiresAt'),
    usageLimit: optionalNullableInt('usageLimit'),
    perUserLimit: optionalNullableInt('perUserLimit'),
    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'percent' && data.value !== undefined && data.value > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Percentage discount cannot exceed 100',
      });
    }
    if (data.startsAt && data.expiresAt && data.expiresAt <= data.startsAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'Expiration date must be after start date',
      });
    }
  });

export type ListAdminCouponsQuery = z.infer<typeof listAdminCouponsQuerySchema>;
export type CreateAdminCouponBody = z.infer<typeof createAdminCouponSchema>;
export type UpdateAdminCouponBody = z.infer<typeof updateAdminCouponSchema>;
