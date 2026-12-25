"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Breadcrumbs,
  BreadcrumbsItem,
} from "@heroui/react";
import { Search, LayoutDashboard, ShieldCheck, Bell, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  action?: React.ReactNode;
  className?: string;
}

export function AdminPageHeader({
  title,
  subtitle,
  breadcrumbs = [],
  action,
  className,
}: AdminPageHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchParams] = useSearchParams();
  const [q, setQ] = React.useState(searchParams.toString().split("q=")[1]?.split("&")[0] ?? "");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    if (q) params.set("q", q); else params.delete("q");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <header className={cn("flex flex-col gap-2 border-b sysadmin-border pb-4 mb-6", className)} data-theme="sysadmin">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-sys-primary/10 flex items-center justify-center text-sys-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold text-sys-text-primary tracking-tight">{title}</h1>
          </div>
          {subtitle && (
            <p className="text-sm text-sys-text-muted">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="hidden md:flex w-80">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search services, incidents, logs…"
              aria-label="Search"
              className="w-full h-9 px-3 rounded-lg border sysadmin-border bg-sys-surface text-sm text-sys-text-primary placeholder:text-sys-text-muted focus:outline-none focus:ring-2 focus:ring-sys-primary/40"
            />
          </form>
          {action}
        </div>
      </div>

      {breadcrumbs.length > 0 && (
        <Breadcrumbs className="mt-2" separator={<ShieldCheck className="h-3 w-3 text-sys-text-muted" />}>
          {breadcrumbs.map((crumb, i) => (
            <BreadcrumbsItem key={i} href={crumb.href} className="text-sm text-sys-text-secondary">
              {crumb.label}
            </BreadcrumbsItem>
          ))}
        </Breadcrumbs>
      )}
    </header>
  );
}

export interface MetricCardProps {
  label: string;
  value: string | number;
  delta?: string;
  status?: "healthy" | "degraded" | "critical" | "unknown";
  trend?: "up" | "down" | "neutral";
  icon?: React.ElementType;
}

const STATUS_CONFIG = {
  healthy: { bg: "bg-sys-success-bg", text: "text-sys-success-600", dot: "bg-sys-success-500" },
  degraded: { bg: "bg-sys-warning-bg", text: "text-sys-warning-600", dot: "bg-sys-warning-500" },
  critical: { bg: "bg-sys-critical-bg", text: "text-sys-critical-600", dot: "bg-sys-critical-500" },
  unknown: { bg: "bg-sys-neutral-bg", text: "text-sys-neutral-600", dot: "bg-sys-neutral-400" },
} as const;

export function MetricCard({
  label,
  value,
  delta,
  status,
  trend,
  icon: Icon,
}: MetricCardProps) {
  const cfg = status ? STATUS_CONFIG[status] : STATUS_CONFIG.unknown;
  const trendIcon = trend === "up" ? (
    <Activity className="h-4 w-4 text-sys-success-500" />
  ) : trend === "down" ? (
    <Activity className="h-4 w-4 text-sys-critical-500" />
  ) : null;

  return (
    <div className="rounded-xl border sysadmin-border bg-sys-surface p-5 shadow-sys-sm" data-theme="sysadmin">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="h-5 w-5 text-sys-text-muted" />}
          <p className="text-sm text-sys-text-muted">{label}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${cfg.bg} ${cfg.text}`}>
          <span className="h-1.5 w-1.5 rounded-full {cfg.dot}" />
          {status && <span>{status}</span>}
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-sys-text-primary">{value}</span>
        {trendIcon && delta && (
          <span className="text-xs font-medium text-sys-text-secondary">
            {trendIcon} {delta}
          </span>
        )}
      </div>
      {delta && !trendIcon && (
        <p className="mt-1 text-xs text-sys-text-muted">{delta}</p>
      )}
    </div>
  );
}

export interface StatusIndicatorProps {
  status: "healthy" | "degraded" | "critical" | "unknown";
  label?: string;
  size?: "sm" | "md";
}

export function StatusIndicator({ status, label, size = "md" }: StatusIndicatorProps) {
  const cfg = STATUS_CONFIG[status];
  const dotSize = size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span className={`rounded-full ${dotSize} ${cfg.dot}`} />
      <span className={cfg.text}>{label ?? status}</span>
    </span>
  );
}

export interface HealthSummaryProps {
  overall: "healthy" | "degraded" | "critical" | "unknown";
  services: number;
  operational: number;
  degraded: number;
  unavailable: number;
}

export function HealthSummary({ overall, services, operational, degraded, unavailable }: HealthSummaryProps) {
  const statusMap = {
    healthy: { label: "Operational", color: "text-sys-success-600", dot: "bg-sys-success-500" },
    degraded: { label: "Degraded", color: "text-sys-warning-600", dot: "bg-sys-warning-500" },
    critical: { label: "Critical", color: "text-sys-critical-600", dot: "bg-sys-critical-500" },
    unknown: { label: "Unknown", color: "text-sys-neutral-600", dot: "bg-sys-neutral-500" },
  }[overall] ?? { label: overall, color: "text-sys-neutral-600", dot: "bg-sys-neutral-500" };

  return (
    <div className="rounded-xl border sysadmin-border bg-sys-surface p-4 shadow-sys-sm" data-theme="sysadmin">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs text-sys-text-muted uppercase tracking-wider font-semibold">Overall System Health</p>
          <p className={`text-base font-bold ${statusMap.color}`}>{statusMap.label}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border sysadmin-border text-xs font-medium bg-sys-surface-muted`}>
          <span className={`h-2.5 w-2.5 rounded-full ${statusMap.dot}`} />
          {overall}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-3 text-center">
        <div>
          <p className="text-2xl font-bold text-sys-text-primary">{services}</p>
          <p className="text-xs text-sys-text-muted">Services</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-sys-success-600">{operational}</p>
          <p className="text-xs text-sys-success-600">Operational</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-sys-warning-600">{degraded}</p>
          <p className="text-xs text-sys-warning-600">Degraded</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-sys-critical-600">{unavailable}</p>
          <p className="text-xs text-sys-critical-600">Unavailable</p>
        </div>
      </div>
    </div>
  );
}
