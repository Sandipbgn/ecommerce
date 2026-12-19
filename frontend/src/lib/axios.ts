import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import { ApiSuccess } from "@/types/common";
import { AuthResponse } from "@/types/user";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3030/api";
const SESSION_HINT_COOKIE = "has_session";
const SESSION_HINT_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse> | null = null;

export function hasSessionHint(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((entry) => entry.trim() === `${SESSION_HINT_COOKIE}=1`);
}

export function setSessionHint(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_HINT_COOKIE}=1; path=/; max-age=${SESSION_HINT_MAX_AGE_SECONDS}; SameSite=Lax`;
}

export function clearSessionHint(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_HINT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export function performRefresh(): Promise<AuthResponse> {
  if (!refreshPromise) {
    refreshPromise = api
      .post<ApiSuccess<AuthResponse>>("/auth/refresh")
      .then((res) => {
        const payload = res.data.data;
        setAccessToken(payload.accessToken);
        setSessionHint();
        return payload;
      })
      .catch((err) => {
        clearSessionHint();
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use(
  (config) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_BYPASS_PATHS = [
  "/auth/refresh",
  "/auth/login",
  "/auth/register",
  "/auth/logout",
];

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url || "";

    const isBypassPath = AUTH_BYPASS_PATHS.some((path) => url.includes(path));

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      isBypassPath
    ) {
      return Promise.reject(error);
    }

    if (!hasSessionHint()) {
      setAccessToken(null);
      clearSessionHint();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth:logout"));
      }
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const payload = await performRefresh();
      originalRequest.headers.Authorization = `Bearer ${payload.accessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      setAccessToken(null);
      clearSessionHint();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth:logout"));
      }
      return Promise.reject(refreshError);
    }
  }
);
