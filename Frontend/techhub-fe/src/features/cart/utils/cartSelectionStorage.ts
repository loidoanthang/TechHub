import { STORAGE_KEYS } from "@/lib/constants";

const SELECTED_CART_ITEMS_KEY = STORAGE_KEYS.SELECTED_CART_ITEMS;

/** Save selected cart item IDs to sessionStorage for checkout. */
export function saveSelectedCartItemIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SELECTED_CART_ITEMS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/** Load selected cart item IDs from sessionStorage. */
export function loadSelectedCartItemIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(SELECTED_CART_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Clear selected cart item IDs after order placement. */
export function clearSelectedCartItemIds(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SELECTED_CART_ITEMS_KEY);
  } catch {
    // Ignore storage errors
  }
}

const SELECTED_CART_VOUCHERS_KEY = "techhub_selected_cart_vouchers";

export interface StoredCartVoucherSelection {
  platformVoucherIds: string[];
  shopVoucherIds: Record<string, string[]>;
}

/** Save selected voucher IDs from cart to sessionStorage for checkout. */
export function saveSelectedCartVouchers(
  selection: StoredCartVoucherSelection
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      SELECTED_CART_VOUCHERS_KEY,
      JSON.stringify(selection)
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/** Load selected voucher IDs saved from cart. */
export function loadSelectedCartVouchers(): StoredCartVoucherSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SELECTED_CART_VOUCHERS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCartVoucherSelection>;
    return {
      platformVoucherIds: Array.isArray(parsed.platformVoucherIds)
        ? parsed.platformVoucherIds.filter((id): id is string => typeof id === "string")
        : [],
      shopVoucherIds:
        parsed.shopVoucherIds && typeof parsed.shopVoucherIds === "object"
          ? parsed.shopVoucherIds
          : {},
    };
  } catch {
    return null;
  }
}

/** Clear selected voucher IDs from sessionStorage. */
export function clearSelectedCartVouchers(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SELECTED_CART_VOUCHERS_KEY);
  } catch {
    // Ignore storage errors
  }
}
