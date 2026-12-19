import axios from "axios";

interface ApiValidationError {
  path?: string;
  message: string;
}

interface ApiErrorPayload {
  message?: string;
  errors?: ApiValidationError[];
}

export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong"
): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const data = error.response?.data;
    if (data?.errors && data.errors.length > 0) {
      const details = data.errors
        .map((e) => (e.path ? `${e.path}: ${e.message}` : e.message))
        .join(", ");
      return data.message ? `${data.message} (${details})` : details;
    }
    if (data?.message) return data.message;
    if (error.message) return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return fallback;
}
