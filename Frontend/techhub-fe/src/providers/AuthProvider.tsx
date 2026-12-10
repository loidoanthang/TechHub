"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/features/auth/api/authApi";
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
} from "@/lib/api/token";
import { ROUTES, STORAGE_KEYS } from "@/lib/constants";
import { isSafeRelativeUrl } from "@/lib/security";
import type { UserProfile } from "@/types/user";
import type { AuthTokens } from "@/types/auth";

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (tokens: AuthTokens, redirectUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();
  const queryClient = useQueryClient();

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const response = await authApi.getProfile();
      if (response && response.success && response.data) {
        setUser(response.data);
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(response.data));
        }
        return response.data;
      } else {
        setUser(null);
        return null;
      }
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  // Initialize Auth state from storage / token
  useEffect(() => {
    const initAuth = async () => {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();

      if (!accessToken && !refreshToken) {
        setUser(null);
        setIsLoading(false);
        return;
      }

      // Optimistic hydration from cached user to prevent blocking UI waterfall
      let hasCachedUser = false;
      if (typeof window !== "undefined") {
        const cachedUser = localStorage.getItem(STORAGE_KEYS.USER);
        if (cachedUser) {
          try {
            const parsed = JSON.parse(cachedUser) as UserProfile;
            if (parsed && typeof parsed === "object" && parsed.email) {
              setUser(parsed);
              setIsLoading(false);
              hasCachedUser = true;
            }
          } catch {
            // ignore corrupted cache
          }
        }
      }

      await refreshProfile();
      if (!hasCachedUser) {
        setIsLoading(false);
      }
    };

    initAuth();
  }, [refreshProfile]);

  // Sync logout or account switch across tabs in the same browser
  useEffect(() => {
    if (typeof window === "undefined") return;

    const protectedPrefixes = ["/account", "/checkout", "/seller", "/admin"];

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEYS.USER && event.key !== null) return;

      if (event.newValue === null) {
        setUser(null);
        queryClient.clear();
        const path = window.location.pathname;
        if (protectedPrefixes.some((prefix) => path.startsWith(prefix))) {
          window.location.href = ROUTES.LOGIN;
        }
        return;
      }

      if (event.oldValue !== event.newValue) {
        queryClient.clear();
        if (event.oldValue) {
          // Full reload tears down SSE/STOMP connections tied to the previous user
          window.location.reload();
        } else {
          void refreshProfile();
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [queryClient, refreshProfile]);

  const login = useCallback(async (tokens: AuthTokens, redirectUrl?: string) => {
    setTokens(tokens.accessToken, tokens.refreshToken);
    const profile = await refreshProfile();
    // Prevent Open Redirect (CWE-601): Strictly validate relative path
    if (isSafeRelativeUrl(redirectUrl)) {
      router.push(redirectUrl as string);
    } else if (profile?.roles?.includes("ADMIN")) {
      router.push(ROUTES.ADMIN.DASHBOARD);
    } else {
      router.push(ROUTES.HOME);
    }
  }, [refreshProfile, router]);

  const logout = useCallback(async () => {
    try {
      const refreshToken = getRefreshToken();
      if (refreshToken) {
        await authApi.logout({ refreshToken });
      }
    } catch {
      // ignore
    } finally {
      clearTokens();
      setUser(null);
      queryClient.clear();
      if (typeof window !== "undefined") {
        window.location.href = ROUTES.LOGIN;
      } else {
        router.push(ROUTES.LOGIN);
      }
    }
  }, [queryClient, router]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isLoading,
      isAuthenticated: !!user,
      login,
      logout,
      refreshProfile,
    }),
    [user, isLoading, login, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
