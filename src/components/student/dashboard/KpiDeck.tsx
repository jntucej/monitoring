"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  Clock,
  GraduationCap,
  MapPin,
  Percent,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { MiniSparkline } from "@/components/shared/MiniSparkline";
import { AnimatedNumber } from "./AnimatedNumber";
import { TONE_BAR, TONE_SOFT, type Tone } from "./DashboardSurface";
import { fmtRelative, inr, minsUntil, toneForPct } from "./format";
import type {
  DashboardData,
  FeesData,
  HubData,
  InsightsData,
  NextClass,
} from "./types";

interface KpiDeckProps {
  insights: InsightsData | null;
  hub: HubData | null;
  dash: DashboardData | null;
  fees: FeesData | null;
  periods: NextClass[];
  threshold: number | null;
}

interface KpiTileProps {
  href: string;
  icon: LucideIcon;
  label: string;
  tone: Tone;
  value: React.ReactNode;
  sub: string;
  spark?: number[];
  progressPct?: number;
  textValue?: boolean;
}

function KpiTile({
  href,
  icon: Icon,
  label,
  tone,
  value,
  sub,
  spark,
  progressPct,
  textValue = false,
}: KpiTileProps) {
  return (
    <Link
      href={href}
      className="group relative flex min-w-0 flex-col gap-2.5 rounded-2xl border border-border bg-bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-action-primary/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-lg border",
            TONE_SOFT[tone],
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <ArrowUpRight
          className="size-3.5 text-text-muted opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          {label}
        </p>
        <div
          className={cn(
            "mt-1 truncate tabular-nums tracking-tight text-text-primary",
            textValue ? "text-lg font-bold" : "text-2xl font-bold",
          )}
          aria-live="polite"
        >
          {value}
        </div>
        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-text-muted">
          {sub}
        </p>
      </div>
      {typeof progressPct === "number" && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-700",
              TONE_BAR[tone],
            )}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        </div>
      )}
      {spark && spark.length > 1 && (
        <div className="flex justify-end">
          <MiniSparkline
            data={spark}
            width={78}
            height={24}
            color="var(--color-action-primary)"
          />
        </div>
      )}
    </Link>
  );
}

export function KpiDeck({
  insights,
  hub,
  dash,
  fees,
  periods,
  threshold,
}: KpiDeckProps) {
  const attendance = insights?.attendance.overall;
  const attendancePct =
    insights?.academic.attendancePct ?? attendance?.pct ?? null;
  const present = attendance?.present ?? hub?.attendance.present ?? 0;
  const total = attendance?.total ?? hub?.attendance.total ?? 0;
  const target = threshold ?? 75;
  const attendanceTone: Tone =
    attendancePct == null ? "neutral" : toneForPct(attendancePct, target);

  const marks = insights?.marks;
  const avg = marks?.overallPct ?? null;
  const avgTone: Tone = avg == null ? "neutral" : toneForPct(avg, 75);

  const deadlines = insights?.deadlines ?? [];
  const upcoming = deadlines.filter(
    (d) => d.daysLeft == null || d.daysLeft >= 0,
  );
  const urgent = upcoming.filter((d) => d.daysLeft != null && d.daysLeft <= 3);
  const overdue = deadlines.filter((d) => d.daysLeft != null && d.daysLeft < 0);
  const deadlineTone: Tone =
    overdue.length > 0 ? "danger" : urgent.length > 0 ? "warn" : "ok";

  const durableFees = insights?.fees;
  const totalDue = durableFees?.totalDue ?? fees?.netDue ?? null;
  const totalBilled = durableFees?.totalBilled ?? 0;
  const totalPaid = durableFees?.totalPaid ?? 0;
  const feeProgress = totalBilled > 0 ? (totalPaid / totalBilled) * 100 : 0;
  const feeTone: Tone = totalDue != null && totalDue > 0 ? "warn" : "ok";

  const livePeriods = periods.filter((p) => (minsUntil(p.end) ?? -1) >= 0);
  const nextClass = livePeriods[0] ?? null;
  const nextMinutes = nextClass ? minsUntil(nextClass.start) : null;
  const nextLabel = nextClass
    ? nextMinutes != null && nextMinutes <= 0
      ? "In progress now"
      : nextMinutes != null
        ? `Starts in ${nextMinutes} min · ${nextClass.hall || "TBA"}`
        : nextClass.hall || "TBA"
    : "No more classes scheduled today";

  const scan = dash?.lastScan ?? null;
  const presenceTone: Tone = scan
    ? scan.direction === "IN"
      ? "ok"
      : "warn"
    : "neutral";
  const presenceLabel = scan
    ? scan.direction === "IN"
      ? "On campus"
      : "Off campus"
    : "Unknown";

  const attSpark = (insights?.attendance.monthly ?? []).map((m) => m.pct);
  const marksSpark = (marks?.terms ?? []).map((t) => t.averagePct);

  return (
    <section aria-label="Key performance indicators" className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
          Command deck
        </h2>
        <span className="text-[10px] text-text-muted">
          Live · self-scoped data
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiTile
          href="/student/attendance"
          icon={Percent}
          label="Attendance"
          tone={attendanceTone}
          value={
            attendancePct != null ? (
              <AnimatedNumber value={attendancePct} suffix="%" />
            ) : (
              "—"
            )
          }
          sub={
            total > 0
              ? `${present}/${total} sessions${threshold != null ? ` · ${threshold}% gate` : ""}`
              : "No sessions recorded yet"
          }
          spark={attSpark}
        />
        <KpiTile
          href="/student/marks"
          icon={GraduationCap}
          label="Academic average"
          tone={avgTone}
          value={
            avg != null ? (
              <AnimatedNumber value={avg} decimals={1} suffix="%" />
            ) : (
              "—"
            )
          }
          sub={
            marks && marks.publishedCount > 0
              ? `${marks.publishedCount} published assessments`
              : "No marks published yet"
          }
          spark={marksSpark}
        />
        <KpiTile
          href="/student/assignments"
          icon={CalendarClock}
          label="Due soon"
          tone={deadlineTone}
          value={<AnimatedNumber value={urgent.length} />}
          sub={
            overdue.length > 0
              ? `${overdue.length} overdue · ${urgent[0]?.title ?? "review deadlines"}`
              : urgent.length > 0
                ? `Next: ${urgent[0].title}`
                : "Nothing due in the next 3 days"
          }
        />
        <KpiTile
          href="/student/fees"
          icon={Wallet}
          label="Fees outstanding"
          tone={feeTone}
          value={
            totalDue != null ? (
              <AnimatedNumber value={totalDue} prefix="₹" />
            ) : (
              "—"
            )
          }
          sub={
            totalBilled > 0
              ? `${inr(totalPaid)} paid of ${inr(totalBilled)}`
              : "No fee schedule published"
          }
          progressPct={totalBilled > 0 ? feeProgress : undefined}
        />
        <KpiTile
          href="/student/today-class"
          icon={Clock}
          label="Next class"
          tone={nextClass ? "info" : "neutral"}
          textValue
          value={
            nextClass
              ? (nextClass.subject ?? `Period ${nextClass.periodNo}`)
              : "None"
          }
          sub={
            nextClass
              ? `${nextClass.start}–${nextClass.end} · ${nextLabel}`
              : nextLabel
          }
        />
        <KpiTile
          href="/student/history"
          icon={MapPin}
          label="Campus presence"
          tone={presenceTone}
          textValue
          value={presenceLabel}
          sub={
            scan
              ? `${scan.locationName} · ${fmtRelative(scan.timestamp)}`
              : "No gate scan recorded yet"
          }
        />
      </div>
    </section>
  );
}

export default KpiDeck;
