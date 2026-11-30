import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import { API_BASE_URL, API_ENDPOINTS, ROUTES } from "@/lib/constants";
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
} from "@/lib/api/token";
import type { ApiResponse } from "@/types/api";
import type { AuthTokens } from "@/types/auth";

const rawApiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000, // 10s default global timeout
});

/**
 * Typed wrapper reflecting the response interceptor that unwraps `response.data`.
 */
export interface TypedApiClient {
  <T = unknown>(config: AxiosRequestConfig): Promise<T>;
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>;
  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T>;
  put<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T>;
  patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T>;
  request<T = unknown>(config: AxiosRequestConfig): Promise<T>;
  interceptors: typeof rawApiClient.interceptors;
  defaults: typeof rawApiClient.defaults;
}

export const apiClient = rawApiClient as unknown as TypedApiClient;

// Request Interceptor: Attach Bearer Token & Immediate Offline Rejection
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Fail-fast if browser is completely offline
    if (typeof window !== "undefined" && typeof window.navigator !== "undefined" && !window.navigator.onLine) {
      const offlineError = new AxiosError(
        "Mất kết nối mạng. Vui lòng kiểm tra lại đường truyền của bạn!",
        "ERR_NETWORK",
        config
      );
      return Promise.reject(offlineError);
    }

    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Mutex Refresh Queue for 401 Unauthorized
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

type QueueOutcome =
  | { ok: true; token: string }
  | { ok: false; error: unknown };

const processQueue = (outcome: QueueOutcome) => {
  failedQueue.forEach((promise) => {
    if (outcome.ok) {
      promise.resolve(outcome.token);
    } else {
      promise.reject(outcome.error);
    }
  });
  failedQueue = [];
};

/**
 * Centrally refreshed access & refresh tokens using mutex queue
 */
export async function refreshAuthTokens(): Promise<string | null> {
  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    });
  }

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearTokens();
    return null;
  }

  isRefreshing = true;

  try {
    const refreshResponse = await axios.post<ApiResponse<AuthTokens>>(
      `${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH}`,
      { refreshToken },
      { headers: { "Content-Type": "application/json" } }
    );

    const newTokens = refreshResponse.data?.data;
    if (newTokens?.accessToken && newTokens?.refreshToken) {
      setTokens(newTokens.accessToken, newTokens.refreshToken);
      processQueue({ ok: true, token: newTokens.accessToken });
      return newTokens.accessToken;
    }

    const err = new Error("Invalid token payload");
    processQueue({ ok: false, error: err });
    clearTokens();
    throw err;
  } catch (refreshErr) {
    processQueue({ ok: false, error: refreshErr });
    clearTokens();
    throw refreshErr;
  } finally {
    isRefreshing = false;
  }
}

apiClient.interceptors.response.use(
  (response) => {
    // Backend returns ApiResponse<T>
    return response.data;
  },
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    const status = error.response?.status;
    const errorData = error.response?.data;
    const errorCode = (errorData?.metadata as { errorCode?: string })?.errorCode;
    const rawMessage = (errorData?.message || "").toLowerCase();

    // Handle permanent account termination / lockout (BANNED or DELETED)
    // Local / partial suspensions (e.g. BUYER_ACCOUNT_SUSPENDED, SHOP_NOT_ACTIVE) do NOT revoke tokens
    if (errorCode === "ACCOUNT_DELETED") {
      clearTokens();
      if (typeof window !== "undefined") {
        window.location.href = ROUTES.LOGIN;
      }
      return Promise.reject(error);
    }

    if (errorCode === "ACCOUNT_BANNED") {
      clearTokens();
      if (typeof window !== "undefined") {
        window.location.href = ROUTES.SUSPENDED;
      }
      return Promise.reject(error);
    }

    // Skip refresh token logic if error is not 401 or request was to auth endpoints
    const isAuthEndpoint =
      originalRequest?.url?.includes(API_ENDPOINTS.AUTH.LOGIN) ||
      originalRequest?.url?.includes(API_ENDPOINTS.AUTH.REFRESH) ||
      originalRequest?.url?.includes(API_ENDPOINTS.AUTH.REGISTER);

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAuthTokens();
        if (newAccessToken) {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          }
          return apiClient(originalRequest);
        }
        throw error;
      } catch (refreshErr) {
        if (typeof window !== "undefined") {
          window.location.href = `${ROUTES.LOGIN}?returnUrl=${encodeURIComponent(
            window.location.pathname
          )}`;
        }
        return Promise.reject(refreshErr);
      }
    }

    // Normalize timeout and offline errors for user friendly feedback
    if (error.code === "ECONNABORTED" || error.message?.toLowerCase().includes("timeout")) {
      error.message = "Yêu cầu đã hết thời gian chờ (timeout). Vui lòng thử lại!";
    } else if (error.code === "ERR_NETWORK" || !error.response) {
      error.message = "Mất kết nối mạng hoặc không thể kết nối tới máy chủ. Vui lòng kiểm tra lại đường truyền!";
    }

    return Promise.reject(error);
  }
);
