import { Order, OrderStatus } from "./order";
import { Product } from "./product";

export type StockReason =
  | "initial"
  | "restock"
  | "adjustment"
  | "order"
  | "cancel"
  | "refund";

export interface InventoryRow {
  productId: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  sku: string | null;
  stock: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  variantId: string | null;
  delta: number;
  reason: StockReason;
  refId: string | null;
  note: string | null;
  actorId: string | null;
  createdAt: string;
  product?: {
    id: string;
    name: string;
  };
  variant?: {
    id: string;
    name: string;
  } | null;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string;
  meta: Record<string, unknown>;
  createdAt: string;
  actor?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface OrderStatusGroup {
  status: OrderStatus;
  _count: {
    _all: number;
  };
  _sum: {
    totalPrice: number | null;
  };
}

export interface RevenueByDay {
  date: string;
  revenue: number;
  orders: number;
}

export interface TopSellingProduct {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
  imageUrl?: string | null;
}

export interface DashboardData {
  totalSales: number;
  salesByStatus: OrderStatusGroup[];
  recentOrders: Order[];
  inventory: {
    totalProducts: number;
    lowStockProducts: Product[];
  };
  topSellingProducts: TopSellingProduct[];
  revenueByDay: RevenueByDay[];
  ordersToday: number;
  newUsers30d: number;
}
