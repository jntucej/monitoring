"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  Download,
  FilePlus2,
  GraduationCap,
  Megaphone,
  RefreshCw,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { fmtRelative } from "./format";
import { Pill } from "./DashboardSurface";

interface StudentHeroProps {
  name: string;
  roll: string | null;
  branch: string | null;
  section: string | null;
  semester: number | null;
  regulation: string | null;
  hostelBlock: string | null;
  persona: "hosteller" | "day_scholar";
  threshold: number | null;
  attendancePct: number | null;
  disciplinaryClearance: boolean | null;
  generatedAt: string | null;
  onRefresh?: () => void;
}

function QuickLink({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </Link>
  );
}

export function StudentHero({
  name,
  roll,
  branch,
  section,
  semester,
  regulation,
  hostelBlock,
  persona,
  threshold,
  attendancePct,
  disciplinaryClearance,
  generatedAt,
  onRefresh,
}: StudentHeroProps) {
  const firstName = name.trim().split(/\s+/)[0] || "Student";
  const hallTicketRisk =
    attendancePct != null && threshold != null && attendancePct < threshold;

  const metaParts = [
    roll,
    branch,
    semester != null ? `Year ${semester}` : null,
    section ? `Section ${section}` : null,
    regulation,
  ].filter(Boolean);

  const exportHistory = () => {
    if (!roll) return;
    window.open(`/api/persons/${encodeURIComponent(roll)}/history/csv`, "_blank");
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-action-primary bg-action-primary text-white shadow-[0_18px_45px_-20px_rgba(17,24,39,0.65)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(640px circle at 88% -20%, rgba(29,78,216,0.42), transparent 58%), radial-gradient(520px circle at -5% 115%, rgba(20,108,50,0.35), transparent 55%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.08]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.7) 1px, transparent 1px)",
          backgroundSize: "42px 42px",
        }}
      />
      <div className="relative flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/65">
              <span className="size-1.5 rounded-full bg-emerald-300" aria-hidden />
              Student command centre
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1 truncate text-xs text-white/70 sm:text-sm">
              {metaParts.length > 0 ? metaParts.join(" · ") : "Profile details pending"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white/80">
              <span className="size-1.5 rounded-full bg-emerald-300" aria-hidden />
              {generatedAt ? `Updated ${fmtRelative(generatedAt)}` : "Syncing live data"}
            </span>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                aria-label="Refresh dashboard data"
              >
                <RefreshCw className="size-3" aria-hidden />
                Refresh
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold " +
              (hallTicketRisk
                ? "border-red-300/40 bg-red-500/20 text-red-100"
                : attendancePct != null && threshold != null
                  ? "border-emerald-300/40 bg-emerald-500/15 text-emerald-100"
                  : "border-white/15 bg-white/10 text-white/80")
            }
          >
            {hallTicketRisk
              ? `Hall ticket at risk · below ${threshold}%`
              : attendancePct != null && threshold != null
                ? `Hall ticket safe · ${attendancePct}% vs ${threshold}% gate`
                : "Attendance threshold not configured"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white/80">
            {persona === "hosteller"
              ? `Hosteller${hostelBlock ? ` · ${hostelBlock}` : ""}`
              : "Day scholar"}
          </span>
          {disciplinaryClearance != null && (
            <span
              className={
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] " +
                (disciplinaryClearance
                  ? "border-white/15 bg-white/10 text-white/80"
                  : "border-amber-300/40 bg-amber-500/20 text-amber-100")
              }
            >
              {disciplinaryClearance ? "Academic status active" : "Academic status on hold"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QuickLink href="/student/attendance" icon={CalendarCheck} label="Attendance" />
          <QuickLink href="/student/marks" icon={GraduationCap} label="Marks" />
          <QuickLink href="/student/today-class" icon={CalendarCheck} label="Today's classes" />
          <QuickLink href="/student/fees" icon={Wallet} label="Fees" />
          <QuickLink
            href={persona === "hosteller" ? "/student/permissions/new" : "/student/leave-requests"}
            icon={FilePlus2}
            label={persona === "hosteller" ? "Apply for leave" : "Leave requests"}
          />
          <button
            type="button"
            onClick={exportHistory}
            disabled={!roll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Download className="size-3.5" aria-hidden />
            Export gate history
          </button>
        </div>
      </div>
    </section>
  );
}

interface LockdownNotice {
  scope_type: string;
  direction: string | null;
  public_message: string | null;
  expires_at: string | null;
}

export function NoticeBanner({ lockdowns }: { lockdowns: LockdownNotice[] }) {
  if (lockdowns.length === 0) return null;
  return (
    <section
      role="alert"
      className="rounded-2xl border border-action-warning/40 bg-action-warning/10 p-4"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-action-warning/15 text-action-warning">
          <Megaphone className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-text-primary">Campus notice active</h2>
            <Pill tone="warn">{lockdowns.length} active</Pill>
          </div>
          <ul className="space-y-1">
            {lockdowns.map((item, index) => (
              <li key={`${item.scope_type}-${index}`} className="text-xs text-text-secondary">
                {item.public_message ?? "Campus movement advisory in effect."}
                {item.expires_at ? ` · until ${fmtRelative(item.expires_at)}` : ""}
              </li>
            ))}
          </ul>
        </div>
        <Link
          href="/student/notifications"
          className="shrink-0 text-xs font-semibold text-action-primary hover:underline"
        >
          All notices
        </Link>
      </div>
    </section>
  );
}

export function PartialDataBanner({
  items,
  onRetry,
}: {
  items: string[];
  onRetry?: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg-surface px-4 py-3 text-xs text-text-secondary">
      <AlertTriangle className="size-4 shrink-0 text-action-warning" aria-hidden />
      <span className="min-w-0 flex-1">
        Some live sections did not respond ({items.join(", ")}). Available sections still show real data.
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 font-semibold text-text-primary transition-colors hover:bg-bg-elevated"
        >
          <RefreshCw className="size-3" aria-hidden />
          Retry
        </button>
      )}
    </section>
  );
}

export function FatalErrorBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="rounded-2xl border border-action-danger/40 bg-action-danger/10 p-6">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-action-danger/15 text-action-danger">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <h2 className="text-base font-semibold text-text-primary">Dashboard unavailable</h2>
        <p className="text-xs leading-relaxed text-text-secondary">
          We could not load your live academic snapshot. Your data has not been lost — retry or
          open a register from the sidebar.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-2 text-xs font-semibold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Retry
        </button>
      </div>
    </section>
  );
}
