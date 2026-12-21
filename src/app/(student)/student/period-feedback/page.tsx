"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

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

const TEACHING_FIELDS: { key: keyof FormData["teaching"]; label: string }[] = [
  { key: "clarity", label: "Teaching clarity" },
  { key: "engagement", label: "Teaching engagement" },
  { key: "time", label: "Time utilization" },
  { key: "interaction", label: "Interaction & doubt clarification" },
];

const LEARNING_OPTIONS: { value: FormData["learning"]; label: string }[] = [
  { value: "yes", label: "Yes, I understood the topic" },
  { value: "partially", label: "I understood partially" },
  { value: "no", label: "I didn't understand" },
  { value: "no-teaching", label: "No meaningful teaching occurred" },
  { value: "na", label: "Not applicable" },
];

export default function Page() {
  const [formData, setFormData] = useState<FormData>({
    conducted: "yes",
    teaching: { clarity: 3, engagement: 3, time: 3, interaction: 3 },
    activities: [],
    learning: "yes",
    incident: "no",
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

  // Visible step order respects conditional skipping.
  const teachingAndActivities: Array<"teaching" | "activities"> = shouldSkipTeaching
    ? []
    : ["teaching", "activities"];

  const visibleStepIds: Array<"conducted" | "teaching" | "activities" | "learning" | "feedback" | "incident"> = [
    "conducted",
    ...teachingAndActivities,
    "learning",
    "feedback",
    "incident",
  ];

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
    if (stepIndex < visibleStepIds.length - 1) {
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

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
      {/* Submission success / error overlay */}
      {submissionState === "success" && (
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 className="w-8 h-8 text-green-600" />
            <h2 className="text-xl font-semibold">Feedback submitted</h2>
          </div>
          <p className="text-text-secondary mb-4">
            Thank you — your period feedback has been recorded.
          </p>
          <button
            className="btn-primary"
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
          </button>
          &nbsp;
          <a href="/student/dashboard" className="text-sm underline">
            Return to dashboard
          </a>
        </div>
      )}
      {submissionState === "error" && (
        <div className="border rounded-lg p-6 bg-white shadow-sm border-red-200 bg-red-50">
          <div className="flex items-center gap-3 mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
            <h2 className="text-xl font-semibold">Submission failed</h2>
          </div>
          <p className="text-red-700 mb-3">{submitError}</p>
          <button className="btn-primary" onClick={() => setSubmissionState("idle")}>
            Try again
          </button>
        </div>
      )}

      {submissionState === "idle" && (
        <>
          <h1 className="text-2xl font-bold mb-2">Period Feedback</h1>
          <p className="text-sm text-text-muted mb-6">
            Rate each scheduled class. One submission per student per period.
          </p>

          {/* Progress indicator */}
          <div className="mb-6">
            <div className="flex items-center gap-1 mb-2">
              {visibleStepIds.map((id, i) => (
                <div key={id} className="flex items-center gap-1">
                  <span className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-medium ${
                    i <= visibleStepIds.indexOf(currentStepId)
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "bg-white border-gray-300 text-gray-500"
                  }`}>
                    {i + 1}
                  </span>
                  {i < visibleStepIds.length - 1 && (
                    <span className={`w-4 h-px ${
                      i < visibleStepIds.indexOf(currentStepId)
                        ? "bg-blue-600"
                        : "bg-gray-300"
                    }`} />
                  )}
                </div>
              ))}
            </div>
            <p className="text-sm text-text-muted">
              {currentStepId} step of {visibleStepIds.length}
            </p>
          </div>

          <div className="border rounded-lg p-6 bg-white shadow-sm">
            <h2 className="text-xl font-semibold mb-2">
              {PERIOD.subject} — Section {PERIOD.section}
            </h2>
            <p className="text-text-secondary mb-6">
              {PERIOD.date} · {PERIOD.scheduled}
            </p>

            {/* ===== Step: Conducted? ===== */}
            {currentStepId === "conducted" && (
              <div className="mb-6">
                <h3 className="font-medium mb-3">
                  {stepTitles.conducted}
                </h3>
                <fieldset className="border border-gray-200 rounded-lg p-3 mb-4">
                  <legend className="font-medium text-text-default">{stepTitles.conducted}</legend>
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
                  <div className="mt-4 pl-8 border-l-2 border-gray-200 bg-gray-50 p-3 rounded">
                    <p className="text-sm text-text-muted mb-2">
                      What portion of the period was actually conducted?
                    </p>
                    {[25, 50, 75, 100].map((pct) => (
                      <label key={pct} className="flex items-center space-x-2 text-sm">
                        <input
                          type="radio"
                          name="portion"
                          value={pct}
                          checked={formData.portionConducted === pct}
                          onChange={() =>
                            setField("portionConducted", pct)
                          }
                        />
                        {pct}%
                      </label>
                    ))}
                  </div>
                )}
                {formData.conducted === "different" && (
                  <div className="mt-4 pl-8 border-l-2 border-gray-200 bg-gray-50 p-3 rounded">
                    <label className="block text-sm text-text-muted mb-1">
                      What replaced the lecture?
                    </label>
                    <input
                      type="text"
                      className="w-full border rounded-md p-2"
                      value={formData.replacementActivity ?? ""}
                      onChange={(e) =>
                        setField("replacementActivity", e.target.value)
                      }
                      placeholder="e.g. guest talk, lab session, revision"
                    />
                  </div>
                )}
                {formData.conducted === "no" && (
                  <div className="mt-4 pl-8 border-l-2 border-gray-200 bg-gray-50 p-3 rounded">
                    <label className="block text-sm text-text-muted mb-1">
                      Reason (if known)
                    </label>
                    <input
                      type="text"
                      className="w-full border rounded-md p-2"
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
              <div className="mb-6">
                <h3 className="font-medium mb-3">
                  {stepTitles.teaching}
                </h3>
                <p className="text-sm text-text-muted mb-4">
                  How effectively was the class conducted?
                </p>
                <div className="space-y-4">
                  {TEACHING_FIELDS.map(({ key, label }) => (
                    <div key={key} className="mb-2">
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">{label}</span>
                      </div>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((rating) => (
                          <label key={rating} className="flex items-center gap-1 text-sm">
                            <input
                              type="radio"
                              name={`teaching-${key}`}
                              value={rating}
                              checked={formData.teaching[key] === rating}
                              onChange={() =>
                                setTeachingRating(key, rating)
                              }
                            />
                            {rating}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ===== Step: Activities ===== */}
            {currentStepId === "activities" && !shouldSkipActivities && (
              <div className="mb-6">
                <h3 className="font-medium mb-3">
                  {stepTitles.activities}
                </h3>
                <p className="text-sm text-text-muted mb-4">
                  Select all applicable activities. Positive and negative activities can coexist.
                </p>

                <div className="mb-4">
                  <p className="text-sm font-medium mb-2">Teaching activities</p>
                  <div className="flex flex-wrap gap-2">
                    {TEACHING_ACTIVITIES.map((activity) => (
                      <label key={activity} className="flex items-center gap-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          value={activity}
                          checked={formData.activities.includes(activity)}
                          onChange={() => toggleActivity(activity)}
                        />
                        {activity}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <p className="text-sm font-medium mb-2">Non-academic activities</p>
                  <div className="flex flex-wrap gap-2">
                    {NON_ACADEMIC_ACTIVITIES.map((activity) => (
                      <label key={activity} className="flex items-center gap-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          value={activity}
                          checked={formData.activities.includes(activity)}
                          onChange={() => toggleActivity(activity)}
                        />
                        {activity}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <p className="text-sm font-medium mb-2">Teaching concerns</p>
                  <div className="flex flex-wrap gap-2">
                    {TEACHING_CONCERNS.map((activity) => (
                      <label key={activity} className="flex items-center gap-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          value={activity}
                          checked={formData.activities.includes(activity)}
                          onChange={() => toggleActivity(activity)}
                        />
                        {activity}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <p className="text-sm font-medium mb-2">Classroom disruptions</p>
                  <div className="flex flex-wrap gap-2">
                    {CLASSROOM_DISRUPTIONS.map((activity) => (
                      <label key={activity} className="flex items-center gap-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          value={activity}
                          checked={formData.activities.includes(activity)}
                          onChange={() => toggleActivity(activity)}
                        />
                        {activity}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <p className="text-sm font-medium mb-2">Behaviour concerns</p>
                  <div className="flex flex-wrap gap-2">
                    {BEHAVIOUR_CONCERNS.map((activity) => (
                      <label key={activity} className="flex items-center gap-1 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          value={activity}
                          checked={formData.activities.includes(activity)}
                          onChange={() => toggleActivity(activity)}
                        />
                        {activity}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ===== Step: Learning outcome ===== */}
            {currentStepId === "learning" && (
              <div className="mb-6">
                <fieldset className="border border-gray-200 rounded-lg p-3 mb-4">
                  <legend className="font-medium text-text-default">{stepTitles.learning}</legend>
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
              <div className="mb-6">
                <h3 className="font-medium mb-3">
                  {stepTitles.feedback}
                </h3>
                <textarea
                  className="w-full border rounded-md p-2"
                  rows={4}
                  maxLength={500}
                  value={formData.additional}
                  onChange={(e) => setField("additional", e.target.value)}
                  placeholder="Any other comments or suggestions?"
                />
                <p className="text-xs text-text-muted mt-1">
                  {formData.additional.length}/500 characters
                </p>
              </div>
            )}

            {/* ===== Step: Serious incident ===== */}
            {currentStepId === "incident" && (
              <div className="mb-6">
                <h3 className="font-medium mb-3">
                  {stepTitles.incident}
                </h3>
                <p className="text-sm text-text-muted mb-3">
                  Routine feedback is anonymous to teaching staff. Serious complaints are handled
                  confidentially by grievance officers.
                </p>
                <label className="flex items-center space-x-2 mb-2 block">
                  <input
                    type="radio"
                    name="incident"
                    value="no"
                    checked={formData.incident === "no"}
                    onChange={() => setField("incident", "no")}
                  />
                  <span>No serious incident</span>
                </label>
                <label className="flex items-center space-x-2 mb-2 block">
                  <input
                    type="radio"
                    name="incident"
                    value="yes"
                    checked={formData.incident === "yes"}
                    onChange={() => setField("incident", "yes")}
                  />
                  <span>Yes, I want to report an incident</span>
                </label>

                {(formData.incident === "yes" ||
                  formData.activities.some((a) =>
                    BEHAVIOUR_CONCERNS.includes(a)
                  )) && (
                  <div className="mt-4 pl-8 border-l-2 border-gray-200 bg-gray-50 p-3 rounded">
                    <label className="block text-sm text-text-muted mb-1">
                      Describe the incident
                    </label>
                    <textarea
                      className="w-full border rounded-md p-2"
                      rows={4}
                      maxLength={1000}
                      value={formData.incidentDescription ?? ""}
                      onChange={(e) =>
                        setField("incidentDescription", e.target.value)
                      }
                      placeholder="Who was involved, what happened, and any evidence."
                    />
                  </div>
                )}
              </div>
            )}

            {/* Navigation */}
            <div className="mt-8 flex items-center justify-between gap-3">
              {visibleStepIds.indexOf(currentStepId) > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={goPrev}
                  disabled={isSubmitting}
                >
                  <ChevronLeft className="w-4 h-4 mr-2" /> Back
                </button>
              )}
              <span className="text-xs text-text-muted ml-auto hidden sm:block">
                {Math.round(progress * 100)}% complete
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={goNext}
                disabled={!canProceed() || isSubmitting}
              >
                {visibleStepIds.indexOf(currentStepId) ===
                visibleStepIds.length - 1 ? (
                  <>
                    <Loader2
                      className={`w-4 h-4 mr-2 animate-spin ${
                        isSubmitting ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    Submit Feedback
                  </>
                ) : (
                  <>
                    Next <ChevronRight className="w-4 h-4 ml-2" />
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
