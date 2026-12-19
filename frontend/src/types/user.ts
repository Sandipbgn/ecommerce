export type Role = "user" | "admin";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface AdminUserListItem extends User {
  orderCount?: number;
  _count?: {
    orders: number;
  };
}

export interface AdminUserDetail extends User {
  orderCount: number;
  totalSpent: number;
}
