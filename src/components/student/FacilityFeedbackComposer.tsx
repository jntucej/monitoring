"use client";

/**
 * FacilityFeedbackComposer — submit and view facility feedback.
 * Consumes GET/POST /api/student/facility-feedback.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, AlertCircle, CheckCircle2 } from "lucide-react";

interface FeedbackItem {
  id: string;
  facility: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

interface FacilityFeedbackPayload {
  feedback: FeedbackItem[];
}

const CATEGORIES = [
  "Maintenance",
  "Cleanliness",
  "Safety",
  "Equipment",
  "Other",
] as const;

const STATUS_TONE: Record<string, string> = {
  open: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
  in_progress: "bg-blue-500/10 text-blue-700 border border-blue-500/25",
  resolved: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
  closed: "bg-bg-elevated text-text-muted border border-border",
};

export function FacilityFeedbackComposer() {
  const [data, setData] = useState<FacilityFeedbackPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [facility, setFacility] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>(CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/facility-feedback", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load feedback");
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
        const res = await fetch("/api/student/facility-feedback", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ facility, category, description }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setSubmitStatus({ ok: true, message: "Feedback submitted." });
        setFacility("");
        setCategory(CATEGORIES[0]);
        setDescription("");
        void load();
      } catch (e) {
        setSubmitStatus({
          ok: false,
          message: e instanceof Error ? e.message : "Failed to submit",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [facility, category, description, load],
  );

  return (
    <WidgetBoundary name="facility-feedback">
      {loading && <PageLoading />}
      {error && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-action-danger">{error}</p>
          </CardContent>
        </Card>
      )}
      {data && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Plus className="h-4 w-4" aria-hidden /> Submit Feedback
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-text-muted mb-1 block">
                    Facility
                  </label>
                  <Input
                    value={facility}
                    onChange={(e) => setFacility(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g. Hostel Block A, Mess, Library"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-muted mb-1 block">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as (typeof CATEGORIES)[number])
                    }
                    disabled={submitting}
                    className="w-full border border-border rounded bg-bg-base p-2 text-sm focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-text-muted mb-1 block">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={submitting}
                    rows={3}
                    placeholder="Describe the issue…"
                    required
                    className="w-full border border-border rounded bg-bg-base p-2 text-sm focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={submitting || !facility || !description}
                >
                  {submitting ? "Submitting…" : "Submit Feedback"}
                </Button>
              </form>
              {submitStatus && (
                <div
                  className={`pt-2 p-2 rounded text-xs ${submitStatus.ok ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25" : "bg-rose-500/10 text-rose-700 border border-rose-500/25"}`}
                >
                  {submitStatus.message}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle className="h-4 w-4" aria-hidden /> Your Feedback
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data.feedback ?? []).length === 0 ? (
                <p className="text-xs text-text-muted text-center py-4">
                  No feedback submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.feedback.map((f) => {
                    const tone = STATUS_TONE[f.status] ?? STATUS_TONE.open;
                    return (
                      <div
                        key={f.id}
                        className="border-b border-border/50 pb-3 text-sm"
                      >
                        <div className="flex justify-between">
                          <span className="font-semibold text-text-primary">
                            {f.facility}
                          </span>
                          <Badge
                            variant={
                              f.status === "resolved" ? "success" : "dayout"
                            }
                            className="text-[10px]"
                          >
                            {f.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-text-muted">
                          {f.category} •{" "}
                          {new Date(f.created_at).toLocaleDateString()}
                        </p>
                        <p className="text-text-secondary truncate">
                          {f.description}
                        </p>
                        {f.resolved_at && (
                          <p className="text-[10px] text-action-success mt-1">
                            <CheckCircle2
                              className="h-3 w-3 mr-1 inline"
                              aria-hidden
                            />{" "}
                            Resolved{" "}
                            {new Date(f.resolved_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </WidgetBoundary>
  );
}
