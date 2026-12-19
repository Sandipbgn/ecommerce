import { ShippingAddressSnapshot } from "./address";
import { Payment } from "./payment";

export type OrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderStatusEvent {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  actorId: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: number;
  userId: string;
  subtotal: number;
  discountTotal: number;
  totalPrice: number;
  couponCode: string | null;
  status: OrderStatus;
  shippingAddress: ShippingAddressSnapshot;
  createdAt: string;
  updatedAt: string;
  items?: OrderItem[];
  payments?: Payment[];
  statusHistory?: OrderStatusEvent[];
  user?: {
    id?: string;
    name: string;
    email: string;
  };
}
