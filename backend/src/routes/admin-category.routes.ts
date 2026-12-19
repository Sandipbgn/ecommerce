import { Router } from 'express';
import {
  getAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
} from '../controllers/admin-category.controller';
import { auth, admin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from '../schemas/admin-category.schema';

const router = Router();

/**
 * @route GET /api/admin/categories
 * @desc Get all categories including inactive ones (Admin only)
 * @access Private/Admin
 * @tag Categories
 */
router.get('/', auth, admin, getAdminCategories);

/**
 * @route POST /api/admin/categories
 * @desc Create a new category (Admin only)
 * @access Private/Admin
 * @tag Categories
 * @body {name, slug, parentId, imageUrl, isActive}
 */
router.post('/', auth, admin, validate({ body: createCategorySchema }), createAdminCategory);

/**
 * @route PUT /api/admin/categories/:id
 * @desc Update a category (Admin only)
 * @access Private/Admin
 * @tag Categories
 * @body {name, slug, parentId, imageUrl, isActive}
 */
router.put(
  '/:id',
  auth,
  admin,
  validate({ params: categoryIdParamSchema, body: updateCategorySchema }),
  updateAdminCategory,
);

/**
 * @route DELETE /api/admin/categories/:id
 * @desc Delete an empty category (Admin only)
 * @access Private/Admin
 * @tag Categories
 */
router.delete(
  '/:id',
  auth,
  admin,
  validate({ params: categoryIdParamSchema }),
  deleteAdminCategory,
);

export default router;
