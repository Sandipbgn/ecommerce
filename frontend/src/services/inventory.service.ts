import { api } from "@/lib/axios";
import { InventoryRow, StockMovement } from "@/types/admin";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const inventoryService = {
  async getInventory(params?: {
    search?: string;
    lowStock?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<InventoryRow>> {
    const response = await api.get<ApiSuccess<InventoryRow[]>>(
      "/admin/inventory",
      { params }
    );
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async adjustInventory(input: {
    productId: string;
    variantId?: string | null;
    delta: number;
    reason: "restock" | "adjustment";
    note?: string;
  }): Promise<void> {
    await api.post<ApiSuccess<null>>("/admin/inventory/adjust", input);
  },

  async getMovements(params?: {
    productId?: string;
    variantId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<StockMovement>> {
    const response = await api.get<ApiSuccess<StockMovement[]>>(
      "/admin/inventory/movements",
      { params }
    );
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },
};
