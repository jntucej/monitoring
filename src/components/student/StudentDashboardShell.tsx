"use client";

/**
 * StudentDashboardShell — the catalog-driven, zero-hardcoded student hub.
 * Rendered at /student/dashboard (and the Student OS entry).
 *
 * Structure mirrors the JJR23 autonomous student dashboard reference UI:
 *   1. Identity + regulation chip row
 *   2. Context banner: Active Pass QR (outing emphasis) / Pre-Exam hero /
 *      plain welcome — all driven by live state, zero hardcoded rules
 *   3. 4-card hero KPI strip: Hall Ticket Gate (opens the 3-point modal) ·
 *      Attendance buffer · Next deadline · Dues balance
 *   4. What-If Attendance Simulator
 *   5. Schema-driven action drawers (Outing Pass, Mess Rebate, Condonation,
 *      Statutory) — the form registry is read from the catalog, never
 *      hardcoded
 *   6. Authority Bridge feed (class feed / agent / private vault)
 *   7. Hall Ticket Gate Modal ("Inspect 3-Point Gate")
 *
 * All institutional rules (thresholds, form fields, topology) come from
 * /api/config/catalog + /api/student/state — a policy change is a DB row,
 * not a frontend deploy.
 */
import { useState } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SchemaFormDrawer } from "@/components/student/SchemaFormDrawer";
import { WhatIfAttendanceSimulator } from "@/components/student/WhatIfAttendanceSimulator";
import { HallTicketGateModal } from "@/components/student/HallTicketGateModal";
import { ActivePassQrCard } from "@/components/student/ActivePassQrCard";
import { StudentAuthorityBridge } from "@/components/student/StudentAuthorityBridge";
import { AcademicCommandCentre } from "@/components/student/AcademicCommandCentre";
import { RotatingMealQrCard } from "@/components/student/RotatingMealQrCard";
import {
  GraduationCap,
  Clock,
  IndianRupee,
  DoorOpen,
  Utensils,
  FileText,
  Shield,
  ChevronRight,
  Calendar,
  QrCode,
} from "lucide-react";
import { useStudentState } from "@/hooks/useStudentState";
import { useCatalog } from "@/hooks/useCatalog";
import { DevHarnessDrawer } from "@/components/shared/DevHarnessDrawer";

type ActionKey = "outing_pass" | "mess_rebate" | "condonation_appeal" | "statutory_grievance";

export function StudentDashboardShell() {
  const { state, loading, error } = useStudentState();
  const { catalog } = useCatalog();
  const [openDrawer, setOpenDrawer] = useState<ActionKey | null>(null);
  const [gateModalOpen, setGateModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl min-h-64 flex-col items-center justify-center gap-3 p-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-text-muted border-t-transparent" />
        <p className="text-sm text-text-secondary">Loading your campus state…</p>
      </div>
    );
  }
  if (!state || error) {
    return (
      <div className="mx-auto flex w-full max-w-6xl min-h-64 flex-col items-center justify-center gap-2 p-4">
        <p className="text-sm text-text-secondary">
          No student state available ({error ?? "not loaded"}).
        </p>
        <p className="text-xs text-text-muted">
          Sign in as a student, or ask your admin to complete onboarding.
        </p>
      </div>
    );
  }

  const { identity, academic, gate } = state;

  // Residence-aware workspace. `scope` is computed server-side from
  // student_details + student_presence (the same resolver that gates
  // /api/mess/my-qr), so the dashboard and the mess token never disagree.
  const isHosteller = state.scope?.hostelResident ?? identity.isResidential;
  const inHostel = state.scope?.presence === "in_hostel";
  const hostelBlock = state.scope?.hostelBlock ?? identity.hostelBlock;
  // Hostel/mess components are for hostellers who are physically in their
  // hostel. Everyone else (day scholars, hostellers away/on leave) gets the
  // academic workspace only.
  const showHostelMess = isHosteller && inHostel;

  const formKeys = catalog?.formSchemas?.map((f) => f.key) ?? [];
  const eligibleMin = catalog?.examEligibility?.eligibleMinPct ?? null;

  const nextDeadline = gate.activePass
    ? new Date(gate.activePass.to).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const gateVerdict: "ELIGIBLE" | "ACTION_REQUIRED" | "BLOCKED" = (() => {
    const pct = academic.aggregatePct;
    if (pct == null || eligibleMin == null) return "ACTION_REQUIRED";
    const duesOk = academic.duesBalanceInr == null || academic.duesBalanceInr <= 0;
    const discOk = academic.disciplinaryClearance !== false;
    if (pct >= eligibleMin && duesOk && discOk) return "ELIGIBLE";
    if (
      catalog?.examEligibility?.condonationMinPct != null &&
      pct < catalog.examEligibility.condonationMinPct
    ) {
      return "BLOCKED";
    }
    return "ACTION_REQUIRED";
  })();

  const isOutingEmphasis =
    isHosteller && gate.activePass != null && gate.campusStatus === "OUTSIDE";

  const actions: Array<{
    key: ActionKey;
    label: string;
    icon: React.ReactNode;
    available: boolean;
  }> = [
    { key: "outing_pass", label: "Request Outing Pass", icon: <DoorOpen className="h-4 w-4" />, available: formKeys.includes("outing_pass") && isHosteller },
    { key: "mess_rebate", label: "Apply Mess Rebate", icon: <Utensils className="h-4 w-4" />, available: formKeys.includes("mess_rebate") && isHosteller },
    { key: "condonation_appeal", label: "Condonation Appeal", icon: <FileText className="h-4 w-4" />, available: formKeys.includes("condonation_appeal") },
    { key: "statutory_grievance", label: "Statutory Grievance", icon: <Shield className="h-4 w-4" />, available: formKeys.includes("statutory_grievance") },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      {/* ── Identity + regulation chip ─────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold text-text-primary">
          {identity.name}
          {identity.rollNo ? ` · ${identity.rollNo}` : ""}
        </h1>
        <Badge variant="entry" dot={false}>
          {identity.regulationId ?? "No regulation"} · {identity.branch ?? "—"} ·{" "}
          {identity.section ?? "—"}
        </Badge>
        {isHosteller ? (
          <Badge variant="leave" dot={false}>
            Hosteller{hostelBlock ? ` · ${hostelBlock}` : ""}
          </Badge>
        ) : (
          <Badge variant="dayout" dot={false}>
            Day Scholar
          </Badge>
        )}
        {gate.campusStatus && (
          <Badge variant={gate.campusStatus === "INSIDE" ? "success" : "dayout"} dot={false}>
            On campus: {gate.campusStatus}
          </Badge>
        )}
      </div>

      {/* ── Context-shifting hero banner ───────────────────────────── */}
      {isOutingEmphasis && gate.activePass ? (
        <div className="rounded-2xl p-5 bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-sm">
                <QrCode className="w-3.5 h-3.5" />
                ACTIVE OUTING PASS
              </div>
              <h2 className="text-xl font-bold">{gate.activePass.reason || "Outing Pass"}</h2>
              <p className="text-xs text-indigo-100">
                Return window closes:{" "}
                <span className="font-semibold">
                  {new Date(gate.activePass.to).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button variant="primary" size="sm" onClick={() => setGateModalOpen(true)}>
                  Inspect 3-Point Gate
                </Button>
              </div>
            </div>
            <div className="self-start md:self-center">
              <ActivePassQrCard state={state} />
            </div>
          </div>
        </div>
      ) : gateVerdict !== "ELIGIBLE" ? (
        <div className="rounded-2xl p-5 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white border border-indigo-500/30 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                <Calendar className="w-3.5 h-3.5" />
                {identity.regulationId ?? "Regulation"} · End-Semester Window
              </div>
              <h2 className="text-lg sm:text-xl font-bold">Action Required Before Hall Ticket Lock</h2>
              <p className="text-xs text-slate-300 max-w-xl">
                {`Current attendance is ${academic.aggregatePct ?? "—"}%. Resolve the checklist below before the hall ticket window.`}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Button variant="secondary" size="sm" onClick={() => setGateModalOpen(true)}>
                Inspect 3-Point Gate
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl p-5 bg-bg-surface border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{identity.semester != null ? `Semester ${identity.semester}` : "Semester"}</span>
              <span>·</span>
              <span>{isHosteller ? (hostelBlock ?? identity.section ?? "Hostel") : "Day Scholar"}</span>
            </div>
            <h1 className="text-xl font-bold text-text-primary mt-1">
              Welcome back, {identity.name}
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              All 3 gate checks cleared — attendance, dues and disciplinary status verified.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHosteller && formKeys.includes("outing_pass") && (
              <Button variant="primary" size="sm" onClick={() => setOpenDrawer("outing_pass")}>
                + Request Outing Pass
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setGateModalOpen(true)}>
              Check Exam Gate
            </Button>
          </div>
        </div>
      )}

      {/* ── 4-card hero KPI strip ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setGateModalOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setGateModalOpen(true);
          }}
          className="text-left p-4 rounded-2xl bg-bg-surface border border-border hover:border-indigo-400 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">
              Hall Ticket Eligibility Gate
            </span>
            <ChevronRight className="w-4 h-4 text-text-muted group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="mt-2.5">
            {gateVerdict === "ELIGIBLE" ? (
              <Badge variant="success" dot={false}>
                ELIGIBLE
              </Badge>
            ) : gateVerdict === "ACTION_REQUIRED" ? (
              <Badge variant="dayout" dot={false}>
                CONDONATION WINDOW
              </Badge>
            ) : (
              <Badge variant="error" dot={false}>
                BLOCKED
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-2.5">
            Tap to inspect 3-point Attendance, Dues &amp; Disciplinary gate
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => setGateModalOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setGateModalOpen(true);
          }}
          className="p-4 rounded-2xl bg-bg-surface border border-border hover:border-indigo-400 cursor-pointer shadow-sm transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Attendance buffer</span>
            <GraduationCap className="w-4 h-4 text-text-muted" />
          </div>
          <div className="mt-2.5 flex items-end gap-1.5">
            <span className="text-2xl font-semibold text-text-primary">
              {academic.hasAttendanceData ? `${academic.aggregatePct}%` : "—"}
            </span>
            {eligibleMin != null && (
              <span className="text-[11px] text-text-muted pb-1">
                safe ≥ {eligibleMin}%
              </span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-2.5">
            {academic.hasAttendanceData
              ? `${academic.attendedClasses}/${academic.totalClasses} classes attended`
              : "No attendance data yet"}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-bg-surface border border-border shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Next deadline</span>
            <Clock className="w-4 h-4 text-text-muted" />
          </div>
          <div className="mt-2.5">
            {nextDeadline ? (
              <span className="text-lg font-semibold text-text-primary">{nextDeadline}</span>
            ) : (
              <span className="text-lg font-semibold text-text-muted">No active deadline</span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-2.5">
            {nextDeadline ? "Active pass curfew / return window." : "No active pass scheduled."}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-bg-surface border border-border shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">
              {isHosteller ? "Dues & mess balance" : "Dues & fees"}
            </span>
            <IndianRupee className="w-4 h-4 text-text-muted" />
          </div>
          <div className="mt-2.5">
            {academic.duesBalanceInr != null ? (
              <span
                className={
                  "text-2xl font-semibold " +
                  (academic.duesBalanceInr > 0 ? "text-rose-600" : "text-emerald-600")
                }
              >
                ₹{academic.duesBalanceInr.toLocaleString("en-IN")}
              </span>
            ) : (
              <span className="text-lg font-semibold text-text-muted">Not computed</span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-2.5">
            {academic.duesBalanceInr == null
              ? "Fees ledger not yet synced."
              : academic.duesBalanceInr > 0
                ? "outstanding"
                : "cleared"}
          </p>
        </div>
      </div>

      {/* ── Academic command centre (compact) ───────────────────────
          Attendance runway, subject risk and the top deadlines, computed
          from the student's own records. The full view lives at
          /student/academics. */}
      <AcademicCommandCentre compact />

      {/* ── Residence-aware workspace ───────────────────────────────
          A hosteller who is physically in their hostel gets the hostel/mess
          components (live mess token + hostel actions). A hosteller who is
          away, or a day scholar, gets the academic workspace only — no mess
          or hostel surfaces. The decision comes from `state.scope`, which the
          server derives from student_details + student_presence. */}
      {showHostelMess ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Live mess token</CardTitle>
            </CardHeader>
            <CardContent>
              <RotatingMealQrCard />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Hostel &amp; campus</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-text-secondary">
                {hostelBlock ? `Block ${hostelBlock}` : "Hostel resident"} ·{" "}
                {gate.campusStatus === "INSIDE"
                  ? "on campus"
                  : gate.campusStatus === "OUTSIDE"
                    ? "off campus"
                    : "presence unknown"}
              </p>
              <div className="flex flex-wrap gap-2">
                <ResidenceLink href="/student/hostel-mess" label="Hostel & mess" />
                <ResidenceLink href="/student/mess" label="Mess & dining" />
                <ResidenceLink href="/student/gate-pass" label="Gate pass" />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isHosteller ? "You're away from your hostel" : "Day scholar · academics"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-text-secondary">
              {isHosteller
                ? "Hostel and mess tools unlock when you're back in your hostel. Until then this is your academic workspace."
                : "Hostel and mess tools aren't part of a day-scholar account. Your attendance, marks and exam gateway stay here."}
            </p>
            <div className="flex flex-wrap gap-2">
              <ResidenceLink href="/student/attendance" label="Attendance" />
              <ResidenceLink href="/student/marks" label="Marks" />
              <ResidenceLink href="/student/exams" label="Exams" />
              <ResidenceLink href="/student/class-dashboard" label="Class dashboard" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Context-pinned card (active pass) ─────────────────────── */}
      {gate.activePass && !isOutingEmphasis && <ActivePassQrCard state={state} />}

      {/* ── What-If Attendance Simulator ──────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">What-If: attendance impact on hall ticket</CardTitle>
        </CardHeader>
        <CardContent>
          <WhatIfAttendanceSimulator state={state} />
        </CardContent>
      </Card>

      {/* ── Action drawers (schema-driven) ────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Start a request</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {actions
              .filter((a) => a.available)
              .map((a) => (
                <Button
                  key={a.key}
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpenDrawer(a.key)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {a.icon}
                    {a.label}
                  </span>
                </Button>
              ))}
            {actions.every((a) => !a.available) && (
              <p className="text-sm text-text-secondary">
                No forms registered in the catalog yet.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── Authority Bridge (3-tab screen: feed / agent / vault) ─── */}
      <StudentAuthorityBridge />

      {/* ── Schema drawer (single renderer for all forms) ───────── */}
      <SchemaFormDrawer
        formKey={openDrawer ?? "outing_pass"}
        open={openDrawer !== null}
        onClose={() => setOpenDrawer(null)}
        state={state}
        onSubmitted={(key, values) => {
          setToast(`Submitted ${key}. Ticket created — track it in Requests.`);
          setTimeout(() => setToast(null), 5_000);
          void values;
        }}
      />

      {/* ── Hall Ticket 3-Point Gate modal ───────────────────────── */}
      <HallTicketGateModal
        state={state}
        open={gateModalOpen}
        onClose={() => setGateModalOpen(false)}
        onOpenForm={(k) => setOpenDrawer(k as ActionKey)}
      />

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Live Dev Harness — env-gated to development; 404 in prod. */}
      <DevHarnessDrawer />
    </div>
  );
}

/** Compact in-page link used by the residence-aware workspace cards. */
function ResidenceLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary transition-colors hover:border-indigo-400"
    >
      {label}
      <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
    </Link>
  );
}
