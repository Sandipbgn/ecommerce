import { Router } from 'express';
import {
  addToCart,
  getCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from '../controllers/cart.controller';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  addToCartBodySchema,
  cartItemIdParamsSchema,
  updateCartItemBodySchema,
} from '../schemas/cart.schema';

const router = Router();

/**
 * @route POST /api/cart/add
 * @desc Add product or variant to cart
 * @access Private
 * @body {productId, variantId, quantity}
 */
router.post('/add', auth, validate({ body: addToCartBodySchema }), addToCart);

/**
 * @route GET /api/cart
 * @desc Get cart items with current pricing and availability
 * @access Private
 */
router.get('/', auth, getCart);

/**
 * @route PUT /api/cart/update/:id
 * @desc Update cart item quantity
 * @access Private
 * @body {quantity}
 */
router.put(
  '/update/:id',
  auth,
  validate({ params: cartItemIdParamsSchema, body: updateCartItemBodySchema }),
  updateCartItem,
);

/**
 * @route DELETE /api/cart/remove/:id
 * @desc Remove item from cart
 * @access Private
 */
router.delete('/remove/:id', auth, validate({ params: cartItemIdParamsSchema }), removeCartItem);

/**
 * @route DELETE /api/cart/clear
 * @desc Clear entire cart
 * @access Private
 */
router.delete('/clear', auth, clearCart);

export default router;
