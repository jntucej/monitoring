"use client";

import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  FilePlus2,
  FileText,
  Fingerprint,
  History,
  IdCard,
  Megaphone,
  MonitorPlay,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { TerminalHeartbeatStrip } from "@/components/monitoring/TerminalHeartbeatStrip";
import { MySchedulePanel } from "@/components/operator/MySchedulePanel";
import { RecentScansShiftSummary } from "@/components/operator/RecentScansShiftSummary";
import { GateAssignmentBadge } from "@/components/operator/GateAssignmentBadge";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  OperatorInlineLoading,
  OperatorStatCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource } from "@/hooks/useApiResource";
import { displayId } from "@/lib/utils";

interface OperatorStatsPayload {
  success: boolean;
  data: {
    entries: number;
    exits: number;
    onCampus: number;
    recentScans: Array<{
      id: string;
      name: string;
      uniqueId: string;
      direction: string;
      timestamp: string;
    }>;
  };
}

const QUICK_LINKS = [
  {
    href: "/operator/manual-entry",
    label: "Manual Entry",
    icon: FilePlus2,
    hint: "Fallback check-in",
  },
  {
    href: "/operator/lookup",
    label: "Lookup",
    icon: IdCard,
    hint: "Find a person",
  },
  {
    href: "/operator/pass-verification",
    label: "Pass Verification",
    icon: ShieldCheck,
    hint: "Approve passes",
  },
  {
    href: "/operator/exceptions",
    label: "Exceptions",
    icon: Fingerprint,
    hint: "Review flags",
  },
  {
    href: "/operator/transactions",
    label: "Transactions",
    icon: History,
    hint: "Transit log",
  },
  {
    href: "/operator/gate-records",
    label: "Gate Records",
    icon: FileText,
    hint: "Event console",
  },
  {
    href: "/operator/cctv-emergency",
    label: "CCTV & SOS",
    icon: MonitorPlay,
    hint: "Posts & alerts",
  },
  {
    href: "/operator/announcements",
    label: "Announcements",
    icon: Megaphone,
    hint: "Bulletins",
  },
];

function OperatorDeskInner() {
  const user = useAuthStore((s) => s.user);
  const gateId = user?.gateId ?? null;
  const { data, loading, error, refresh } =
    useApiResource<OperatorStatsPayload>("/api/operator/stats", {
      ttlMs: 15_000,
      enabled: !!user,
    });

  const stats = data?.data;
  const summary = stats
    ? `${stats.entries} entries · ${stats.exits} exits · ${stats.onCampus} on campus today`
    : loading
      ? "Loading today's gate totals…"
      : "Today's totals are unavailable.";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title={user?.role === "worker" ? "Operator Desk" : "Gate Desk"}
        subtitle={
          gateId
            ? `Assigned gate ${displayId(gateId, "assigned")} · zero-latency scanning and movement review`
            : "Zero-latency scanning, movement review, and shift tools"
        }
        onRefresh={() => void refresh()}
        refreshing={loading}
        actions={
          <>
            <GateAssignmentBadge />
            {gateId ? (
              <Link
                href={`/gate/${gateId}`}
                className={operatorButtonClass("primary", "md")}
              >
                <ScanLine className="size-4" aria-hidden="true" />
                Open gate scanner
              </Link>
            ) : undefined}
          </>
        }
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Run the gate shift: scan IDs, verify passes, review exceptions, and track movement"
        contextLabel="Operator Duty Desk"
        statusPill={gateId ? displayId(gateId, "Unassigned") : "Unassigned"}
        statusTone={error ? "critical" : "ok"}
        statusSummary={summary}
        primaryAction={{
          label: "Manual Entry",
          href: "/operator/manual-entry",
        }}
        secondaryAction={{ label: "Lookup", href: "/operator/lookup" }}
      />

      {error && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          Today&apos;s movement totals could not be loaded: {error}
        </OperatorAlert>
      )}

      {/* Live movement KPIs */}
      <div
        className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3"
        aria-busy={loading}
      >
        <OperatorStatCard
          label="Entries today"
          value={stats ? stats.entries : "—"}
          helper="Students & staff checked in"
          icon={ArrowDownLeft}
          tone="success"
          loading={loading && !stats}
        />
        <OperatorStatCard
          label="Exits today"
          value={stats ? stats.exits : "—"}
          helper="Movements recorded out"
          icon={ArrowUpRight}
          tone="danger"
          loading={loading && !stats}
        />
        <OperatorStatCard
          label="On campus"
          value={stats ? stats.onCampus : "—"}
          helper="Active occupancy count"
          icon={Users}
          tone="info"
          loading={loading && !stats}
        />
      </div>

      {/* Quick actions */}
      <OperatorCard
        title="Quick actions"
        description="Jump straight to the most-used gate workflows"
        icon={Activity}
      >
        <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  className="surface-card flex min-h-14 min-w-0 items-center gap-3 bg-bg-surface p-3 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-action-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-text-primary">
                      {item.label}
                    </span>
                    <span className="block truncate text-xs text-text-muted">
                      {item.hint}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </OperatorCard>

      {/* Terminal heartbeats */}
      <OperatorCard
        title="Terminal heartbeats"
        description="Live device health for gate terminals"
        icon={MonitorPlay}
      >
        <TerminalHeartbeatStrip />
      </OperatorCard>

      {/* Schedule + shift summary */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <OperatorCard
          title="My schedule & post"
          description="Your next post allocation and regular duty hours"
          icon={ScanLine}
        >
          <MySchedulePanel />
        </OperatorCard>
        <OperatorCard
          title="Recent scans summary"
          description="Entries and exits by hour and gate"
          icon={History}
        >
          <RecentScansShiftSummary />
        </OperatorCard>
      </div>

      {!user && <OperatorInlineLoading label="Loading operator profile…" />}

      {!stats && !loading && !error && (
        <OperatorAlert
          tone="info"
          action={<AlertCircle className="size-4" aria-hidden="true" />}
        >
          No movement data has been returned for this shift yet.
        </OperatorAlert>
      )}

      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/operator/hostel-pass-scan", label: "Hostel Pass Scan" },
          { href: "/operator/transactions", label: "Transactions" },
          { href: "/operator/exceptions", label: "Exceptions" },
        ]}
      />
    </div>
  );
}

export default function OperatorPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorDeskInner />
    </Suspense>
  );
}
