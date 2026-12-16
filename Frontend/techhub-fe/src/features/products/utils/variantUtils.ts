import type { ProductVariant } from "@/types/productDetail";

export function getActiveFlatVariants(variants: ProductVariant[]): ProductVariant[] {
  return variants.filter((v) => v.status !== "INACTIVE");
}
