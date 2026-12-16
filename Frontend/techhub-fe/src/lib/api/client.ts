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
export const PROTECTED_ROUTE_PREFIXES = [
  "/account",
  "/checkout",
  "/seller",
  "/admin",
] as const;

const REFRESH_TIMEOUT_MS = 10000;
const REFRESH_LOCK_KEY = "techhub_auth_refresh_lock";
const REFRESH_CHANNEL_NAME = "techhub_auth_refresh_channel";

type RefreshBroadcastMessage =
  | { type: "REFRESH_SUCCESS"; accessToken: string }
  | { type: "REFRESH_FAILED" };

export function isProtectedPath(pathname: string): boolean {
  if (pathname.startsWith(ROUTES.PAYMENT_CALLBACK)) {
    return false;
  }
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function broadcastRefreshOutcome(message: RefreshBroadcastMessage): void {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(REFRESH_CHANNEL_NAME);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

function waitForCrossTabRefresh(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    let channel: BroadcastChannel | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let maxTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (maxTimer) clearTimeout(maxTimer);
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore close errors
        }
      }
      resolve();
    };

    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(REFRESH_CHANNEL_NAME);
        channel.onmessage = () => cleanup();
      } catch {
        channel = null;
      }
    }

    pollTimer = setInterval(() => {
      try {
        const raw = window.localStorage.getItem(REFRESH_LOCK_KEY);
        if (!raw) {
          cleanup();
          return;
        }
        const parsed = JSON.parse(raw) as { expiresAt?: number };
        if (!parsed.expiresAt || parsed.expiresAt <= Date.now()) {
          cleanup();
        }
      } catch {
        cleanup();
      }
    }, 100);

    maxTimer = setTimeout(cleanup, timeoutMs);
  });
}

async function withCrossTabRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(
      "techhub_auth_refresh",
      { mode: "exclusive" },
      task
    );
  }

  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    const owner = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const lockTtlMs = REFRESH_TIMEOUT_MS + 2000;

    try {
      const existingRaw = window.localStorage.getItem(REFRESH_LOCK_KEY);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as { expiresAt?: number };
        if (existing.expiresAt && existing.expiresAt > Date.now()) {
          await waitForCrossTabRefresh(REFRESH_TIMEOUT_MS);
        }
      }
    } catch {
      // Ignore malformed lock entries
    }

    try {
      window.localStorage.setItem(
        REFRESH_LOCK_KEY,
        JSON.stringify({ owner, expiresAt: Date.now() + lockTtlMs })
      );
    } catch {
      // Proceed even if localStorage is unavailable
    }

    try {
      return await task();
    } finally {
      try {
        const currentRaw = window.localStorage.getItem(REFRESH_LOCK_KEY);
        if (currentRaw) {
          const current = JSON.parse(currentRaw) as { owner?: string };
          if (current.owner === owner) {
            window.localStorage.removeItem(REFRESH_LOCK_KEY);
          }
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  return task();
}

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
 * Centrally refreshes access & refresh tokens using an in-tab mutex queue
 * and cross-tab lock coordination.
 */
export async function refreshAuthTokens(): Promise<string | null> {
  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    });
  }

  const initialRefreshToken = getRefreshToken();
  if (!initialRefreshToken) {
    clearTokens();
    return null;
  }

  isRefreshing = true;

  try {
    const newAccessToken = await withCrossTabRefreshLock(async () => {
      // If another tab already rotated the refresh token while waiting, reuse the new access token
      const currentRefreshToken = getRefreshToken();
      const currentAccessToken = getAccessToken();
      if (
        currentAccessToken &&
        currentRefreshToken &&
        currentRefreshToken !== initialRefreshToken
      ) {
        return currentAccessToken;
      }

      const tokenToUse = currentRefreshToken || initialRefreshToken;
      const refreshResponse = await axios.post<ApiResponse<AuthTokens>>(
        `${API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH}`,
        { refreshToken: tokenToUse },
        {
          headers: { "Content-Type": "application/json" },
          timeout: REFRESH_TIMEOUT_MS,
        }
      );

      const newTokens = refreshResponse.data?.data;
      if (newTokens?.accessToken && newTokens?.refreshToken) {
        setTokens(newTokens.accessToken, newTokens.refreshToken);
        broadcastRefreshOutcome({
          type: "REFRESH_SUCCESS",
          accessToken: newTokens.accessToken,
        });
        return newTokens.accessToken;
      }

      throw new Error("Invalid token payload");
    });

    processQueue({ ok: true, token: newAccessToken });
    return newAccessToken;
  } catch (refreshErr) {
    broadcastRefreshOutcome({ type: "REFRESH_FAILED" });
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

    // Handle full account termination / suspension (DELETED, BANNED, SUSPENDED)
    // Local / partial suspensions (e.g. BUYER_ACCOUNT_SUSPENDED, SHOP_NOT_ACTIVE) do NOT revoke tokens
    if (errorCode === "ACCOUNT_DELETED") {
      clearTokens();
      if (typeof window !== "undefined") {
        window.location.href = ROUTES.LOGIN;
      }
      return Promise.reject(error);
    }

    if (errorCode === "ACCOUNT_BANNED" || errorCode === "ACCOUNT_SUSPENDED") {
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
        clearTokens();
        if (typeof window !== "undefined" && isProtectedPath(window.location.pathname)) {
          const fullPath = `${window.location.pathname}${window.location.search}`;
          window.location.href = `${ROUTES.LOGIN}?returnUrl=${encodeURIComponent(fullPath)}`;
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
