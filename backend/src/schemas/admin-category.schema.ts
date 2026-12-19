import { z } from 'zod';
import {
  nonEmptyTrimmedString,
  optionalBooleanField,
  optionalNullableTrimmedString,
  optionalSlugInput,
} from './product.schema';

export const categoryIdParamSchema = z.object({
  id: nonEmptyTrimmedString('Category ID is required'),
});

export const createCategorySchema = z.object({
  name: nonEmptyTrimmedString('Category name is required').pipe(
    z.string().max(120, 'Category name must be at most 120 characters'),
  ),
  slug: optionalSlugInput,
  parentId: optionalNullableTrimmedString,
  imageUrl: optionalNullableTrimmedString,
  isActive: optionalBooleanField.default(true),
});

export const updateCategorySchema = z.object({
  name: nonEmptyTrimmedString('Category name cannot be empty')
    .pipe(z.string().max(120, 'Category name must be at most 120 characters'))
    .optional(),
  slug: optionalSlugInput,
  parentId: optionalNullableTrimmedString,
  imageUrl: optionalNullableTrimmedString,
  isActive: optionalBooleanField,
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
