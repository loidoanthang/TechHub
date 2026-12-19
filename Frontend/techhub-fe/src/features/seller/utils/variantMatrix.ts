import type { CreateProductVariantRequest } from "@/types/sellerProduct";
import { normalizeVariantAttributes } from "@/lib/utils";

export { normalizeVariantAttributes };

export const MAX_OPTION_GROUPS = 2;
export const MAX_MATRIX_VARIANTS = 50;

export interface VariantOptionGroup {
  name: string;
  values: string[];
}

/**
 * Produces a deterministic canonical key for a variant's attribute map.
 */
export function serializeVariantAttributes(
  attributes: Record<string, unknown> | undefined | null
): string {
  const normalized = normalizeVariantAttributes(attributes);
  return Object.keys(normalized)
    .sort()
    .map((k) => `${k}=${normalized[k]}`)
    .join("|");
}

/**
 * Checks whether two normalized attribute maps have identical key-value pairs.
 */
export function areAttributesEqual(
  a: Record<string, string>,
  b: Record<string, string>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => a[k] === b[k]);
}

/**
 * Reconstructs option groups from persisted variants when editing.
 * Returns null if variants do not carry structured attributes (legacy flat mode).
 */
export function extractOptionGroupsFromVariants(
  variants: CreateProductVariantRequest[]
): VariantOptionGroup[] | null {
  if (!variants || variants.length === 0) return null;

  const groupOrder: string[] = [];
  const valueMap: Record<string, Set<string>> = {};

  for (const v of variants) {
    const attrs = normalizeVariantAttributes(v.attributes);
    for (const [key, val] of Object.entries(attrs)) {
      if (!valueMap[key]) {
        valueMap[key] = new Set();
        groupOrder.push(key);
      }
      valueMap[key].add(val);
    }
  }

  if (groupOrder.length === 0 || groupOrder.length > MAX_OPTION_GROUPS) {
    return null;
  }

  return groupOrder.map((name) => ({
    name,
    values: Array.from(valueMap[name]),
  }));
}

/**
 * Computes the total number of combinations across active option groups.
 */
export function countMatrixCombinations(groups: VariantOptionGroup[]): number {
  const active = groups.filter((g) => g.name.trim().length > 0 && g.values.length > 0);
  if (active.length === 0) return 0;
  return active.reduce((acc, g) => acc * g.values.length, 1);
}

/**
 * Normalizes option groups and builds Cartesian-product attribute combinations.
 */
function buildMatrixCombinations(
  groups: VariantOptionGroup[]
): Array<Record<string, string>> {
  const active = groups
    .map((g) => ({
      name: g.name.trim(),
      values: g.values.map((v) => v.trim()).filter(Boolean),
    }))
    .filter((g) => g.name.length > 0 && g.values.length > 0);

  if (active.length === 0) return [];

  let combinations: Array<Record<string, string>> = [{}];
  for (const group of active) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combinations) {
      for (const val of group.values) {
        if (next.length >= MAX_MATRIX_VARIANTS) break;
        next.push({ ...combo, [group.name]: val });
      }
      if (next.length >= MAX_MATRIX_VARIANTS) break;
    }
    combinations = next;
  }
  return combinations;
}

/**
 * Returns the set of canonical attribute keys present in the full matrix
 * for `groups` that are missing from `currentVariants`.
 */
export function computeOmittedCombinationKeys(
  groups: VariantOptionGroup[],
  currentVariants: CreateProductVariantRequest[]
): Set<string> {
  const combinations = buildMatrixCombinations(groups);
  if (combinations.length === 0) return new Set();

  const presentKeys = new Set(
    currentVariants.map((v) => serializeVariantAttributes(v.attributes))
  );
  const omitted = new Set<string>();
  for (const combo of combinations) {
    const key = serializeVariantAttributes(combo);
    if (!presentKeys.has(key)) {
      omitted.add(key);
    }
  }
  return omitted;
}

/**
 * Generates Cartesian product variants from option groups while preserving
 * persisted ids, SKUs, prices, stock quantities, and images for matching
 * or expanded-subset combinations.
 */
export function buildVariantMatrix(
  groups: VariantOptionGroup[],
  existingVariants: CreateProductVariantRequest[],
  generateSku: (suffix?: string) => string,
  options?: { omittedKeys?: Set<string> }
): CreateProductVariantRequest[] {
  const combinations = buildMatrixCombinations(groups);
  if (combinations.length === 0) return [];

  const omittedKeys = options?.omittedKeys;
  const filteredCombinations = omittedKeys && omittedKeys.size > 0
    ? combinations.filter((attrs) => !omittedKeys.has(serializeVariantAttributes(attrs)))
    : combinations;

  const defaultPrice = existingVariants[0]?.price || 100000;
  const defaultStock = existingVariants.length > 0 ? 0 : 10;
  const consumedIndices = new Set<number>();

  // First pass: exact attribute match
  const results: Array<CreateProductVariantRequest | null> = filteredCombinations
    .slice(0, MAX_MATRIX_VARIANTS)
    .map((attrs) => {
      const exactIdx = existingVariants.findIndex(
        (v, i) =>
          !consumedIndices.has(i) &&
          areAttributesEqual(normalizeVariantAttributes(v.attributes), attrs)
      );
      if (exactIdx !== -1) {
        consumedIndices.add(exactIdx);
        return {
          ...existingVariants[exactIdx],
          variantName: Object.values(attrs).join(" - "),
          attributes: attrs,
        };
      }
      return null;
    });

  // Second pass: migrate unconsumed subset-matching variants (e.g. expanding 1 group -> 2 groups)
  return results.map((item, idx) => {
    if (item) return item;
    const attrs = filteredCombinations[idx];
    const derivedName = Object.values(attrs).join(" - ");

    const subsetIdx = existingVariants.findIndex((v, i) => {
      if (consumedIndices.has(i)) return false;
      const existingAttrs = normalizeVariantAttributes(v.attributes);
      const entries = Object.entries(existingAttrs);
      if (entries.length === 0) return false;
      return entries.every(([k, val]) => attrs[k] === val);
    });

    if (subsetIdx !== -1) {
      consumedIndices.add(subsetIdx);
      return {
        ...existingVariants[subsetIdx],
        variantName: derivedName,
        attributes: attrs,
      };
    }

    return {
      sku: generateSku(`V${idx + 1}`),
      variantName: derivedName,
      price: defaultPrice,
      stockQuantity: defaultStock,
      attributes: attrs,
    };
  });
}

/**
 * Finds persisted variants (with server id) that reference a specific option value.
 */
export function findPersistedVariantsByOptionValue(
  variants: CreateProductVariantRequest[],
  groupName: string,
  value: string
): CreateProductVariantRequest[] {
  const cleanGroup = groupName.trim();
  const cleanValue = value.trim();
  return variants.filter((v) => {
    if (!v.id) return false;
    const attrs = normalizeVariantAttributes(v.attributes);
    return attrs[cleanGroup] === cleanValue;
  });
}

/**
 * Finds persisted variants that would become redundant after removing a group.
 * Keeps one persisted variant per unique attribute combination of the remaining groups.
 */
export function findExtraPersistedVariantsAfterGroupRemoval(
  variants: CreateProductVariantRequest[],
  remainingGroups: VariantOptionGroup[]
): CreateProductVariantRequest[] {
  const remainingKeys = remainingGroups.map((g) => g.name.trim()).filter(Boolean);
  const seenCombos = new Set<string>();
  const extras: CreateProductVariantRequest[] = [];

  for (const v of variants) {
    if (!v.id) continue;
    const attrs = normalizeVariantAttributes(v.attributes);
    const key = remainingKeys.map((k) => `${k}=${attrs[k] || ""}`).join("|");
    if (seenCombos.has(key)) {
      extras.push(v);
    } else {
      seenCombos.add(key);
    }
  }
  return extras;
}
