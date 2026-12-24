"use client";

import { useEffect, useState, use } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { scanInspection } from "@/components/shared/inspectionModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { ChevronLeft, Loader2 } from "lucide-react";

interface ScanModel {
  id: string;
  roll: string | null;
  name: string | null;
  person_type: string | null;
  direction: string;
  reason: string | null;
  location_id: string | null;
  location_name: string | null;
  timestamp: string;
  scan_type: string | null;
  is_correction: boolean | null;
  review_status?: string | null;
  review_assigned_to?: string | null;
  review_resolved_by?: string | null;
  review_resolved_at?: string | null;
  review_root_cause?: string | null;
  operator_name?: string | null;
  correction_reason?: string | null;
}

const REVIEW_FLOW: Array<{ key: string; label: string }> = [
  { key: "open", label: "Detected" },
  { key: "reviewed", label: "Reviewed" },
  { key: "assigned", label: "Assigned" },
  { key: "investigating", label: "Investigating" },
  { key: "resolved", label: "Resolved" },
];

export default function ExceptionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<ScanModel | null>(null);
  const [id, setId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [assignee, setAssignee] = useState("");
  const [assigneeLabel, setAssigneeLabel] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [assignQuery, setAssignQuery] = useState("");
  const [assignCandidates, setAssignCandidates] = useState<Array<{ id: string; name: string; role?: string }>>([]);

  const reviewStatus = record?.review_status ?? "open";
  const openish = ["open", "reviewed", "assigned", "investigating"].includes(reviewStatus);

  // Debounced assignee search over the real user directory.
  useEffect(() => {
    const q = assignQuery.trim();
    if (q.length < 2) {
      setAssignCandidates([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}&limit=8`, {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        const json = await res.json();
        const users = Array.isArray(json?.data?.users) ? json.data.users : [];
        setAssignCandidates(
          users.map((u: { id: string; name?: string; role?: string }) => ({
            id: u.id,
            name: u.name ?? u.id,
            role: u.role,
          })),
        );
      } catch {
        setAssignCandidates([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [assignQuery]);

  const doAction = async (action: "review" | "assign" | "escalate" | "resolve") => {
    setBusy(action);
    try {
      const res = await fetch(`/api/admin/exceptions/${id}`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          assigneeId: action === "assign" ? assignee || undefined : undefined,
          rootCause: action === "resolve" ? rootCause || undefined : undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        addToast({ variant: "success", title: `${action[0].toUpperCase() + action.slice(1)} recorded`, message: "Exception state updated and audit-logged." });
        setAssignee("");
        setRootCause("");
        const reload = await fetch(`/api/admin/exceptions/${id}`, { headers: getAuthHeaders(), cache: "no-store" });
        const j2 = await reload.json();
        setRecord(j2?.data ?? record);
      } else {
        addToast({ variant: "error", title: `${action} failed`, message: json?.error?.message ?? `HTTP ${res.status}` });
      }
    } catch (err) {
      addToast({ variant: "error", title: `${action} failed`, message: err instanceof Error ? err.message : "Network error" });
    } finally {
      setBusy(null);
    }
  };

  const stepIndex = REVIEW_FLOW.findIndex((s) => s.key === reviewStatus);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const p = await params;
      if (!cancelled) setId(p.id);
    })();
    return () => { cancelled = true; };
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/admin/exceptions/${id}`, {
          headers: await getAuthHeaders(),
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 404) throw new Error("Exception not found");
          throw new Error(`Failed to load exception (${res.status})`);
        }
        const json = await res.json();
        if (!cancelled) {
          setRecord(json?.data ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load exception");
          addToast({
            title: "Error",
            message: err instanceof Error ? err.message : "Failed to load exception",
            variant: "error",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, addToast]);

  const inspection = record ? scanInspection(record) : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
        <DrillDownNav links={[ { href: "/admin/exceptions", label: "Exceptions" } ]} />
        <div className="flex items-center justify-center h-64">
          <Loader2 className="size-6 animate-spin text-action-primary" />
        </div>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
        <DrillDownNav links={[ { href: "/admin/exceptions", label: "Exceptions" } ]} />
        <div className="max-w-xl mx-auto rounded-3xl border border-border bg-bg-elevated p-8 shadow-sm">
          <h2 className="text-lg font-bold text-text-primary mb-2">
            {error === "Exception not found" ? "Exception not found" : "Failed to load exception"}
          </h2>
          <p className="text-xs text-text-muted mb-6">{error}</p>
          <button
            onClick={() => window.location.href = "/admin/exceptions"}
            className="inline-flex items-center gap-1.5 rounded-full bg-action-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to exceptions
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
      <DrillDownNav links={[
        { href: "/admin/exceptions", label: "Exceptions" },
        { href: `/admin/exceptions/${id}`, label: "Detail" },
      ]} />

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose={`Scan exception detail for ${record.name ?? record.roll ?? "unknown person"}`}
        why="Review the full scan record, reason, gate, and resolution state. Resolve or escalate from here."
        contextLabel={`Scan #${id}`}
        statusSummary="Exception review detail"
        primaryAction={{ label: "Back to exceptions", href: "/admin/exceptions" }}
      />
      <PageHeader
        title="Exception detail"
        subtitle={`Scan #${id} — ${record.name || "—"}${record.roll ? ` (${record.roll})` : ""}`}
        onRefresh={() => window.location.reload()}
      />

      {/* Review workflow — persisted on gate_exceptions via POST /api/admin/exceptions/[id] */}
      <div className="rounded-2xl border border-border bg-bg-elevated p-4 md:p-5 mb-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-semibold text-text-primary">Review workflow</h3>
          <span
            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
              reviewStatus === "resolved"
                ? "bg-emerald-500/15 text-action-success"
                : openish
                  ? "bg-amber-500/15 text-action-warning"
                  : "bg-bg-surface text-text-muted"
            }`}
          >
            {REVIEW_FLOW.find((s) => s.key === reviewStatus)?.label ?? reviewStatus}
          </span>
        </div>

        {/* Stepper: Detected → Reviewed → Assigned → Investigating → Resolved */}
        <ol className="flex flex-wrap items-center gap-1.5 mb-4" aria-label="Workflow progress">
          {REVIEW_FLOW.map((s, i) => {
            const done = i <= stepIndex;
            const active = i === stepIndex;
            return (
              <li key={s.key} className="flex items-center gap-1.5">
                <span
                  className={`size-2 rounded-full ${
                    done ? "bg-action-success" : active ? "bg-action-warning" : "bg-bg-surface border border-border"
                  }`}
                />
                <span className={`text-xs ${done ? "text-text-primary" : "text-text-muted"}`}>{s.label}</span>
                {i < REVIEW_FLOW.length - 1 && <span className="text-text-muted/40 text-xs">→</span>}
              </li>
            );
          })}
        </ol>

        {(record.review_root_cause || record.review_resolved_at || record.review_assigned_to) && (
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4 text-xs">
            {record.review_assigned_to && (
              <div>
                <dt className="text-text-muted">Assigned to</dt>
                <dd className="text-text-primary font-mono mt-0.5">{record.review_assigned_to}</dd>
              </div>
            )}
            {record.review_root_cause && (
              <div>
                <dt className="text-text-muted">Root cause</dt>
                <dd className="text-text-primary mt-0.5">{record.review_root_cause}</dd>
              </div>
            )}
            {record.review_resolved_at && (
              <div>
                <dt className="text-text-muted">Resolved</dt>
                <dd className="text-text-primary mt-0.5">{new Date(record.review_resolved_at).toLocaleString("en-IN")}</dd>
              </div>
            )}
          </dl>
        )}

        {openish ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {reviewStatus === "open" && (
                <button
                  type="button"
                  onClick={() => doAction("review")}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
                >
                  Mark reviewed {busy === "review" && "…"}
                </button>
              )}
              {reviewStatus !== "investigating" && (
                <button
                  type="button"
                  onClick={() => doAction("escalate")}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-action-warning hover:bg-amber-500/20 disabled:opacity-50"
                >
                  Escalate {busy === "escalate" && "…"}
                </button>
              )}
              <button
                type="button"
                onClick={() => doAction("resolve")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Resolve {busy === "resolve" && "…"}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-text-muted" htmlFor="assignee-search">
                  Assignee (search by name)
                </label>
                <input
                  id="assignee-search"
                  value={assignQuery}
                  onChange={(e) => {
                    setAssignQuery(e.target.value);
                    // Typing clears the previously picked candidate so the
                    // label can't drift out of sync with the uuid.
                    setAssignee("");
                    setAssigneeLabel("");
                  }}
                  placeholder="Type a name…"
                  autoComplete="off"
                  className="mt-1 w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
                {assignCandidates.length > 0 && (
                  <ul className="mt-1 max-h-32 overflow-y-auto rounded-lg border border-border bg-bg-base divide-y divide-border">
                    {assignCandidates.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignee(c.id);
                            setAssigneeLabel(`${c.name}${c.role ? ` (${c.role})` : ""}`);
                            setAssignCandidates([]);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-xs text-text-primary hover:bg-bg-elevated flex items-center justify-between gap-2"
                        >
                          <span>{c.name}</span>
                          <span className="text-text-muted">{c.role}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {assigneeLabel && (
                  <p className="mt-1 text-[11px] text-action-success">Selected: {assigneeLabel}</p>
                )}
              </div>
              <label className="text-xs text-text-muted">
                Root cause / resolution note
                <input
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  placeholder="e.g. gate reader offline, entry corrected manually"
                  className="mt-1 w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => doAction("assign")}
              disabled={busy !== null || !assignee.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
            >
              Assign to user {busy === "assign" && "…"}
            </button>
          </div>
        ) : (
          <p className="text-xs text-text-muted">
            This exception is {reviewStatus === "resolved" ? "resolved" : "in a terminal state"} — further workflow actions are locked. Open the audit trail for the full history.
          </p>
        )}
      </div>

      <EntityInspector
        inspection={inspection!}
        onClose={() => {
          window.location.href = "/admin/exceptions";
        }}
        onBack={() => {
          window.location.href = "/admin/exceptions";
        }}
      />
    </div>
  );
}
