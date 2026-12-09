// src/app/(approver)/caretaker/students/[id]/page.tsx
// Caretaker — per-resident detail. Shows the resident's gate-pass history
// (IN/OUT) + the shared infographic (attendance verdict, today's presence,
// complaints, residence). The caretaker's concern is hostel: block, room,
// curfew, warden — surfaced via the infographic's Residential KPI.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentInfographicPanel } from "@/components/shared/StudentInfographicPanel";
import { AlertTriangle, CheckCircle2, Clock, XCircle } from "lucide-react";

interface PassRow {
  id: string;
  status: string;
  fromDate: string | null;
  toDate: string | null;
  reason: string | null;
}
interface Resident {
  id: string;
  name: string;
  rollNo: string;
  status: string;
  inOut: "IN" | "OUT";
  passes: PassRow[];
}

function CaretakerStudentDetail() {
  const { id } = useParams<{ id: string }>();
  const studentId = decodeURIComponent(id ?? "");
  const [resident, setResident] = useState<Resident | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    let alive = true;
    (async () => {
      try {
        // The caretaker list API returns all residents of the block; find
        // this one by id.
        const res = await fetch("/api/caretaker/students");
        const json = await res.json();
        if (!alive) return;
        if (json?.success && json.data) {
          const found = (json.data.residents ?? []).find(
            (r: Resident) => r.id === studentId
          );
          setResident(found ?? null);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [studentId]);

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-4 p-4">
      {/* Identity + gate state */}
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">
              {resident?.name ?? "Resident"}
            </h1>
            <div className="text-xs text-text-muted">
              Roll {resident?.rollNo ?? "—"} · Status {resident?.status ?? "—"}
            </div>
          </div>
          {resident && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                resident.inOut === "IN"
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-rose-500/15 text-rose-600"
              }`}
            >
              {resident.inOut === "IN" ? "On campus" : "Off campus"}
            </span>
          )}
        </div>
      </div>

      {/* Infographic (attendance verdict + presence + complaints + residence) */}
      <StudentInfographicPanel studentId={studentId} />

      {/* Gate pass history */}
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-text-primary">
          <Clock className="w-4 h-4" /> Gate Pass History
        </h2>
        {resident?.passes?.length ? (
          <div className="space-y-2">
            {resident.passes.map((p) => {
              const st = p.status?.toLowerCase();
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {st === "approved" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : st === "rejected" ? (
                      <XCircle className="w-4 h-4 text-rose-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    )}
                    <span className="text-text-primary">
                      {p.fromDate ?? "—"} → {p.toDate ?? "—"}
                    </span>
                    {p.reason && (
                      <span className="text-text-muted">· {p.reason}</span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      st === "approved"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : st === "rejected"
                          ? "bg-rose-500/15 text-rose-600"
                          : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-text-muted">No gate passes on record.</p>
        )}
      </div>

      <DrillDownNav
        links={[
          { href: "/caretaker", label: "Caretaker" },
          { href: "/caretaker/students", label: "Residents" },
        ]}
      />
    </div>
  );
}

export default function CaretakerStudentDetailPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CaretakerStudentDetail />
    </Suspense>
  );
}
