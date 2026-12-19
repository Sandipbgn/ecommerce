import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { cartItemInclude, getCartView, toCartItemSummary } from '../services/pricing';
import type {
  AddToCartBody,
  CartItemIdParams,
  UpdateCartItemBody,
} from '../schemas/cart.schema';

function requireUserId(req: Parameters<RequestHandler>[0]): string {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  return req.user.id;
}

export const addToCart: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { productId, variantId, quantity } = (req.valid?.body ?? req.body) as AddToCartBody;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      stock: true,
      isActive: true,
      category: { select: { isActive: true } },
      variants: {
        where: { isActive: true },
        select: { id: true },
      },
    },
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  if (!product.isActive || !product.category.isActive) {
    throw new HttpError(409, `${product.name} is not available`);
  }

  const resolvedVariantId = variantId ?? null;
  const hasActiveVariants = product.variants.length > 0;
  let availableStock = product.stock;

  if (hasActiveVariants && resolvedVariantId === null) {
    throw new HttpError(400, 'Variant selection is required for this product');
  }

  if (resolvedVariantId !== null) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: resolvedVariantId },
      select: {
        id: true,
        productId: true,
        name: true,
        stock: true,
        isActive: true,
      },
    });

    if (!variant || variant.productId !== productId) {
      throw new HttpError(404, 'Product variant not found');
    }

    if (!variant.isActive) {
      throw new HttpError(409, `${product.name} (${variant.name}) is not available`);
    }

    availableStock = variant.stock;
  }

  const saveOrMerge = async () => {
    const existing = await prisma.cartItem.findFirst({
      where: {
        userId,
        productId,
        variantId: resolvedVariantId,
      },
    });

    const newQuantity = (existing?.quantity ?? 0) + quantity;
    if (newQuantity > availableStock) {
      throw new HttpError(409, `Insufficient stock for ${product.name}`);
    }

    if (existing) {
      return prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: newQuantity },
        include: cartItemInclude,
      });
    }

    return prisma.cartItem.create({
      data: {
        userId,
        productId,
        variantId: resolvedVariantId,
        quantity,
      },
      include: cartItemInclude,
    });
  };

  let cartItem;
  try {
    cartItem = await saveOrMerge();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      // Concurrent add for the same (userId, productId, variantId): retry merge once
      cartItem = await saveOrMerge();
    } else {
      throw err;
    }
  }

  res.status(200).json({
    message: 'Product added to cart',
    data: toCartItemSummary(cartItem),
  });
};

export const getCart: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const cart = await getCartView(prisma, userId);

  res.status(200).json({
    message: 'Cart retrieved successfully',
    data: cart,
  });
};

export const updateCartItem: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = (req.valid?.params ?? req.params) as CartItemIdParams;
  const { quantity } = (req.valid?.body ?? req.body) as UpdateCartItemBody;

  const cartItem = await prisma.cartItem.findFirst({
    where: { id, userId },
    include: cartItemInclude,
  });

  if (!cartItem) {
    throw new HttpError(404, 'Cart item not found');
  }

  if (!cartItem.product.isActive || !cartItem.product.category.isActive) {
    throw new HttpError(409, `${cartItem.product.name} is not available`);
  }

  if (cartItem.variantId === null && cartItem.product.variants.length > 0) {
    throw new HttpError(409, `Variant selection is required for ${cartItem.product.name}`);
  }

  if (cartItem.variantId !== null && (!cartItem.variant || !cartItem.variant.isActive)) {
    throw new HttpError(409, `${cartItem.product.name} is not available`);
  }

  const availableStock = cartItem.variant
    ? cartItem.variant.stock
    : cartItem.product.stock;

  if (quantity > availableStock) {
    throw new HttpError(409, `Insufficient stock for ${cartItem.product.name}`);
  }

  const updated = await prisma.cartItem.update({
    where: { id },
    data: { quantity },
    include: cartItemInclude,
  });

  res.status(200).json({
    message: 'Cart item updated',
    data: toCartItemSummary(updated),
  });
};

export const removeCartItem: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = (req.valid?.params ?? req.params) as CartItemIdParams;

  const deleted = await prisma.cartItem.deleteMany({
    where: { id, userId },
  });

  if (deleted.count === 0) {
    throw new HttpError(404, 'Cart item not found');
  }

  res.status(200).json({
    message: 'Item removed from cart',
    data: null,
  });
};

export const clearCart: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);

  await prisma.cartItem.deleteMany({
    where: { userId },
  });

  res.status(200).json({
    message: 'Cart cleared successfully',
    data: null,
  });
};
