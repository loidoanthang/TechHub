"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CreateProductVariantRequest } from "@/types/sellerProduct";
import { formatCurrencyVND, parseCurrencyVND } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { SelectDropdown } from "@/components/shared/SelectDropdown";
import {
  buildVariantMatrix,
  computeOmittedCombinationKeys,
  countMatrixCombinations,
  extractOptionGroupsFromVariants,
  findExtraPersistedVariantsAfterGroupRemoval,
  findPersistedVariantsByOptionValue,
  MAX_MATRIX_VARIANTS,
  MAX_OPTION_GROUPS,
  normalizeVariantAttributes,
  serializeVariantAttributes,
  type VariantOptionGroup,
} from "@/features/seller/utils/variantMatrix";

function findDuplicateOptionValue(values: string[]): string | null {
  const seen = new Set<string>();
  for (const raw of values) {
    const val = raw.trim();
    if (!val) continue;
    const lower = val.toLowerCase();
    if (seen.has(lower)) return val;
    seen.add(lower);
  }
  return null;
}
import {
  Plus,
  Trash2,
  SlidersHorizontal,
  Check,
  X,
  Lock,
  Info,
  Grid2X2,
} from "lucide-react";

interface ProductVariantsCardProps {
  variants: CreateProductVariantRequest[];
  onChange: (variants: CreateProductVariantRequest[]) => void;
  productName: string;
  brandName: string;
  suggestedGroupNames?: string[];
  selectAttributeOptions?: Record<string, string[]>;
  errors: Record<string, string>;
  onRequestDeleteVariant: (variantIndex: number, variant: CreateProductVariantRequest) => void;
  onRequestBatchDeleteVariants?: (
    targets: CreateProductVariantRequest[],
    label: string,
    onAfterDelete: (deletedIds?: string[]) => void
  ) => void;
  isDeletingVariant?: boolean;
}

export function ProductVariantsCard({
  variants,
  onChange,
  productName,
  brandName,
  suggestedGroupNames = [],
  selectAttributeOptions = {},
  errors,
  onRequestDeleteVariant,
  onRequestBatchDeleteVariants,
  isDeletingVariant = false,
}: ProductVariantsCardProps) {
  const [isMultiVariant, setIsMultiVariant] = useState(variants.length > 1);
  const [optionGroups, setOptionGroups] = useState<VariantOptionGroup[]>([
    { name: "Màu sắc", values: [""] },
  ]);
  const [groupInputErrors, setGroupInputErrors] = useState<Record<number, string>>({});
  const hasSyncedPersistedRef = useRef(false);
  const hasDirtyOptionInputRef = useRef(false);
  const omittedCombinationKeysRef = useRef<Set<string>>(new Set());
  const prevVariantKeysRef = useRef<Set<string> | null>(null);

  // Sync mode and option groups once when persisted product detail loads in edit mode
  useEffect(() => {
    const hasPersisted = variants.some((v) => Boolean(v.id));
    if (!hasPersisted || hasSyncedPersistedRef.current) {
      if (variants.length > 1) {
        setIsMultiVariant(true);
      }
      return;
    }

    hasSyncedPersistedRef.current = true;
    const extracted = extractOptionGroupsFromVariants(variants);

    if (extracted && extracted.length > 0) {
      setIsMultiVariant(true);
      setOptionGroups(extracted);
      omittedCombinationKeysRef.current = computeOmittedCombinationKeys(extracted, variants);
    } else if (variants.length > 1) {
      setIsMultiVariant(true);
      handleUpgradeFlatToMatrix();
    } else {
      setIsMultiVariant(false);
    }
  }, [variants]);

  // Record a variant's attribute key as omitted only after it is actually removed from variants
  useEffect(() => {
    const currentKeys = new Set(
      variants
        .filter((v) => Boolean(v.attributes))
        .map((v) => serializeVariantAttributes(v.attributes))
    );
    if (prevVariantKeysRef.current) {
      for (const prevKey of prevVariantKeysRef.current) {
        if (prevKey && !currentKeys.has(prevKey)) {
          omittedCombinationKeysRef.current.add(prevKey);
        }
      }
    }
    prevVariantKeysRef.current = currentKeys;
  }, [variants]);

  // Bulk Apply inputs
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [showBulkSuccess, setShowBulkSuccess] = useState(false);

  // Generate a recommended clean SKU
  const generateCleanSku = (suffix = "") => {
    const brandPrefix = (brandName || "TH")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 4);
    const namePart = (productName || "PROD")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 6);
    const random = Math.floor(100 + Math.random() * 900);
    return `${brandPrefix}-${namePart}-${random}${suffix ? `-${suffix.toUpperCase()}` : ""}`;
  };

  const handleToggleMultiVariant = (enableMulti: boolean) => {
    if (!enableMulti) {
      const persisted = variants.filter((v) => Boolean(v.id));
      const collapseToSingle = (deletedIds?: string[]) => {
        setIsMultiVariant(false);
        const survivingVariants = deletedIds?.length
          ? variants.filter((v) => !v.id || !deletedIds.includes(v.id))
          : variants;
        const first = survivingVariants[0] || {
          sku: generateCleanSku(),
          variantName: "Bản Tiêu Chuẩn",
          price: 100000,
          stockQuantity: 10,
        };
        onChange([{ ...first, attributes: undefined }]);
      };

      if (persisted.length > 1 && onRequestBatchDeleteVariants) {
        onRequestBatchDeleteVariants(
          persisted.slice(1),
          "các phân loại phụ",
          collapseToSingle
        );
        return;
      }

      collapseToSingle();
      return;
    }

    setIsMultiVariant(true);

    const extracted = extractOptionGroupsFromVariants(variants);
    if (extracted && extracted.length > 0) {
      setOptionGroups(extracted);
    } else if (variants.length > 1) {
      handleUpgradeFlatToMatrix();
    } else if (optionGroups.length === 0) {
      setOptionGroups([{ name: "Màu sắc", values: [] }]);
    }
  };

  const syncMatrixFromGroups = (
    nextGroups: VariantOptionGroup[],
    sourceVariants: CreateProductVariantRequest[] = variants
  ) => {
    setOptionGroups(nextGroups);
    const matrix = buildVariantMatrix(nextGroups, sourceVariants, generateCleanSku, {
      omittedKeys: omittedCombinationKeysRef.current,
    });
    if (matrix.length > 0) {
      onChange(matrix);
    }
  };

  const handleGroupNameChange = (groupIdx: number, newName: string) => {
    const oldName = optionGroups[groupIdx]?.name || "";
    const nextGroups = optionGroups.map((g, i) =>
      i === groupIdx ? { ...g, name: newName } : g
    );
    setOptionGroups(nextGroups);

    // Rename attribute key in existing variants so values are preserved
    if (oldName.trim() && newName.trim() && oldName.trim() !== newName.trim()) {
      const renamedVariants = variants.map((v) => {
        const attrs = normalizeVariantAttributes(v.attributes);
        if (!(oldName.trim() in attrs)) return v;
        const nextAttrs: Record<string, string> = {};
        for (const [k, val] of Object.entries(attrs)) {
          nextAttrs[k === oldName.trim() ? newName.trim() : k] = val;
        }
        return { ...v, attributes: nextAttrs };
      });
      const matrix = buildVariantMatrix(nextGroups, renamedVariants, generateCleanSku, {
        omittedKeys: omittedCombinationKeysRef.current,
      });
      if (matrix.length > 0) {
        onChange(matrix);
      }
    }
  };

  const handleAddOptionValueRow = (groupIdx: number) => {
    const targetGroup = optionGroups[groupIdx];
    if (!targetGroup) return;

    if (!targetGroup.name.trim()) {
      setGroupInputErrors((prev) => ({
        ...prev,
        [groupIdx]: "Vui lòng nhập tên nhóm phân loại trước khi thêm giá trị.",
      }));
      return;
    }

    const nextGroups = optionGroups.map((g, i) =>
      i === groupIdx ? { ...g, values: [...g.values, ""] } : g
    );
    const projectedCount = countMatrixCombinations(
      nextGroups.map((g) => ({
        ...g,
        values: g.values.map((v) => v.trim() || "placeholder"),
      }))
    );
    if (projectedCount > MAX_MATRIX_VARIANTS) {
      const msg = `Tổng số tổ hợp (${projectedCount}) vượt quá giới hạn tối đa ${MAX_MATRIX_VARIANTS} biến thể.`;
      setGroupInputErrors((prev) => ({ ...prev, [groupIdx]: msg }));
      return;
    }

    setGroupInputErrors((prev) => ({ ...prev, [groupIdx]: "" }));
    setOptionGroups(nextGroups);
  };

  const handleOptionValueChange = (
    groupIdx: number,
    valIdx: number,
    newVal: string
  ) => {
    const targetGroup = optionGroups[groupIdx];
    if (!targetGroup) return;
    const oldVal = targetGroup.values[valIdx]?.trim() || "";
    const trimmedNew = newVal.trim();
    if (newVal !== targetGroup.values[valIdx]) {
      hasDirtyOptionInputRef.current = true;
    }

    const nextGroups = optionGroups.map((g, i) =>
      i === groupIdx
        ? {
            ...g,
            values: g.values.map((v, vi) => (vi === valIdx ? newVal : v)),
          }
        : g
    );
    setOptionGroups(nextGroups);

    if (groupInputErrors[groupIdx]) {
      setGroupInputErrors((prev) => ({ ...prev, [groupIdx]: "" }));
    }

    // Rename value in existing variants so persisted ids/SKUs/prices are preserved,
    // and immediately sync matrix when the new value is non-empty and unique.
    let nextVariants = variants;
    if (oldVal && trimmedNew && oldVal !== trimmedNew && targetGroup.name.trim()) {
      const groupName = targetGroup.name.trim();
      nextVariants = variants.map((v) => {
        const attrs = normalizeVariantAttributes(v.attributes);
        if (attrs[groupName] !== oldVal) return v;
        const nextAttrs = { ...attrs, [groupName]: trimmedNew };
        return {
          ...v,
          attributes: nextAttrs,
          variantName: Object.values(nextAttrs).join(" - "),
        };
      });
    }

    if (trimmedNew) {
      const updatedGroup = nextGroups[groupIdx];
      const duplicateVal = findDuplicateOptionValue(updatedGroup.values);
      if (duplicateVal) {
        setGroupInputErrors((prev) => ({
          ...prev,
          [groupIdx]: `Giá trị "${duplicateVal}" bị trùng trong nhóm ${updatedGroup.name}.`,
        }));
        return;
      }

      const matrix = buildVariantMatrix(nextGroups, nextVariants, generateCleanSku, {
        omittedKeys: omittedCombinationKeysRef.current,
      });
      if (matrix.length > 0) {
        hasDirtyOptionInputRef.current = false;
        onChange(matrix);
      }
    } else if (nextVariants !== variants) {
      onChange(nextVariants);
    }
  };

  const handleOptionValueBlur = (groupIdx: number) => {
    if (!hasDirtyOptionInputRef.current) return;
    hasDirtyOptionInputRef.current = false;

    const targetGroup = optionGroups[groupIdx];
    if (!targetGroup) return;

    const duplicateVal = findDuplicateOptionValue(targetGroup.values);
    if (duplicateVal) {
      setGroupInputErrors((prev) => ({
        ...prev,
        [groupIdx]: `Giá trị "${duplicateVal}" bị trùng trong nhóm ${targetGroup.name}.`,
      }));
      return;
    }

    const matrix = buildVariantMatrix(optionGroups, variants, generateCleanSku, {
      omittedKeys: omittedCombinationKeysRef.current,
    });
    if (matrix.length > 0) {
      onChange(matrix);
    }
  };

  const handleRemoveOptionValue = (groupIdx: number, valIdx: number) => {
    const targetGroup = optionGroups[groupIdx];
    if (!targetGroup) return;
    const valToRemove = (targetGroup.values[valIdx] || "").trim();

    const applyRemove = (deletedIds?: string[]) => {
      const survivingVariants = deletedIds?.length
        ? variants.filter((v) => !v.id || !deletedIds.includes(v.id))
        : variants;
      const nextValues = targetGroup.values.filter((_, vi) => vi !== valIdx);
      const nextGroups = optionGroups.map((g, i) =>
        i === groupIdx
          ? { ...g, values: nextValues.length > 0 ? nextValues : [""] }
          : g
      );
      setOptionGroups(nextGroups);
      const matrix = buildVariantMatrix(nextGroups, survivingVariants, generateCleanSku, {
        omittedKeys: omittedCombinationKeysRef.current,
      });
      if (matrix.length > 0) {
        onChange(matrix);
      } else {
        const first = survivingVariants[0];
        onChange([
          {
            ...(first?.id ? { id: first.id } : {}),
            sku: first?.sku || generateCleanSku(),
            variantName: "Bản Tiêu Chuẩn",
            price: first?.price || 100000,
            stockQuantity: first?.stockQuantity ?? 10,
          },
        ]);
      }
    };

    if (valToRemove) {
      const persisted = findPersistedVariantsByOptionValue(
        variants,
        targetGroup.name,
        valToRemove
      );
      if (persisted.length > 0 && onRequestBatchDeleteVariants) {
        onRequestBatchDeleteVariants(
          persisted,
          `${targetGroup.name}: ${valToRemove}`,
          applyRemove
        );
        return;
      }
    }

    applyRemove();
  };

  const handleAddOptionGroup = () => {
    if (optionGroups.length >= MAX_OPTION_GROUPS) return;
    setOptionGroups([...optionGroups, { name: "", values: [""] }]);
  };

  const handleRemoveOptionGroup = (groupIdx: number) => {
    if (optionGroups.length <= 1) return;
    const targetGroup = optionGroups[groupIdx];
    if (!targetGroup) return;

    const nextGroups = optionGroups.filter((_, i) => i !== groupIdx);
    const applyRemove = (deletedIds?: string[]) => {
      const survivingVariants = deletedIds?.length
        ? variants.filter((v) => !v.id || !deletedIds.includes(v.id))
        : variants;
      syncMatrixFromGroups(nextGroups, survivingVariants);
    };

    const extraPersisted = findExtraPersistedVariantsAfterGroupRemoval(
      variants,
      nextGroups
    );
    if (extraPersisted.length > 0 && onRequestBatchDeleteVariants) {
      onRequestBatchDeleteVariants(
        extraPersisted,
        `nhóm "${targetGroup.name || "chưa đặt tên"}"`,
        applyRemove
      );
      return;
    }

    applyRemove();
  };

  const handleUpdateVariant = (
    idx: number,
    field: keyof CreateProductVariantRequest,
    val: unknown
  ) => {
    const updated = variants.map((v, i) => {
      if (i === idx) {
        return { ...v, [field]: val };
      }
      return v;
    });
    onChange(updated);
  };

  const handleBulkApply = () => {
    if (!bulkPrice && !bulkStock) return;

    const priceNum = bulkPrice ? Number(bulkPrice) : null;
    const stockNum = bulkStock ? Number(bulkStock) : null;

    const updated = variants.map((v) => ({
      ...v,
      ...(priceNum !== null && priceNum > 0 ? { price: priceNum } : {}),
      ...(stockNum !== null && stockNum >= 0 ? { stockQuantity: stockNum } : {}),
    }));

    onChange(updated);
    setShowBulkSuccess(true);
    setTimeout(() => setShowBulkSuccess(false), 2000);
  };

  const handleUpgradeFlatToMatrix = () => {
    const groupName = "Phân loại";
    const uniqueValues: string[] = [];
    const seen = new Set<string>();

    const upgradedVariants = variants.map((v, idx) => {
      const rawName = (v.variantName || "").trim() || `Phân loại ${idx + 1}`;
      let uniqueName = rawName;
      if (seen.has(uniqueName.toLowerCase())) {
        uniqueName = `${rawName} (${idx + 1})`;
      }
      seen.add(uniqueName.toLowerCase());
      uniqueValues.push(uniqueName);

      return {
        ...v,
        variantName: uniqueName,
        attributes: { [groupName]: uniqueName },
      };
    });

    setOptionGroups([{ name: groupName, values: uniqueValues }]);
    onChange(upgradedVariants);
  };

  const activeMatrixGroups = useMemo(
    () =>
      optionGroups.filter(
        (g) => g.name.trim().length > 0 && g.values.length > 0
      ),
    [optionGroups]
  );

  const isMatrixTableActive =
    isMultiVariant && activeMatrixGroups.length > 0;

  const projectedCombinations = countMatrixCombinations(optionGroups);
  const cappedProjectedCombinations = Math.min(projectedCombinations, MAX_MATRIX_VARIANTS);
  const missingCombinationsCount = Math.max(0, cappedProjectedCombinations - variants.length);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0045cc] flex items-center justify-center font-bold text-sm">
            4
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-headline font-bold text-sm text-slate-900">
                Phân loại sản phẩm & Bảng giá bán
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-[#0045cc]">
                {variants.length} Phân loại (Tối đa 50)
              </span>
            </div>
          </div>
        </div>

        {/* Toggle Mode */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => handleToggleMultiVariant(false)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              !isMultiVariant
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Một phiên bản duy nhất
          </button>
          <button
            type="button"
            onClick={() => handleToggleMultiVariant(true)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              isMultiVariant
                ? "bg-[#0045cc] text-white shadow-2xs"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Nhiều phiên bản / cấu hình
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 flex flex-col gap-5">
        {/* Matrix Option Groups Editor */}
        {isMultiVariant && (
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Grid2X2 className="w-4 h-4 text-[#0045cc]" />
                <span>Nhóm phân loại (tối đa {MAX_OPTION_GROUPS} nhóm)</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-[11px] font-semibold ${
                    projectedCombinations >= MAX_MATRIX_VARIANTS
                      ? "text-[#ba1a1a]"
                      : "text-slate-500"
                  }`}
                >
                  Đang có{" "}
                  <strong className="font-mono">
                    {variants.length}/{cappedProjectedCombinations}
                  </strong>{" "}
                  tổ hợp (tối đa {MAX_MATRIX_VARIANTS})
                </span>
                {missingCombinationsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      omittedCombinationKeysRef.current.clear();
                      const fullMatrix = buildVariantMatrix(
                        optionGroups,
                        variants,
                        generateCleanSku
                      );
                      if (fullMatrix.length > 0) {
                        onChange(fullMatrix);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0045cc] hover:bg-[#0038a8] text-white text-xs font-semibold shadow-xs ring-1 ring-[#0045cc]/20 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    Tạo tổ hợp còn thiếu (+{missingCombinationsCount})
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {optionGroups.map((group, gIdx) => (
                <div
                  key={gIdx}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={group.name}
                      onChange={(e) => handleGroupNameChange(gIdx, e.target.value)}
                      placeholder={
                        gIdx === 0
                          ? "Tên nhóm 1 (VD: Màu sắc, Dung lượng...)"
                          : "Tên nhóm 2 (VD: Switch Type, Kết nối...)"
                      }
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0045cc]"
                    />
                    {optionGroups.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOptionGroup(gIdx)}
                        disabled={isDeletingVariant}
                        aria-label={`Xóa nhóm ${group.name || gIdx + 1}`}
                        className="h-9 px-2.5 rounded-lg text-rose-600 bg-rose-50/60 hover:bg-rose-100 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {suggestedGroupNames.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-slate-400">
                        Gợi ý theo danh mục:
                      </span>
                      {suggestedGroupNames.map((name) => {
                        const isActive = group.name.trim() === name;
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => handleGroupNameChange(gIdx, name)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                              isActive
                                ? "bg-[#eff4ff] border-[#0045cc]/30 text-[#0045cc]"
                                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Option Values Direct Inputs or SelectDropdown */}
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.values.map((val, valIdx) => {
                        const cleanVal = val.trim();
                        const hasPersisted =
                          cleanVal.length > 0 &&
                          findPersistedVariantsByOptionValue(
                            variants,
                            group.name,
                            cleanVal
                          ).length > 0;
                        const matchedSelectOptions =
                          selectAttributeOptions[group.name.trim()];
                        const usedInOtherRows = new Set(
                          group.values
                            .filter((_, idx) => idx !== valIdx)
                            .map((v) => v.trim())
                            .filter(Boolean)
                        );

                        return (
                          <div key={valIdx} className="flex items-center gap-1.5">
                            <div className="relative flex-1 min-w-0">
                              {matchedSelectOptions && matchedSelectOptions.length > 0 ? (
                                <SelectDropdown
                                  value={val}
                                  onChange={(nextVal) => {
                                    handleOptionValueChange(gIdx, valIdx, nextVal);
                                    const nextGroups = optionGroups.map((g, i) =>
                                      i === gIdx
                                        ? {
                                            ...g,
                                            values: g.values.map((v, vi) =>
                                              vi === valIdx ? nextVal : v
                                            ),
                                          }
                                        : g
                                    );
                                    const matrix = buildVariantMatrix(
                                      nextGroups,
                                      variants,
                                      generateCleanSku
                                    );
                                    if (matrix.length > 0) {
                                      onChange(matrix);
                                    }
                                  }}
                                  ariaLabel={`${group.name} giá trị ${valIdx + 1}`}
                                  buttonClassName="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0045cc]"
                                  options={[
                                    { value: "", label: `-- Chọn ${group.name} --` },
                                    ...matchedSelectOptions
                                      .filter(
                                        (opt) =>
                                          opt === cleanVal || !usedInOtherRows.has(opt)
                                      )
                                      .map((opt) => ({ value: opt, label: opt })),
                                  ]}
                                />
                              ) : (
                                <>
                                  <input
                                    type="text"
                                    value={val}
                                    onChange={(e) =>
                                      handleOptionValueChange(gIdx, valIdx, e.target.value)
                                    }
                                    onBlur={() => handleOptionValueBlur(gIdx)}
                                    placeholder={`Giá trị ${valIdx + 1} (VD: Đen, Red Switch...)`}
                                    className={`w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#0045cc] ${
                                      hasPersisted ? "pr-7" : ""
                                    }`}
                                  />
                                  {hasPersisted && (
                                    <Lock
                                      className="w-3 h-3 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                      aria-label="Đã lưu trên hệ thống"
                                    />
                                  )}
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={
                                isDeletingVariant ||
                                (group.values.length <= 1 && !cleanVal)
                              }
                              onClick={() => handleRemoveOptionValue(gIdx, valIdx)}
                              aria-label={`Xóa giá trị ${cleanVal || valIdx + 1}`}
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => handleAddOptionValueRow(gIdx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#eff4ff] hover:bg-blue-100 text-[#0045cc] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm giá trị</span>
                      </button>
                    </div>
                    {groupInputErrors[gIdx] && (
                      <p className="text-[11px] text-[#ba1a1a] font-medium">
                        {groupInputErrors[gIdx]}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {optionGroups.length < MAX_OPTION_GROUPS && (
              <div>
                <button
                  type="button"
                  onClick={handleAddOptionGroup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-dashed border-[#0045cc] text-[#0045cc] hover:bg-blue-50 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Thêm nhóm phân loại ({optionGroups.length}/{MAX_OPTION_GROUPS})
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Bulk Apply Bar when multi-variant */}
        {isMultiVariant && variants.length > 1 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <SlidersHorizontal className="w-4 h-4 text-[#0045cc]" />
              <span>Áp dụng nhanh cho tất cả phân loại:</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Giá chung (đ)"
                  value={formatCurrencyVND(bulkPrice)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    setBulkPrice(raw);
                  }}
                  className="w-36 h-9 pl-3 pr-7 rounded-lg border border-slate-200 bg-white text-xs font-bold font-mono text-slate-900 focus:outline-none focus:border-[#0045cc]"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 select-none pointer-events-none">
                  ₫
                </span>
              </div>

              <div className="relative">
                <input
                  type="number"
                  placeholder="Kho chung"
                  value={bulkStock}
                  onChange={(e) => setBulkStock(e.target.value)}
                  className="w-28 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0045cc]"
                />
              </div>

              <button
                type="button"
                onClick={handleBulkApply}
                disabled={!bulkPrice && !bulkStock}
                className="h-9 px-4 rounded-lg bg-[#0045cc] hover:bg-[#0038a8] text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1 cursor-pointer"
              >
                {showBulkSuccess ? <Check className="w-3.5 h-3.5" /> : null}
                <span>{showBulkSuccess ? "Đã áp dụng!" : "Áp dụng tất cả"}</span>
              </button>
            </div>
          </div>
        )}

        {/* Variants Table */}
        <div className="border border-slate-200 rounded-xl overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[600px] table-fixed text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none">
                {isMatrixTableActive ? (
                  activeMatrixGroups.map((group) => (
                    <th key={group.name} className="py-2.5 px-3 text-left w-[18%]">
                      {group.name}
                    </th>
                  ))
                ) : (
                  <th
                    className={`py-2.5 px-3 text-left ${
                      isMultiVariant ? "w-[28%]" : "w-[32%]"
                    }`}
                  >
                    Tên phân loại *
                  </th>
                )}
                <th
                  className={`py-2.5 px-3 text-left ${
                    isMultiVariant ? "w-[24%]" : "w-[30%]"
                  }`}
                >
                  Mã phân loại (SKU) *
                </th>
                <th className="py-2.5 px-3 w-[19%] text-right">
                  Giá bán (VND) *
                </th>
                <th className="py-2.5 px-3 w-[12%] text-center">Tồn kho *</th>
                {isMultiVariant && (
                  <th className="py-2.5 px-3 w-[10%] text-center">Thao tác</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {variants.map((variant, idx) => {
                const skuError = errors[`variant_sku_${idx}`];
                const nameError = errors[`variant_name_${idx}`];
                const priceError = errors[`variant_price_${idx}`];
                const stockError = errors[`variant_stock_${idx}`];
                const attrs = normalizeVariantAttributes(variant.attributes);

                return (
                  <tr key={variant.id || idx} className="hover:bg-slate-50/50 transition-colors">
                    {/* 1. Variant Attributes (Matrix) or Editable Variant Name (Flat/Single) */}
                    {isMatrixTableActive ? (
                      activeMatrixGroups.map((group, gColIdx) => (
                        <td key={group.name} className="py-3 px-3 align-top min-w-0">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold text-xs">
                            {attrs[group.name] || "—"}
                          </span>
                          {gColIdx === 0 && (
                            <p
                              title={variant.variantName}
                              className="text-[10px] text-slate-400 mt-1 truncate"
                            >
                              {variant.variantName}
                            </p>
                          )}
                        </td>
                      ))
                    ) : (
                      <td className="py-3 px-3 align-top">
                        <input
                          type="text"
                          value={variant.variantName}
                          onChange={(e) =>
                            handleUpdateVariant(idx, "variantName", e.target.value)
                          }
                          placeholder="VD: Tiêu chuẩn, Màu Đen..."
                          className={`w-full h-9 px-3 rounded-lg border text-xs text-slate-900 focus:outline-none focus:border-[#0045cc] ${
                            nameError ? "border-rose-300 bg-rose-50/40" : "border-slate-200"
                          }`}
                        />
                        {nameError && (
                          <p className="text-[10px] text-rose-600 mt-1">{nameError}</p>
                        )}
                      </td>
                    )}

                    {/* 2. SKU */}
                    <td className="py-3 px-3 align-top">
                      <input
                        type="text"
                        value={variant.sku}
                        onChange={(e) =>
                          handleUpdateVariant(idx, "sku", e.target.value.toUpperCase())
                        }
                        placeholder="VD: ROG-SWIFT-27-01"
                        className={`w-full h-9 px-3 rounded-lg border text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-[#0045cc] ${
                          skuError ? "border-rose-300 bg-rose-50/40" : "border-slate-200"
                        }`}
                      />
                      {skuError && (
                        <p className="text-[10px] text-rose-600 mt-1">{skuError}</p>
                      )}
                    </td>

                    {/* 3. Price (VND) with dot thousand separator */}
                    <td className="py-3 px-3 align-top">
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatCurrencyVND(variant.price)}
                          onChange={(e) => {
                            const num = parseCurrencyVND(e.target.value);
                            handleUpdateVariant(idx, "price", num);
                          }}
                          placeholder="0"
                          className={`w-full h-9 pl-3 pr-8 text-right rounded-lg border text-xs font-bold font-mono text-slate-900 focus:outline-none focus:border-[#0045cc] ${
                            priceError ? "border-rose-300 bg-rose-50/40" : "border-slate-200"
                          }`}
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 select-none pointer-events-none">
                          ₫
                        </span>
                      </div>
                      {priceError && (
                        <p className="text-[10px] text-rose-600 mt-1 text-right">{priceError}</p>
                      )}
                    </td>

                    {/* 4. Stock Quantity */}
                    <td className="py-3 px-3 align-top text-center">
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        value={variant.stockQuantity !== undefined ? variant.stockQuantity : ""}
                        onChange={(e) =>
                          handleUpdateVariant(
                            idx,
                            "stockQuantity",
                            e.target.value === "" ? 0 : Number(e.target.value)
                          )
                        }
                        placeholder="0"
                        className={`w-20 mx-auto h-9 px-2 text-center rounded-lg border text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0045cc] ${
                          stockError ? "border-rose-300 bg-rose-50/40" : "border-slate-200"
                        }`}
                      />
                      {stockError && (
                        <p className="text-[10px] text-rose-600 mt-1">{stockError}</p>
                      )}
                    </td>

                    {/* 5. Delete Action (Multi-variant only) */}
                    {isMultiVariant && (
                      <td className="py-3 px-3 align-top text-center">
                        <button
                          type="button"
                          disabled={variants.length <= 1 || isDeletingVariant}
                          onClick={() => onRequestDeleteVariant(idx, variant)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-rose-600 bg-rose-50/50 hover:bg-rose-100/80 text-[11px] font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-rose-50/50"
                          title="Xóa biến thể này"
                          aria-label={`Xóa biến thể ${variant.variantName || variant.sku}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Summary */}
        {isMultiVariant && (
          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {activeMatrixGroups.length === 0
                ? "Thêm giá trị vào nhóm phân loại ở trên để tự động sinh tổ hợp biến thể."
                : "Tên phân loại được tự động đồng bộ từ các nhóm thuộc tính."}
            </span>

            <span className="text-[11px] text-slate-400">
              Tổng tồn kho:{" "}
              <strong className="text-slate-900">
                {variants.reduce((acc, curr) => acc + (Number(curr.stockQuantity) || 0), 0)}
              </strong>{" "}
              linh kiện
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
