import { api, performRefresh } from "@/lib/axios";
import { ApiSuccess } from "@/types/common";
import { AuthResponse } from "@/types/user";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export const authService = {
  async register(input: RegisterInput): Promise<AuthResponse> {
    const response = await api.post<ApiSuccess<AuthResponse>>(
      "/auth/register",
      input
    );
    return response.data.data;
  },

  async login(input: LoginInput): Promise<AuthResponse> {
    const response = await api.post<ApiSuccess<AuthResponse>>(
      "/auth/login",
      input
    );
    return response.data.data;
  },

  async refresh(): Promise<AuthResponse> {
    return performRefresh();
  },

  async logout(): Promise<void> {
    await api.post<ApiSuccess<null>>("/auth/logout");
  },

  async changePassword(input: ChangePasswordInput): Promise<void> {
    await api.post<ApiSuccess<null>>("/auth/change-password", input);
  },
};
