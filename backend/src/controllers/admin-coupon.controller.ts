import type { RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { audit } from '../lib/audit';
import { parsePagination } from '../lib/pagination';
import {
  createAdminCoupon,
  deactivateAdminCoupon,
  listAdminCoupons,
  updateAdminCoupon,
} from '../services/coupons';
import type {
  CreateAdminCouponBody,
  ListAdminCouponsQuery,
  UpdateAdminCouponBody,
} from '../schemas/admin-coupon.schema';

export const getCoupons: RequestHandler = async (req, res) => {
  const query = (req.valid?.query ?? req.query) as ListAdminCouponsQuery;
  const { page, limit, skip, take } = parsePagination(query);

  const { coupons, meta } = await listAdminCoupons({
    page,
    limit,
    skip,
    take,
    search: query.search || undefined,
    isActive: query.isActive,
  });

  res.status(200).json({
    message: 'Coupons retrieved successfully',
    data: coupons,
    meta,
  });
};

export const createCoupon: RequestHandler = async (req, res) => {
  const body = req.valid!.body as CreateAdminCouponBody;

  const coupon = await prisma.$transaction(async (tx) => {
    const created = await createAdminCoupon(tx, body);
    await audit(
      req,
      'create',
      'coupon',
      created.id,
      {
        code: created.code,
        type: created.type,
        value: created.value.toNumber(),
      },
      tx,
    );
    return created;
  });

  res.status(201).json({
    message: 'Coupon created successfully',
    data: coupon,
  });
};

export const updateCoupon: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };
  const body = req.valid!.body as UpdateAdminCouponBody;

  const coupon = await prisma.$transaction(async (tx) => {
    const updated = await updateAdminCoupon(tx, id, body);
    await audit(
      req,
      'update',
      'coupon',
      updated.id,
      {
        code: updated.code,
        updatedFields: Object.keys(body),
      },
      tx,
    );
    return updated;
  });

  res.status(200).json({
    message: 'Coupon updated successfully',
    data: coupon,
  });
};

export const deleteCoupon: RequestHandler = async (req, res) => {
  const { id } = req.valid!.params as { id: string };

  const coupon = await prisma.$transaction(async (tx) => {
    const deactivated = await deactivateAdminCoupon(tx, id);
    await audit(
      req,
      'deactivate',
      'coupon',
      deactivated.id,
      {
        code: deactivated.code,
      },
      tx,
    );
    return deactivated;
  });

  res.status(200).json({
    message: 'Coupon deactivated successfully',
    data: coupon,
  });
};
