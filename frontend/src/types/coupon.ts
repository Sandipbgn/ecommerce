export type CouponType = "percent" | "fixed";

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minSubtotal: number | null;
  maxDiscount: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface CouponValidationResult {
  code: string;
  type: CouponType;
  value: number;
  subtotal: number;
  discount: number;
  total: number;
}

export interface CreateCouponInput {
  code: string;
  type: CouponType;
  value: number;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  isActive?: boolean;
}

export type UpdateCouponInput = Partial<CreateCouponInput>;
