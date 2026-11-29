"use client";

/**
 * HallTicketGateModal — the "Inspect 3-Point Gate" modal from the JJR23
 * autonomous student dashboard reference UI.
 *
 * Live data only: verdicts from useStudentState (policy engine) + catalog
 * thresholds. Three checks rendered as reference-styled rows:
 *   1. Attendance band (SAFE / CONDONATION_REQUIRED / DETAINED / NO_DATA)
 *   2. Fee & mess dues clearance
 *   3. Disciplinary clearance
 * Plus a subject-wise attendance ledger (real /api/student/attendance data,
 * or explicit "no data" state) and a CTA (Open Exam Desk when eligible,
 * Condonation Appeal when in the condonation window, locked bar otherwise).
 */
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  FileCheck,
  ArrowUpRight,
  Minus,
} from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import type { StudentState } from "@/hooks/useStudentState";

export interface HallTicketGateModalProps {
  state: StudentState;
  open: boolean;
  onClose: () => void;
  onOpenForm: (formKey: string) => void;
}

type AttendanceBand = "SAFE" | "CONDONATION_REQUIRED" | "DETAINED" | "NO_DATA";

function deriveBand(
  pct: number | null,
  eligible: number | null,
  condonation: number | null,
): AttendanceBand {
  if (pct == null || eligible == null || condonation == null) return "NO_DATA";
  if (pct >= eligible) return "SAFE";
  if (pct >= condonation) return "CONDONATION_REQUIRED";
  return "DETAINED";
}

const BAND_UI: Record<
  AttendanceBand,
  { label: string; icon: React.ReactNode; pillClass: string }
> = {
  SAFE: {
    label: "CLEARED",
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />,
    pillClass: "bg-emerald-100 text-emerald-800",
  },
  CONDONATION_REQUIRED: {
    label: "CONDONATION",
    icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />,
    pillClass: "bg-amber-100 text-amber-800",
  },
  DETAINED: {
    label: "DETAINED",
    icon: <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />,
    pillClass: "bg-rose-100 text-rose-800",
  },
  NO_DATA: {
    label: "NO DATA",
    icon: <Minus className="w-5 h-5 text-text-muted shrink-0 mt-0.5" />,
    pillClass: "bg-bg-elevated text-text-muted",
  },
};

export function HallTicketGateModal({
  state,
  open,
  onClose,
  onOpenForm,
}: HallTicketGateModalProps) {
  const { catalog } = useCatalog();
  const { data: attendanceData } = useApiResource<{
    success: boolean;
    data: {
      subjects?: Array<{
        classId: string | null;
        present: number;
        absent: number;
        total: number;
        pct: number;
        avgTimeMinutes: number;
      }>;
    };
  }>("/api/student/attendance", { enabled: open, ttlMs: 60_000 });

  const eligible = catalog?.examEligibility?.eligibleMinPct ?? null;
  const condonation = catalog?.examEligibility?.condonationMinPct ?? null;
  const pct = state.academic.aggregatePct;
  const band = deriveBand(pct, eligible, condonation);
  const ui = BAND_UI[band];

  const subjects = (attendanceData?.data?.subjects ?? []).filter((s) => s.classId != null);

  const duesOk =
    state.academic.duesBalanceInr == null || state.academic.duesBalanceInr <= 0;
  const duesKnown = state.academic.duesBalanceInr != null;
  const discOk = state.academic.disciplinaryClearance !== false;

  const overallGate: "ELIGIBLE" | "ACTION_REQUIRED" | "BLOCKED" =
    band === "SAFE" && duesOk && discOk
      ? "ELIGIBLE"
      : band !== "DETAINED"
        ? "ACTION_REQUIRED"
        : "BLOCKED";

  const bandDetail = (() => {
    switch (band) {
      case "SAFE":
        return `Meets ≥${eligible}% regular requirement (${state.academic.attendedClasses}/${state.academic.totalClasses} classes).`;
      case "CONDONATION_REQUIRED":
        return `In ${condonation}%–${(eligible ?? 0) - 0.1 === (eligible ?? 0) ? (eligible ?? 0).toFixed(1) : ((eligible ?? 0) - 0.1).toFixed(1)}% CAC Medical Condonation window. Requires medical appeal.`;
      case "DETAINED":
        return `Below ${condonation}% minimum threshold. Marked DETAINED under regulation.`;
      default:
        return "No attendance records yet — the gate shows no-data, not a fabricated pass.";
    }
  })();

  return (
    <Modal isOpen={open} onClose={onClose} title="Hall Ticket Eligibility Gate" size="lg">
      <div className="space-y-3">
        <p className="text-xs text-text-muted">
          Evaluated live against the regulation policy engine — same config the
          catalog exposes.
        </p>

        {/* Check 1: Attendance */}
        <div className="p-3.5 rounded-xl border border-border bg-bg-elevated/40">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {ui.icon}
              <div>
                <p className="text-sm font-semibold text-text-primary">
                  1. Attendance Threshold
                  {pct != null ? ` (${pct}%)` : ""}
                </p>
                <p className="text-xs text-text-muted mt-0.5">{bandDetail}</p>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${ui.pillClass}`}
            >
              {ui.label}
            </span>
          </div>
          {band === "CONDONATION_REQUIRED" &&
            state.academic.condonationRemedyAvailable && (
              <div className="mt-3 pt-2.5 border-t border-border flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenForm("condonation_appeal");
                  }}
                  className="text-xs font-semibold text-amber-700 hover:underline flex items-center gap-1 min-h-[44px]"
                >
                  File Medical Condonation Appeal
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
        </div>

        {/* Check 2: Dues */}
        <div className="p-3.5 rounded-xl border border-border bg-bg-elevated/40 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {duesOk ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-semibold text-text-primary">
                2. Fee &amp; Mess Dues Clearance
                {duesKnown ? ` (₹${state.academic.duesBalanceInr!.toLocaleString("en-IN")})` : ""}
              </p>
              <p className="text-xs text-text-muted mt-0.5">
                {duesOk
                  ? duesKnown
                    ? "Tuition, hostel and exam fees reconciled."
                    : "Dues not computed yet — treated as pending, not blocked."
                  : "Pending dues block Hall Ticket generation until cleared."}
              </p>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
              duesOk
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {duesOk ? "CLEARED" : "PENDING"}
          </span>
        </div>

        {/* Check 3: Disciplinary */}
        <div className="p-3.5 rounded-xl border border-border bg-bg-elevated/40 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {discOk ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-semibold text-text-primary">
                3. Disciplinary Clearance
              </p>
              <p className="text-xs text-text-muted mt-0.5">
                {state.academic.disciplinaryClearance == null
                  ? "No record yet."
                  : state.academic.disciplinaryClearance
                    ? "Cleared."
                    : "On hold — see your authority bridge."}
              </p>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
              discOk ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
            }`}
          >
            {discOk ? "CLEARED" : "ON HOLD"}
          </span>
        </div>

        {/* Subject ledger */}
        {subjects.length > 0 ? (
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="p-3 border-b border-border bg-bg-elevated/40">
              <p className="text-xs font-semibold text-text-primary">
                Subject-Wise Attendance Ledger
              </p>
              <p className="text-[11px] text-text-muted">Live register sync</p>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted bg-bg-elevated/30">
                  <th className="py-2.5 px-3">Course</th>
                  <th className="py-2.5 px-3 text-right">Attended</th>
                  <th className="py-2.5 px-3 text-right">Percentage</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => {
                  const subPct = sub.total > 0 ? sub.pct : null;
                  const isSafe =
                    subPct != null && eligible != null && subPct >= eligible;
                  return (
                    <tr
                      key={sub.classId ?? "unknown"}
                      className="border-b border-border/50 hover:bg-bg-elevated/30"
                    >
                      <td className="py-3 px-3">
                        <p className="text-sm font-semibold text-text-primary">{sub.classId}</p>
                        <p className="text-[11px] text-text-muted">
                          {sub.absent} absent · avg {sub.avgTimeMinutes}min
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-text-secondary">
                        {sub.present}/{sub.total}
                      </td>
                      <td className="py-3 px-3 text-right text-sm font-bold text-text-primary">
                        {subPct == null ? "—" : `${subPct}%`}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            subPct == null
                              ? "bg-bg-elevated text-text-muted"
                              : isSafe
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {subPct == null ? "NO DATA" : isSafe ? "≥ Safe" : "Watch"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl border border-border bg-bg-elevated/40">
            <p className="text-xs font-semibold text-text-primary">Subject-Wise Attendance Ledger</p>
            <p className="text-[11px] text-text-muted mt-0.5">
              Subject-level attendance is not synced to the register yet — the
              aggregate above ({state.academic.hasAttendanceData ? `${state.academic.aggregatePct}%` : "no data"}) is the live source of truth.
            </p>
          </div>
        )}

        {/* CTA */}
        {overallGate === "ELIGIBLE" ? (
          <a
            href="/student/exams"
            className="w-full py-3 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 transition-colors"
          >
            <FileCheck className="w-4 h-4" />
            Open Exam Desk — Hall Ticket
          </a>
        ) : band === "CONDONATION_REQUIRED" &&
        state.academic.condonationRemedyAvailable ? (
          <Button
            className="w-full"
            variant="primary"
            size="md"
            onClick={() => {
              onClose();
              onOpenForm("condonation_appeal");
            }}
          >
            Launch Medical Condonation Appeal
          </Button>
        ) : (
          <div className="w-full py-2.5 rounded-xl text-xs font-semibold bg-bg-elevated text-text-muted flex items-center justify-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            Hall Ticket Locked ({ui.label})
          </div>
        )}
      </div>
    </Modal>
  );
}
