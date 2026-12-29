"use client";

/**
 * /student/attendance/condonation — view and submit condonation applications.
 * Consumes GET + POST /api/student/attendance/condonation.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CondonationRow {
  id: string;
  status: string;
  grounds_category: string;
  aggregate_pct: string;
  absence_from: string;
  absence_to: string;
  missed_hours: string;
  fee_cleared: boolean;
  fee_challan_ref: string | null;
  created_at: string;
}

interface CondonationPayload {
  condonation: CondonationRow | null;
}

const GROUNDS = [
  { value: "MEDICAL", label: "Medical (certificate)" },
  { value: "INSTITUTIONAL_DEPUTATION", label: "Institutional deputation" },
] as const;

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
  APPROVED: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
  REJECTED: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
};

export default function AttendanceCondonationPage() {
  const [data, setData] = useState<CondonationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [grounds, setGrounds] = useState<string>("");
  const [absenceFrom, setAbsenceFrom] = useState("");
  const [absenceTo, setAbsenceTo] = useState("");
  const [missedHours, setMissedHours] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/attendance/condonation", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load condonation");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setSubmitStatus(null);
      try {
        const res = await fetch("/api/student/attendance/condonation", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            grounds_category: grounds,
            absence_from: absenceFrom,
            absence_to: absenceTo,
            missed_hours: missedHours,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setSubmitStatus({
          ok: true,
          message: "Condonation application submitted.",
        });
        setGrounds("");
        setAbsenceFrom("");
        setAbsenceTo("");
        setMissedHours("");
        void load();
      } catch (e) {
        setSubmitStatus({
          ok: false,
          message:
            e instanceof Error ? e.message : "Failed to submit condonation",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [grounds, absenceFrom, absenceTo, missedHours, load],
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">
        Condonation Application
      </h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Apply for condonation when your attendance is in the condonation band"
        contextLabel="Attendance Condonation"
        statusSummary="Only valid while condonationMinPct ≤ pct < eligibleMinPct. Creating outside the band is rejected — no fabricated remedies."
        why="Approved condonation unlocks your hall ticket despite attendance below the eligible minimum."
        primaryAction={{
          label: "Threshold",
          href: "/student/attendance/threshold",
        }}
        secondaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WidgetBoundary name="condonation-current">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Current Application
              </h3>
              {data.condonation ? (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Status</dt>
                    <dd
                      className={`text-text-secondary font-medium capitalize`}
                    >
                      {data.condonation.status}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Grounds</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.grounds_category}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Aggregate %</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.aggregate_pct}%
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Absence From</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.absence_from}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Absence To</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.absence_to}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Missed Hours</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.missed_hours}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Fee Cleared</dt>
                    <dd className="text-text-secondary">
                      {data.condonation.fee_cleared ? "Yes" : "No"}
                    </dd>
                  </div>
                  <div className="flex justify-between pb-1">
                    <dt className="text-text-muted">Created</dt>
                    <dd className="text-text-secondary">
                      {new Date(
                        data.condonation.created_at,
                      ).toLocaleDateString()}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-text-muted">
                  No condonation application on file.
                </p>
              )}
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="condonation-form">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-3">
                Submit New Application
              </h3>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <Label>Grounds Category</Label>
                  <Select
                    value={grounds}
                    onValueChange={setGrounds}
                    disabled={submitting}
                    required
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select grounds" />
                    </SelectTrigger>
                    <SelectContent>
                      {GROUNDS.map((g) => (
                        <SelectItem key={g.value} value={g.value}>
                          {g.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Absence From</Label>
                  <Input
                    type="date"
                    value={absenceFrom}
                    onChange={(e) => setAbsenceFrom(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
                <div>
                  <Label>Absence To</Label>
                  <Input
                    type="date"
                    value={absenceTo}
                    onChange={(e) => setAbsenceTo(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
                <div>
                  <Label>Missed Hours</Label>
                  <Input
                    type="number"
                    value={missedHours}
                    onChange={(e) => setMissedHours(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={
                    submitting ||
                    !grounds ||
                    !absenceFrom ||
                    !absenceTo ||
                    !missedHours
                  }
                >
                  {submitting ? "Submitting…" : "Submit Application"}
                </Button>
              </form>
              {submitStatus && (
                <div
                  className={`mt-3 p-2 rounded text-xs ${submitStatus.ok ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25" : "bg-rose-500/10 text-rose-700 border border-rose-500/25"}`}
                >
                  {submitStatus.message}
                </div>
              )}
            </div>
          </WidgetBoundary>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/attendance/threshold", label: "Threshold" },
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
