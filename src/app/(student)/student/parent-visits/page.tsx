"use client";

/**
 * /student/parent-visits — request and view parent visit slots.
 * Consumes GET + POST /api/student/parent-visits.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ParentVisitRow {
  id: string;
  visitor_name: string;
  relation: string;
  visit_date: string;
  time_slot: string;
  qr_token: string | null;
  status: string;
  hostel_block: string | null;
  requested_at: string;
}

interface ParentVisitPayload {
  visits: ParentVisitRow[];
}

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
  APPROVED: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
  REJECTED: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
  CANCELLED: "bg-bg-elevated text-text-muted border border-border",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
};

export default function ParentVisitsPage() {
  const [data, setData] = useState<ParentVisitPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [visitorName, setVisitorName] = useState("");
  const [relation, setRelation] = useState("parent");
  const [visitDate, setVisitDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/parent-visits", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load parent visits");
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
        const res = await fetch("/api/student/parent-visits", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            visitor_name: visitorName,
            relation,
            visit_date: visitDate,
            time_slot: timeSlot,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setSubmitStatus({ ok: true, message: "Visit requested." });
        setVisitorName("");
        setRelation("parent");
        setVisitDate("");
        setTimeSlot("");
        void load();
      } catch (e) {
        setSubmitStatus({
          ok: false,
          message: e instanceof Error ? e.message : "Failed to request visit",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [visitorName, relation, visitDate, timeSlot, load],
  );

  const minDate = new Date().toISOString().split("T")[0];

  const visits = data?.visits ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Parent Visits</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Book a visit slot for your parents/guardians and view booking history"
        contextLabel="Parent Visit Bookings"
        statusSummary="Each booking shows visitor, relation, date, slot, hostel block, QR token, and status."
        why="Approved visits generate a QR pass for the gate scanner; rejections show a reason."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <WidgetBoundary name="parent-visit-form">
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Request a Visit
            </h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Visitor Name
                </label>
                <Input
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Relation
                </label>
                <Input
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  disabled={submitting}
                  placeholder="parent / guardian / other"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Visit Date
                </label>
                <Input
                  type="date"
                  min={minDate}
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Time Slot
                </label>
                <Input
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g. 10:00-12:00"
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={submitting || !visitorName || !visitDate || !timeSlot}
              >
                {submitting ? "Requesting…" : "Request Visit"}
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

        <WidgetBoundary name="parent-visit-history">
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Your Visits
            </h3>
            {loading && <PageLoading />}
            {error && <p className="text-sm text-action-danger">{error}</p>}
            {data && (
              <div className="space-y-2">
                {visits.length === 0 ? (
                  <p className="text-xs text-text-muted">
                    No visits booked yet.
                  </p>
                ) : (
                  <>
                    {visits.map((v) => {
                      const tone = STATUS_TONE[v.status] ?? STATUS_TONE.PENDING;
                      return (
                        <div
                          key={v.id}
                          className="border-b border-border/50 pb-2 text-sm"
                        >
                          <div className="flex justify-between">
                            <span className="text-text-secondary">
                              {v.visitor_name}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${tone}`}
                            >
                              {v.status}
                            </span>
                          </div>
                          <p className="text-text-muted truncate max-w-[280px]">
                            {v.relation} • {v.visit_date} • {v.time_slot}
                          </p>
                          {v.hostel_block && (
                            <p className="text-[10px] text-text-muted">
                              {v.hostel_block}
                            </p>
                          )}
                          {v.qr_token && (
                            <p className="text-[10px] text-action-success">
                              QR: {v.qr_token.slice(-8)}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>
        </WidgetBoundary>
      </div>

      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
