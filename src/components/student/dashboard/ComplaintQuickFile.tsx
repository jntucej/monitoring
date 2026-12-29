"use client";

/**
 * ComplaintQuickFile — a compact "raise a complaint" widget for the student
 * dashboard. The full complaints subsystem lives at /student/complaints;
 * this is the quick-file lane: category + title + description + optional
 * anonymous flag, POSTed to /api/complaints. On success it shows the
 * complaint number and links to the tracking page.
 *
 * Rendered inside a WidgetBoundary so a complaints failure never takes down
 * the dashboard grid around it.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import {
  AlertCircle,
  Check,
  Loader2,
  MessageSquareWarning,
} from "lucide-react";

interface Category {
  code: string;
  name: string;
  domain: string;
  description?: string | null;
}

export function ComplaintQuickFile() {
  const user = useAuthStore((s) => s.user);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryCode, setCategoryCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [priority, setPriority] = useState<
    "low" | "medium" | "high" | "critical"
  >("medium");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    fetch("/api/complaints/categories", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((b) => {
        if (cancelled) return;
        const list = (b?.data?.categories ?? b?.categories ?? []) as Category[];
        setCategories(list);
        if (list.length > 0 && !categoryCode) setCategoryCode(list[0].code);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load complaint categories.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const submit = useCallback(async () => {
    if (!categoryCode || !title.trim() || !description.trim() || submitting)
      return;
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          categoryCode,
          title: title.trim(),
          description: description.trim(),
          priority,
          isAnonymous: anonymous,
        }),
      });
      const j = await res.json();
      if (j.success) {
        const cmpNum = j.data?.complaintNumber ?? j.data?.number ?? "";
        setResult({
          ok: true,
          text: cmpNum
            ? `Filed as ${cmpNum} — track it on the Complaints page.`
            : "Filed — track it on the Complaints page.",
        });
        setTitle("");
        setDescription("");
        setAnonymous(false);
      } else {
        setResult({
          ok: false,
          text: j?.error?.message ?? "Could not file the complaint.",
        });
      }
    } catch {
      setResult({ ok: false, text: "Network error — try again." });
    } finally {
      setSubmitting(false);
    }
  }, [categoryCode, title, description, anonymous, priority, submitting]);

  return (
    <div className="surface-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
            <MessageSquareWarning className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-text-primary">
              Raise a complaint
            </p>
            <p className="text-[11px] text-text-muted">
              Routes to the right office with an SLA clock.
            </p>
          </div>
        </div>
        <a
          href="/student/complaints"
          className="text-[11px] font-medium text-action-primary hover:underline"
        >
          All complaints →
        </a>
      </div>

      {loadError && (
        <div className="flex items-center gap-1.5 text-xs text-amber-600">
          <AlertCircle className="h-3.5 w-3.5" /> {loadError}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <select
          value={categoryCode}
          onChange={(e) => setCategoryCode(e.target.value)}
          className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
        >
          {categories.length === 0 && <option value="">Loading…</option>}
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.domain})
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as typeof priority)}
          className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        placeholder="Short title"
        className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        maxLength={5000}
        placeholder="What happened? (details help routing + SLA)"
        className="w-full resize-none rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
      />

      <label className="flex items-center gap-1.5 text-[11px] text-text-muted">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(e) => setAnonymous(e.target.checked)}
          className="rounded border-border"
        />
        Keep anonymous
      </label>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={
          submitting || !categoryCode || !title.trim() || !description.trim()
        }
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-action-primary py-2 text-xs font-semibold text-white disabled:opacity-40"
      >
        {submitting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Check className="h-3.5 w-3.5" />
        )}
        {submitting ? "Filing…" : "File complaint"}
      </button>

      {result && (
        <p
          className={`text-xs font-medium ${result.ok ? "text-emerald-600" : "text-rose-600"}`}
        >
          {result.text}
        </p>
      )}
    </div>
  );
}
