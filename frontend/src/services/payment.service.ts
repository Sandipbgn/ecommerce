import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import {
  InitiatePaymentResult,
  Payment,
  PaymentStatus,
} from "@/types/payment";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const paymentService = {
  async initiatePayment(orderId: string): Promise<InitiatePaymentResult> {
    const response = await api.post<ApiSuccess<InitiatePaymentResult>>(
      "/checkout/payment",
      { orderId }
    );
    return response.data.data;
  },

  async getPaymentStatus(token: string): Promise<Payment> {
    const response = await api.get<ApiSuccess<Payment>>(
      "/checkout/payment/status",
      { params: { token } }
    );
    return response.data.data;
  },

  async capturePayment(orderId: string): Promise<Payment> {
    const response = await api.post<ApiSuccess<Payment>>(
      "/checkout/payment/capture",
      { orderId }
    );
    return response.data.data;
  },

  async getUserPayments(): Promise<Payment[]> {
    const response = await api.get<ApiSuccess<Payment[]>>("/payments/user");
    return response.data.data;
  },

  async getPaymentById(id: string): Promise<Payment> {
    const response = await api.get<ApiSuccess<Payment>>(`/payments/${id}`);
    return response.data.data;
  },

  async getAdminPayments(params?: {
    page?: number;
    limit?: number;
    status?: PaymentStatus | "";
    from?: string;
    to?: string;
  }): Promise<PaginatedData<Payment>> {
    const response = await api.get<ApiSuccess<Payment[]>>("/admin/payments", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },
};
