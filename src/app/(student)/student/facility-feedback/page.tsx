"use client";

/**
 * /student/facility-feedback — rate campus facilities and view your history.
 * Consumes GET + POST /api/student/facility-feedback.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface FeedbackRow {
  id: string;
  facility_type: string;
  block_or_room: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

interface FeedbackPayload {
  feedback: FeedbackRow[];
}

const FACILITY_TYPES = [
  "hostel",
  "mess",
  "library",
  "classroom",
  "lab",
  "wifi",
  "other",
] as const;

export default function FacilityFeedbackPage() {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [facilityType, setFacilityType] = useState<string>("");
  const [blockOrRoom, setBlockOrRoom] = useState("");
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState("");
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
          body: JSON.stringify({
            facility_type: facilityType,
            block_or_room: blockOrRoom || undefined,
            rating,
            comment: comment || undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setSubmitStatus({ ok: true, message: "Feedback submitted." });
        setFacilityType("");
        setBlockOrRoom("");
        setRating(5);
        setComment("");
        void load();
      } catch (e) {
        setSubmitStatus({
          ok: false,
          message: e instanceof Error ? e.message : "Failed to submit feedback",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [facilityType, blockOrRoom, rating, comment, load],
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Facility Feedback</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Rate campus facilities (hostel, mess, library, classrooms, labs, wifi) and view your history"
        contextLabel="Facility Ratings"
        statusSummary="Each rating is tied to your Digital ID and visible only to you and facilities staff."
        why="Ratings route to the responsible team and help prioritize campus improvements."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <WidgetBoundary name="feedback-form">
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Submit a Rating
            </h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Facility
                </label>
                <Select
                  value={facilityType}
                  onValueChange={setFacilityType}
                  disabled={submitting}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select facility" />
                  </SelectTrigger>
                  <SelectContent>
                    {FACILITY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Block / Room (optional)
                </label>
                <Input
                  value={blockOrRoom}
                  onChange={(e) => setBlockOrRoom(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Block A, Room 104"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Rating
                </label>
                <Select
                  value={String(rating)}
                  onValueChange={(v) => setRating(Number(v))}
                  disabled={submitting}
                >
                  <SelectTrigger className="w-[100px]">
                    <SelectValue>{rating}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} Star{n === 1 ? "" : "s"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-muted mb-1 block">
                  Comment (optional)
                </label>
                <Input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={submitting}
                  placeholder="What could be better?"
                />
              </div>
              <Button type="submit" disabled={submitting || !facilityType}>
                {submitting ? "Submitting…" : "Submit Rating"}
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

        <WidgetBoundary name="feedback-history">
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Your Feedback
            </h3>
            {loading && <PageLoading />}
            {error && <p className="text-sm text-action-danger">{error}</p>}
            {data && (
              <div className="space-y-2">
                {(data.feedback ?? []).length === 0 ? (
                  <p className="text-xs text-text-muted">
                    No feedback submitted yet.
                  </p>
                ) : (
                  (data.feedback ?? []).map((f) => (
                    <div
                      key={f.id}
                      className="border-b border-border/50 pb-1 text-sm"
                    >
                      <div className="flex justify-between text-xs">
                        <span className="text-text-secondary">
                          {f.facility_type}
                        </span>
                        <span className="font-semibold">
                          {new Array(f.rating).fill("★").join("")}
                        </span>
                      </div>
                      <p className="text-text-muted truncate max-w-[300px]">
                        {f.comment ?? "—"}
                      </p>
                      <p className="text-[10px] text-text-muted">
                        {f.block_or_room ? f.block_or_room : "General"}
                      </p>
                      <p className="text-[10px] text-text-muted">
                        {new Date(f.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  ))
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
