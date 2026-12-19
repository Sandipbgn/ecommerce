import { z } from 'zod';

const booleanQueryParam = z
  .enum(['true', 'false', '1', '0'])
  .transform((val) => val === 'true' || val === '1');

export const listUsersQuerySchema = z.object({
  search: z.string().trim().optional(),
  role: z.enum(['user', 'admin']).optional(),
  isActive: booleanQueryParam.optional(),
});

export const userIdParamsSchema = z.object({
  id: z.string().uuid('Invalid user id'),
});

export const updateUserBodySchema = z
  .object({
    role: z.enum(['user', 'admin']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.role !== undefined || data.isActive !== undefined, {
    message: 'At least one of role or isActive must be provided',
  });

export const resetPasswordBodySchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
