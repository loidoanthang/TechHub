import { Suspense } from "react";
import { CheckoutView } from "@/features/cart/components/CheckoutView";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Thanh toán | TechHub Marketplace",
  description: "Chọn địa chỉ giao hàng, áp dụng voucher, phương thức thanh toán và hoàn tất đơn hàng trên TechHub.",
};

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutView />
    </Suspense>
  );
}
