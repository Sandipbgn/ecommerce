import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { parsePagination, pageMeta } from '../lib/pagination';
import { audit } from '../lib/audit';
import { recomputeRating } from '../services/reviews';
import type {
  AdminReviewIdParams,
  ListAdminReviewsQuery,
  UpdateReviewStatusBody,
} from '../schemas/admin-review.schema';

export const getAdminReviews: RequestHandler = async (req, res) => {
  const query = (req.valid?.query ?? {}) as ListAdminReviewsQuery;
  const { page, limit, skip, take } = parsePagination(query);

  const where: Prisma.ReviewWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: query.productId } : {}),
  };

  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        product: {
          select: { id: true, name: true, slug: true },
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

export const updateReviewStatus: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as AdminReviewIdParams;
  const { status } = req.valid?.body as UpdateReviewStatusBody;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new HttpError(404, 'Review not found');
    }

    const review = await tx.review.update({
      where: { id },
      data: { status },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        product: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    await recomputeRating(tx, existing.productId);
    await audit(
      req,
      'update_status',
      'review',
      id,
      { fromStatus: existing.status, toStatus: status, productId: existing.productId },
      tx,
    );

    return review;
  });

  res.status(200).json({
    message: 'Review status updated successfully',
    data: updated,
  });
};

export const adminDeleteReview: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as AdminReviewIdParams;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new HttpError(404, 'Review not found');
    }

    await tx.review.delete({ where: { id } });
    await recomputeRating(tx, existing.productId);
    await audit(
      req,
      'delete',
      'review',
      id,
      { productId: existing.productId, userId: existing.userId },
      tx,
    );
  });

  res.status(200).json({
    message: 'Review deleted successfully',
    data: null,
  });
};
