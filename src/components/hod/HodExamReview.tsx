"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, X, Check, FileText } from "lucide-react";

interface Proposal {
  id: string;
  class_id: string;
  subject_code: string;
  proposed_date: string;
  status: string;
  notes?: string | null;
  class_name?: string;
}

export function HodExamReview() {
  const { data, loading, refresh } = useApiResource<{ proposals: Proposal[] }>("/api/hod/exam-review", { ttlMs: 15_000 });
  const [deciding, setDeciding] = useState<string | null>(null);

  const proposals = Array.isArray(data?.proposals) ? data.proposals : [];

  const decide = async (id: string, decision: "APPROVED" | "REJECTED") => {
    setDeciding(id);
    try {
      const res = await fetch("/api/hod/exam-review", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ proposalId: id, decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json?.error?.message ?? "Decision failed");
        return;
      }
      setDeciding(null);
      void refresh();
    } catch {
      alert("Decision failed");
      setDeciding(null);
    }
  };

  return (
    <section className="rounded-xl border border bg-surface p-6 md:p-8 space-y-4 min-w-0">
      <header className="flex items-center gap-2">
        <FileText className="h-5 w-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-text-primary">Exam Review</h2>
      </header>
      <p className="text-xs text-text-muted">
        Review internal exam proposals for your department. Approve or reject each proposal.
      </p>
      {loading && <div className="text-sm text-text-muted p-4">Loading proposals…</div>}
      {!loading && proposals.length === 0 && (
        <div className="text-sm text-text-muted p-4 text-center">No exam proposals to review.</div>
      )}
      {!loading && proposals.length > 0 && (
        <div className="space-y-2">
          {proposals.map((p) => (
            <Card key={p.id} className="p-3">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-medium">{p.subject_code}</CardTitle>
                  <span
                    className={
                      "rounded px-1.5 py-0.5 text-[10px] uppercase font-semibold tracking-wider " +
                      (p.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-700"
                        : p.status === "REJECTED"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700")
                    }
                  >
                    {p.status}
                  </span>
                </div>
                <div className="text-xs text-text-muted">{p.class_name || p.class_id} · {p.proposed_date}</div>
              </CardHeader>
              <CardContent className="pt-2">
                <p className="text-xs text-text-muted mb-2">{p.notes ?? "No notes."}</p>
                {p.status === "PROPOSED" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => decide(p.id, "APPROVED")}
                      disabled={deciding === p.id}
                      className="rounded bg-emerald-600 px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-emerald-700 disabled:cursor-not-allowed"
                    >
                      {deciding === p.id ? "Approving…" : <><Check className="h-3 w-3 inline" /> Approve</>}
                    </button>
                    <button
                      onClick={() => decide(p.id, "REJECTED")}
                      disabled={deciding === p.id}
                      className="rounded bg-rose-600 px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-rose-700 disabled:cursor-not-allowed"
                    >
                      {deciding === p.id ? "Rejecting…" : <><X className="h-3 w-3 inline" /> Reject</>}
                    </button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
