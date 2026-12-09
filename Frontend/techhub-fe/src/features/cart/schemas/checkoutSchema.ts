import { z } from "zod";

export const checkoutSchema = z.object({
  addressId: z.string().min(1, "Vui lòng chọn địa chỉ nhận hàng."),
  paymentMethod: z.enum(["vnpay", "cod", "token"]),
  selectedCardId: z.string().nullable().optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
