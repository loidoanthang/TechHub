import { getCookie, setCookie, deleteCookie } from "cookies-next";
import { STORAGE_KEYS } from "@/lib/constants";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = getCookie(STORAGE_KEYS.ACCESS_TOKEN);
  return typeof token === "string" ? token : null;
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = getCookie(STORAGE_KEYS.REFRESH_TOKEN);
  return typeof token === "string" ? token : null;
}

export function setTokens(accessToken: string, refreshToken: string) {
  const isSecure = typeof window !== "undefined" && window.location.protocol === "https:";

  // Access token valid for 15 minutes (match backend JWT_ACCESS_EXPIRATION)
  setCookie(STORAGE_KEYS.ACCESS_TOKEN, accessToken, {
    maxAge: 15 * 60,
    path: "/",
    sameSite: "lax",
    secure: isSecure,
  });

  // Refresh token valid for 7 days (match backend JWT_REFRESH_EXPIRATION)
  setCookie(STORAGE_KEYS.REFRESH_TOKEN, refreshToken, {
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
    sameSite: "lax",
    secure: isSecure,
  });
}

function getSessionItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function setSessionItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function removeSessionItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearTokens() {
  deleteCookie(STORAGE_KEYS.ACCESS_TOKEN, { path: "/" });
  deleteCookie(STORAGE_KEYS.REFRESH_TOKEN, { path: "/" });
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEYS.USER);
    removeSessionItem(STORAGE_KEYS.CHAT_UI);
    removeSessionItem(STORAGE_KEYS.SELECTED_CART_ITEMS);
    removeSessionItem(STORAGE_KEYS.PENDING_RESET_TOKEN);
  }
}

export type PendingAuthFlow = "verify-email" | "reset-password";

export function setPendingAuth(
  email: string,
  flow: PendingAuthFlow = "verify-email",
  resetToken?: string
) {
  const isSecure = typeof window !== "undefined" && window.location.protocol === "https:";
  const options = {
    maxAge: 15 * 60,
    path: "/",
    sameSite: "lax" as const,
    secure: isSecure,
  };

  setCookie(STORAGE_KEYS.PENDING_EMAIL, email, options);
  setCookie(STORAGE_KEYS.PENDING_FLOW, flow, options);

  // Keep the reset OTP out of cookies so it is never sent in HTTP request headers
  deleteCookie(STORAGE_KEYS.PENDING_RESET_TOKEN, { path: "/" });
  if (resetToken) {
    setSessionItem(STORAGE_KEYS.PENDING_RESET_TOKEN, resetToken);
  } else {
    removeSessionItem(STORAGE_KEYS.PENDING_RESET_TOKEN);
  }
}

export function getPendingAuth(): {
  email: string | null;
  flow: PendingAuthFlow | null;
  resetToken: string | null;
} {
  const email = getCookie(STORAGE_KEYS.PENDING_EMAIL);
  const flow = getCookie(STORAGE_KEYS.PENDING_FLOW);
  const resetToken = getSessionItem(STORAGE_KEYS.PENDING_RESET_TOKEN);

  return {
    email: typeof email === "string" ? email : null,
    flow: (flow === "reset-password" || flow === "verify-email") ? flow : null,
    resetToken,
  };
}

export function clearPendingAuth() {
  deleteCookie(STORAGE_KEYS.PENDING_EMAIL, { path: "/" });
  deleteCookie(STORAGE_KEYS.PENDING_FLOW, { path: "/" });
  deleteCookie(STORAGE_KEYS.PENDING_RESET_TOKEN, { path: "/" });
  removeSessionItem(STORAGE_KEYS.PENDING_RESET_TOKEN);
}
