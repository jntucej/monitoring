"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Shield, XCircle, RefreshCw, Ban } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type { ApprovalRequest } from "@/lib/cejos/contracts";
import {
  CejosSpinner,
  ErrorNotice,
  MockNotice,
} from "@/components/cejos/common/Feedback";

const statusTone: Record<ApprovalRequest["status"], string> = {
  pending: "border-amber/20 bg-amber/5",
  approved: "border-emerald/20 bg-emerald/5",
  rejected: "border-rose/20 bg-rose/5",
  expired: "border-border bg-surface",
};

const statusBadge: Record<ApprovalRequest["status"], string> = {
  pending: "bg-amber/10 text-amber",
  approved: "bg-emerald/10 text-emerald",
  rejected: "bg-rose/10 text-rose",
  expired: "bg-surface-2 text-muted",
};

export default function ApprovalsWorkspace() {
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setApprovals(await cejosAdapter.listApprovals());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (id: string, decision: "approved" | "rejected") => {
    setBusyId(id);
    setActionError((prev) => ({ ...prev, [id]: "" }));
    try {
      const updated = await cejosAdapter.decideApproval(id, decision);
      setApprovals((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setActionError((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : "Decision failed",
      }));
    } finally {
      setBusyId(null);
    }
  };

  const pending = approvals.filter((a) => a.status === "pending").length;
  const approved = approvals.filter((a) => a.status === "approved").length;
  const rejected = approvals.filter((a) => a.status === "rejected").length;
  const expired = approvals.filter((a) => a.status === "expired").length;

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" ? (
        <MockNotice>
          Approval queue from the mock fixture. In live mode this page shows the
          real two-person maker-checker queue from <code>/api/sysadmin/approvals/two-person</code>.
        </MockNotice>
      ) : (
        <div className="mb-4 rounded-lg border border-border bg-surface-2 px-3 py-2 text-[11px] text-foreground/70">
          Live queue: pending two-person maker-checker grants. The Rust policy
          engine and the database constraint remain the authoritative checks.
        </div>
      )}

      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Approvals</h1>
          <p className="text-xs text-muted mt-0.5">
            {loading
              ? "loading…"
              : `${pending} pending · ${approved} approved · ${rejected} rejected${
                  expired ? ` · ${expired} expired` : ""
                }`}
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted hover:text-foreground"
        >
          <RefreshCw className="size-3" />
          Refresh
        </button>
      </div>

      {loading ? (
        <CejosSpinner label="Loading approvals…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : approvals.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-xs text-muted">
          No approval requests in the current queue.
        </div>
      ) : (
        <div className="space-y-3">
          {approvals.map((a) => (
            <div key={a.id} className={`rounded-xl border p-4 ${statusTone[a.status]}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  {a.status === "pending" ? (
                    <Clock className="size-3.5 text-amber shrink-0" />
                  ) : a.status === "approved" ? (
                    <CheckCircle2 className="size-3.5 text-emerald shrink-0" />
                  ) : a.status === "rejected" ? (
                    <XCircle className="size-3.5 text-rose shrink-0" />
                  ) : (
                    <Ban className="size-3.5 text-muted shrink-0" />
                  )}
                  <span className="text-sm font-medium text-foreground truncate">
                    {a.action}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${statusBadge[a.status]}`}
                >
                  {a.status.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-muted">
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Mission
                  </p>
                  {a.missionId === "—" ? (
                    <p className="text-foreground/70">—</p>
                  ) : (
                    <Link
                      href={`/sysadmin/cejos/missions/${encodeURIComponent(a.missionId)}`}
                      className="font-mono text-foreground/70 hover:text-teal"
                    >
                      {a.missionId}
                    </Link>
                  )}
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Target
                  </p>
                  <p className="text-foreground/70 truncate">{a.target}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Approver Role
                  </p>
                  <p className="text-foreground/70">{a.requiredApproverRole}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-0.5">
                    Expiry
                  </p>
                  <p className={a.status === "pending" ? "text-amber" : "text-muted"}>
                    {a.expiresAt}
                  </p>
                </div>
              </div>

              {a.status === "pending" && (
                <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-amber/10">
                  <p className="text-[10px] text-muted">
                    Requires{" "}
                    <span className="font-mono text-foreground/80">
                      {a.requiredApproverRole}
                    </span>{" "}
                    role · policy {a.policyVersion}
                  </p>
                  {actionError[a.id] && (
                    <p className="text-[10px] text-rose flex-1 min-w-[160px]">
                      {actionError[a.id]}
                    </p>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      disabled={busyId === a.id}
                      onClick={() => void decide(a.id, "rejected")}
                      className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-xs text-foreground/70 hover:border-border-hover disabled:opacity-50"
                    >
                      {busyId === a.id ? "…" : "Reject"}
                    </button>
                    <button
                      disabled={busyId === a.id}
                      onClick={() => void decide(a.id, "approved")}
                      className="rounded-md bg-emerald/10 border border-emerald/20 px-3 py-1.5 text-xs text-emerald hover:bg-emerald/20 disabled:opacity-50"
                    >
                      {busyId === a.id ? "…" : "Approve"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="size-4 text-teal" />
          <h3 className="text-sm font-semibold text-foreground">Approval Policy</h3>
        </div>
        <p className="text-xs text-foreground/70">
          Decisions submitted here are validated server-side before the mission
          proceeds. In live mode the request goes to the two-person maker-checker
          queue, where the maker is never allowed to be the checker — the
          database constraint is the final backstop.
        </p>
      </div>
    </div>
  );
}
