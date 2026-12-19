import { Router } from 'express';
import { getMe, updateMe } from '../controllers/user.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { updateMeSchema } from '../schemas/user.schema';

const router = Router();

/**
 * @route GET /api/user/me
 * @desc Get current user profile
 * @access Private
 */
router.get('/me', auth, getMe);

/**
 * @route PUT /api/user/me
 * @desc Update current user profile
 * @access Private
 * @body {name, phone}
 */
router.put('/me', auth, validate({ body: updateMeSchema }), updateMe);

export default router;
