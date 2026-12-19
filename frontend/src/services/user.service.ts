import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import {
  AdminUserDetail,
  AdminUserListItem,
  Role,
  User,
} from "@/types/user";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const userService = {
  async getMe(): Promise<User> {
    const response = await api.get<ApiSuccess<User>>("/user/me");
    return response.data.data;
  },

  async updateMe(input: { name?: string; phone?: string | null }): Promise<User> {
    const response = await api.put<ApiSuccess<User>>("/user/me", input);
    return response.data.data;
  },

  async getAdminUsers(params?: {
    search?: string;
    role?: Role | "";
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<AdminUserListItem>> {
    const response = await api.get<ApiSuccess<AdminUserListItem[]>>(
      "/admin/users",
      { params }
    );
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async getAdminUserById(id: string): Promise<AdminUserDetail> {
    const response = await api.get<ApiSuccess<AdminUserDetail>>(
      `/admin/users/${id}`
    );
    return response.data.data;
  },

  async updateAdminUser(
    id: string,
    input: { role?: Role; isActive?: boolean }
  ): Promise<User> {
    const response = await api.put<ApiSuccess<User>>(
      `/admin/users/${id}`,
      input
    );
    return response.data.data;
  },

  async resetAdminUserPassword(id: string, newPassword: string): Promise<void> {
    await api.post<ApiSuccess<null>>(`/admin/users/${id}/reset-password`, {
      newPassword,
    });
  },
};
