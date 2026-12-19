import { Router } from 'express';
import {
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
} from '../controllers/review.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  productIdParamSchema,
  reviewIdParamSchema,
  listProductReviewsQuerySchema,
  createReviewBodySchema,
  updateReviewBodySchema,
} from '../schemas/review.schema';

const router = Router();

/**
 * @route GET /api/products/:id/reviews
 * @desc List visible reviews for a product
 * @access Public
 * @tag Reviews
 */
router.get(
  '/products/:id/reviews',
  validate({ params: productIdParamSchema, query: listProductReviewsQuerySchema }),
  getProductReviews,
);

/**
 * @route POST /api/products/:id/reviews
 * @desc Create a review for a purchased product
 * @access Private
 * @tag Reviews
 * @body {rating, title, body}
 */
router.post(
  '/products/:id/reviews',
  auth,
  validate({ params: productIdParamSchema, body: createReviewBodySchema }),
  createReview,
);

/**
 * @route PUT /api/reviews/:id
 * @desc Update the current user's review
 * @access Private
 * @tag Reviews
 * @body {rating, title, body}
 */
router.put(
  '/reviews/:id',
  auth,
  validate({ params: reviewIdParamSchema, body: updateReviewBodySchema }),
  updateReview,
);

/**
 * @route DELETE /api/reviews/:id
 * @desc Delete the current user's review
 * @access Private
 * @tag Reviews
 */
router.delete('/reviews/:id', auth, validate({ params: reviewIdParamSchema }), deleteReview);

export default router;
