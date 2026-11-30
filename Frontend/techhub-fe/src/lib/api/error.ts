import axios, { AxiosError } from "axios";
import type { ApiErrorResponse, ApiResponse } from "@/types/api";

export function isApiError(
  error: unknown
): error is AxiosError<ApiErrorResponse | ApiResponse<unknown>> {
  return axios.isAxiosError(error);
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (isApiError(error)) {
    const data = error.response?.data;
    if (data && typeof data === "object" && "metadata" in data) {
      const metadata = data.metadata;
      if (
        metadata &&
        typeof metadata === "object" &&
        "errorCode" in metadata &&
        typeof metadata.errorCode === "string"
      ) {
        return metadata.errorCode;
      }
    }
  }
  return undefined;
}

export function isBuyerSuspendedError(error: unknown): boolean {
  if (isApiError(error)) {
    const errorCode = getApiErrorCode(error);
    const rawMsg = (error.response?.data?.message || "").toLowerCase();
    const status = error.response?.status;
    return (
      errorCode === "BUYER_ACCOUNT_SUSPENDED" ||
      errorCode === "ACCOUNT_SUSPENDED" ||
      (status === 403 && rawMsg.includes("buyer") && rawMsg.includes("suspended"))
    );
  }
  return false;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Đã có lỗi xảy ra. Vui lòng thử lại."
): string {
  if (isApiError(error)) {
    const data = error.response?.data;
    if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
      return data.message;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}
