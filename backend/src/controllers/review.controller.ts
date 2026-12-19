import type { Request, RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { parsePagination, pageMeta } from '../lib/pagination';
import { recomputeRating } from '../services/reviews';
import type {
  ProductIdParams,
  ReviewIdParams,
  CreateReviewBody,
  UpdateReviewBody,
} from '../schemas/review.schema';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  return req.user.id;
}

export const getProductReviews: RequestHandler = async (req, res) => {
  const { id: productId } = req.valid?.params as ProductIdParams;
  const { page, limit, skip, take } = parsePagination(req.valid?.query);

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  const where: Prisma.ReviewWhereInput = { productId, status: 'visible' };

  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: {
        user: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    message: 'Reviews fetched successfully',
    data: reviews,
    meta: pageMeta(total, page, limit),
  });
};

export const createReview: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id: productId } = req.valid?.params as ProductIdParams;
  const body = req.valid?.body as CreateReviewBody;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  const purchasedItem = await prisma.orderItem.findFirst({
    where: {
      productId,
      order: {
        userId,
        status: { in: ['paid', 'shipped', 'delivered'] },
      },
    },
    select: { id: true },
  });

  if (!purchasedItem) {
    throw new HttpError(403, 'You can only review products you have purchased');
  }

  try {
    const review = await prisma.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({
        where: { productId_userId: { productId, userId } },
        select: { id: true },
      });

      if (existing) {
        throw new HttpError(409, 'You have already reviewed this product');
      }

      const created = await tx.review.create({
        data: {
          productId,
          userId,
          rating: body.rating,
          title: body.title ?? null,
          body: body.body ?? null,
          status: 'visible',
        },
        include: {
          user: {
            select: { name: true },
          },
        },
      });

      await recomputeRating(tx, productId);
      return created;
    });

    res.status(201).json({
      message: 'Review created successfully',
      data: review,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new HttpError(409, 'You have already reviewed this product');
    }
    throw err;
  }
};

export const updateReview: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as ReviewIdParams;
  const body = req.valid?.body as UpdateReviewBody;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id },
    });

    if (!existing || existing.userId !== userId) {
      throw new HttpError(404, 'Review not found');
    }

    const review = await tx.review.update({
      where: { id },
      data: {
        ...(body.rating !== undefined ? { rating: body.rating } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.body !== undefined ? { body: body.body } : {}),
      },
      include: {
        user: {
          select: { name: true },
        },
      },
    });

    await recomputeRating(tx, existing.productId);
    return review;
  });

  res.status(200).json({
    message: 'Review updated successfully',
    data: updated,
  });
};

export const deleteReview: RequestHandler = async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.valid?.params as ReviewIdParams;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id },
    });

    if (!existing || existing.userId !== userId) {
      throw new HttpError(404, 'Review not found');
    }

    await tx.review.delete({ where: { id } });
    await recomputeRating(tx, existing.productId);
  });

  res.status(200).json({
    message: 'Review deleted successfully',
    data: null,
  });
};
