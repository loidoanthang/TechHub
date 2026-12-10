import React from "react";
import { cn } from "@/lib/utils";

export type StatusChipSize = "xs" | "sm" | "md";

export interface StatusChipProps {
  label: React.ReactNode;
  dotClassName: string;
  size?: StatusChipSize;
  pulse?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

const SIZE_CLASSES: Record<StatusChipSize, string> = {
  xs: "px-2 py-0.5 text-[10px] gap-1.5",
  sm: "px-2.5 py-0.5 text-[11px] gap-1.5",
  md: "px-2.5 py-1 text-xs gap-1.5",
};

/**
 * Neutral status chip with project gray border and semantic colored status dot.
 */
export function StatusChip({
  label,
  dotClassName,
  size = "xs",
  pulse = false,
  onClick,
  disabled = false,
  title,
  ariaLabel,
  className,
}: StatusChipProps) {
  const sharedClasses = cn(
    "inline-flex items-center rounded-full font-semibold border border-slate-200 bg-white text-slate-700 whitespace-nowrap shrink-0 leading-tight",
    SIZE_CLASSES[size],
    onClick &&
      "hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    className
  );

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "w-1.5 h-1.5 rounded-full shrink-0",
        dotClassName,
        pulse && "animate-pulse"
      )}
    />
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        className={sharedClasses}
      >
        {dot}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span title={title} aria-label={ariaLabel} className={sharedClasses}>
      {dot}
      <span>{label}</span>
    </span>
  );
}
