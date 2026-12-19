import { Router } from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  addProductImages,
  deleteProductImage,
  reorderProductImages,
  createProductVariant,
  updateProductVariant,
  deleteProductVariant,
} from '../controllers/product.controller';
import { auth, admin } from '../middleware/auth';
import { cleanupUploadsOnError, uploadImages } from '../middleware/upload';
import { validate } from '../middleware/validate';
import {
  createProductSchema,
  createVariantSchema,
  productIdOrSlugParamSchema,
  productIdParamSchema,
  productImageParamSchema,
  productListQuerySchema,
  productVariantParamSchema,
  reorderImagesSchema,
  updateProductSchema,
  updateVariantSchema,
} from '../schemas/product.schema';

const router = Router();

/**
 * @route GET /api/products
 * @desc Get active products with pagination, search, filtering, and sorting
 * @access Public
 * @tag Products
 */
router.get('/', validate({ query: productListQuerySchema }), getProducts);

/**
 * @route GET /api/products/:idOrSlug
 * @desc Get a single product by ID or slug with category, images, and active variants
 * @access Public
 * @tag Products
 */
router.get('/:idOrSlug', validate({ params: productIdOrSlugParamSchema }), getProductById);

/**
 * @route POST /api/products
 * @desc Create a new product with optional images (Admin only)
 * @access Private/Admin
 * @tag Products
 * @body {name, description, price, compareAtPrice, sku, categoryId, stock, isActive, slug}
 */
router.post(
  '/',
  auth,
  admin,
  uploadImages('images', 6),
  validate({ body: createProductSchema }),
  createProduct,
);

/**
 * @route PUT /api/products/:id/images/order
 * @desc Reorder product images and update cover image (Admin only)
 * @access Private/Admin
 * @tag Products
 * @body {imageIds}
 */
router.put(
  '/:id/images/order',
  auth,
  admin,
  validate({ params: productIdParamSchema, body: reorderImagesSchema }),
  reorderProductImages,
);

/**
 * @route POST /api/products/:id/images
 * @desc Upload additional images for a product (Admin only)
 * @access Private/Admin
 * @tag Products
 */
router.post(
  '/:id/images',
  auth,
  admin,
  uploadImages('images', 6),
  validate({ params: productIdParamSchema }),
  addProductImages,
);

/**
 * @route DELETE /api/products/:id/images/:imageId
 * @desc Delete a product image from database and disk (Admin only)
 * @access Private/Admin
 * @tag Products
 */
router.delete(
  '/:id/images/:imageId',
  auth,
  admin,
  validate({ params: productImageParamSchema }),
  deleteProductImage,
);

/**
 * @route POST /api/products/:id/variants
 * @desc Create a variant for a product with initial stock movement (Admin only)
 * @access Private/Admin
 * @tag Products
 * @body {name, sku, price, stock, attributes, isActive}
 */
router.post(
  '/:id/variants',
  auth,
  admin,
  validate({ params: productIdParamSchema, body: createVariantSchema }),
  createProductVariant,
);

/**
 * @route PUT /api/products/:id/variants/:variantId
 * @desc Update a product variant without modifying stock (Admin only)
 * @access Private/Admin
 * @tag Products
 * @body {name, sku, price, attributes, isActive}
 */
router.put(
  '/:id/variants/:variantId',
  auth,
  admin,
  validate({ params: productVariantParamSchema, body: updateVariantSchema }),
  updateProductVariant,
);

/**
 * @route DELETE /api/products/:id/variants/:variantId
 * @desc Soft-delete a product variant (Admin only)
 * @access Private/Admin
 * @tag Products
 */
router.delete(
  '/:id/variants/:variantId',
  auth,
  admin,
  validate({ params: productVariantParamSchema }),
  deleteProductVariant,
);

/**
 * @route PUT /api/products/:id
 * @desc Update a product without modifying stock (Admin only)
 * @access Private/Admin
 * @tag Products
 * @body {name, description, price, compareAtPrice, sku, categoryId, isActive, slug}
 */
router.put(
  '/:id',
  auth,
  admin,
  uploadImages('images', 6),
  validate({ params: productIdParamSchema, body: updateProductSchema }),
  updateProduct,
);

/**
 * @route DELETE /api/products/:id
 * @desc Soft-delete a product (Admin only)
 * @access Private/Admin
 * @tag Products
 */
router.delete(
  '/:id',
  auth,
  admin,
  validate({ params: productIdParamSchema }),
  deleteProduct,
);

router.use(cleanupUploadsOnError);

export default router;
