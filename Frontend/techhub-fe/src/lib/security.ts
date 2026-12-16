/**
 * src/lib/security.ts
 * Security utility functions for TechHub Frontend
 */

/**
 * Validates whether a given URL is a strictly safe relative path for internal navigation,
 * preventing Open Redirect attacks (CWE-601).
 *
 * Checks:
 * 1. Must be a non-empty string starting with a single '/'
 * 2. Next character cannot be '/' or '\' (prevents protocol-relative // or backslash /\)
 * 3. Decoded URI must not contain control characters, raw backslashes, or schema indicators
 * 4. Must resolve to the exact same origin when parsed by the WHATWG URL standard
 */
export function isSafeRelativeUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;

  const trimmed = url.trim();
  if (!trimmed) return false;

  // Preliminary raw check (allow "/" or "/<non-slash/backslash>...")
  if (!/^\/(?:$|[^\/\\])/.test(trimmed)) {
    return false;
  }

  // Handle percent-encoded bypasses (%5C, %2F, %00, etc.)
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return false;
  }

  // Must still start with '/' and not followed by '/' or '\' after decode
  if (!/^\/(?:$|[^\/\\])/.test(decoded)) {
    return false;
  }

  // Reject backslashes, control characters, or protocol schemes
  if (/[\x00-\x1F\x7F\\]/.test(decoded) || decoded.includes("://")) {
    return false;
  }

  try {
    const base = new URL("http://localhost");
    const parsed = new URL(decoded, base);
    return parsed.origin === base.origin && parsed.pathname.startsWith("/");
  } catch {
    return false;
  }
}

function normalizeUrlInput(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  return trimmed || null;
}

/**
 * Validates that a media URL uses http(s) or a safe local /images/ asset path.
 * Blocks executable schemes such as javascript:, data:, or vbscript:.
 */
export function isSafeMediaUrl(url: string | null | undefined): boolean {
  const trimmed = normalizeUrlInput(url);
  if (!trimmed) return false;

  if (trimmed.startsWith("/images/")) {
    return isSafeRelativeUrl(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const VNPAY_ALLOWED_SUFFIXES = [".vnpayment.vn", ".vnpay.vn"];
const VNPAY_EXACT_HOSTS = new Set([
  "vnpayment.vn",
  "sandbox.vnpayment.vn",
  "pay.vnpay.vn",
  "vnpay.vn",
]);

function getConfiguredPaymentOrigins(): URL[] {
  const raw = process.env.NEXT_PUBLIC_VNPAY_ORIGIN;
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .flatMap((entry) => {
      try {
        return [new URL(entry)];
      } catch {
        return [];
      }
    });
}

function isAllowlistedVnpayHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (VNPAY_EXACT_HOSTS.has(normalized)) {
    return true;
  }
  return VNPAY_ALLOWED_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

/**
 * Validates that an external payment redirect URL targets an allowlisted VNPay origin
 * (or an explicitly configured payment origin) without embedded credentials.
 */
export function isSafeExternalRedirectUrl(url: string | null | undefined): boolean {
  const trimmed = normalizeUrlInput(url);
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);

    // Reject URLs containing embedded userinfo credentials (e.g. https://user@host)
    if (parsed.username || parsed.password) {
      return false;
    }

    const configuredOrigins = getConfiguredPaymentOrigins();
    if (
      configuredOrigins.some(
        (originUrl) =>
          parsed.protocol === originUrl.protocol &&
          parsed.host.toLowerCase() === originUrl.host.toLowerCase()
      )
    ) {
      return true;
    }

    if (parsed.protocol !== "https:") {
      return false;
    }

    return isAllowlistedVnpayHost(parsed.hostname);
  } catch {
    return false;
  }
}

export const isSafePaymentRedirectUrl = isSafeExternalRedirectUrl;
