import { z } from 'zod';
import { optionalBooleanField, productListQuerySchema } from './product.schema';

export const adminProductListQuerySchema = productListQuerySchema.extend({
  isActive: optionalBooleanField,
});

export type AdminProductListQuery = z.infer<typeof adminProductListQuerySchema>;
