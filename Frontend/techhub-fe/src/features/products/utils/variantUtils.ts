import type { ProductVariant } from "@/types/productDetail";

export function getActiveFlatVariants(variants: ProductVariant[]): ProductVariant[] {
  return variants.filter((v) => v.status !== "INACTIVE");
}

/**
 * Checks whether an attribute option has at least one active, in-stock variant.
 * When precedingAttributes is provided (for secondary attribute groups),
 * availability is scoped to variants matching those preceding selections.
 */
export function isAttributeOptionAvailable(
  variants: ProductVariant[],
  groupName: string,
  value: string,
  precedingAttributes?: Record<string, string>
): boolean {
  return variants.some((v) => {
    if (v.status === "INACTIVE" || v.stock <= 0 || !v.attributes) return false;
    if (v.attributes[groupName] !== value) return false;
    if (!precedingAttributes) return true;
    return Object.entries(precedingAttributes).every(
      ([k, val]) => v.attributes?.[k] === val
    );
  });
}

/**
 * Selects an attribute value and snaps other attributes to an active, in-stock
 * variant when the exact combined attribute set is missing or out of stock.
 */
export function selectAttributeOption(
  variants: ProductVariant[],
  currentAttributes: Record<string, string>,
  groupName: string,
  value: string
): { attributes: Record<string, string>; variant: ProductVariant | undefined } {
  const nextAttrs = { ...currentAttributes, [groupName]: value };
  const activeVariants = variants.filter((v) => v.status !== "INACTIVE" && Boolean(v.attributes));

  const exactMatch = activeVariants.find((v) =>
    Object.entries(nextAttrs).every(([k, val]) => v.attributes?.[k] === val)
  );
  if (exactMatch && exactMatch.stock > 0) {
    return { attributes: nextAttrs, variant: exactMatch };
  }

  const inStockMatch = activeVariants.find(
    (v) => v.attributes?.[groupName] === value && v.stock > 0
  );
  if (inStockMatch?.attributes) {
    return { attributes: { ...inStockMatch.attributes }, variant: inStockMatch };
  }

  if (exactMatch) {
    return { attributes: nextAttrs, variant: exactMatch };
  }

  const fallbackMatch = activeVariants.find((v) => v.attributes?.[groupName] === value);
  if (fallbackMatch?.attributes) {
    return { attributes: { ...fallbackMatch.attributes }, variant: fallbackMatch };
  }

  return { attributes: nextAttrs, variant: undefined };
}
