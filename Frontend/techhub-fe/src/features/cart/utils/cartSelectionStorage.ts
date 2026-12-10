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
