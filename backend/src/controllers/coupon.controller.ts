import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { validateCoupon } from '../services/coupons';
import { priceCart } from '../services/pricing';
import type { ValidateCouponBody } from '../schemas/coupon.schema';

export const validateCouponHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }

  const { code } = req.valid!.body as ValidateCouponBody;
  const { subtotal } = await priceCart(prisma, req.user.id);
  const { coupon, discount } = await validateCoupon(prisma, code, req.user.id, subtotal);
  const total = subtotal.sub(discount).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  res.status(200).json({
    message: 'Coupon is valid',
    data: {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      subtotal,
      discount,
      total,
    },
  });
};
