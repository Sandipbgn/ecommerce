import { api } from "@/lib/axios";
import { ApiSuccess } from "@/types/common";
import { WishlistItem } from "@/types/product";

export const wishlistService = {
  async getWishlist(): Promise<WishlistItem[]> {
    const response = await api.get<ApiSuccess<WishlistItem[]>>("/wishlist");
    return response.data.data;
  },

  async addToWishlist(productId: string): Promise<WishlistItem> {
    const response = await api.post<ApiSuccess<WishlistItem>>("/wishlist", {
      productId,
    });
    return response.data.data;
  },

  async removeFromWishlist(productId: string): Promise<void> {
    await api.delete<ApiSuccess<null>>(`/wishlist/${productId}`);
  },
};
