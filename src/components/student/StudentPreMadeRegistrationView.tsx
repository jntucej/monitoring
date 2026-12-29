"use client";
import { useState, useMemo, useEffect } from "react";
import { Lock, CheckCircle2, AlertTriangle, Send } from "lucide-react";
import FieldDetailDrawer, {
  type LineageDetail,
} from "@/components/shared/FieldDetailDrawer";

interface Subject {
  code: string;
  name: string;
  type: string;
  credits: number;
  preselected: boolean;
  backendLabel?: string;
}
interface CurrView {
  id: string;
  academicYear: string;
  regulationCode: string;
  branchCode: string;
  yearOfStudy: number;
  semesterNo: number;
  windowStatus: string;
  minCredits: number;
  maxCredits: number;
  subjects: Subject[];
}
interface Props {
  studentId: string;
  htNo: string;
  name: string;
  section?: string;
  windowId: string;
}

// Role-separated STUDENT view: pick from pre-made subjects inside an open
// window; core-mandatory subjects are locked; credit bounds enforced.
// Wires to POST /api/registrations/submit.
export default function StudentPreMadeRegistrationView({
  studentId,
  htNo,
  name,
  section,
  windowId,
}: Props) {
  const [curr, setCurr] = useState<CurrView | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<LineageDetail | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/config/catalog")
      .then((r) => r.json())
      .then((j) => {
        const list: CurrView[] = j?.data?.curricula ?? [];
        // Find the curriculum for this window's cohort; fall back to first OPEN.
        const match =
          list.find((c) => c.id === windowId) ??
          list.find((c) => c.windowStatus === "OPEN") ??
          list[0] ??
          null;
        setCurr(match);
        if (match)
          setSelected(
            match.subjects.filter((s) => s.preselected).map((s) => s.code),
          );
      })
      .catch(() => setCurr(null));
  }, [windowId]);

  const totalCredits = useMemo(
    () =>
      (curr?.subjects ?? [])
        .filter((s) => selected.includes(s.code))
        .reduce((sum, s) => sum + s.credits, 0),
    [curr, selected],
  );

  function toggle(subj: Subject) {
    if (subj.preselected) {
      setDetail({
        title: `${subj.code} — Core Mandatory Subject`,
        lockTier: "Cohort Blueprint Lock",
        steward: "ADMIN / OIE",
        owner: "PRINCIPAL",
        custodian: "SYSADMIN",
        policyVersion: curr?.regulationCode ?? "",
        outboxEvent: "COURSE_OFFERING_LOCKED",
        explanation:
          "Pre-selected by your cohort's pre-made curriculum blueprint, so required semester credits can't be dropped by accident.",
        nextAction:
          "Toggle optional electives / SWAYAM-NPTEL within credit bounds.",
      });
      return;
    }
    setSelected((prev) =>
      prev.includes(subj.code)
        ? prev.filter((c) => c !== subj.code)
        : [...prev, subj.code],
    );
  }

  async function submit() {
    if (!curr || curr.windowStatus !== "OPEN") {
      setMsg("Blocked: allocation window for this cohort is CLOSED.");
      return;
    }
    setSubmitting(true);
    const idempotencyKey = `reg-${curr.academicYear}-${htNo}-${selected.length}`;
    const r = await fetch("/api/registrations/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        htNo,
        windowId,
        regulationId: curr.regulationCode,
        semesterNo: curr.semesterNo,
        selectedCodes: selected,
        idempotencyKey,
      }),
    });
    setSubmitting(false);
    if (r.ok || r.status === 202) {
      setMsg(
        `Submitted & auto-mapped ${selected.length} subjects (${totalCredits.toFixed(1)} Cr) for ${htNo}. Routed to Advisor → HoD → Academic Section.`,
      );
    } else {
      setMsg(`Submission failed: HTTP ${r.status}`);
    }
  }

  if (!curr) {
    return (
      <div className="text-sm text-text-muted p-4">
        Loading pre-made curriculum…
      </div>
    );
  }

  const open = curr.windowStatus === "OPEN";

  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-text-muted">
          {name} ({htNo}){section ? ` · ${section}` : ""}
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-bold ${open ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}
        >
          Window: {curr.windowStatus}
        </span>
      </div>

      <div className="text-sm font-bold">
        {curr.academicYear} · {curr.regulationCode} · {curr.branchCode} · Yr{" "}
        {curr.yearOfStudy} · Sem {curr.semesterNo}
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${msg.startsWith("Blocked") || msg.startsWith("Submission failed") ? "bg-rose-50 text-rose-900" : "bg-emerald-50 text-emerald-900"}`}
        >
          {msg.startsWith("Blocked") || msg.startsWith("Submission failed") ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span>{msg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border rounded-xl p-3 text-xs">
        <span>
          Selected: <strong>{totalCredits.toFixed(1)}</strong> Cr (Allowed{" "}
          {curr.minCredits}–{curr.maxCredits})
        </span>
        <span className="text-text-muted">
          Approval: Advisor → HoD → Academic Section
        </span>
      </div>

      <div className="space-y-2">
        {curr.subjects.map((subj) => {
          const checked = selected.includes(subj.code);
          return (
            <div
              key={subj.code}
              onClick={() => toggle(subj)}
              className={`border rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer ${subj.preselected ? "bg-slate-50" : checked ? "bg-indigo-50/60 border-indigo-400" : "bg-white"}`}
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={checked}
                  readOnly
                  className="mt-1 accent-indigo-600"
                />
                <div className="text-xs">
                  <div className="font-bold flex items-center gap-1.5">
                    <span>
                      {subj.code} — {subj.name}
                    </span>
                    {subj.preselected && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-200 text-[10px]">
                        <Lock className="w-2.5 h-2.5" /> Core
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-indigo-700 mt-0.5">
                    {subj.backendLabel ?? subj.type}
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold shrink-0">
                {subj.credits.toFixed(1)} Cr
              </span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={submit}
        disabled={!open || submitting}
        className="w-full py-2.5 rounded-xl bg-emerald-600 disabled:bg-slate-300 text-white font-bold text-xs flex items-center justify-center gap-2"
      >
        <Send className="w-3.5 h-3.5" /> Confirm & Auto-Map Registration
      </button>

      <FieldDetailDrawer detail={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
