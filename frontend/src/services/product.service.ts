import { api } from "@/lib/axios";
import { ApiSuccess, PaginatedData, PaginationMeta } from "@/types/common";
import {
  CreateVariantInput,
  Product,
  ProductImage,
  ProductQueryParams,
  ProductVariant,
  UpdateProductInput,
  UpdateVariantInput,
} from "@/types/product";

const DEFAULT_META: PaginationMeta = { total: 0, page: 1, limit: 10, pages: 1 };

export const productService = {
  async getProducts(
    params?: ProductQueryParams
  ): Promise<PaginatedData<Product>> {
    const response = await api.get<ApiSuccess<Product[]>>("/products", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async getProductById(idOrSlug: string): Promise<Product> {
    const response = await api.get<ApiSuccess<Product>>(
      `/products/${idOrSlug}`
    );
    return response.data.data;
  },

  async getAdminProducts(
    params?: ProductQueryParams & { isActive?: boolean }
  ): Promise<PaginatedData<Product>> {
    const response = await api.get<ApiSuccess<Product[]>>("/admin/products", {
      params,
    });
    return {
      data: response.data.data,
      meta: response.data.meta ?? DEFAULT_META,
    };
  },

  async createProduct(productData: FormData): Promise<Product> {
    const response = await api.post<ApiSuccess<Product>>(
      "/products",
      productData
    );
    return response.data.data;
  },

  async updateProduct(
    id: string,
    productData: FormData | UpdateProductInput
  ): Promise<Product> {
    const response = await api.put<ApiSuccess<Product>>(
      `/products/${id}`,
      productData
    );
    return response.data.data;
  },

  async deleteProduct(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/products/${id}`);
  },

  async uploadImages(productId: string, data: FormData): Promise<ProductImage[]> {
    const response = await api.post<ApiSuccess<ProductImage[]>>(
      `/products/${productId}/images`,
      data
    );
    return response.data.data;
  },

  async deleteImage(productId: string, imageId: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(
      `/products/${productId}/images/${imageId}`
    );
  },

  async reorderImages(
    productId: string,
    imageIds: string[]
  ): Promise<ProductImage[]> {
    const response = await api.put<ApiSuccess<ProductImage[]>>(
      `/products/${productId}/images/order`,
      { imageIds }
    );
    return response.data.data;
  },

  async createVariant(
    productId: string,
    input: CreateVariantInput
  ): Promise<ProductVariant> {
    const response = await api.post<ApiSuccess<ProductVariant>>(
      `/products/${productId}/variants`,
      input
    );
    return response.data.data;
  },

  async updateVariant(
    productId: string,
    variantId: string,
    input: UpdateVariantInput
  ): Promise<ProductVariant> {
    const response = await api.put<ApiSuccess<ProductVariant>>(
      `/products/${productId}/variants/${variantId}`,
      input
    );
    return response.data.data;
  },

  async deleteVariant(productId: string, variantId: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(
      `/products/${productId}/variants/${variantId}`
    );
  },
};
