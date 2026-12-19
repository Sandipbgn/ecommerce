import { Router } from 'express';
import { validateCouponHandler } from '../controllers/coupon.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { validateCouponSchema } from '../schemas/coupon.schema';

const router = Router();

/**
 * @route POST /api/coupons/validate
 * @desc Validate a coupon code against the current user's cart
 * @access Private
 * @tag Coupons
 * @body {code}
 */
router.post('/validate', auth, validate({ body: validateCouponSchema }), validateCouponHandler);

export default router;
