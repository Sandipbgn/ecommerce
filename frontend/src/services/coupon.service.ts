import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import {
  Coupon,
  CouponValidationResult,
  CreateCouponInput,
  UpdateCouponInput,
} from "@/types/coupon";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const couponService = {
  async validateCoupon(code: string): Promise<CouponValidationResult> {
    const response = await api.post<ApiSuccess<CouponValidationResult>>(
      "/coupons/validate",
      { code }
    );
    return response.data.data;
  },

  async getAdminCoupons(): Promise<Coupon[]> {
    const response = await api.get<ApiSuccess<Coupon[]>>("/admin/coupons");
    return response.data.data;
  },

  async getAdminCouponsPaginated(params?: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
  }): Promise<PaginatedData<Coupon>> {
    const response = await api.get<ApiSuccess<Coupon[]>>("/admin/coupons", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async createCoupon(input: CreateCouponInput): Promise<Coupon> {
    const response = await api.post<ApiSuccess<Coupon>>(
      "/admin/coupons",
      input
    );
    return response.data.data;
  },

  async updateCoupon(id: string, input: UpdateCouponInput): Promise<Coupon> {
    const response = await api.put<ApiSuccess<Coupon>>(
      `/admin/coupons/${id}`,
      input
    );
    return response.data.data;
  },

  async deleteCoupon(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/admin/coupons/${id}`);
  },
};
