import { api } from "@/lib/axios";
import { AuditLog, DashboardData } from "@/types/admin";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const adminService = {
  async getDashboard(): Promise<DashboardData> {
    const response = await api.get<ApiSuccess<DashboardData>>(
      "/admin/dashboard"
    );
    return response.data.data;
  },

  async getAuditLogs(params?: {
    actorId?: string;
    entity?: string;
    action?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<AuditLog>> {
    const response = await api.get<ApiSuccess<AuditLog[]>>(
      "/admin/audit-logs",
      { params }
    );
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },
};
