import { Category } from "./category";

export interface ProductImage {
  id: string;
  productId: string;
  url: string;
  position: number;
}

export interface ProductVariant {
  id: string;
  productId: string;
  name: string;
  sku: string | null;
  price: number | null;
  stock: number;
  attributes: Record<string, string>;
  isActive: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  sku: string | null;
  stock: number;
  imageUrl: string | null;
  categoryId: string;
  ratingAvg: number;
  ratingCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  category?: Pick<Category, "id" | "name" | "slug">;
  images?: ProductImage[];
  variants?: ProductVariant[];
  hasVariants?: boolean;
}

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  sortBy?: "createdAt" | "price" | "name" | "ratingAvg";
  order?: "asc" | "desc";
  inStock?: boolean;
}

export interface UpdateProductInput {
  name?: string;
  description?: string;
  price?: number;
  compareAtPrice?: number | null;
  sku?: string | null;
  categoryId?: string;
  isActive?: boolean;
}

export interface CreateVariantInput {
  name: string;
  sku?: string;
  price?: number | null;
  stock: number;
  attributes?: Record<string, string>;
}

export interface UpdateVariantInput {
  name?: string;
  sku?: string | null;
  price?: number | null;
  attributes?: Record<string, string>;
  isActive?: boolean;
}

export interface WishlistItem {
  id: string;
  productId: string;
  createdAt: string;
  product: Product;
}
