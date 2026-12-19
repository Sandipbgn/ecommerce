import { z } from 'zod';

/**
 * Trimmed non-empty string validator.
 */
export function nonEmptyTrimmedString(message: string): z.ZodType<string> {
  return z.string().trim().min(1, message);
}

/**
 * Optional string that turns blank/whitespace strings into undefined.
 */
export const optionalTrimmedString = z.preprocess(
  (val) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed === '' ? undefined : trimmed;
    }
    return val;
  },
  z.string().optional(),
);

/**
 * Optional slug string input (blank/whitespace treated as omitted).
 */
export const optionalSlugInput = optionalTrimmedString;

/**
 * Optional nullable string: undefined stays undefined; null or blank becomes null.
 */
export const optionalNullableTrimmedString = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed === '' ? null : trimmed;
    }
    return val;
  },
  z.string().nullable().optional(),
);

/**
 * Required non-negative finite number (supports JSON numbers and multipart numeric strings).
 */
export function requiredNonNegativeNumber(label: string): z.ZodType<number> {
  return z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed === '') return NaN;
        return Number(trimmed);
      }
      if (typeof val === 'number') return val;
      return NaN;
    },
    z.number({ message: `${label} must be a valid number` }).finite(`${label} must be finite`).min(0, `${label} must be at least 0`),
  );
}

/**
 * Optional non-negative finite number (blank string becomes undefined).
 */
export const optionalNonNegativeNumber = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return undefined;
      return Number(trimmed);
    }
    if (typeof val === 'number') return val;
    return NaN;
  },
  z.number({ message: 'Value must be a valid number' }).finite().min(0).optional(),
);

/**
 * Optional nullable non-negative number (null or blank string becomes null; undefined stays undefined).
 */
export const optionalNullableNonNegativeNumber = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return null;
      return Number(trimmed);
    }
    if (typeof val === 'number') return val;
    return NaN;
  },
  z.number({ message: 'Value must be a valid number' }).finite().min(0).nullable().optional(),
);

/**
 * Required non-negative integer (supports JSON integers and multipart numeric strings).
 */
export function requiredNonNegativeInt(label: string): z.ZodType<number> {
  return z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed === '') return NaN;
        return Number(trimmed);
      }
      if (typeof val === 'number') return val;
      return NaN;
    },
    z
      .number({ message: `${label} must be a valid integer` })
      .int(`${label} must be a whole number`)
      .min(0, `${label} must be at least 0`),
  );
}

/**
 * Optional boolean accepting booleans or 'true'/'false' strings (blank becomes undefined).
 */
export const optionalBooleanField = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const normalized = val.trim().toLowerCase();
      if (normalized === '') return undefined;
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    return val;
  },
  z.boolean().optional(),
);

const forbiddenStockField = z
  .unknown()
  .refine((val) => val === undefined, {
    message: 'Stock cannot be updated directly; use /api/admin/inventory/adjust',
  })
  .optional();

export const productIdParamSchema = z.object({
  id: nonEmptyTrimmedString('Product ID is required'),
});

export const productIdOrSlugParamSchema = z.object({
  idOrSlug: nonEmptyTrimmedString('Product ID or slug is required'),
});

export const productImageParamSchema = z.object({
  id: nonEmptyTrimmedString('Product ID is required'),
  imageId: nonEmptyTrimmedString('Image ID is required'),
});

export const productVariantParamSchema = z.object({
  id: nonEmptyTrimmedString('Product ID is required'),
  variantId: nonEmptyTrimmedString('Variant ID is required'),
});

export const productListQuerySchema = z.object({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  category: optionalTrimmedString,
  minPrice: optionalNonNegativeNumber,
  maxPrice: optionalNonNegativeNumber,
  search: optionalTrimmedString,
  sortBy: z.enum(['createdAt', 'price', 'name', 'ratingAvg']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  inStock: optionalBooleanField,
});

export const createProductSchema = z.object({
  name: nonEmptyTrimmedString('Product name is required').pipe(
    z.string().max(200, 'Product name must be at most 200 characters'),
  ),
  slug: optionalSlugInput,
  description: nonEmptyTrimmedString('Product description is required'),
  price: requiredNonNegativeNumber('Price'),
  compareAtPrice: optionalNullableNonNegativeNumber,
  sku: optionalNullableTrimmedString,
  categoryId: nonEmptyTrimmedString('Category ID is required'),
  stock: requiredNonNegativeInt('Stock'),
  isActive: optionalBooleanField.default(true),
});

export const updateProductSchema = z.object({
  name: nonEmptyTrimmedString('Product name cannot be empty')
    .pipe(z.string().max(200, 'Product name must be at most 200 characters'))
    .optional(),
  slug: optionalSlugInput,
  description: nonEmptyTrimmedString('Product description cannot be empty').optional(),
  price: requiredNonNegativeNumber('Price').optional(),
  compareAtPrice: optionalNullableNonNegativeNumber,
  sku: optionalNullableTrimmedString,
  categoryId: nonEmptyTrimmedString('Category ID cannot be empty').optional(),
  isActive: optionalBooleanField,
  stock: forbiddenStockField,
});

export const reorderImagesSchema = z.object({
  imageIds: z.array(nonEmptyTrimmedString('Image ID cannot be empty')),
});

const variantAttributesSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export const createVariantSchema = z.object({
  name: nonEmptyTrimmedString('Variant name is required').pipe(
    z.string().max(120, 'Variant name must be at most 120 characters'),
  ),
  sku: optionalNullableTrimmedString,
  price: optionalNullableNonNegativeNumber,
  stock: requiredNonNegativeInt('Stock'),
  attributes: variantAttributesSchema.default({}),
  isActive: optionalBooleanField.default(true),
});

export const updateVariantSchema = z.object({
  name: nonEmptyTrimmedString('Variant name cannot be empty')
    .pipe(z.string().max(120, 'Variant name must be at most 120 characters'))
    .optional(),
  sku: optionalNullableTrimmedString,
  price: optionalNullableNonNegativeNumber,
  attributes: variantAttributesSchema.optional(),
  isActive: optionalBooleanField,
  stock: forbiddenStockField,
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ReorderImagesInput = z.infer<typeof reorderImagesSchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
