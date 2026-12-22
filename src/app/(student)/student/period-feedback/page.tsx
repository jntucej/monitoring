"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CalendarDays,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import {
  DashSurface,
  Pill,
  TONE_SOFT,
  TONE_BAR,
  TONE_TEXT,
  type Tone,
} from "@/components/student/dashboard/DashboardSurface";
import { fmtRelative } from "@/components/student/dashboard/format";

const PERIOD = {
  id: "IT3-2026-12-20-P3",
  subject: "Operating Systems",
  section: "IT-3",
  faculty: "Faculty ID",
  scheduled: "10:00–11:00 AM",
  date: "20 December 2026",
};

type ConductedOption = "yes" | "partially" | "no" | "different";

interface FormData {
  conducted: ConductedOption;
  portionConducted?: number; // only when "partially"
  replacementActivity?: string; // only when "different"
  reasonNotConducted?: string; // only when "no"
  teaching: {
    clarity: number;
    engagement: number;
    time: number;
    interaction: number;
  };
  activities: string[];
  learning: "yes" | "partially" | "no" | "no-teaching" | "na";
  incident: "no" | "yes";
  incidentDescription?: string;
  additional: string;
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
  "Rushed through syllabus",
  "Ignored student questions",
];

const LEARNING_OPTIONS: { value: FormData["learning"]; label: string }[] = [
  { value: "yes", label: "Yes, learned something useful" },
  { value: "partially", label: "Partially useful" },
  { value: "no", label: "No, not useful" },
  { value: "no-teaching", label: "No teaching happened" },
  { value: "na", label: "Not applicable" },
];

const CLASSROOM_DISRUPTIONS = [
  "Student disturbance",
  "External interruptions",
  "Technical problems",
  "Excessive noise",
  "Unplanned activity",
];

const TEACHING_FIELDS: { key: keyof FormData["teaching"]; label: string }[] = [
  { key: "clarity", label: "Teaching clarity" },
  { key: "engagement", label: "Teaching engagement" },
  { key: "time", label: "Time utilization" },
  { key: "interaction", label: "Interaction & doubt clarification" },
];

export default function PeriodFeedbackPage() {
  const [formData, setFormData] = useState<FormData>({
    conducted: "yes",
    teaching: { clarity: 3, engagement: 3, time: 3, interaction: 3 },
    activities: [],
    learning: "yes",
    incident: "no",
    incidentDescription: "",
    additional: "",
  });

  const [submissionState, setSubmissionState] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const isSubmitting = submissionState === "submitting";
  const [dirty, setDirty] = useState(false);

  // Client-side guard for "one submission per student per period": block resubmit
  // while the current period submission is already persisted locally.
  useEffect(() => {
    try {
      const key = `period-feedback-submitted:${PERIOD.id}`;
      if (sessionStorage.getItem(key)) {
        setSubmissionState("success");
      }
    } catch {
      /* storage unavailable — proceed normally */
    }
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty && submissionState === "idle") {
        e.preventDefault();
        e.returnValue = "You have unsaved feedback changes.";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, submissionState]);

  const conducted = formData.conducted;
  const shouldSkipTeaching = conducted === "no";
  const shouldSkipActivities = conducted === "no";

  const teachingAndActivities: Array<"teaching" | "activities"> =
    shouldSkipTeaching ? [] : ["teaching", "activities"];

  const visibleStepIds: Array<
    | "conducted"
    | "teaching"
    | "activities"
    | "learning"
    | "feedback"
    | "incident"
  > = ["conducted", ...teachingAndActivities, "learning", "feedback", "incident"];

  // Clamp index when conditional steps disappear.
  const clampedIndex = Math.min(stepIndex, Math.max(0, visibleStepIds.length - 1));

  const currentStepId = visibleStepIds[clampedIndex];

  const stepTitles: Record<string, string> = {
    conducted: "Was the scheduled class conducted?",
    teaching: "Rate the teaching",
    activities: "What happened during this period?",
    learning: "Did you learn something useful?",
    feedback: "Additional feedback",
    incident: "Was there a serious incident?",
  };

  const setField = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    if (key === "conducted") {
      setStepIndex(0);
    }
  };

  const setTeachingRating = (field: keyof FormData["teaching"], value: number) => {
    setFormData((prev) => ({
      ...prev,
      teaching: { ...prev.teaching, [field]: value },
    }));
    setDirty(true);
  };

  const toggleActivity = (activity: string) => {
    setFormData((prev) => ({
      ...prev,
      activities: prev.activities.includes(activity)
        ? prev.activities.filter((a) => a !== activity)
        : [...prev.activities, activity],
    }));
    setDirty(true);
  };

  const canProceed = () => {
    switch (currentStepId) {
      case "conducted":
        return !!formData.conducted;
      case "teaching":
        return (
          formData.teaching.clarity > 0 &&
          formData.teaching.engagement > 0 &&
          formData.teaching.time > 0 &&
          formData.teaching.interaction > 0
        );
      case "activities":
        return true; // multi-select may be empty
      case "learning":
        return !!formData.learning;
      case "feedback":
        return true;
      case "incident":
        return !!formData.incident;
      default:
        return true;
    }
  };

  const goNext = () => {
    if (!canProceed()) return;
    const idx = visibleStepIds.indexOf(currentStepId);
    if (idx < visibleStepIds.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      handleSubmit();
    }
  };

  const goPrev = () => {
    if (stepIndex > 0) setStepIndex((i) => i - 1);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmissionState("submitting");
    setSubmitError(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme: "period-feedback",
          comment: JSON.stringify({
            period: PERIOD,
            feedback: formData,
            submittedAt: new Date().toISOString(),
          }),
        }),
      });

      if (!res.ok) throw new Error("Submission failed");
      setDirty(false);
      setSubmissionState("success");
      try {
        sessionStorage.setItem(`period-feedback-submitted:${PERIOD.id}`, "1");
      } catch {
        /* storage unavailable */
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Submission failed");
      setSubmissionState("error");
    }
  };

  const progress = (visibleStepIds.indexOf(currentStepId) + 1) / visibleStepIds.length;

  const statusTone: Tone =
    submissionState === "error" ? "danger" : submissionState === "success" ? "ok" : "neutral";

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 min-h-screen">
      <PageHeader
        title="Period Feedback"
        subtitle={fmtsubtitle()}
        showMobileTitle
      />
      <ContextSituationBar
        roleLabel="Student"
        contextLabel={fmtsubtitle()}
        purpose="Rate each scheduled class. One submission per student per period."
        summary="Feedback is routed to the department and faculty for review."
        statusPill={fmtRelative(new Date().toISOString())}
        statusTone="info"
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {/* Submission outcome panels */}
      {submissionState === "success" && (
        <DashSurface
          title="Feedback submitted"
          subtitle="Thank you — your period feedback has been recorded."
          icon={CheckCircle2}
          action={{ label: "Submit another", href: "#" }}
        >
          <p className="text-sm text-text-secondary">
            Your feedback for <strong>{PERIOD.subject}</strong> ({PERIOD.section}) has been
            recorded and will not be accepted again for this period.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <Button
              onClick={() => {
                setSubmissionState("idle");
                setFormData({
                  conducted: "yes",
                  teaching: { clarity: 3, engagement: 3, time: 3, interaction: 3 },
                  activities: [],
                  learning: "yes",
                  incident: "no",
                  incidentDescription: "",
                  additional: "",
                });
              }}
            >
              Submit another
            </Button>
            <Link
              href="/student/dashboard"
              className="inline-flex items-center gap-1 text-sm font-medium text-action-primary hover:text-action-primary/80"
            >
              Return to dashboard <ArrowRight className="w-3 h-3 ml-0.5" />
            </Link>
          </div>
        </DashSurface>
      )}
      {submissionState === "error" && (
        <DashSurface
          title="Submission failed"
          subtitle={submitError ?? "Could not record your feedback."}
          icon={AlertCircle}
        >
          <p className="text-sm text-text-secondary">
            Please check your connection and try again. No data was lost.
          </p>
          <div className="mt-4">
            <Button variant="primary" onClick={() => handleSubmit()} disabled={isSubmitting}>
              Try again
            </Button>
          </div>
        </DashSurface>
      )}

      {submissionState === "idle" && (
        <>
          <DashSurface
            title={PERIOD.subject}
            subtitle={[
              PERIOD.section,
              PERIOD.scheduled,
              PERIOD.date,
            ].join(" · ")}
            icon={CalendarDays}
          >
            <p className="text-xs text-text-muted mb-4">
              Rate this scheduled class. One submission per student per period.
            </p>

            {/* Progress indicator */}
            <div className="mb-6">
              <div className="flex items-center gap-1 mb-2">
                {visibleStepIds.map((id, i) => (
                  <div key={id} className="flex items-center gap-1">
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-medium ${
                        i <= visibleStepIds.indexOf(currentStepId)
                          ? "bg-action-primary border-action-primary text-white"
                          : "bg-bg-surface border-border text-text-muted"
                      }`}
                    >
                      {i + 1}
                    </span>
                    {i < visibleStepIds.length - 1 && (
                      <span
                        className={`w-4 h-px ${
                          i < visibleStepIds.indexOf(currentStepId)
                            ? "bg-action-primary"
                            : "bg-border"
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>
              <p className="text-[11px] font-medium text-text-muted">
                {currentStepId} step of {visibleStepIds.length}
              </p>
              <div className="mt-2 h-1.5 w-full rounded-full bg-border overflow-hidden">
                <div
                  className="h-full bg-action-primary transition-all duration-300"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>

            {/* ===== Step: Conducted? ===== */}
            {currentStepId === "conducted" && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.conducted}
                  </legend>
                  <div className="space-y-2">
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="conducted-yes"
                        type="radio"
                        name="conducted"
                        value="yes"
                        required
                        aria-required="true"
                        checked={formData.conducted === "yes"}
                        onChange={() => setField("conducted", "yes")}
                      />
                      <span className="text-sm">Yes, class was conducted</span>
                    </label>
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="conducted-partially"
                        type="radio"
                        name="conducted"
                        value="partially"
                        required
                        aria-required="true"
                        checked={formData.conducted === "partially"}
                        onChange={() => setField("conducted", "partially")}
                      />
                      <span className="text-sm">Partially conducted</span>
                    </label>
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="conducted-no"
                        type="radio"
                        name="conducted"
                        value="no"
                        required
                        aria-required="true"
                        checked={formData.conducted === "no"}
                        onChange={() => setField("conducted", "no")}
                      />
                      <span className="text-sm">No, class was not conducted</span>
                    </label>
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="conducted-different"
                        type="radio"
                        name="conducted"
                        value="different"
                        required
                        aria-required="true"
                        checked={formData.conducted === "different"}
                        onChange={() => setField("conducted", "different")}
                      />
                      <span className="text-sm">Different activity took place</span>
                    </label>
                  </div>
                </fieldset>

                {/* Conditional follow-ups per design spec */}
                {formData.conducted === "partially" && (
                  <div className="mt-4 pl-4 border-l-2 border-action-primary bg-action-primary/5 p-3 rounded-lg">
                    <p className="text-sm text-text-muted mb-2">
                      What portion of the period was actually conducted?
                    </p>
                    <div className="flex gap-2">
                      {[25, 50, 75, 100].map((pct) => (
                        <label
                          key={pct}
                          className="flex items-center justify-center flex-1 min-w-0 border border-border rounded-lg p-2 text-sm font-medium transition-colors hover:bg-bg-elevated focus-within:ring-2 focus-within:ring-action-primary/50"
                        >
                          <input
                            type="radio"
                            name="portionConducted"
                            value={pct}
                            checked={formData.portionConducted === pct}
                            onChange={() =>
                              setField("portionConducted", pct)
                            }
                            className="peer sr-only"
                          />
                          <span className={`text-text-primary ${formData.portionConducted === pct ? "text-action-primary font-bold" : "text-text-secondary"}`}>
                            {pct}%
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                {formData.conducted === "different" && (
                  <div className="mt-4 pl-4 border-l-2 border-action-primary bg-action-primary/5 p-3 rounded-lg">
                    <p className="text-sm text-text-muted mb-2">
                      What activity took place instead?
                    </p>
                    <input
                      type="text"
                      className="w-full border rounded-lg p-2 text-sm"
                      value={formData.replacementActivity ?? ""}
                      onChange={(e) =>
                        setField("replacementActivity", e.target.value)
                      }
                      placeholder="Describe the replacement activity"
                    />
                  </div>
                )}
                {formData.conducted === "no" && (
                  <div className="mt-4 pl-4 border-l-2 border-action-primary bg-action-primary/5 p-3 rounded-lg">
                    <p className="text-sm text-text-muted mb-2">
                      Reason (if known)
                    </p>
                    <input
                      type="text"
                      className="w-full border rounded-lg p-2 text-sm"
                      value={formData.reasonNotConducted ?? ""}
                      onChange={(e) =>
                        setField("reasonNotConducted", e.target.value)
                      }
                      placeholder="e.g. faculty absent, holiday, exam duty"
                    />
                  </div>
                )}
              </div>
            )}

            {/* ===== Step: Teaching ratings ===== */}
            {currentStepId === "teaching" && !shouldSkipTeaching && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.teaching}
                  </legend>
                  <p className="text-xs text-text-muted mb-4">
                    How effectively was the class conducted?
                  </p>
                  <div className="space-y-3">
                    {TEACHING_FIELDS.map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <span className="text-xs font-medium text-text-secondary">
                          {label}
                        </span>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((rating) => (
                            <label
                              key={rating}
                              className="flex items-center justify-center w-6 h-6 rounded border cursor-pointer transition-all hover:bg-action-primary/10 focus-within:ring-2 focus-within:ring-action-primary/50"
                            >
                              <input
                                type="radio"
                                name={`teaching-${key}`}
                                value={rating}
                                checked={formData.teaching[key] === rating}
                                onChange={() => setTeachingRating(key, rating)}
                                className="peer sr-only"
                              />
                              <span
                                className={`text-xs font-medium ${
                                  formData.teaching[key] === rating
                                    ? "bg-action-primary text-white border-action-primary"
                                    : "text-text-muted border-border"
                                }`}
                              >
                                {rating}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {/* ===== Step: Activities ===== */}
            {currentStepId === "activities" && !shouldSkipActivities && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.activities}
                  </legend>
                  <p className="text-xs text-text-muted mb-4">
                    Select all that applied during this period.
                  </p>

                  <div className="mb-4">
                    <p className="text-xs font-medium text-text-secondary mb-2">
                      Teaching activities
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {TEACHING_ACTIVITIES.map((activity) => (
                        <label
                          key={activity}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer hover:bg-bg-elevated focus-within:ring-2 focus-within:ring-action-primary/50"
                        >
                          <input
                            type="checkbox"
                            value={activity}
                            checked={formData.activities.includes(activity)}
                            onChange={() => toggleActivity(activity)}
                            className="peer sr-only"
                          />
                          <span
                            className={`text-text-secondary ${formData.activities.includes(activity) ? "text-action-primary font-semibold border-action-primary bg-action-primary/10" : "text-text-muted border-border hover:text-text-primary"}`}
                          >
                            {activity}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="mb-4">
                    <p className="text-xs font-medium text-text-secondary mb-2">
                      Non-academic activities
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {NON_ACADEMIC_ACTIVITIES.map((activity) => (
                        <label
                          key={activity}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer hover:bg-bg-elevated focus-within:ring-2 focus-within:ring-action-primary/50"
                        >
                          <input
                            type="checkbox"
                            value={activity}
                            checked={formData.activities.includes(activity)}
                            onChange={() => toggleActivity(activity)}
                            className="peer sr-only"
                          />
                          <span
                            className={`text-text-secondary ${formData.activities.includes(activity) ? "text-action-primary font-semibold border-action-primary bg-action-primary/10" : "text-text-muted border-border hover:text-text-primary"}`}
                          >
                            {activity}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-text-secondary mb-2">
                      Classroom disruptions
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {CLASSROOM_DISRUPTIONS.map((activity) => (
                        <label
                          key={activity}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer hover:bg-bg-elevated focus-within:ring-2 focus-within:ring-action-primary/50"
                        >
                          <input
                            type="checkbox"
                            value={activity}
                            checked={formData.activities.includes(activity)}
                            onChange={() => toggleActivity(activity)}
                            className="peer sr-only"
                          />
                          <span
                            className={`text-text-secondary ${formData.activities.includes(activity) ? "text-action-primary font-semibold border-action-primary bg-action-primary/10" : "text-text-muted border-border hover:text-text-primary"}`}
                          >
                            {activity}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {formData.activities.some((a) =>
                    BEHAVIOUR_CONCERNS.includes(a)
                  ) && (
                    <div className="mt-4 pl-4 border-l-2 border-action-danger bg-action-danger/5 p-3 rounded-lg">
                      <p className="text-sm text-action-danger mb-2">
                        A behaviour concern was selected — consider reporting it as a serious incident
                        on the next step.
                      </p>
                    </div>
                  )}
                </fieldset>
              </div>
            )}

            {/* ===== Step: Learning outcome ===== */}
            {currentStepId === "learning" && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.learning}
                  </legend>
                  <div className="space-y-2">
                    {LEARNING_OPTIONS.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex items-center space-x-2 block"
                        htmlFor={`learning-${opt.value}`}
                      >
                        <input
                          id={`learning-${opt.value}`}
                          type="radio"
                          name="learning"
                          value={opt.value}
                          required
                          aria-required="true"
                          checked={formData.learning === opt.value}
                          onChange={() => setField("learning", opt.value)}
                        />
                        <span className="text-sm">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {/* ===== Step: Additional feedback ===== */}
            {currentStepId === "feedback" && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.feedback}
                  </legend>
                  <textarea
                    className="w-full border rounded-lg p-2 text-sm"
                    maxLength={500}
                    value={formData.additional}
                    onChange={(e) => setField("additional", e.target.value)}
                    placeholder="Any other comments or suggestions?"
                  />
                  <p className="text-xs text-text-muted mt-1">
                    {formData.additional.length}/500 characters
                  </p>
                </fieldset>
              </div>
            )}

            {/* ===== Step: Serious incident ===== */}
            {currentStepId === "incident" && (
              <div className="space-y-4">
                <fieldset className="border border-border rounded-lg p-3">
                  <legend className="font-medium text-text-default px-1">
                    {stepTitles.incident}
                  </legend>
                  <div className="space-y-2">
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="incident-no"
                        type="radio"
                        name="incident"
                        value="no"
                        required
                        aria-required="true"
                        checked={formData.incident === "no"}
                        onChange={() => setField("incident", "no")}
                      />
                      <span className="text-sm">No serious incident</span>
                    </label>
                    <label className="flex items-center space-x-2 block">
                      <input
                        id="incident-yes"
                        type="radio"
                        name="incident"
                        value="yes"
                        required
                        aria-required="true"
                        checked={formData.incident === "yes"}
                        onChange={() => setField("incident", "yes")}
                      />
                      <span className="text-sm">Yes, I want to report an incident</span>
                    </label>
                  </div>

                  {(formData.incident === "yes" ||
                    formData.activities.some((a) =>
                      BEHAVIOUR_CONCERNS.includes(a)
                    )) && (
                    <div className="mt-4 pl-4 border-l-2 border-action-danger bg-action-danger/5 p-3 rounded-lg">
                      <label className="block text-xs font-medium text-action-danger mb-1">
                        Describe the incident
                      </label>
                      <textarea
                        className="w-full border rounded-lg p-2 text-sm"
                        maxLength={1000}
                        value={formData.incidentDescription ?? ""}
                        onChange={(e) =>
                          setField("incidentDescription", e.target.value)
                        }
                        placeholder="Who was involved, what happened, and any evidence."
                      />
                    </div>
                  )}

                  <p className="text-xs text-text-muted mt-2 mb-3">
                    Routine feedback is anonymous to teaching staff. Serious complaints are handled
                    confidentially by grievance officers.
                  </p>
                </fieldset>
              </div>
            )}
          </DashSurface>

          {/* Navigation */}
          <div className="mt-8 flex items-center justify-between gap-3">
            {visibleStepIds.indexOf(currentStepId) > 0 && (
              <Button variant="secondary" onClick={goPrev} disabled={isSubmitting}>
                <ChevronLeft className="w-4 h-4 mr-2" /> Back
              </Button>
            )}
            <span className="text-[11px] font-medium text-text-muted ml-auto hidden sm:block">
              {Math.round(progress * 100)}% complete
            </span>
            <Button
              onClick={goNext}
              disabled={!canProceed() || isSubmitting}
              loading={isSubmitting}
            >
              {visibleStepIds.indexOf(currentStepId) === visibleStepIds.length - 1 ? (
                "Submit Feedback"
              ) : (
                <>
                  Next <ChevronRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function fmtsubtitle(): string {
  return `${PERIOD.section} · ${PERIOD.scheduled} · ${PERIOD.date}`;
}
