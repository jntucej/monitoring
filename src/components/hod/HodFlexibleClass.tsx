"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { Clock, Check, X } from "lucide-react";

interface FlexReq {
  id: string;
  type: string;
  class_id: string;
  session_date: string;
  period_no: number;
  approval_state: string;
  reason?: string;
}

export function HodFlexibleClass() {
  const [deciding, setDeciding] = useState<string | null>(null);
  // The flexible-class endpoint is per-id (PATCH). For an overview we list pending
  // via a separate query — here we expose a lookup by id + approve/reject actions.
  const [lookupId, setLookupId] = useState("");
  const [loaded, setLoaded] = useState<FlexReq | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!lookupId.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/hod/flexible-class/${encodeURIComponent(lookupId.trim())}`, {
        headers: { ...getAuthHeaders() },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) setLoaded(json.data ?? null);
      else setLoaded(null);
    } catch {
      setLoaded(null);
    } finally {
      setLoading(false);
    }
  };

  const decide = async (action: "approve" | "reject") => {
    if (!loaded) return;
    setDeciding(loaded.id);
    try {
      const res = await fetch(`/api/hod/flexible-class/${encodeURIComponent(loaded.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action, reason: "HOD sign-off" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Decision failed");
        return;
      }
      setLoaded((prev) => prev ? { ...prev, approval_state: action === "approve" ? "approved" : "rejected" } : null);
    } catch {
      alert("Decision failed");
    } finally {
      setDeciding(null);
    }
  };

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <Clock className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-text-primary">Flexible Class Requests</h2>
      </header>
      <p className="text-xs text-text-muted">
        Approve or reject flexible class requests (reschedule / substitute). Extra classes are
        auto-approved; reschedule and substitute need HOD sign-off.
      </p>

      <div className="flex gap-2">
        <input
          className="flex-1 rounded border border-input bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          value={lookupId}
          onChange={(e) => setLookupId(e.target.value)}
          placeholder="Flexible request ID"
        />
        <button
          onClick={load}
          disabled={loading || !lookupId.trim()}
          className="rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-50 hover:bg-indigo-700 disabled:cursor-not-allowed"
        >
          {loading ? "Loading…" : "Lookup"}
        </button>
      </div>

      {loaded && (
        <div className="rounded-lg border border-border p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium">{loaded.type}</span>
            <span
              className={
                "rounded-full px-1.5 py-0.5 text-xs uppercase font-semibold " +
                (loaded.approval_state === "approved"
                  ? "bg-emerald-100 text-emerald-700"
                  : loaded.approval_state === "rejected"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-amber-100 text-amber-700")
              }
            >
              {loaded.approval_state}
            </span>
          </div>
          <div className="text-xs text-text-muted">
            Class {loaded.class_id} · Period {loaded.period_no} · {loaded.session_date}
          </div>
          {loaded.reason && <div className="text-xs text-text-muted">Reason: {loaded.reason}</div>}
          {loaded.approval_state === "pending" && (
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => decide("approve")}
                disabled={deciding === loaded.id}
                className="rounded bg-emerald-600 px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-emerald-700 disabled:cursor-not-allowed"
              >
                {deciding === loaded.id ? "Approving…" : <><Check className="h-3 w-3 inline" /> Approve</>}
              </button>
              <button
                onClick={() => decide("reject")}
                disabled={deciding === loaded.id}
                className="rounded bg-rose-600 px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-rose-700 disabled:cursor-not-allowed"
              >
                {deciding === loaded.id ? "Rejecting…" : <><X className="h-3 w-3 inline" /> Reject</>}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
