import { z } from "zod";

export const shopSearchSchema = z.object({
  keyword: z
    .string()
    .trim()
    .max(100, "Từ khóa tìm kiếm tối đa 100 ký tự"),
});

export type ShopSearchFormValues = z.infer<typeof shopSearchSchema>;
