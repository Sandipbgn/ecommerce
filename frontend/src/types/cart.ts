export interface CartItem {
  id: string;
  productId: string;
  variantId: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  available: boolean;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    slug: string;
  };
  variant: {
    id: string;
    name: string;
  } | null;
}

export interface Cart {
  items: CartItem[];
  subtotal: number;
  itemCount: number;
}
