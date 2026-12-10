import React from "react";

interface AccountPageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}

/**
 * Shared header for all /account/* views to keep title typography,
 * badge styling, and responsive action alignment consistent.
 */
export function AccountPageHeader({
  title,
  // subtitle,
  badge,
  action,
}: AccountPageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex flex-col gap-0.5 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-heading text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight">
            {title}
          </h1>
          {badge}
        </div>
        {/* {subtitle && <p className="text-xs text-[#737688]">{subtitle}</p>} */}
      </div>
      {action && <div className="w-full md:w-auto shrink-0">{action}</div>}
    </div>
  );
}
