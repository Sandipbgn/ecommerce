import { Router } from 'express';
import { getAdminProducts } from '../controllers/admin-product.controller';
import { auth, admin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { adminProductListQuerySchema } from '../schemas/admin-product.schema';

const router = Router();

/**
 * @route GET /api/admin/products
 * @desc Get all products including inactive ones with filtering and pagination (Admin only)
 * @access Private/Admin
 * @tag Products
 */
router.get(
  '/',
  auth,
  admin,
  validate({ query: adminProductListQuerySchema }),
  getAdminProducts,
);

export default router;
