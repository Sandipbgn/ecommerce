import { Router } from 'express';
import {
  adjustInventory,
  listInventory,
  listMovements,
} from '../controllers/admin-inventory.controller';
import { admin, auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  adjustInventoryBodySchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
} from '../schemas/admin-inventory.schema';

const router = Router();

/**
 * @route GET /api/admin/inventory
 * @desc List inventory levels for products and variants (Admin)
 * @access Private
 */
router.get('/', auth, admin, validate({ query: listInventoryQuerySchema }), listInventory);

/**
 * @route POST /api/admin/inventory/adjust
 * @desc Adjust stock for a product or variant (Admin)
 * @access Private
 * @body {productId, variantId, delta, reason, note}
 */
router.post(
  '/adjust',
  auth,
  admin,
  validate({ body: adjustInventoryBodySchema }),
  adjustInventory,
);

/**
 * @route GET /api/admin/inventory/movements
 * @desc List stock movement history (Admin)
 * @access Private
 */
router.get(
  '/movements',
  auth,
  admin,
  validate({ query: listMovementsQuerySchema }),
  listMovements,
);

export default router;
