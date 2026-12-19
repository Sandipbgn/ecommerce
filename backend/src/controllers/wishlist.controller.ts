import type { Request, RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import type { AddWishlistBody, WishlistProductParams } from '../schemas/wishlist.schema';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  return req.user.id;
}

const wishlistInclude = {
  product: {
    include: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
      images: {
        orderBy: { position: 'asc' as const },
      },
    },
  },
};

export const getWishlist: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);

  const items = await prisma.wishlistItem.findMany({
    where: { userId },
    include: wishlistInclude,
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    message: 'Wishlist fetched successfully',
    data: items,
  });
};

export const addToWishlist: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { productId } = req.valid?.body as AddWishlistBody;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, isActive: true },
  });

  if (!product || !product.isActive) {
    throw new HttpError(404, 'Product not found');
  }

  const item = await prisma.wishlistItem.upsert({
    where: {
      userId_productId: { userId, productId },
    },
    create: { userId, productId },
    update: {},
    include: wishlistInclude,
  });

  res.status(200).json({
    message: 'Product added to wishlist',
    data: item,
  });
};

export const removeFromWishlist: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { productId } = req.valid?.params as WishlistProductParams;

  await prisma.wishlistItem.deleteMany({
    where: { userId, productId },
  });

  res.status(200).json({
    message: 'Product removed from wishlist',
    data: null,
  });
};
