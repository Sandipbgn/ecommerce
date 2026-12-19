import { api } from "@/lib/axios";
import {
  Category,
  CreateCategoryInput,
  UpdateCategoryInput,
} from "@/types/category";
import { ApiSuccess } from "@/types/common";

export const categoryService = {
  async getCategories(): Promise<Category[]> {
    const response = await api.get<ApiSuccess<Category[]>>("/categories");
    return response.data.data;
  },

  async getAdminCategories(): Promise<Category[]> {
    const response =
      await api.get<ApiSuccess<Category[]>>("/admin/categories");
    return response.data.data;
  },

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const response = await api.post<ApiSuccess<Category>>(
      "/admin/categories",
      input
    );
    return response.data.data;
  },

  async updateCategory(
    id: string,
    input: UpdateCategoryInput
  ): Promise<Category> {
    const response = await api.put<ApiSuccess<Category>>(
      `/admin/categories/${id}`,
      input
    );
    return response.data.data;
  },

  async deleteCategory(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/admin/categories/${id}`);
  },
};
