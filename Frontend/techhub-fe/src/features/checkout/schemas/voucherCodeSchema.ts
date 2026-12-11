import { z } from "zod";

export const voucherCodeSchema = z.object({
  code: z.string().trim().min(1, "Vui lòng nhập mã giảm giá"),
});

export type VoucherCodeFormValues = z.infer<typeof voucherCodeSchema>;
