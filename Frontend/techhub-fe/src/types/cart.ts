import { ShopStatus } from "./enums";

export interface CartCountResponse {
  totalItemTypes: number;
}

export interface CartItemResponse {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantSku: string;
  variantName: string;
  variantAttributes?: Record<string, unknown>;
  price: number;
  quantity: number;
  itemSubtotal: number;
  imageUrl?: string | null;
  stockQuantity: number;
  isOutOfStock: boolean;
  isAvailable: boolean;
  unavailableReason?: string | null;
  createdAt: string;
}

export interface ShopCartGroupResponse {
  shopId: string;
  shopName: string;
  sellerName: string;
  shopStatus: ShopStatus;
  isShopPaused: boolean;
  items: CartItemResponse[];
}

export interface CartResponse {
  id: string | null;
  totalItemTypes: number;
  totalQuantity: number;
  shops: ShopCartGroupResponse[];
}

export interface AddToCartRequest {
  productVariantId: string;
  quantity: number;
}

export interface UpdateCartItemRequest {
  quantity: number;
}

export interface RecentCartItemResponse {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantName: string;
  price: number;
  quantity: number;
  imageUrl?: string | null;
}

export interface RecentCartResponse {
  totalItemTypes: number;
  remainingCount: number;
  items: RecentCartItemResponse[];
}

export interface CartPreviewRequest {
  selectedCartItemIds: string[];
  shopVoucherIds?: string[];
  platformVoucherId?: string | null;
  platformShippingVoucherId?: string | null;
}

export interface AppliedVoucherPreviewResponse {
  voucherId: string;
  code: string;
  name: string;
  discountAmount: number;
}

export interface CartItemPreviewResponse {
  cartItemId: string;
  productVariantId: string;
  productName: string;
  variantName: string;
  imageUrl?: string | null;
  originalPrice: number;
  quantity: number;
  originalSubtotal: number;
  itemDiscountAmount: number;
  discountedUnitPrice: number;
  finalItemSubtotal: number;
}

export interface ShopCartPreviewGroupResponse {
  shopId: string;
  shopName: string;
  shopSubtotal?: number;
  shippingFee?: number;
  shopProductDiscount?: number;
  shopShippingDiscount?: number;
  allocatedPlatformProductDiscount?: number;
  allocatedPlatformShippingDiscount?: number;
  finalShippingFee?: number;
  shopDiscountAmount?: number;
  shopFinalAmount?: number;
  appliedShopVoucher?: AppliedVoucherPreviewResponse | null;
  appliedShopVouchers?: AppliedVoucherPreviewResponse[];
  items?: CartItemPreviewResponse[];
  // Legacy fields kept optional for backward compatibility
  subtotalAmount?: number;
  discountAmount?: number;
  finalAmount?: number;
  selectedItemsCount?: number;
}

export interface CartPreviewResponse {
  totalProductAmount: number;
  totalShippingFee: number;
  totalShopDiscountAmount: number;
  totalPlatformDiscountAmount: number;
  totalSavedAmount: number;
  finalProductAmount: number;
  finalShippingFee: number;
  finalTotalAmount: number;
  totalSelectedItems: number;
  shops: ShopCartPreviewGroupResponse[];
  warnings?: string[];
}

export interface CartItem {
  id: string;
  storeId?: string;
  storeName?: string;
  title: string;
  specs: string;
  price: number;
  quantity: number;
  imageUrl: string;
  stockQuantity?: number;
  isOutOfStock?: boolean;
  isAvailable?: boolean;
  unavailableReason?: string | null;
  variantId?: string;
  productId?: string;
  productSlug?: string;
}
