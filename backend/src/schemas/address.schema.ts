import { z } from 'zod';

const optionalLine2 = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .optional()
  .transform((val) => (val === '' ? null : val));

export const addressIdParamSchema = z.object({
  id: z.string().uuid('Invalid address ID'),
});

export const createAddressBodySchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(200),
  phone: z.string().trim().min(1, 'Phone is required').max(50),
  line1: z.string().trim().min(1, 'Address line 1 is required').max(200),
  line2: optionalLine2,
  city: z.string().trim().min(1, 'City is required').max(100),
  state: z.string().trim().min(1, 'State is required').max(100),
  postalCode: z.string().trim().min(1, 'Postal code is required').max(30),
  country: z.string().trim().min(1, 'Country is required').max(100),
  isDefault: z.boolean().optional(),
});

export const updateAddressBodySchema = z.object({
  fullName: z.string().trim().min(1, 'Full name cannot be empty').max(200).optional(),
  phone: z.string().trim().min(1, 'Phone cannot be empty').max(50).optional(),
  line1: z.string().trim().min(1, 'Address line 1 cannot be empty').max(200).optional(),
  line2: optionalLine2,
  city: z.string().trim().min(1, 'City cannot be empty').max(100).optional(),
  state: z.string().trim().min(1, 'State cannot be empty').max(100).optional(),
  postalCode: z.string().trim().min(1, 'Postal code cannot be empty').max(30).optional(),
  country: z.string().trim().min(1, 'Country cannot be empty').max(100).optional(),
  isDefault: z.boolean().optional(),
});

export type AddressIdParams = z.infer<typeof addressIdParamSchema>;
export type CreateAddressBody = z.infer<typeof createAddressBodySchema>;
export type UpdateAddressBody = z.infer<typeof updateAddressBodySchema>;
