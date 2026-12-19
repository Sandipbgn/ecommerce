import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import { Order, OrderStatus } from "@/types/order";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const orderService = {
  async createOrder(input: {
    addressId: string;
    couponCode?: string;
  }): Promise<Order> {
    const response = await api.post<ApiSuccess<Order>>("/orders", input);
    return response.data.data;
  },

  async getUserOrders(params?: {
    page?: number;
    limit?: number;
    status?: OrderStatus | "";
  }): Promise<PaginatedData<Order>> {
    const response = await api.get<ApiSuccess<Order[]>>("/orders/user", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async getOrderById(id: string): Promise<Order> {
    const response = await api.get<ApiSuccess<Order>>(`/orders/${id}`);
    return response.data.data;
  },

  async cancelOrder(id: string): Promise<Order> {
    const response = await api.post<ApiSuccess<Order>>(`/orders/${id}/cancel`);
    return response.data.data;
  },

  async getAdminOrders(params?: {
    page?: number;
    limit?: number;
    status?: OrderStatus | "";
    search?: string;
    from?: string;
    to?: string;
  }): Promise<PaginatedData<Order>> {
    const response = await api.get<ApiSuccess<Order[]>>("/orders", { params });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async updateOrderStatus(
    id: string,
    input: { status: "cancelled" | "shipped" | "delivered"; note?: string }
  ): Promise<Order> {
    const response = await api.put<ApiSuccess<Order>>(
      `/orders/${id}/status`,
      input
    );
    return response.data.data;
  },

  async refundOrder(
    id: string,
    input?: { reason?: string; restock?: boolean }
  ): Promise<Order> {
    const response = await api.post<ApiSuccess<Order>>(
      `/admin/orders/${id}/refund`,
      input ?? { restock: true }
    );
    return response.data.data;
  },

  async exportOrdersCsv(params?: {
    status?: OrderStatus | "";
    search?: string;
    from?: string;
    to?: string;
  }): Promise<Blob> {
    const response = await api.get<Blob>("/admin/orders/export.csv", {
      params,
      responseType: "blob",
    });
    return response.data;
  },
};
