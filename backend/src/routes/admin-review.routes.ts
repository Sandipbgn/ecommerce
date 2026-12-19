import { Router } from 'express';
import {
  getAdminReviews,
  updateReviewStatus,
  adminDeleteReview,
} from '../controllers/admin-review.controller';
import { auth, admin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adminReviewIdParamSchema,
  listAdminReviewsQuerySchema,
  updateReviewStatusBodySchema,
} from '../schemas/admin-review.schema';

const router = Router();

/**
 * @route GET /api/admin/reviews
 * @desc List all reviews with optional status and product filters (Admin only)
 * @access Private
 * @tag AdminReviews
 */
router.get('/', auth, admin, validate({ query: listAdminReviewsQuerySchema }), getAdminReviews);

/**
 * @route PUT /api/admin/reviews/:id/status
 * @desc Update review visibility status (Admin only)
 * @access Private
 * @tag AdminReviews
 * @body {status}
 */
router.put(
  '/:id/status',
  auth,
  admin,
  validate({ params: adminReviewIdParamSchema, body: updateReviewStatusBodySchema }),
  updateReviewStatus,
);

/**
 * @route DELETE /api/admin/reviews/:id
 * @desc Delete any review (Admin only)
 * @access Private
 * @tag AdminReviews
 */
router.delete(
  '/:id',
  auth,
  admin,
  validate({ params: adminReviewIdParamSchema }),
  adminDeleteReview,
);

export default router;
