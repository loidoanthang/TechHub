import { PaymentMethod, PaymentStatus } from "./enums";
import type { AddressResponse } from "./address";
import type {
  AppliedVoucherPreviewResponse,
  CartItemPreviewResponse,
} from "./cart";

export interface ShopOrderRequest {
  shopId: string;
  note?: string | null;
  shopVoucherIds?: string[];
  shippingOptionId?: string | null;
}

export interface CheckoutPreviewRequest {
  selectedCartItemIds: string[];
  addressId?: string | null;
  shopVoucherIds?: string[];
  platformVoucherId?: string | null;
  platformShippingVoucherId?: string | null;
}

export interface ShopCheckoutPreviewResponse {
  shopId: string;
  shopName: string;
  shopSubtotal?: number;
  totalProductAmount?: number;
  shippingFee: number;
  shopProductDiscount?: number;
  shopShippingDiscount?: number;
  allocatedPlatformProductDiscount?: number;
  allocatedPlatformShippingDiscount?: number;
  finalShippingFee?: number;
  shopDiscountAmount?: number;
  shopFinalAmount?: number;
  finalShopAmount?: number;
  appliedShopVoucher?: AppliedVoucherPreviewResponse | null;
  appliedShopVouchers?: AppliedVoucherPreviewResponse[];
  items: CartItemPreviewResponse[];
}

export interface CheckoutPreviewResponse {
  deliveryAddress?: AddressResponse | null;
  totalProductAmount: number;
  totalShippingFee: number;
  totalShopDiscountAmount?: number;
  totalShopDiscount?: number;
  totalPlatformDiscountAmount?: number;
  platformDiscountAmount?: number;
  platformShippingDiscountAmount?: number;
  totalSavedAmount?: number;
  finalProductAmount?: number;
  finalShippingFee: number;
  finalTotalAmount: number;
  totalSelectedItems?: number;
  shops: ShopCheckoutPreviewResponse[];
  availablePaymentMethods?: string[];
  warnings?: string[];
}

export interface PlaceOrderRequest {
  addressId: string;
  paymentMethod: PaymentMethod;
  paymentInfoId?: string | null;
  bankCode?: string | null;
  selectedCartItemIds: string[];
  shopOrders: ShopOrderRequest[];
  platformVoucherId?: string | null;
  platformShippingVoucherId?: string | null;
  idempotencyKey?: string | null;
}

export interface OrderSummaryResponse {
  orderId: string;
  orderNumber: string;
  shopId: string;
  shopName: string;
  totalAmount: number;
}

export interface PlaceOrderResponse {
  paymentId: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  finalTotalAmount: number;
  totalOrdersCount: number;
  orders: OrderSummaryResponse[];
  paymentUrl?: string | null;
  bankCode?: string | null;
  createdAt: string;
}

export interface PaymentMethodResponse {
  method: PaymentMethod;
  name: string;
  description: string;
  isAvailable: boolean;
  bankCodes?: Array<{
    code: string;
    name: string;
    logoUrl?: string;
  }>;
}

export interface BuyerPaymentStatusResponse {
  paymentId: string;
  status: PaymentStatus;
  paymentMethod: PaymentMethod;
  amount: number;
  paymentUrl?: string | null;
  isExpired: boolean;
  retryAllowed: boolean;
}

export interface VNPayCallbackResponse {
  success: boolean;
  paymentId?: string | null;
  transactionId?: string | null;
  transactionNo?: string | null;
  orderNumber?: string | null;
  orderNumbers?: string[];
  amount: number;
  bankCode?: string | null;
  orderInfo?: string | null;
  responseCode: string;
  message: string;
  transactionType?: string | null;
  isTokenLink?: boolean;
  cardMask?: string | null;
}

export interface VNPayQueryDrResponse {
  vnpResponseId?: string;
  vnpCommand?: string;
  vnpResponseCode?: string;
  vnpMessage?: string;
  vnpTxnRef?: string;
  vnpAmount?: number;
  vnpOrderInfo?: string;
  vnpBankCode?: string;
  vnpPayDate?: string;
  vnpTransactionNo?: string;
  vnpTransactionType?: string;
  vnpTransactionStatus?: string;
}
