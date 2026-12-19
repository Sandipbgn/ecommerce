import { api } from "@/lib/axios";
import { Cart, CartItem } from "@/types/cart";
import { ApiSuccess } from "@/types/common";

export const cartService = {
  async getCart(): Promise<Cart> {
    const response = await api.get<ApiSuccess<Cart>>("/cart");
    return response.data.data;
  },

  async addToCart(data: {
    productId: string;
    variantId?: string;
    quantity?: number;
  }): Promise<CartItem> {
    const response = await api.post<ApiSuccess<CartItem>>("/cart/add", data);
    return response.data.data;
  },

  async updateCartItem(id: string, quantity: number): Promise<CartItem> {
    const response = await api.put<ApiSuccess<CartItem>>(
      `/cart/update/${id}`,
      { quantity }
    );
    return response.data.data;
  },

  async removeCartItem(id: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/cart/remove/${id}`);
  },

  async clearCart(): Promise<void> {
    await api.delete<ApiSuccess<null>>("/cart/clear");
  },
};
