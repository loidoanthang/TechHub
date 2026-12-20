import { STORAGE_KEYS } from "@/lib/constants";

const SELECTED_CART_ITEMS_KEY = STORAGE_KEYS.SELECTED_CART_ITEMS;
const SELECTED_CART_VOUCHERS_KEY = STORAGE_KEYS.SELECTED_CART_VOUCHERS;

function readSessionStorage<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeSessionStorage(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function removeSessionStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function filterStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Save selected cart item IDs to sessionStorage for checkout. */
export function saveSelectedCartItemIds(ids: string[]): void {
  writeSessionStorage(SELECTED_CART_ITEMS_KEY, ids);
}

/** Load selected cart item IDs from sessionStorage. */
export function loadSelectedCartItemIds(): string[] {
  return filterStringArray(readSessionStorage<unknown>(SELECTED_CART_ITEMS_KEY));
}

/** Clear selected cart item IDs after order placement. */
export function clearSelectedCartItemIds(): void {
  removeSessionStorage(SELECTED_CART_ITEMS_KEY);
}

export interface StoredCartVoucherSelection {
  platformVoucherIds: string[];
  shopVoucherIds: Record<string, string[]>;
}

/** Save selected voucher IDs from cart to sessionStorage for checkout. */
export function saveSelectedCartVouchers(
  selection: StoredCartVoucherSelection
): void {
  writeSessionStorage(SELECTED_CART_VOUCHERS_KEY, selection);
}

/** Load selected voucher IDs saved from cart. */
export function loadSelectedCartVouchers(): StoredCartVoucherSelection | null {
  const parsed = readSessionStorage<unknown>(SELECTED_CART_VOUCHERS_KEY);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Partial<StoredCartVoucherSelection>;
  const shopVoucherIds: Record<string, string[]> = {};
  if (
    record.shopVoucherIds &&
    typeof record.shopVoucherIds === "object" &&
    !Array.isArray(record.shopVoucherIds)
  ) {
    Object.entries(record.shopVoucherIds).forEach(([shopId, ids]) => {
      const validIds = filterStringArray(ids);
      if (validIds.length > 0) {
        shopVoucherIds[shopId] = validIds;
      }
    });
  }
  return {
    platformVoucherIds: filterStringArray(record.platformVoucherIds),
    shopVoucherIds,
  };
}

/** Clear selected voucher IDs from sessionStorage. */
export function clearSelectedCartVouchers(): void {
  removeSessionStorage(SELECTED_CART_VOUCHERS_KEY);
}
