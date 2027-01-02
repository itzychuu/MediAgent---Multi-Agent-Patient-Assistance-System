import React from "react";
import { UserRole, AccountStatus } from "@/types";

interface BadgeProps {
  children?: React.ReactNode;
  variant?: "teal" | "emerald" | "amber" | "rose" | "slate" | "indigo";
  size?: "sm" | "md";
  className?: string;
}

/**
 * Strict 2-color (#9bfeff + #ffffff) badge variants.
 * Meaning is communicated by fill inversion, border style (solid vs dashed), weight, and label — never by extra hues.
 */
export function Badge({
  children,
  variant = "teal",
  size = "md",
  className = "",
}: BadgeProps) {
  const variantStyles = {
    // Active / Verified / On duty / Success: solid #9bfeff fill
    emerald: "bg-[#9bfeff] text-[var(--ink)] border-[#9bfeff] font-semibold",
    // Brand / Primary / Patient: soft #9bfeff wash with crisp border
    teal: "bg-[#9bfeff]/45 text-[var(--ink)] border-[#9bfeff] font-medium",
    // Doctor / Info: clean #ffffff with #9bfeff ring border
    indigo: "bg-[#ffffff] text-[var(--ink)] border-[#9bfeff] font-medium",
    // Pending / Caution: #ffffff with dashed #9bfeff border
    amber: "bg-[#9bfeff]/20 text-[var(--ink)] border-dashed border-[#9bfeff] font-semibold",
    // Rejected / Suspended / Emergency: inverted high-contrast ink badge with #9bfeff text
    rose: "bg-[var(--ink)] text-[#9bfeff] border-[var(--ink)] font-semibold",
    // Neutral / Off duty / Secondary: crisp white surface
    slate: "bg-[#ffffff] text-[var(--ink-secondary)] border-[#9bfeff]/70 font-medium",
  };

  const sizeStyles = {
    sm: "text-[11px] px-2.5 py-0.5",
    md: "text-xs px-2.5 py-1",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const roleConfig: Record<
    UserRole,
    { label: string; variant: BadgeProps["variant"] }
  > = {
    patient: { label: "Patient", variant: "teal" },
    doctor: { label: "Doctor", variant: "indigo" },
    hospital: { label: "Hospital", variant: "emerald" },
    admin: { label: "Admin", variant: "rose" },
  };
  const config = roleConfig[role] || { label: role, variant: "slate" };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

export function StatusBadge({ status }: { status: AccountStatus }) {
  const statusConfig: Record<
    AccountStatus,
    { label: string; variant: BadgeProps["variant"] }
  > = {
    active: { label: "Active", variant: "emerald" },
    pending: { label: "Pending", variant: "amber" },
    suspended: { label: "Suspended", variant: "rose" },
  };
  const config = statusConfig[status] || { label: status, variant: "slate" };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
