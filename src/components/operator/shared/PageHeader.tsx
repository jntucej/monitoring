"use client";

import { useEffect, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  actions?: ReactNode;
  breadcrumb?: { label: string; href: string }[];
  /** Optional explicit path to look up metadata. Defaults to current pathname. */
  pathOverride?: string;
  /** Kept for API compatibility; operator headers are always visible. */
  showMobileTitle?: boolean;
  className?: string;
}

/**
 * Operator PageHeader — responsive page title block used across /operator/*.
 * Emits a single accessible <h1>, optional subtitle, refresh control, and
 * right-aligned actions that wrap cleanly on narrow screens.
 */
export function PageHeader({
  title,
  subtitle,
  onRefresh,
  refreshing = false,
  actions,
  breadcrumb,
  className,
}: PageHeaderProps) {
  useEffect(() => {
    if (title && typeof document !== "undefined") {
      document.title = `${title} | Gate Monitor`;
    }
  }, [title]);

  if (!title) return null;

  return (
    <header className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 flex flex-wrap items-center gap-1 text-xs text-text-muted">
            {breadcrumb.map((crumb, index) => (
              <span key={crumb.href} className="inline-flex items-center gap-1">
                {index > 0 && <span aria-hidden="true">/</span>}
                <a href={crumb.href} className="hover:text-text-primary hover:underline">
                  {crumb.label}
                </a>
              </span>
            ))}
          </nav>
        )}
        <h1 className="truncate text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-text-muted">{subtitle}</p>}
      </div>

      {(actions || onRefresh) && (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {actions}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2",
                "text-sm font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary",
                "disabled:cursor-not-allowed disabled:opacity-50",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              )}
              aria-label={refreshing ? "Refreshing" : "Refresh"}
            >
              <RefreshCw
                className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}

export default PageHeader;
