import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import { Review, ReviewStatus } from "@/types/review";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const reviewService = {
  async getProductReviews(
    productId: string,
    params?: { page?: number; limit?: number }
  ): Promise<PaginatedData<Review>> {
    const response = await api.get<ApiSuccess<Review[]>>(
      `/products/${productId}/reviews`,
      { params }
    );
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async createReview(
    productId: string,
    input: { rating: number; title?: string; body?: string }
  ): Promise<Review> {
    const response = await api.post<ApiSuccess<Review>>(
      `/products/${productId}/reviews`,
      input
    );
    return response.data.data;
  },

  async updateReview(
    id: string,
    input: { rating?: number; title?: string; body?: string }
  ): Promise<Review> {
    const response = await api.put<ApiSuccess<Review>>(
      `/reviews/${id}`,
      input
    );
    return response.data.data;
  },

  async deleteReview(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/reviews/${id}`);
  },

  async getAdminReviews(params?: {
    status?: ReviewStatus | "";
    productId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<Review>> {
    const response = await api.get<ApiSuccess<Review[]>>("/admin/reviews", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async updateReviewStatus(id: string, status: ReviewStatus): Promise<Review> {
    const response = await api.put<ApiSuccess<Review>>(
      `/admin/reviews/${id}/status`,
      { status }
    );
    return response.data.data;
  },

  async deleteAdminReview(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/admin/reviews/${id}`);
  },
};
