"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Loader2, Search, TrendingUp, X } from "lucide-react";
import { useProductsQuery } from "@/features/products/hooks/useProductQueries";
import { mapProductSummaryToProduct } from "@/features/products/utils/productMapper";
import { formatPrice } from "@/lib/utils";

const HISTORY_KEY = "techhub_search_history";
const MAX_HISTORY = 6;
const POPULAR_KEYWORDS = [
  "Laptop Gaming",
  "iPhone",
  "Bàn phím cơ",
  "Chuột không dây",
  "Tai nghe",
];

function loadHistory(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function saveHistory(items: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="bg-[#dce9ff] text-[#0045cc] font-bold rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

export function HeaderSearchBar() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedTerm, setDebouncedTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  // Initialize searchTerm from URL and history from localStorage on client
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q") || params.get("keyword") || "";
    setSearchTerm(q);
    setHistory(loadHistory());
  }, []);

  // Debounce input for suggestion API calls
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedTerm(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const shouldFetchSuggestions = isOpen && debouncedTerm.length >= 2;
  const { data: suggestionsPage, isFetching } = useProductsQuery(
    {
      keyword: debouncedTerm,
      page: 0,
      size: 5,
    },
    { enabled: shouldFetchSuggestions }
  );

  const suggestions = useMemo(
    () =>
      shouldFetchSuggestions
        ? (suggestionsPage?.content ?? []).map(mapProductSummaryToProduct)
        : [],
    [shouldFetchSuggestions, suggestionsPage]
  );

  const addToHistory = (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    const next = [
      clean,
      ...history.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, MAX_HISTORY);
    setHistory(next);
    saveHistory(next);
  };

  const removeHistoryItem = (item: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = history.filter((h) => h !== item);
    setHistory(next);
    saveHistory(next);
  };

  const clearAllHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const navigateToSearch = (query: string) => {
    const clean = query.trim();
    setIsOpen(false);
    if (clean) {
      addToHistory(clean);
      setSearchTerm(clean);
      router.push(`/search?q=${encodeURIComponent(clean)}`);
    } else {
      router.push("/search");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToSearch(searchTerm);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="w-full sm:flex-1 sm:max-w-2xl relative">
      <form onSubmit={handleSubmit}>
        <div className="flex items-center rounded-lg bg-[#eff4ff] p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] focus-within:ring-2 focus-within:ring-[#0045cc]/20">
          <div className="relative flex-1 flex items-center px-2 pl-3">
            <input
              value={searchTerm}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              className="w-full bg-transparent text-xs sm:text-sm text-[#0b1c30] placeholder:text-[#737688] focus:outline-none"
              placeholder="Tìm kiếm iPhone, MacBook, phụ kiện..."
              type="text"
              aria-label="Tìm kiếm sản phẩm"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setDebouncedTerm("");
                }}
                aria-label="Xóa từ khóa"
                className="p-1 text-[#737688] hover:text-[#0b1c30] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="flex items-center justify-center bg-[#0045cc] hover:bg-[#0d5bff] text-white px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
            aria-label="Tìm kiếm"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </form>

      {/* Autocomplete & History Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl border border-[#dce9ff] shadow-xl z-50 overflow-hidden">
          {searchTerm.trim().length < 2 ? (
            <div className="p-3 space-y-3">
              {history.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold text-[#737688] uppercase tracking-wider">
                      Tìm kiếm gần đây
                    </span>
                    <button
                      type="button"
                      onClick={clearAllHistory}
                      className="text-[11px] text-[#0045cc] hover:underline cursor-pointer"
                    >
                      Xóa tất cả
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {history.map((item) => (
                      <div
                        key={item}
                        onClick={() => navigateToSearch(item)}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#eff4ff] cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-[#737688] shrink-0" />
                          <span className="text-xs sm:text-sm text-[#0b1c30] truncate">
                            {item}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => removeHistoryItem(item, e)}
                          aria-label={`Xóa ${item}`}
                          className="p-1 text-[#737688] hover:text-rose-600 opacity-70 group-hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-1">
                  <TrendingUp className="w-3.5 h-3.5 text-[#0045cc]" />
                  <span className="text-[11px] font-semibold text-[#737688] uppercase tracking-wider">
                    Từ khóa phổ biến
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 px-1">
                  {POPULAR_KEYWORDS.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => navigateToSearch(kw)}
                      className="px-2.5 py-1 rounded-full bg-[#eff4ff] hover:bg-[#dce9ff] text-xs font-medium text-[#0045cc] transition-colors cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {isFetching ? (
                <div className="p-4 flex items-center justify-center gap-2 text-xs text-[#737688]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0045cc]" />
                  <span>Đang tìm gợi ý...</span>
                </div>
              ) : suggestions.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#737688]">
                  Không tìm thấy sản phẩm khớp với &quot;{searchTerm.trim()}&quot;
                </div>
              ) : (
                <div className="py-1">
                  {suggestions.map((product) => (
                    <Link
                      key={product.id}
                      href={`/products/${product.slug}`}
                      onClick={() => {
                        addToHistory(searchTerm);
                        setIsOpen(false);
                      }}
                      className="flex items-center gap-3 px-3 py-2 hover:bg-[#eff4ff] transition-colors"
                    >
                      <div className="w-10 h-10 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Search className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm text-[#0b1c30] truncate">
                          <HighlightText
                            text={product.title}
                            query={debouncedTerm}
                          />
                        </p>
                        <p className="text-xs font-semibold text-[#0045cc] mt-0.5">
                          {formatPrice(product.price ?? 0)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => navigateToSearch(searchTerm)}
                className="w-full px-3 py-2.5 text-left text-xs font-semibold text-[#0045cc] bg-[#f8faff] hover:bg-[#eff4ff] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Tìm tất cả kết quả cho &quot;{searchTerm.trim()}&quot;
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
