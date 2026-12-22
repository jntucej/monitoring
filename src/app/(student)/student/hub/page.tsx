"use client";

/**
 * /student/hub — the compressed student hub (BFF-driven).
 *
 * One request to /api/hub/student returns profile, attendance, recent passes,
 * assignments and active lockdowns, so the page renders from a single
 * `useApiResource` fetch instead of 5–8 separate calls. The tab deep-links
 * via `?tab=` so the hub stays shareable and back-button friendly.
 *
 * All data is real (hub BFF + shared context bar). No sample/placeholder
 * entities: the inspector drawer opens from the live pass list.
 */
import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ContextSituationBar } from "@/components/context/ContextSituationBar";
import { StateGuard } from "@/components/data-display/StateGuard";
import {
  GlobalEntityInspector,
  type InspectorItem,
} from "@/components/inspector/GlobalEntityInspector";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

interface HubPass {
  ticket: string;
  reason: string;
  status: string;
  expected_return_at: string | null;
}
interface HubAssignment {
  title: string;
  due_at: string | null;
  status: string;
}
interface HubLockdown {
  scope_type: string;
  direction: string;
  public_message: string | null;
  expires_at: string | null;
}
interface HubProfile {
  roll: string | null;
  hostelBlock: string | null;
  year: number | null;
  section: string | null;
}
interface HubData {
  persona: "hosteller" | "day_scholar";
  profile: HubProfile | null;
  attendance: { present: number; total: number };
  recentPasses: HubPass[];
  assignments: HubAssignment[];
  activeLockdowns: HubLockdown[];
  partialErrors: string[];
}

type HubTab = "overview" | "passes" | "mess" | "academics" | "campus";
const TABS: { key: HubTab; label: string }[] = [
  { key: "overview", label: "Today & Overview" },
  { key: "passes", label: "Passes & Digital ID" },
  { key: "mess", label: "Mess & Campus Living" },
  { key: "academics", label: "Academics & Schedule" },
  { key: "campus", label: "Campus & Profile" },
];

function isTab(value: string | null): value is HubTab {
  return TABS.some((t) => t.key === value);
}

function attendancePct(d: HubData | null): string {
  if (!d || d.attendance.total === 0) return "—";
  return `${Math.round((d.attendance.present / d.attendance.total) * 100)}%`;
}

function passStatusTone(status: string): string {
  const s = status.toUpperCase();
  if (s.startsWith("APPROVED")) return "bg-action-success/10 text-action-success";
  if (s.includes("PENDING") || s.includes("SUBMIT")) return "bg-action-warning/10 text-action-warning";
  if (s.includes("REJECT") || s.includes("EXPIRE") || s.includes("CANCEL"))
    return "bg-action-danger/10 text-action-danger";
  return "bg-bg-elevated text-text-primary";
}

function statusLabel(pass: HubPass): string {
  const s = pass.status.toUpperCase();
  if (s === "APPROVED" || s.startsWith("APPROVED_")) {
    return pass.expected_return_at
      ? "Active · return due"
      : "Approved & Active";
  }
  if (s.includes("PENDING") || s.includes("SUBMIT")) return "Pending Approval";
  if (s.includes("REJECT")) return "Rejected";
  if (s.includes("EXPIRE")) return "Expired";
  if (s.includes("CANCEL")) return "Cancelled";
  return pass.status;
}

function formatDue(iso: string | null): string {
  if (!iso) return "No due date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "No due date";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StudentHubPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentHubPageInner />
    </Suspense>
  );
}

function StudentHubPageInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: HubTab = isTab(tabParam) ? tabParam : "overview";

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InspectorItem | null>(null);

  const { data: envelope, error, loading, refresh } = useApiResource<{ data: HubData }>(
    "/api/hub/student",
    { ttlMs: 30_000 },
  );
  // useApiResource returns the raw JSON envelope; the hub payload is `.data`.
  const data = envelope?.data ?? null;
  const openTab = (key: HubTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (key === "overview") params.delete("tab");
    else params.set("tab", key);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const openPass = (pass: HubPass) => {
    setSelectedItem({
      id: pass.ticket,
      title: pass.reason || "Gate Pass",
      subtitle: data?.profile?.roll ? `Roll: ${data.profile.roll}` : "Gate pass",
      status: statusLabel(pass),
      timestamp: pass.expected_return_at
        ? `Return by ${formatDue(pass.expected_return_at)}`
        : "No return deadline",
      details: {
        ticket: pass.ticket,
        status: pass.status,
        expected_return_at: pass.expected_return_at ?? null,
      },
    });
    setInspectorOpen(true);
  };

  const scopeLabel = useMemo(() => {
    const p = data?.profile;
    if (p?.hostelBlock) return `Hostel: ${p.hostelBlock}`;
    if (p?.roll) return p.roll;
    return data?.persona === "hosteller" ? "Hosteller" : "Day Scholar";
  }, [data]);

  const pendingAssignments = data?.assignments.filter(
    (a) => a.status === "PENDING",
  ).length ?? 0;

  const hasContent = !loading && !error && data;

  return (
    <>
      <ContextSituationBar
        roleLabel={
          data?.profile?.roll ? `Student · ${data.profile.roll}` : "Student"
        }
        scopeLabel={scopeLabel}
        freshnessText={loading ? "Syncing…" : "Synced just now"}
        onRefresh={() => void refresh()}
      />

      {/* Tab header — deep-linked via ?tab= */}
      <div className="flex space-x-2 border-b border-border mb-6 pb-2 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => openTab(tab.key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === tab.key
                ? "bg-bg-elevated text-white shadow-sm"
                : "bg-bg-surface text-text-secondary hover:bg-bg-elevated border border-border"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <StateGuard
        isLoading={loading}
        isError={Boolean(error)}
        isEmpty={!loading && !error && !data}
        errorMessage={error ?? undefined}
        onRetry={() => void refresh()}
      >
        {hasContent && (
          <div className="space-y-6">
            {data.partialErrors.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                Some hub sections are degraded ({data.partialErrors.join(", ")});
                the rest is live.
              </div>
            )}

            {activeTab === "overview" && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-bg-surface border border-border rounded-2xl p-5 shadow-sm">
                    <div className="text-xs text-text-muted font-medium">
                      Attendance
                    </div>
                    <div className="text-xl font-bold text-text-primary mt-1">
                      {attendancePct(data)}
                    </div>
                    <div className="text-xs text-text-muted mt-2">
                      {data.attendance.present} of {data.attendance.total}{" "}
                      sessions present
                    </div>
                  </div>
                  <div className="bg-bg-surface border border-border rounded-2xl p-5 shadow-sm">
                    <div className="text-xs text-text-muted font-medium">
                      Active Pass Quota
                    </div>
                    <div className="text-xl font-bold text-text-primary mt-1">
                      {data.recentPasses.length} recent pass
                      {data.recentPasses.length === 1 ? "" : "es"}
                    </div>
                    <div className="text-xs text-text-muted mt-2">
                      {data.recentPasses.length
                        ? `Latest: ${data.recentPasses[0].reason || data.recentPasses[0].ticket}`
                        : "No recent gate passes"}
                    </div>
                  </div>
                  <div className="bg-bg-surface border border-border rounded-2xl p-5 shadow-sm">
                    <div className="text-xs text-text-muted font-medium">
                      Next Assignment
                    </div>
                    <div className="text-xl font-bold text-text-primary mt-1">
                      {data.assignments[0]?.title ?? "None pending"}
                    </div>
                    <div className="text-xs text-text-muted mt-2">
                      {data.assignments[0]?.due_at
                        ? `Due ${formatDue(data.assignments[0].due_at)}`
                        : "No upcoming assignments"}
                    </div>
                  </div>
                </div>

                <div className="bg-bg-surface border border-border rounded-2xl p-6 shadow-sm">
                  <h3 className="text-base font-bold text-text-primary mb-4">
                    Recent Requests &amp; Passes
                  </h3>
                  {data.recentPasses.length === 0 ? (
                    <p className="text-xs text-text-muted">
                      No recent gate passes. New requests live under{" "}
                      <span className="font-medium text-text-primary">
                        Passes &amp; Requests
                      </span>
                      .
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {data.recentPasses.map((p) => (
                        <div
                          key={p.ticket}
                          role="button"
                          tabIndex={0}
                          onClick={() => openPass(p)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") openPass(p);
                          }}
                          className="p-4 border border-border rounded-xl hover:border-action-info cursor-pointer transition-all flex items-center justify-between bg-bg-elevated/50 hover:bg-bg-surface"
                        >
                          <div>
                            <div className="font-bold text-sm text-text-primary">
                              {p.reason || p.ticket}
                            </div>
                            <div className="text-xs text-text-muted mt-0.5">
                              Ticket {p.ticket.slice(0, 8)} ·{" "}
                              {p.expected_return_at
                                ? `Return by ${formatDue(p.expected_return_at)}`
                                : "No return deadline"}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 text-xs font-semibold rounded-full ${passStatusTone(p.status)}`}
                          >
                            {statusLabel(p)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {activeTab === "passes" && (
              <>
                <div className="bg-bg-surface border border-border rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-text-primary">
                      Digital ID &amp; Pass Wallet
                    </h3>
                    <p className="text-xs text-text-muted mt-1">
                      Show QR code at gate scanners or submit a new pass/leave
                      request.
                    </p>
                  </div>
                  <Link
                    href="/student/permissions/new"
                    className="px-4 py-2.5 bg-action-info hover:bg-action-info/80 text-white rounded-xl text-xs font-bold shadow-sm transition-colors min-h-[44px] inline-flex items-center"
                  >
                    + New Pass / Leave Request
                  </Link>
                </div>

                {data.recentPasses.length === 0 ? (
                  <p className="text-xs text-text-muted">
                    No passes in your wallet yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.recentPasses.map((p) => (
                      <div
                        key={p.ticket}
                        role="button"
                        tabIndex={0}
                        onClick={() => openPass(p)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") openPass(p);
                        }}
                        className="bg-bg-surface border border-border rounded-xl p-4 shadow-sm hover:border-action-info cursor-pointer flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-sm text-text-primary">
                            {p.reason || p.ticket}
                          </div>
                          <div className="text-xs text-text-muted mt-1">
                            {p.expected_return_at
                              ? `Return by ${formatDue(p.expected_return_at)}`
                              : "No return deadline"}
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 text-xs font-bold rounded-full ${passStatusTone(p.status)}`}
                        >
                          {statusLabel(p)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === "mess" && (
              <div className="bg-bg-surface border border-border rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-base font-bold text-text-primary">
                  Mess &amp; Campus Living
                </h3>
                <p className="text-xs text-text-muted">
                  {data.persona === "hosteller"
                    ? `Hostel block ${data.profile?.hostelBlock ?? "—"}. Manage meal token, reviews and special meals from the Mess &amp; Dining menu.`
                    : "You are registered as a day scholar — mess services are not active for your persona."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.persona === "hosteller" && (
                    <>
                      <Link
                        href="/student/mess/token"
                        className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                      >
                        Meal Token &amp; Menu
                      </Link>
                      <Link
                        href="/student/mess-bill"
                        className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                      >
                        Mess Bill
                      </Link>
                    </>
                  )}
                  <Link
                    href="/student/mess"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Mess Overview
                  </Link>
                </div>
              </div>
            )}

            {activeTab === "academics" && (
              <div className="bg-bg-surface border border-border rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-base font-bold text-text-primary">
                  Academics &amp; Schedule
                </h3>
                <p className="text-xs text-text-muted">
                  {data.profile?.year
                    ? `Year ${data.profile.year} · Section ${data.profile.section ?? "—"}`
                    : "Academic profile not synced yet."}
                  {pendingAssignments > 0 && ` · ${pendingAssignments} pending assignment${pendingAssignments === 1 ? "" : "s"}`}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 border border-border rounded-xl bg-bg-elevated/30">
                    <div className="text-xs font-medium text-text-muted">
                      Overall Attendance
                    </div>
                    <div className="text-2xl font-bold text-text-primary mt-1">
                      {attendancePct(data)}
                    </div>
                    <div className="text-xs text-action-success mt-1">
                      75% threshold for exam eligibility
                    </div>
                  </div>
                  <div className="p-4 border border-border rounded-xl bg-bg-elevated/30">
                    <div className="text-xs font-medium text-text-muted">
                      Upcoming Assignments
                    </div>
                    <div className="text-2xl font-bold text-text-primary mt-1">
                      {data.assignments.length || "None"}
                    </div>
                    <div className="text-xs text-action-info mt-1">
                      {data.assignments[0]?.title ?? "No deadlines listed"}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/student/marks"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Marks &amp; Grades
                  </Link>
                  <Link
                    href="/student/exams"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Exam Schedule
                  </Link>
                  <Link
                    href="/student/assignments"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Assignments
                  </Link>
                </div>
              </div>
            )}

            {activeTab === "campus" && (
              <div className="bg-bg-surface border border-border rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-base font-bold text-text-primary">
                  Campus Alerts &amp; Profile
                </h3>
                <p className="text-xs text-text-muted">
                  Live lockdowns, gate history, and your profile &amp; digital
                  ID.
                </p>
                {data.activeLockdowns.length > 0 ? (
                  <div className="space-y-2">
                    {data.activeLockdowns.map((l, i) => (
                      <div
                        key={i}
                        className="p-3 border border-border rounded-xl bg-bg-elevated/30"
                      >
                        <span className="text-xs font-semibold text-text-primary">
                          {l.direction === "OUT"
                            ? "Exit restricted"
                            : l.direction === "IN"
                              ? "Entry restricted"
                              : "Both directions restricted"}
                        </span>
                        {l.public_message && (
                          <p className="text-xs text-text-muted mt-1">
                            {l.public_message}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted">
                    No active lockdowns.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/student/history"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Gate Scan History
                  </Link>
                  <Link
                    href="/student/profile"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Profile &amp; Settings
                  </Link>
                  <Link
                    href="/student/id"
                    className="px-3 py-2 bg-bg-elevated hover:bg-bg-elevated/80 rounded-xl text-xs font-semibold text-text-primary min-h-[44px] inline-flex items-center"
                  >
                    Digital ID Card
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </StateGuard>

      <DrillDownNav
        links={[
          { href: "/student/dashboard", label: "Full dashboard", desc: "KPIs and campus pulse" },
          { href: "/student/academics", label: "Academics", desc: "Marks and attendance" },
          { href: "/student/passes", label: "Passes", desc: "Gate pass wallet" },
          { href: "/student/mess", label: "Mess", desc: "Meals and tokens" },
          { href: "/student/fees", label: "Fees", desc: "Dues and receipts" },
          { href: "/student/history", label: "History", desc: "Gate scans" },
        ]}
      />

      <GlobalEntityInspector
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        item={selectedItem}
        itemHref="/student/passes"
        itemHrefLabel="Open Passes & Requests"
      />
    </>
  );
}

