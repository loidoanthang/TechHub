"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Ban,
  ShieldAlert,
  Loader2,
  ArrowRight,
  CreditCard,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { checkoutApi } from "../api/checkoutApi";
import { PAYMENT_INFO_KEYS } from "@/features/account/hooks/usePaymentInfoQueries";
import { CART_KEYS } from "@/features/cart/hooks/useCartQueries";
import { ORDER_KEYS } from "@/features/orders/hooks/useOrderQueries";
import { getApiErrorMessage } from "@/lib/api/error";
import type { VNPayCallbackResponse } from "@/types/checkout";

type CallbackScenario =
  | "loading"
  | "invalid_callback"
  | "token_success"
  | "token_limit_exceeded"
  | "token_cancelled"
  | "token_failed"
  | "payment_success"
  | "payment_cancelled"
  | "payment_failed";

function getParamCaseInsensitive(params: URLSearchParams, key: string): string {
  const direct = params.get(key);
  if (direct !== null) return direct;
  const lower = key.toLowerCase();
  for (const [k, v] of params.entries()) {
    if (k.toLowerCase() === lower) return v;
  }
  return "";
}

function inferTokenLinkHint(params: URLSearchParams): boolean {
  const command = getParamCaseInsensitive(params, "vnp_command");
  const txnRef = getParamCaseInsensitive(params, "vnp_txn_ref");
  const hasAppUserId = Boolean(getParamCaseInsensitive(params, "vnp_app_user_id"));
  return (
    command.toLowerCase() === "token_create" ||
    txnRef.startsWith("LINK_") ||
    hasAppUserId
  );
}

function resolveScenario(args: {
  isLoading: boolean;
  isInvalidCallback: boolean;
  isTokenLink: boolean;
  result: VNPayCallbackResponse | null;
  urlResponseCode: string;
}): CallbackScenario {
  const { isLoading, isInvalidCallback, isTokenLink, result, urlResponseCode } = args;
  if (isLoading) return "loading";
  if (isInvalidCallback) return "invalid_callback";

  const code = result?.responseCode || urlResponseCode;

  if (isTokenLink) {
    if (result?.success) return "token_success";
    if (code === "LIMIT_EXCEEDED") return "token_limit_exceeded";
    if (code === "24") return "token_cancelled";
    return "token_failed";
  }

  if (result?.success) return "payment_success";
  if (code === "24") return "payment_cancelled";
  return "payment_failed";
}

function formatAmountVnd(amount?: number): string | null {
  if (typeof amount !== "number" || Number.isNaN(amount) || amount <= 0) {
    return null;
  }
  return new Intl.NumberFormat("vi-VN").format(amount) + "₫";
}

interface DetailRow {
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
}

function PaymentCallbackContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const isMountedRef = useRef(true);
  const lastVerifiedQueryRef = useRef<string | null>(null);

  const isHintTokenLink = inferTokenLinkHint(searchParams);
  const urlResponseCode = getParamCaseInsensitive(searchParams, "vnp_response_code");
  const urlBankCode = getParamCaseInsensitive(searchParams, "vnp_bank_code");
  const urlCardMask = getParamCaseInsensitive(searchParams, "vnp_card_number");
  const urlTxnNo = getParamCaseInsensitive(searchParams, "vnp_transaction_no");

  const [state, setState] = useState<{
    isLoading: boolean;
    isInvalidCallback: boolean;
    result: VNPayCallbackResponse | null;
    errorMessage: string | null;
  }>({
    isLoading: true,
    isInvalidCallback: false,
    result: null,
    errorMessage: null,
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const queryString = searchParams.toString();
    if (lastVerifiedQueryRef.current === queryString) {
      return;
    }
    lastVerifiedQueryRef.current = queryString;

    async function verifyPayment() {
      const hasSecureHash =
        searchParams.get("vnp_SecureHash") ||
        searchParams.get("vnp_secure_hash");

      // Reject immediately if required VNPay signature parameters are absent
      if (!queryString || !hasSecureHash) {
        if (isMountedRef.current) {
          setState({
            isLoading: false,
            isInvalidCallback: true,
            result: null,
            errorMessage:
              "Không tìm thấy thông tin xác thực giao dịch từ cổng VNPay. Liên kết có thể đã hết hạn hoặc bị mở trực tiếp.",
          });
        }
        return;
      }

      try {
        const queryRecord: Record<string, string> = {};
        searchParams.forEach((val, key) => {
          queryRecord[key] = val;
        });

        const res = await checkoutApi.processVNPayCallback(queryRecord);

        if (isMountedRef.current) {
          const verifiedData = res.data as VNPayCallbackResponse | undefined;
          const verifiedIsTokenLink = Boolean(
            verifiedData?.isTokenLink ??
              (verifiedData?.transactionType === "TOKEN_LINK" ||
                isHintTokenLink)
          );

          if (res.success && verifiedData?.success) {
            if (verifiedIsTokenLink) {
              queryClient.invalidateQueries({ queryKey: PAYMENT_INFO_KEYS.all });
            } else {
              queryClient.invalidateQueries({ queryKey: CART_KEYS.cart });
              queryClient.invalidateQueries({ queryKey: CART_KEYS.count });
              queryClient.invalidateQueries({ queryKey: CART_KEYS.recent });
              queryClient.invalidateQueries({ queryKey: ORDER_KEYS.all });
            }
            setState({
              isLoading: false,
              isInvalidCallback: false,
              result: {
                ...verifiedData,
                isTokenLink: verifiedIsTokenLink,
              },
              errorMessage: null,
            });
          } else {
            setState({
              isLoading: false,
              isInvalidCallback: false,
              result: verifiedData
                ? { ...verifiedData, isTokenLink: verifiedIsTokenLink }
                : null,
              errorMessage:
                verifiedData?.message ||
                res.message ||
                (verifiedIsTokenLink
                  ? "Không thể xác thực thông tin liên kết thẻ với cổng VNPay."
                  : "Không thể xác thực thanh toán với cổng VNPay."),
            });
          }
        }
      } catch (err: unknown) {
        if (isMountedRef.current) {
          setState({
            isLoading: false,
            isInvalidCallback: false,
            result: null,
            errorMessage: getApiErrorMessage(
              err,
              isHintTokenLink
                ? "Không thể kết nối máy chủ để hoàn tất liên kết thẻ. Vui lòng kiểm tra lại danh sách thẻ sau ít phút."
                : "Không thể kết nối máy chủ để xác thực thanh toán. Vui lòng kiểm tra trạng thái đơn hàng hoặc thử lại."
            ),
          });
        }
      }
    }

    verifyPayment();
  }, [searchParams, queryClient, isHintTokenLink]);

  const { isLoading, isInvalidCallback, result, errorMessage } = state;
  const isTokenLink = Boolean(
    result?.isTokenLink ??
      (result?.transactionType === "TOKEN_LINK" || isHintTokenLink)
  );

  const scenario = resolveScenario({
    isLoading,
    isInvalidCallback,
    isTokenLink,
    result,
    urlResponseCode,
  });

  const transactionNo = result?.transactionNo || result?.transactionId || urlTxnNo || "";
  const bankCode = result?.bankCode || urlBankCode || "";
  const cardMask = result?.cardMask || urlCardMask || "";
  const formattedAmount = formatAmountVnd(result?.amount);
  const orderNumbers =
    result?.orderNumbers && result.orderNumbers.length > 0
      ? result.orderNumbers
      : result?.orderNumber
      ? [result.orderNumber]
      : [];

  const rows: DetailRow[] = [];
  if (scenario.startsWith("token_")) {
    rows.push({
      label: "Hình thức",
      value: "Liên kết thẻ VNPay (1-Click)",
    });
    if (bankCode) {
      rows.push({ label: "Ngân hàng", value: bankCode });
    }
    if (cardMask) {
      rows.push({ label: "Số thẻ", value: cardMask, mono: true });
    }
    if (transactionNo) {
      rows.push({ label: "Mã tham chiếu", value: transactionNo, mono: true });
    }
  } else if (scenario.startsWith("payment_")) {
    if (transactionNo) {
      rows.push({ label: "Mã giao dịch", value: transactionNo, mono: true });
    }
    if (formattedAmount) {
      rows.push({
        label: "Số tiền",
        value: formattedAmount,
        mono: true,
        accent: true,
      });
    }
    rows.push({
      label: "Phương thức",
      value: "VNPay QR / Ngân hàng",
    });
    if (bankCode) {
      rows.push({ label: "Ngân hàng", value: bankCode });
    }
    if (orderNumbers.length > 0) {
      rows.push({
        label: "Mã đơn hàng",
        value: orderNumbers.join(", "),
        mono: true,
      });
    }
  }

  const config = (() => {
    switch (scenario) {
      case "loading":
        return {
          role: "status" as const,
          iconWrap: "bg-[#eff4ff] text-[#0045cc]",
          icon: <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />,
          title: isTokenLink ? "Đang xác thực liên kết thẻ..." : "Đang xác thực giao dịch...",
          description: isTokenLink
            ? "Hệ thống đang kiểm tra chữ ký bảo mật và lưu thông tin thẻ với cổng VNPay."
            : "Hệ thống đang kiểm tra trạng thái thanh toán và chữ ký bảo mật với cổng VNPay.",
          primaryAction: null,
          secondaryAction: null,
        };
      case "token_success":
        return {
          role: "status" as const,
          iconWrap: "bg-emerald-50 text-[#006b5b] ring-1 ring-emerald-200/80",
          icon: <CheckCircle2 className="w-9 h-9" aria-hidden="true" />,
          title: "Liên kết thẻ thành công!",
          description:
            "Thẻ đã được lưu an toàn cho thanh toán 1-Click trên TechHub. Không có khoản tiền nào bị trừ trong bước này.",
          primaryAction: {
            href: "/account/payment-methods",
            label: "Xem danh sách thẻ đã lưu",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "token_limit_exceeded":
        return {
          role: "alert" as const,
          iconWrap: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
          icon: <AlertTriangle className="w-9 h-9" aria-hidden="true" />,
          title: "Đã đạt giới hạn 5 thẻ",
          description:
            "Tài khoản đã liên kết tối đa 5 thẻ đang hoạt động. Thẻ mới chưa được lưu và mã token tạm đã được hủy an toàn. Vui lòng gỡ bớt 1 thẻ cũ rồi thử lại.",
          primaryAction: {
            href: "/account/payment-methods",
            label: "Quản lý thẻ đã lưu",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "token_cancelled":
        return {
          role: "status" as const,
          iconWrap: "bg-slate-100 text-[#434656] ring-1 ring-slate-200",
          icon: <Ban className="w-9 h-9" aria-hidden="true" />,
          title: "Đã hủy liên kết thẻ",
          description:
            "Bạn đã hủy thao tác liên kết trên cổng VNPay. Không có thẻ nào được thêm và tài khoản không bị trừ tiền.",
          primaryAction: {
            href: "/account/payment-methods",
            label: "Quay lại phương thức thanh toán",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "token_failed":
        return {
          role: "alert" as const,
          iconWrap: "bg-rose-50 text-[#a90900] ring-1 ring-rose-200/80",
          icon: <XCircle className="w-9 h-9" aria-hidden="true" />,
          title: "Liên kết thẻ thất bại",
          description:
            errorMessage ||
            "Không thể hoàn tất liên kết thẻ với ngân hàng. Vui lòng kiểm tra thông tin thẻ và thử lại.",
          primaryAction: {
            href: "/account/payment-methods",
            label: "Thử liên kết lại",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "payment_success":
        return {
          role: "status" as const,
          iconWrap: "bg-emerald-50 text-[#006b5b] ring-1 ring-emerald-200/80",
          icon: <CheckCircle2 className="w-9 h-9" aria-hidden="true" />,
          title: "Thanh toán thành công!",
          description:
            "Giao dịch VNPay của bạn đã được xác nhận. Đơn hàng đang được nhà bán xử lý.",
          primaryAction: {
            href: "/account/orders",
            label: "Xem đơn hàng",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "payment_cancelled":
        return {
          role: "status" as const,
          iconWrap: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
          icon: <Ban className="w-9 h-9" aria-hidden="true" />,
          title: "Đã hủy thanh toán",
          description:
            "Bạn đã hủy giao dịch trên cổng VNPay. Đơn hàng vẫn được giữ tạm ở trạng thái chờ thanh toán.",
          primaryAction: {
            href: "/account/orders",
            label: "Thanh toán lại đơn hàng",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "payment_failed":
        return {
          role: "alert" as const,
          iconWrap: "bg-rose-50 text-[#a90900] ring-1 ring-rose-200/80",
          icon: <XCircle className="w-9 h-9" aria-hidden="true" />,
          title: "Thanh toán thất bại",
          description:
            errorMessage ||
            "Không thể xác thực giao dịch thanh toán. Vui lòng kiểm tra trạng thái đơn hàng hoặc thử lại.",
          primaryAction: {
            href: "/account/orders",
            label: "Xem đơn hàng & thử lại",
          },
          secondaryAction: {
            href: "/",
            label: "Về trang chủ",
          },
        };
      case "invalid_callback":
      default:
        return {
          role: "alert" as const,
          iconWrap: "bg-slate-100 text-[#434656] ring-1 ring-slate-200",
          icon: <ShieldAlert className="w-9 h-9" aria-hidden="true" />,
          title: "Liên kết xác thực không hợp lệ",
          description:
            errorMessage ||
            "Không tìm thấy tham số xác thực từ cổng VNPay. Vui lòng kiểm tra kết quả trực tiếp trong đơn hàng hoặc phương thức thanh toán.",
          primaryAction: {
            href: "/account/orders",
            label: "Xem đơn hàng",
          },
          secondaryAction: {
            href: "/account/payment-methods",
            label: "Quản lý thẻ đã lưu",
          },
        };
    }
  })();

  return (
    <div className="w-full bg-[#f8f9ff] min-h-[calc(100vh-160px)] px-4 pb-12 sm:pb-16 flex items-center justify-center">
      <div
        role={config.role}
        aria-live="polite"
        className="w-full max-w-md bg-white rounded-2xl border border-[#c3c5d9]/40 shadow-[0_12px_36px_-12px_rgba(11,28,48,0.12)] p-6 sm:p-8 flex flex-col items-center text-center"
      >
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center ${config.iconWrap}`}
        >
          {config.icon}
        </div>

        <h1 className="mt-5 font-heading text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight text-balance">
          {config.title}
        </h1>

        <p className="mt-2.5 text-sm text-[#434656] leading-relaxed max-w-[38ch]">
          {config.description}
        </p>

        {!isLoading && rows.length > 0 && (
          <dl className="mt-6 w-full bg-[#eff4ff] border border-[#dce1ff] rounded-xl p-4 text-xs sm:text-sm flex flex-col gap-2.5 text-left">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-start justify-between gap-3"
              >
                <dt className="text-[#434656] shrink-0">{row.label}</dt>
                <dd
                  className={`text-right break-all ${
                    row.mono ? "font-mono tabular-nums" : ""
                  } ${
                    row.accent
                      ? "font-bold text-[#0045cc]"
                      : "font-semibold text-[#0b1c30]"
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {scenario === "token_success" && (
          <div className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs text-[#434656]">
            <CreditCard className="w-3.5 h-3.5 text-[#006b5b] shrink-0" aria-hidden="true" />
            <span>Bạn có thể đặt làm thẻ mặc định trong trang quản lý thẻ.</span>
          </div>
        )}

        {!isLoading && (config.primaryAction || config.secondaryAction) && (
          <div className="mt-6 w-full flex flex-col gap-2.5">
            {config.primaryAction && (
              <Link
                href={config.primaryAction.href}
                className="w-full py-3 px-4 rounded-xl bg-[#0045cc] hover:bg-[#0d5bff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0045cc] focus-visible:ring-offset-2 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <span>{config.primaryAction.label}</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            )}
            {config.secondaryAction && (
              <Link
                href={config.secondaryAction.href}
                className="w-full py-2.5 px-4 rounded-xl border border-[#c3c5d9]/60 hover:bg-[#eff4ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0045cc] focus-visible:ring-offset-2 text-[#0b1c30] text-sm font-semibold transition-colors flex items-center justify-center"
              >
                {config.secondaryAction.label}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function PaymentCallbackView() {
  return (
    <Suspense
      fallback={
        <div className="w-full bg-[#f8f9ff] min-h-[calc(100vh-160px)] px-4 pb-12 sm:pb-16 flex items-center justify-center">
          <div className="max-w-md w-full h-72 bg-white rounded-2xl border border-[#c3c5d9]/30 animate-pulse" />
        </div>
      }
    >
      <PaymentCallbackContent />
    </Suspense>
  );
}
