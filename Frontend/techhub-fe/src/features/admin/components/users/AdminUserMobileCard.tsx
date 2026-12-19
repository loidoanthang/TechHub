"use client";

import React from "react";
import { ShieldCheck, ShieldAlert, Ban, User } from "lucide-react";
import { StatusChip } from "@/components/shared";
import { getAdminUserStatusMeta } from "../../utils/adminStatusUtils";
import type { AdminUserResponse } from "@/types/admin";
import type { UserStatus } from "@/types/enums";

interface AdminUserMobileCardProps {
  user: AdminUserResponse;
  onUpdateStatus: (user: AdminUserResponse, targetStatus: UserStatus) => void;
}

export function AdminUserMobileCard({
  user,
  onUpdateStatus,
}: AdminUserMobileCardProps) {
  const fullName =
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    "Người dùng TechHub";

  const statusMeta = getAdminUserStatusMeta(user.status);

  return (
    <div className="p-3.5 space-y-2.5 bg-white">
      {/* 1. Header: Full name, email & Account status */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <h4 className="font-bold text-xs text-slate-900 truncate">
              {fullName}
            </h4>
          </div>
          <p className="text-[10px] font-mono text-slate-500 truncate">
            {user.email}
          </p>
        </div>

        <StatusChip
          label={statusMeta.label}
          dotClassName={statusMeta.dotClass}
          size="xs"
        />
      </div>

      {/* 2. Contact & Verification */}
      <div className="bg-slate-50 p-2.5 rounded-xl space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-slate-700">
          <span className="text-slate-500 text-[11px]">SĐT:</span>
          <span className="font-mono text-slate-800 text-[11px]">
            {user.phone || "—"}
          </span>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
          <span className="text-slate-500 text-[11px]">Email xác thực:</span>
          {user.emailVerified ? (
            <StatusChip
              label="Đã xác thực"
              dotClassName="bg-emerald-500"
              size="xs"
            />
          ) : (
            <StatusChip
              label="Chưa xác thực"
              dotClassName="bg-amber-500"
              size="xs"
            />
          )}
        </div>
      </div>

      {/* 3. Actions */}
      {user.status !== "BANNED" && user.status !== "DELETED" && (
        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 text-xs">
          {user.status === "SUSPENDED" && (
            <button
              type="button"
              onClick={() => onUpdateStatus(user, "ACTIVE")}
              className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Mở khóa</span>
            </button>
          )}

          {user.status === "ACTIVE" && (
            <button
              type="button"
              onClick={() => onUpdateStatus(user, "SUSPENDED")}
              className="px-2.5 py-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 text-xs font-semibold inline-flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Tạm khóa</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onUpdateStatus(user, "BANNED")}
            className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Cấm</span>
          </button>
        </div>
      )}
    </div>
  );
}
