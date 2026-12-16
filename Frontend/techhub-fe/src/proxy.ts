import { NextRequest, NextResponse } from "next/server";
import { STORAGE_KEYS } from "./lib/constants";
import { isSafeRelativeUrl } from "./lib/security";

const protectedRoutes = ["/account", "/checkout", "/seller", "/admin"];
const guestRoutes = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-otp"];

export interface ParsedAccessToken {
  roles: string[];
  exp: number;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function extractRoles(payload: Record<string, unknown>): string[] {
  if (Array.isArray(payload.roles)) {
    return payload.roles
      .filter((role): role is string => typeof role === "string")
      .map((role) => role.replace(/^ROLE_/, "").toUpperCase());
  }
  if (typeof payload.role === "string") {
    return [payload.role.replace(/^ROLE_/, "").toUpperCase()];
  }
  return [];
}

/**
 * Safely decodes a JWT access token payload and verifies expiration.
 * Returns null for malformed, missing, or expired tokens.
 */
export function parseAccessToken(token: string | undefined): ParsedAccessToken | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) {
    return null;
  }

  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) {
    return null;
  }

  try {
    const payload = JSON.parse(decoded) as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }

    const record = payload as Record<string, unknown>;
    if (typeof record.exp !== "number" || !Number.isFinite(record.exp)) {
      return null;
    }

    if (record.exp * 1000 <= Date.now()) {
      return null;
    }

    return {
      roles: extractRoles(record),
      exp: record.exp,
    };
  } catch {
    return null;
  }
}

function matchesRoutePrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

function buildLoginRedirect(req: NextRequest): NextResponse {
  const loginUrl = new URL("/login", req.nextUrl);
  const fullPath = `${req.nextUrl.pathname}${req.nextUrl.search}`;
  if (isSafeRelativeUrl(fullPath)) {
    loginUrl.searchParams.set("returnUrl", fullPath);
  }
  return NextResponse.redirect(loginUrl);
}

export default async function proxy(req: NextRequest) {
  const accessToken = req.cookies.get(STORAGE_KEYS.ACCESS_TOKEN)?.value;
  const refreshToken = req.cookies.get(STORAGE_KEYS.REFRESH_TOKEN)?.value;
  const session = parseAccessToken(accessToken);
  const hasValidAccessToken = session !== null;
  const hasAnySessionCookie = hasValidAccessToken || Boolean(refreshToken);

  const path = req.nextUrl.pathname;

  // VNPay payment callback should always be accessible to process transaction result
  if (matchesRoutePrefix(path, "/checkout/payment-callback")) {
    return NextResponse.next();
  }

  // 1. Protected routes require a session and role authorization
  const isProtected = protectedRoutes.some((route) => matchesRoutePrefix(path, route));
  if (isProtected) {
    if (!hasAnySessionCookie) {
      return buildLoginRedirect(req);
    }

    if (hasValidAccessToken) {
      if (matchesRoutePrefix(path, "/admin") && !session.roles.includes("ADMIN")) {
        return NextResponse.redirect(new URL("/", req.nextUrl));
      }

      if (matchesRoutePrefix(path, "/seller")) {
        const isSellerRegister = matchesRoutePrefix(path, "/seller/register");
        if (isSellerRegister) {
          const canAccessRegister =
            session.roles.includes("BUYER") ||
            session.roles.includes("SELLER") ||
            session.roles.includes("ADMIN");
          if (!canAccessRegister) {
            return NextResponse.redirect(new URL("/", req.nextUrl));
          }
        } else if (!session.roles.includes("SELLER")) {
          const fallbackRoute = session.roles.includes("BUYER") ? "/seller/register" : "/";
          return NextResponse.redirect(new URL(fallbackRoute, req.nextUrl));
        }
      }
    }

    // If only refreshToken is present without a valid accessToken, allow client refresh flow
    return NextResponse.next();
  }

  // 2. Redirect authenticated users with a valid access token away from guest-only routes
  const isGuestOnly = guestRoutes.some((route) => matchesRoutePrefix(path, route));
  if (isGuestOnly && hasValidAccessToken) {
    return NextResponse.redirect(new URL("/", req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, logo.svg, images, icons (static media assets)
     */
    "/((?!api|_next/static|_next/image|favicon\\.ico|logo\\.svg|images|icons).*)",
  ],
};
