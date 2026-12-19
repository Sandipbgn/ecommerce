import { Router } from 'express';
import {
  getUserById,
  listUsers,
  resetUserPassword,
  updateUser,
} from '../controllers/admin-user.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  listUsersQuerySchema,
  resetPasswordBodySchema,
  updateUserBodySchema,
  userIdParamsSchema,
} from '../schemas/admin-user.schema';

const router = Router();

/**
 * @route GET /api/admin/users
 * @desc List all users with filters and pagination (Admin)
 * @access Private
 */
router.get('/', auth, admin, validate({ query: listUsersQuerySchema }), listUsers);

/**
 * @route GET /api/admin/users/:id
 * @desc Get user detail with orderCount and totalSpent (Admin)
 * @access Private
 */
router.get('/:id', auth, admin, validate({ params: userIdParamsSchema }), getUserById);

/**
 * @route PUT /api/admin/users/:id
 * @desc Update a user role or active status (Admin)
 * @access Private
 * @body {role, isActive}
 */
router.put(
  '/:id',
  auth,
  admin,
  validate({ params: userIdParamsSchema, body: updateUserBodySchema }),
  updateUser,
);

/**
 * @route POST /api/admin/users/:id/reset-password
 * @desc Reset a user password and revoke all sessions (Admin)
 * @access Private
 * @body {newPassword}
 */
router.post(
  '/:id/reset-password',
  auth,
  admin,
  validate({ params: userIdParamsSchema, body: resetPasswordBodySchema }),
  resetUserPassword,
);

export default router;
