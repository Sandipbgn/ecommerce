import { Router } from 'express';
import {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
} from '../controllers/wishlist.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { addWishlistBodySchema, wishlistProductParamSchema } from '../schemas/wishlist.schema';

const router = Router();

/**
 * @route GET /api/wishlist
 * @desc Get current user's wishlist items
 * @access Private
 * @tag Wishlist
 */
router.get('/', auth, getWishlist);

/**
 * @route POST /api/wishlist
 * @desc Add a product to current user's wishlist (idempotent)
 * @access Private
 * @tag Wishlist
 * @body {productId}
 */
router.post('/', auth, validate({ body: addWishlistBodySchema }), addToWishlist);

/**
 * @route DELETE /api/wishlist/:productId
 * @desc Remove a product from current user's wishlist
 * @access Private
 * @tag Wishlist
 */
router.delete(
  '/:productId',
  auth,
  validate({ params: wishlistProductParamSchema }),
  removeFromWishlist,
);

export default router;
