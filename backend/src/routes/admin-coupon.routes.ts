import { Router } from 'express';
import {
  createCoupon,
  deleteCoupon,
  getCoupons,
  updateCoupon,
} from '../controllers/admin-coupon.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  couponIdParamsSchema,
  createAdminCouponSchema,
  listAdminCouponsQuerySchema,
  updateAdminCouponSchema,
} from '../schemas/admin-coupon.schema';

const router = Router();

/**
 * @route GET /api/admin/coupons
 * @desc Get all coupons with pagination (Admin only)
 * @access Private
 * @tag Admin Coupons
 */
router.get('/', auth, admin, validate({ query: listAdminCouponsQuerySchema }), getCoupons);

/**
 * @route POST /api/admin/coupons
 * @desc Create a new coupon (Admin only)
 * @access Private
 * @tag Admin Coupons
 * @body {code, type, value, minSubtotal, maxDiscount, startsAt, expiresAt, usageLimit, perUserLimit, isActive}
 */
router.post('/', auth, admin, validate({ body: createAdminCouponSchema }), createCoupon);

/**
 * @route PUT /api/admin/coupons/:id
 * @desc Update a coupon (Admin only)
 * @access Private
 * @tag Admin Coupons
 * @body {code, type, value, minSubtotal, maxDiscount, startsAt, expiresAt, usageLimit, perUserLimit, isActive}
 */
router.put(
  '/:id',
  auth,
  admin,
  validate({ params: couponIdParamsSchema, body: updateAdminCouponSchema }),
  updateCoupon,
);

/**
 * @route DELETE /api/admin/coupons/:id
 * @desc Deactivate a coupon (Admin only)
 * @access Private
 * @tag Admin Coupons
 */
router.delete('/:id', auth, admin, validate({ params: couponIdParamsSchema }), deleteCoupon);

export default router;
