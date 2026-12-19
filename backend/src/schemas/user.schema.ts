import { z } from 'zod';

export const updateMeSchema = z.object({
  name: z.string().trim().min(1, 'Name cannot be empty').max(100, 'Name is too long').optional(),
  phone: z
    .union([
      z
        .string()
        .trim()
        .max(50, 'Phone is too long')
        .transform((val) => (val === '' ? null : val)),
      z.null(),
    ])
    .optional(),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
