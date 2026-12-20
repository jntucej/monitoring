"use client";

import { useState } from "react";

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

  const [showIncidentDetails, setShowIncidentDetails] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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

  const submit = () => {
    // Prototype: no backend call.
    setSubmitted(true);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-6 bg-gray-50 min-h-screen">
      <h1 className="text-2xl font-bold mb-4">Period Feedback</h1>
      <p className="text-sm text-text-muted mb-6">
        Rate each scheduled class. One submission per student per period.
      </p>

      {submitted ? (
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h2 className="text-xl font-semibold mb-4">Thank you!</h2>
          <p className="text-text-secondary">
            Your feedback has been submitted. You can view your submission
            history in the “My submissions” section.
          </p>
        </div>
      ) : (
        <div className="border rounded-lg p-6 bg-white shadow-sm">
          <h2 className="text-xl font-semibold mb-4">
            {PERIOD.subject} — Section {PERIOD.section}
          </h2>
          <p className="text-text-secondary mb-2">
            {PERIOD.date} · {PERIOD.scheduled}
          </p>

          {/* Step 1: Conducted? */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">01 — Was the scheduled class conducted?</h3>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="conducted"
                value="yes"
                checked={formData.conducted === "yes"}
                onChange={() => setConducted("yes")}
                className="radio"
              />
              <span>Yes, class was conducted</span>
            </label>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="conducted"
                value="partially"
                checked={formData.conducted === "partially"}
                onChange={() => setConducted("partially")}
                className="radio"
              />
              <span>Partially conducted</span>
            </label>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="conducted"
                value="no"
                checked={formData.conducted === "no"}
                onChange={() => setConducted("no")}
                className="radio"
              />
              <span>No, class was not conducted</span>
            </label>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="conducted"
                value="different"
                checked={formData.conducted === "different"}
                onChange={() => setConducted("different")}
                className="radio"
              />
              <span>Different activity took place</span>
            </label>
          </div>

          {/* Step 2: Teaching ratings (shown if a class was conducted) */}
          {hasConducted && (
            <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
              <h3 className="font-medium mb-3">02 — Rate the teaching</h3>
              <p className="text-sm text-text-muted mb-3">
                How effectively was the class conducted?
              </p>
              <div className="space-y-2">
                <label className="block">
                  <span className="text-sm font-medium">Clarity</span>
                  <div className="flex gap-4 mt-1">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label key={rating} className="flex items-center gap-1 text-sm">
                        <input
                          type="radio"
                          name="clarity"
                          value={rating}
                          checked={formData.teaching.clarity === rating}
                          onChange={() => setTeachingRating("clarity", rating)}
                        />
                        {rating}
                      </label>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="text-sm font-medium">Engagement</span>
                  <div className="flex gap-4 mt-1">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label key={rating} className="flex items-center gap-1 text-sm">
                        <input
                          type="radio"
                          name="engagement"
                          value={rating}
                          checked={formData.teaching.engagement === rating}
                          onChange={() => setTeachingRating("engagement", rating)}
                        />
                        {rating}
                      </label>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="text-sm font-medium">Time utilization</span>
                  <div className="flex gap-4 mt-1">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label key={rating} className="flex items-center gap-1 text-sm">
                        <input
                          type="radio"
                          name="time"
                          value={rating}
                          checked={formData.teaching.time === rating}
                          onChange={() => setTeachingRating("time", rating)}
                        />
                        {rating}
                      </label>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="text-sm font-medium">Interaction &amp; doubt clarification</span>
                  <div className="flex gap-4 mt-1">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label key={rating} className="flex items-center gap-1 text-sm">
                        <input
                          type="radio"
                          name="interaction"
                          value={rating}
                          checked={formData.teaching.interaction === rating}
                          onChange={() => setTeachingRating("interaction", rating)}
                        />
                        {rating}
                      </label>
                    ))}
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Step 3: Activities (shown if a class was conducted) */}
          {hasConducted && (
            <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
              <h3 className="font-medium mb-3">03 — What happened during this period?</h3>
              <p className="text-sm text-text-muted mb-3">
                Select all applicable activities. Positive and negative activities can coexist.
              </p>

              <p className="text-sm font-medium mb-1">Teaching activities</p>
              <div className="flex flex-wrap gap-4 mb-2">
                {TEACHING_ACTIVITIES.map((activity) => (
                  <label key={activity} className="flex items-center gap-1 text-sm">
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

              <p className="text-sm font-medium mb-1">Non-academic activities</p>
              <div className="flex flex-wrap gap-4 mb-2">
                {NON_ACADEMIC_ACTIVITIES.map((activity) => (
                  <label key={activity} className="flex items-center gap-1 text-sm">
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

              <p className="text-sm font-medium mb-1">Teaching concerns</p>
              <div className="flex flex-wrap gap-4 mb-2">
                {TEACHING_CONCERNS.map((activity) => (
                  <label key={activity} className="flex items-center gap-1 text-sm">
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

              <p className="text-sm font-medium mb-1">Classroom disruptions</p>
              <div className="flex flex-wrap gap-4 mb-2">
                {CLASSROOM_DISRUPTIONS.map((activity) => (
                  <label key={activity} className="flex items-center gap-1 text-sm">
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

              <p className="text-sm font-medium mb-1">Behaviour concerns</p>
              <div className="flex flex-wrap gap-4">
                {BEHAVIOUR_CONCERNS.map((activity) => (
                  <label key={activity} className="flex items-center gap-1 text-sm">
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
          )}

          {/* Step 4: Learning outcome */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">04 — Did you learn something useful?</h3>
            <div className="space-y-2">
              {LEARNING_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex items-center space-x-2">
                  <input
                    type="radio"
                    name="learning"
                    value={opt.value}
                    checked={formData.learning === opt.value}
                    onChange={() => setLearning(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Step 5: Additional feedback */}
          <div className="mb-6 border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">05 — Additional feedback</h3>
            <textarea
              className="w-full border rounded-md p-2"
              rows={4}
              value={formData.additional}
              onChange={(e) => setAdditional(e.target.value)}
              placeholder="Any other comments or suggestions?"
            />
          </div>

          {/* Step 6: Serious incident */}
          <div className="border-t border-gray-200 pt-6 pb-6">
            <h3 className="font-medium mb-3">06 — Was there a serious incident?</h3>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="incident"
                value="no"
                checked={formData.incident === "no"}
                onChange={() => setIncident("no")}
              />
              <span>No serious incident</span>
            </label>
            <label className="flex items-center space-x-2">
              <input
                type="radio"
                name="incident"
                value="yes"
                checked={formData.incident === "yes"}
                onChange={() => setIncident("yes")}
              />
              <span>Yes, I want to report an incident</span>
            </label>

            {requiresIncident && formData.incident === "yes" && showIncidentDetails && (
              <div className="mt-3">
                <h4 className="font-medium mb-2">Please describe the incident:</h4>
                <textarea
                  className="w-full border rounded-md p-2"
                  rows={4}
                  value={formData.additional}
                  onChange={(e) => setAdditional(e.target.value)}
                  placeholder="Describe the incident, including who was involved, what happened, and any evidence."
                />
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={submit}
          >
            Submit Feedback
          </button>
        </div>
      )}
    </div>
  );
}
