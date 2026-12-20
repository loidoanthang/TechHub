"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { ROUTES } from "@/lib/constants";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  ACCOUNT_LOCKED:
    "Tài khoản của bạn đang bị khóa tạm thời. Vui lòng thử lại sau 15 phút.",
  ACCOUNT_DELETED:
    "Tài khoản này đã bị xóa và không thể tiếp tục đăng nhập.",
  ACCOUNT_SUSPENDED:
    "Tài khoản của bạn đang bị tạm ngưng.",
  ACCOUNT_BANNED:
    "Tài khoản của bạn đã bị khóa vĩnh viễn do vi phạm chính sách.",
  ACCESS_DENIED:
    "Bạn đã hủy hoặc từ chối cấp quyền đăng nhập bằng Google.",
};

function resolveOAuthErrorMessage(code: string): string {
  return (
    OAUTH_ERROR_MESSAGES[code] ||
    "Đăng nhập Google không thành công. Vui lòng thử lại hoặc đăng nhập bằng email."
  );
}

function OAuth2RedirectHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const processedRef = useRef(false);

  useEffect(() => {
    if (!redirectTo) return;
    const timer = setTimeout(() => {
      router.push(redirectTo);
    }, 2500);
    return () => clearTimeout(timer);
  }, [redirectTo, router]);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const accessToken = searchParams.get("accessToken") || searchParams.get("token");
    const refreshToken = searchParams.get("refreshToken");
    const errParam = searchParams.get("error");

    // Scrub query parameters from browser history immediately across all branches
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (errParam) {
      const friendlyMessage = resolveOAuthErrorMessage(errParam);
      setError(friendlyMessage);
      const isSuspendedOrBanned =
        errParam === "ACCOUNT_SUSPENDED" || errParam === "ACCOUNT_BANNED";
      setRedirectTo(
        isSuspendedOrBanned
          ? ROUTES.SUSPENDED
          : `${ROUTES.LOGIN}?error=${encodeURIComponent(errParam)}`
      );
      return;
    }

    if (!accessToken) {
      setError("Không tìm thấy mã xác thực từ Google. Vui lòng thử đăng nhập lại.");
      setRedirectTo(ROUTES.LOGIN);
      return;
    }

    (async () => {
      try {
        await login(
          {
            accessToken,
            refreshToken: refreshToken || "",
          },
          ROUTES.HOME
        );
      } catch {
        setError("Không thể hoàn tất phiên đăng nhập Google. Vui lòng thử lại.");
        setRedirectTo(ROUTES.LOGIN);
      }
    })();
  }, [searchParams, login]);

  return (
    <div
      role={error ? "alert" : "status"}
      className="bg-white p-8 rounded-2xl shadow-[0_12px_40px_-10px_rgba(11,28,48,0.08)] flex flex-col items-center gap-4 max-w-sm w-full text-center"
    >
      {error ? (
        <>
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#0b1c30]">
            Đăng nhập Google thất bại
          </h2>
          <p className="text-xs text-[#434656] leading-relaxed">{error}</p>
          <Link
            href={ROUTES.LOGIN}
            className="mt-1 w-full py-2.5 px-4 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] text-white text-xs font-semibold transition-colors"
          >
            Quay lại đăng nhập
          </Link>
        </>
      ) : (
        <>
          <Loader2 className="w-8 h-8 text-[#0045cc] animate-spin" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0b1c30]">
            Đang hoàn tất đăng nhập Google...
          </h2>
        </>
      )}
    </div>
  );
}

export default function OAuth2RedirectPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8f9ff] p-4">
      <Suspense
        fallback={
          <div className="bg-white p-8 rounded-2xl shadow flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-[#0045cc] animate-spin" aria-hidden="true" />
          </div>
        }
      >
        <OAuth2RedirectHandler />
      </Suspense>
    </div>
  );
}
