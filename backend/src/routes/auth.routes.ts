import { Router } from 'express';
import {
  register,
  login,
  refresh,
  logout,
  changePassword,
} from '../controllers/auth.controller';
import { auth } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rate-limit';
import { validate } from '../middleware/validate';
import {
  registerSchema,
  loginSchema,
  changePasswordSchema,
} from '../schemas/auth.schema';

const router = Router();

/**
 * @route POST /api/auth/register
 * @desc Register a new user and issue access and refresh tokens
 * @access Public
 * @body {name, email, password}
 */
router.post('/register', authRateLimiter, validate({ body: registerSchema }), register);

/**
 * @route POST /api/auth/login
 * @desc Authenticate a user and issue access and refresh tokens
 * @access Public
 * @body {email, password}
 */
router.post('/login', authRateLimiter, validate({ body: loginSchema }), login);

/**
 * @route POST /api/auth/refresh
 * @desc Rotate refresh token cookie and issue a new access token
 * @access Public
 */
router.post('/refresh', refresh);

/**
 * @route POST /api/auth/logout
 * @desc Revoke current refresh token and clear refresh cookie
 * @access Public
 */
router.post('/logout', logout);

/**
 * @route POST /api/auth/change-password
 * @desc Change current user password and revoke all refresh sessions
 * @access Private
 * @body {currentPassword, newPassword}
 */
router.post(
  '/change-password',
  auth,
  validate({ body: changePasswordSchema }),
  changePassword,
);

export default router;
