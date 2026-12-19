import type { Express } from 'express';
import express from 'express';
import path from 'path';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import addressRoutes from './address.routes';
import categoryRoutes from './category.routes';
import productRoutes from './product.routes';
import cartRoutes from './cart.routes';
import couponRoutes from './coupon.routes';
import orderRoutes from './order.routes';
import paymentRoutes from './payment.routes';
import paymentHistoryRoutes from './payment-history.routes';
import wishlistRoutes from './wishlist.routes';
import reviewRoutes from './review.routes';
import adminCategoryRoutes from './admin-category.routes';
import adminProductRoutes from './admin-product.routes';
import adminCouponRoutes from './admin-coupon.routes';
import adminOrderRoutes from './admin-order.routes';
import adminPaymentRoutes from './admin-payment.routes';
import adminReviewRoutes from './admin-review.routes';
import adminInventoryRoutes from './admin-inventory.routes';
import adminUserRoutes from './admin-user.routes';
import adminAuditRoutes from './admin-audit.routes';
import dashboardRoutes from './dashboard.routes';

const registerRoutes = (app: Express): void => {
  // Serve static files from storage directory
  app.use('/storage', express.static(path.resolve(__dirname, '../../storage')));

  app.use('/api/auth', authRoutes);
  app.use('/api/user', userRoutes);
  app.use('/api/addresses', addressRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/coupons', couponRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/checkout', paymentRoutes);
  app.use('/api/payments', paymentHistoryRoutes);
  app.use('/api/wishlist', wishlistRoutes);

  app.use('/api/admin/categories', adminCategoryRoutes);
  app.use('/api/admin/products', adminProductRoutes);
  app.use('/api/admin/coupons', adminCouponRoutes);
  app.use('/api/admin/orders', adminOrderRoutes);
  app.use('/api/admin/payments', adminPaymentRoutes);
  app.use('/api/admin/reviews', adminReviewRoutes);
  app.use('/api/admin/inventory', adminInventoryRoutes);
  app.use('/api/admin/users', adminUserRoutes);
  app.use('/api/admin/audit-logs', adminAuditRoutes);
  app.use('/api/admin', dashboardRoutes);

  app.use('/api', reviewRoutes);
};

export default registerRoutes;
