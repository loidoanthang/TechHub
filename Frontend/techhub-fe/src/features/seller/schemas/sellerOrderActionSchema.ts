import { z } from "zod";
import { SELLER_CANCELLATION_REASONS } from "@/lib/constants";

const reasonCodes = SELLER_CANCELLATION_REASONS.map((r) => r.code) as [
  string,
  ...string[],
];

export const statusTransitionSchema = z.object({
  note: z.string().max(500, "Ghi chú tối đa 500 ký tự"),
});

export type StatusTransitionFormValues = z.infer<typeof statusTransitionSchema>;

export const cancelOrderSchema = z.object({
  reasonCode: z.enum(reasonCodes, {
    message: "Vui lòng chọn lý do hủy đơn",
  }),
  reasonDetail: z.string().max(500, "Chi tiết lý do tối đa 500 ký tự"),
});

export type CancelOrderFormValues = z.infer<typeof cancelOrderSchema>;

export const rejectRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập lý do từ chối để phản hồi đến người mua.")
    .max(400, "Lý do từ chối tối đa 400 ký tự"),
});

export type RejectRequestFormValues = z.infer<typeof rejectRequestSchema>;
