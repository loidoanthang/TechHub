"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

interface SelectOptionsInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SelectOptionsInput({
  value,
  onChange,
  placeholder = "Nhập lựa chọn rồi nhấn Enter...",
}: SelectOptionsInputProps) {
  const [draft, setDraft] = useState("");

  const options = value
    ? value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const commitDraft = () => {
    const incoming = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;

    const next = [...options];
    for (const item of incoming) {
      if (!next.includes(item)) {
        next.push(item);
      }
    }
    onChange(next.join(", "));
    setDraft("");
  };

  const removeOption = (target: string) => {
    const next = options.filter((opt) => opt !== target);
    onChange(next.join(", "));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitDraft();
            }
          }}
          placeholder={placeholder}
          className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0045cc]"
        />
        <button
          type="button"
          onClick={commitDraft}
          disabled={!draft.trim()}
          className="h-9 px-3 rounded-xl bg-[#eff4ff] hover:bg-[#0045cc] text-[#0045cc] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm</span>
        </button>
      </div>

      {options.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {options.map((opt) => (
            <span
              key={opt}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eff4ff] text-[#0045cc] text-[11px] font-semibold border border-[#0045cc]/15"
            >
              <span>{opt}</span>
              <button
                type="button"
                onClick={() => removeOption(opt)}
                aria-label={`Xóa lựa chọn ${opt}`}
                className="p-0.5 rounded hover:bg-[#0045cc]/15 text-[#0045cc]/70 hover:text-[#0045cc] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
