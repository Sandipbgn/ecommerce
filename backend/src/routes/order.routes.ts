import { Router } from 'express';
import {
  cancelUserOrder,
  createOrder,
  getOrderById,
  getOrders,
  getUserOrders,
  updateOrderStatus,
} from '../controllers/order.controller';
import { auth, admin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adminOrdersQuerySchema,
  createOrderBodySchema,
  orderIdParamsSchema,
  updateOrderStatusBodySchema,
  userOrdersQuerySchema,
} from '../schemas/order.schema';

const router = Router();

/**
 * @route POST /api/orders
 * @desc Create a new order from cart
 * @access Private
 * @body {addressId, couponCode}
 */
router.post('/', auth, validate({ body: createOrderBodySchema }), createOrder);

/**
 * @route GET /api/orders
 * @desc Get all orders with filters (Admin only)
 * @access Private/Admin
 */
router.get('/', auth, admin, validate({ query: adminOrdersQuerySchema }), getOrders);

/**
 * @route GET /api/orders/user
 * @desc Get logged-in user's orders
 * @access Private
 */
router.get('/user', auth, validate({ query: userOrdersQuerySchema }), getUserOrders);

/**
 * @route GET /api/orders/:id
 * @desc Get order details
 * @access Private
 */
router.get('/:id', auth, validate({ params: orderIdParamsSchema }), getOrderById);

/**
 * @route POST /api/orders/:id/cancel
 * @desc Cancel a pending order owned by the user
 * @access Private
 */
router.post('/:id/cancel', auth, validate({ params: orderIdParamsSchema }), cancelUserOrder);

/**
 * @route PUT /api/orders/:id/status
 * @desc Update order status (Admin only)
 * @access Private/Admin
 * @body {status, note}
 */
router.put(
  '/:id/status',
  auth,
  admin,
  validate({ params: orderIdParamsSchema, body: updateOrderStatusBodySchema }),
  updateOrderStatus,
);

export default router;
