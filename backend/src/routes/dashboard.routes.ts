import { Router } from 'express';
import { getSalesAnalytics } from '../controllers/dashboard.controller';
import { auth, admin } from '../middleware/auth';

const router = Router();

/**
 * @route GET /api/admin/dashboard
 * @desc Get sales and inventory analytics
 * @access Private/Admin
 */
router.get('/dashboard', auth, admin, getSalesAnalytics);

export default router;
