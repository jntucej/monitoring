"use client";

import type { ComponentType, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Standard responsive page container for faculty routes. */
export const FACULTY_PAGE_CLASS =
  "mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8";

/** Standard card surface. */
export const FACULTY_CARD_CLASS = "surface-card min-w-0 bg-bg-surface p-4 sm:p-5";

export type FacultyButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
export type FacultyButtonSize = "md" | "sm";

const BUTTON_VARIANTS: Record<FacultyButtonVariant, string> = {
  primary:
    "border-transparent bg-action-primary text-white hover:bg-action-primary-hover",
  secondary:
    "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
  ghost:
    "border-transparent bg-transparent text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
  danger:
    "border-transparent bg-action-danger text-white hover:brightness-110",
  success:
    "border-transparent bg-action-success text-white hover:brightness-110",
};

const BUTTON_SIZES: Record<FacultyButtonSize, string> = {
  md: "min-h-11 px-4 py-2.5 text-sm",
  sm: "min-h-9 px-3 py-1.5 text-xs",
};

export function facultyButtonClass(
  variant: FacultyButtonVariant = "primary",
  size: FacultyButtonSize = "md",
  className?: string,
): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg border font-semibold transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99]",
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className,
  );
}

export interface FacultyCardProps {
  title?: string;
  description?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Removes the inner padding so lists/tables can bleed to the edges. */
  flush?: boolean;
}

export function FacultyCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
  flush = false,
}: FacultyCardProps) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section className={cn("surface-card min-w-0 bg-bg-surface", className)}>
      {hasHeader && (
        <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && (
              <Icon className="mt-0.5 size-4 shrink-0 text-action-primary" aria-hidden="true" />
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="truncate text-sm font-semibold text-text-primary">{title}</h2>
              )}
              {description && (
                <p className="mt-0.5 text-xs text-text-muted">{description}</p>
              )}
            </div>
          </div>
          {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={flush ? undefined : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

export type FacultyAlertTone = "info" | "success" | "warning" | "danger";

const ALERT_STYLES: Record<
  FacultyAlertTone,
  { icon: ComponentType<{ className?: string }>; container: string }
> = {
  info: { icon: Info, container: "border-action-info/25 bg-action-info/10 text-action-info" },
  success: {
    icon: CheckCircle2,
    container: "border-action-success/25 bg-action-success/10 text-action-success",
  },
  warning: {
    icon: AlertTriangle,
    container: "border-action-warning/25 bg-action-warning/10 text-action-warning",
  },
  danger: {
    icon: XCircle,
    container: "border-action-danger/25 bg-action-danger/10 text-action-danger",
  },
};

export function FacultyAlert({
  tone = "info",
  children,
  action,
  className,
}: {
  tone?: FacultyAlertTone;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const style = ALERT_STYLES[tone];
  const Icon = style.icon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-3 text-sm sm:flex-row sm:items-center sm:justify-between",
        style.container,
        className,
      )}
    >
      <span className="flex min-w-0 items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{children}</span>
      </span>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface FacultyStatCardProps {
  label: string;
  value: ReactNode;
  helper?: string;
  icon?: ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "danger" | "warning" | "info";
  loading?: boolean;
}

const STAT_TONES = {
  default: "text-text-primary",
  success: "text-action-success",
  danger: "text-action-danger",
  warning: "text-action-warning",
  info: "text-action-info",
} as const;

export function FacultyStatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = "default",
  loading = false,
}: FacultyStatCardProps) {
  return (
    <div className="surface-card min-w-0 bg-bg-surface p-4">
      <div className="flex items-center gap-2">
        {Icon && (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated",
              STAT_TONES[tone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
        <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{label}</p>
      </div>
      <p className={cn("mt-3 text-2xl font-bold tabular-nums", STAT_TONES[tone])}>
        {loading ? (
          <Loader2 className="size-5 animate-spin text-text-muted motion-reduce:animate-none" aria-label="Loading" />
        ) : (
          value
        )}
      </p>
      {helper && <p className="mt-1 text-xs text-text-muted">{helper}</p>}
    </div>
  );
}

/** Small inline loading block. */
export function FacultyInlineLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm text-text-muted" role="status">
      <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {label}
    </div>
  );
}

/** Responsive table wrapper — tables scroll horizontally on narrow screens. */
export const FACULTY_TABLE_WRAPPER =
  "w-full overflow-x-auto rounded-xl border border-border bg-bg-surface";
export const FACULTY_TH_CLASS =
  "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted";
export const FACULTY_TD_CLASS = "px-3 py-3 align-middle text-sm text-text-primary";

export interface FacultyPageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  actions?: ReactNode;
  className?: string;
}

/** Responsive page header shared by faculty workspaces. */
export function FacultyPageHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
  className,
}: FacultyPageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-bg-elevated text-action-primary">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
