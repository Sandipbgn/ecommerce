import { Router } from 'express';
import { getCategories } from '../controllers/category.controller';

const router = Router();

/**
 * @route GET /api/categories
 * @desc Get all active categories with active product counts
 * @access Public
 * @tag Categories
 */
router.get('/', getCategories);

export default router;
