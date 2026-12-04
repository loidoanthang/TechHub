import { Metadata } from "next";
import { CartView } from "@/features/cart/components/CartView";

export const metadata: Metadata = {
  title: "Giỏ hàng | TechHub Marketplace",
  description: "Xem và chọn sản phẩm trong giỏ hàng của bạn trên TechHub.",
};

export default function CartPage() {
  return <CartView />;
}
