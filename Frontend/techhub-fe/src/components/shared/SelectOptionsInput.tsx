"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";

interface SelectOptionsInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

function parseOptions(raw: string): string[] {
  if (!raw) return [""];
  const parsed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [""];
}

export function SelectOptionsInput({
  value,
  onChange,
  placeholder = "Nhập lựa chọn...",
}: SelectOptionsInputProps) {
  const [items, setItems] = useState<string[]>(() => parseOptions(value));

  // Sync local rows when external value changes (e.g. form reset or edit load)
  useEffect(() => {
    const external = value ? parseOptions(value).filter(Boolean) : [];
    const currentNonEmpty = items.map((s) => s.trim()).filter(Boolean);
    if (external.join(",") !== currentNonEmpty.join(",")) {
      setItems(external.length > 0 ? external : [""]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const emitChange = (nextItems: string[]) => {
    const clean = Array.from(
      new Set(nextItems.map((s) => s.trim()).filter(Boolean))
    );
    onChange(clean.join(", "));
  };

  const handleChangeItem = (idx: number, val: string) => {
    const next = items.map((item, i) => (i === idx ? val : item));
    setItems(next);
    emitChange(next);
  };

  const handleAddRow = () => {
    setItems((prev) => [...prev, ""]);
  };

  const handleRemoveRow = (idx: number) => {
    const filtered = items.filter((_, i) => i !== idx);
    const next = filtered.length > 0 ? filtered : [""];
    setItems(next);
    emitChange(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((opt, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <input
              type="text"
              value={opt}
              onChange={(e) => handleChangeItem(idx, e.target.value)}
              placeholder={placeholder}
              className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0045cc]"
            />
            <button
              type="button"
              disabled={items.length <= 1 && !opt.trim()}
              onClick={() => handleRemoveRow(idx)}
              aria-label={`Xóa lựa chọn ${opt || idx + 1}`}
              className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div>
        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eff4ff] hover:bg-blue-100 text-[#0045cc] text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm lựa chọn</span>
        </button>
      </div>
    </div>
  );
}
