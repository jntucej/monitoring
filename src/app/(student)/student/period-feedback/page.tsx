"use client";

import { useState } from "react";

type ConductedOption = "yes" | "partially" | "no" | "different";

interface FormData {
  conducted: ConductedOption;
  teaching: {
    clarity: number;
    engagement: number;
    time: number;
    interaction: number;
  };
  activities: string[];
  learning: "yes" | "partially" | "no" | "no-teaching" | "na";
  incident: "no" | "yes";
  additional: string;
}

// ── Server-driven period (replaces the old hardcoded PERIOD constant) ──────
// Populated from GET /api/student/period-feedback on mount. The client keeps
// only a minimal fallback shape and renders what the server sent.
interface PeriodInfo {
  class_id: string;
  period_no: number;
  start_time: string;
  end_time: string;
  hall: string | null;
  subject_code: string | null;
  faculty_name: string | null;
  period_key: string;
  windowOpen: boolean;
  windowClosesIn: number;
  alreadySubmitted: boolean;
  date: string;
}

const BEHAVIOUR_CONCERNS = [
  "Humiliation",
  "Abusive language",
  "Personal insults",
  "Threatening behaviour",
  "Discrimination",
  "Unfair treatment",
  "Inappropriate comments",
  "Other misconduct",
];

const TEACHING_ACTIVITIES = [
  "Concept explanation",
  "Problem solving",
  "Doubt clarification",
  "Practical demonstration",
  "Student discussion",
  "Revision",
  "PPT presentation",
];

const NON_ACADEMIC_ACTIVITIES = [
  "Unrelated stories",
  "Personal phone usage",
  "Personal work",
  "Administrative work",
  "Unrelated discussions",
  "Excessive waiting",
  "Free period without explanation",
];

const TEACHING_CONCERNS = [
  "Only reading PPT",
  "Dictation without explanation",
  "No meaningful teaching",
  "Incomplete topic",
  "Incorrect explanation",
  "Teacher absent",
  "Late arrival",
  "Early departure",
];

const CLASSROOM_DISRUPTIONS = [
  "Student disturbance",
  "External interruptions",
  "Technical problems",
  "Excessive noise",
  "Unplanned activity",
];

const LEARNING_OPTIONS: { value: FormData["learning"]; label: string }[] = [
  { value: "yes", label: "Yes, I understood the topic" },
  { value: "partially", label: "I understood partially" },
  { value: "no", label: "No, I did not understand" },
  { value: "no-teaching", label: "No teaching happened" },
  { value: "na", label: "Not applicable" },
];

export default function PeriodFeedbackPage() {
  const [period, setPeriod] = useState<PeriodInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showIncidentDetails, setShowIncidentDetails] = useState(false);
  const [incidentDescription, setIncidentDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    alreadySubmitted?: boolean;
    feedbackId?: string;
    incidentId?: string;
    message?: string;
  } | null>(null);

  const [formData, setFormData] = useState<FormData>({
    conducted: "yes",
    teaching: { clarity: 0, engagement: 0, time: 0, interaction: 0 },
    activities: [],
    learning: "na",
    incident: "no",
    additional: "",
  });

  // ── Load today's period + submission state from the server ──────────────
  useState(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/student/period-feedback", {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("auth_token") ?? ""}`,
          },
        });
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.success) {
          setLoadError(json?.error?.message ?? "Could not load your period");
          return;
        }
        const periods: PeriodInfo[] = json.data?.periods ?? [];
        // Pick the most relevant period: window open first, else first
        // unsubmitted, else the first one (read-only "already submitted").
        const target =
          periods.find((p) => p.windowOpen && !p.alreadySubmitted) ??
          periods.find((p) => !p.alreadySubmitted) ??
          periods[0] ??
          null;
        setPeriod(target);
        if (target?.alreadySubmitted) {
          setResult({ alreadySubmitted: true, message: "You already submitted feedback for this period" });
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "Network error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  });

  const hasConducted = formData.conducted !== "no";
  const hasDifferent = formData.conducted === "different";
  const hasBehaviourConcerns = formData.activities.some((a) =>
    BEHAVIOUR_CONCERNS.includes(a)
  );
  const requiresIncident = hasDifferent || hasBehaviourConcerns;

  const setConducted = (value: ConductedOption) => {
    setFormData((prev) => ({ ...prev, conducted: value }));
    if (value === "no") {
      // No activity steps; incident not required unless behaviour selected.
    }
  };

  const setTeachingRating = (field: keyof FormData["teaching"], value: number) => {
    setFormData((prev) => ({
      ...prev,
      teaching: { ...prev.teaching, [field]: value },
    }));
  };

  const toggleActivity = (activity: string) => {
    setFormData((prev) => ({
      ...prev,
      activities: prev.activities.includes(activity)
        ? prev.activities.filter((a) => a !== activity)
        : [...prev.activities, activity],
    }));
  };

  const setLearning = (value: FormData["learning"]) => {
    setFormData((prev) => ({ ...prev, learning: value }));
  };

  const setIncident = (value: "no" | "yes") => {
    setFormData((prev) => ({ ...prev, incident: value }));
    if (value === "yes") {
      setShowIncidentDetails(true);
    } else {
      setShowIncidentDetails(false);
    }
  };

  const setAdditional = (value: string) => {
    setFormData((prev) => ({ ...prev, additional: value }));
  };

  // ── Server-side submit (DB enforces one-per-period dedup + window) ─────
  const submit = async () => {
    if (!period) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/student/period-feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("auth_token") ?? ""}`,
        },
        body: JSON.stringify({
          periodKey: period.period_key,
          conducted: formData.conducted,
          teaching: formData.teaching,
          activities: formData.activities,
          learning: formData.learning,
          additional: formData.additional,
          incident: formData.incident,
          incidentCategory:
            hasBehaviourConcerns ? formData.activities.filter((a) => BEHAVIOUR_CONCERNS.includes(a))[0] : undefined,
          incidentDescription: showIncidentDetails ? incidentDescription : undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setResult(json.data);
      } else {
        setLoadError(json?.error?.message ?? "Submission failed");
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
        <div className="border rounded-lg p-6 bg-white shadow-sm animate-pulse">
          <div className="h-6 w-48 bg-gray-200 rounded mb-4" />
          <div className="h-4 w-32 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  if (loadError && !period) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h1 className="text-2xl font-bold mb-2">Period Feedback</h1>
          <p className="text-red-600">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!period) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h1 className="text-2xl font-bold mb-2">Period Feedback</h1>
          <p className="text-text-secondary">
            No scheduled period found for today in your class.
          </p>
        </div>
      </div>
    );
  }

  const canSubmit = period.windowOpen && !period.alreadySubmitted && !result?.alreadySubmitted;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
      <h1 className="text-2xl font-bold mb-4">Period Feedback</h1>
      <p className="text-sm text-text-muted mb-6">
        Rate the class just conducted. One submission per student per period.
      </p>

      {result ? (
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h2 className="text-xl font-semibold mb-4">
            {result.alreadySubmitted ? "Already submitted" : "Thank you!"}
          </h2>
          <p className="text-text-secondary">
            {result.message ??
              "Your feedback has been submitted. You can view your submission history in “My submissions”."}
          </p>
          {result.incidentId && (
            <p className="mt-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-3">
              A confidential incident was filed for this period. It is handled
              separately and is not visible in your submission history.
            </p>
          )}
        </div>
      ) : (
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h2 className="text-xl font-semibold mb-1">
            {period.subject_code ?? "Period"} — {period.hall ?? ""}
          </h2>
          <p className="text-text-secondary mb-2">
            {period.date} · Period {period.period_no} · {period.start_time}–{period.end_time}
            {period.faculty_name ? ` · ${period.faculty_name}` : ""}
          </p>

          {/* Submission window state — driven by the server, not the client */}
          {!canSubmit && !period.alreadySubmitted && (
            <div className="mb-4 text-sm bg-blue-50 border border-blue-200 text-blue-800 rounded p-3">
              {period.windowOpen
                ? `Open — ${period.windowClosesIn} min remaining to submit.`
                : "The submission window opens when the period ends (30 min)."}
            </div>
          )}

          {/* Step 1: Conducted? */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">01 — Was the scheduled class conducted?</h3>
            {(["yes", "partially", "no", "different"] as const).map((v) => (
              <label key={v} className="flex items-center space-x-2 mb-2">
                <input
                  type="radio"
                  name="conducted"
                  value={v}
                  checked={formData.conducted === v}
                  onChange={() => setConducted(v)}
                  className="radio"
                  disabled={!canSubmit}
                />
                <span>
                  {v === "yes" && "Yes, class was conducted"}
                  {v === "partially" && "Partially conducted"}
                  {v === "no" && "No, class was not conducted"}
                  {v === "different" && "Different class/topic was conducted"}
                </span>
              </label>
            ))}
          </div>

          {hasConducted && (
            <>
              {/* Step 2: Teaching quality */}
              <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
                <h3 className="font-medium mb-3">02 — Teaching quality</h3>
                {(
                  [
                    ["clarity", "Clarity of explanation"],
                    ["engagement", "Engagement with students"],
                    ["time", "Time management"],
                    ["interaction", "Interaction / doubt handling"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="mb-3">
                    <span className="text-sm text-text-secondary block mb-1">{label}</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTeachingRating(k, n)}
                          disabled={!canSubmit}
                          className={`w-8 h-8 rounded text-sm ${
                            formData.teaching[k] >= n
                              ? "bg-blue-600 text-white"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Step 3: Activities observed */}
              <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
                <h3 className="font-medium mb-3">03 — What happened in the class?</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {[...TEACHING_ACTIVITIES, ...NON_ACADEMIC_ACTIVITIES, ...TEACHING_CONCERNS, ...CLASSROOM_DISRUPTIONS, ...BEHAVIOUR_CONCERNS].map((a) => (
                    <label key={a} className="flex items-center space-x-2 text-sm py-1">
                      <input
                        type="checkbox"
                        checked={formData.activities.includes(a)}
                        onChange={() => toggleActivity(a)}
                        disabled={!canSubmit}
                        className="checkbox"
                      />
                      <span>{a}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Step 4: Learning */}
              <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
                <h3 className="font-medium mb-3">04 — Did you learn?</h3>
                {LEARNING_OPTIONS.map((o) => (
                  <label key={o.value} className="flex items-center space-x-2 mb-1">
                    <input
                      type="radio"
                      name="learning"
                      checked={formData.learning === o.value}
                      onChange={() => setLearning(o.value)}
                      disabled={!canSubmit}
                      className="radio"
                    />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            </>
          )}

          {/* Step 5: Incident — confidential when behaviour concern or class not conducted */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">
              05 — {requiresIncident ? "Any incident or behaviour concern?" : "Any concern to report?"}
            </h3>
            <label className="flex items-center space-x-2 mb-2">
              <input
                type="radio"
                name="incident"
                checked={formData.incident === "no"}
                onChange={() => setIncident("no")}
                disabled={!canSubmit}
                className="radio"
              />
              <span>No</span>
            </label>
            <label className="flex items-center space-x-2 mb-2">
              <input
                type="radio"
                name="incident"
                checked={formData.incident === "yes"}
                onChange={() => setIncident("yes")}
                disabled={!canSubmit}
                className="radio"
              />
              <span>Yes — report confidentially</span>
            </label>
            {showIncidentDetails && (
              <textarea
                value={incidentDescription}
                onChange={(e) => setIncidentDescription(e.target.value)}
                disabled={!canSubmit}
                placeholder="Describe what happened (kept confidential; routed to the principal)."
                className="mt-2 w-full border rounded p-2 text-sm"
                rows={3}
              />
            )}
          </div>

          {/* Step 6: Additional comments */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">06 — Anything else?</h3>
            <textarea
              value={formData.additional}
              onChange={(e) => setAdditional(e.target.value)}
              disabled={!canSubmit}
              className="w-full border rounded p-2 text-sm"
              rows={3}
            />
          </div>

          <button
            onClick={submit}
            disabled={!canSubmit || submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded py-3 font-medium transition-colors"
          >
            {submitting
              ? "Submitting…"
              : period.alreadySubmitted
                ? "Already submitted for this period"
                : "Submit feedback"}
          </button>
          {loadError && <p className="mt-2 text-sm text-red-600">{loadError}</p>}
        </div>
      )}

      {/* ── My submissions (server-sourced) ───────────────────────────── */}
      <MySubmissions />
    </div>
  );
}

// ── "My submissions" — read-only list from the server; no local state ─────
function MySubmissions() {
  const [rows, setRows] = useState<
    { period_key: string; session_date: string; conducted: string; learning: string | null; submitted_at: string }[]
  >([]);
  const [loaded, setLoaded] = useState(false);

  useState(() => {
    (async () => {
      try {
        const res = await fetch("/api/student/period-feedback", {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("auth_token") ?? ""}`,
          },
        });
        const json = await res.json();
        setRows(json.data?.mySubmissions ?? []);
      } finally {
        setLoaded(true);
      }
    })();
    return undefined;
  });

  if (!loaded || rows.length === 0) return null;

  return (
    <div className="mt-8 border rounded-lg p-6 bg-white shadow-sm">
      <h2 className="text-lg font-semibold mb-3">My submissions</h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-text-muted border-b">
            <th className="py-2">Date</th>
            <th>Period</th>
            <th>Conducted</th>
            <th>Learning</th>
            <th>Submitted</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.period_key} className="border-b last:border-0">
              <td className="py-2">{r.session_date}</td>
              <td>{r.period_key}</td>
              <td>{r.conducted}</td>
              <td>{r.learning ?? "—"}</td>
              <td>{r.submitted_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
