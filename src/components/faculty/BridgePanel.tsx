// src/app/faculty/bridge/page.tsx
//
// Authority Bridge & Self-Teaching KB Loop.
//   - Amber circuit-open alert when catalog llmCircuitOpen.
//   - Tab 1: Knowledge Gap Cards — clustered @agent abstentions, answer
//     composer, "Publish as Official & Teach @agent".
//   - Tab 2: Private Student Vault — hard-locked privacy guardrail; any
//     thread in catalog routing.privateOnlyCategories has its public
//     broadcast toggle DISABLED with a crimson Privacy Lock alert.
//   - Tab 3: Escalated to HOD / OIE — tracks SLA-breach escalations.

"use client";

import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import {
  BrainCircuit,
  Lock,
  Send,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Users,
  Timer,
} from "lucide-react";
import type { FacultyGKPrivateVault } from "@/lib/faculty-gatekeeper-types";

type Tab = "gaps" | "vault" | "escalated";

export default function FacultyBridgePage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const [tab, setTab] = useState<Tab>("gaps");
  const [activeGap, setActiveGap] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const privateOnly = useMemo(
    () => new Set(catalog?.routing?.privateOnlyCategories ?? []),
    [catalog],
  );
  const slaHours = catalog?.routing?.slaTimeoutHours ?? null;

  const gaps = state?.knowledgeGaps ?? [];
  const vault = state?.privateVault ?? [];
  const escalated = useMemo(
    () => vault.filter((d) => d.slaHours != null && (d.slaHours as number) <= 0 || d.dueAt),
    [vault],
  );

  const isPrivate = (d: FacultyGKPrivateVault) =>
    privateOnly.has(d.category) || d.category === "exam" || d.category === "policy";

  const publish = async (clusterId: string, postPublic: boolean) => {
    setBusy(true);
    setResult(null);
    const res = await fetch("/api/faculty/bridge/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({ clusterId, body: answer.trim(), postPublic }),
    });
    setBusy(false);
    if (res.ok) {
      setResult("Published as Official — @agent KB loop updated.");
      setAnswer("");
      setActiveGap(null);
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } else {
      const j = await res.json().catch(() => ({}));
      setResult(j.message ?? `Publish failed (${res.status}).`);
    }
  };

  if (loading && !state) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading bridge…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      {catalog?.llmCircuitOpen && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-500 dark:bg-amber-900/40 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          @agent Circuit Breaker Open — Fast-Lookup Mode. Replies post to the KB loop, not the LLM.
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {([
          { k: "gaps", label: "Knowledge Gap Cards" },
          { k: "vault", label: "Private Student Vault" },
          { k: "escalated", label: "Escalated to HOD / OIE" },
        ] as Array<{ k: Tab; label: string }>).map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k)}
            className={cn(
              "border-b-2 px-3 py-2 text-xs font-medium transition",
              tab === t.k
                ? "border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100"
                : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {result && (
        <div className={cn("rounded-lg px-3 py-2 text-xs font-medium", result.includes("failed") ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>
          {result}
        </div>
      )}

      {/* Tab 1: Knowledge Gap Cards */}
      {tab === "gaps" && (
        <div className="space-y-3">
          {gaps.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-xs text-slate-400">
                No open knowledge gap cards. @agent KB loop is current.
              </CardContent>
            </Card>
          )}
          {gaps.map((g) => {
            const expanded = activeGap === g.clusterId;
            return (
              <Card key={g.clusterId}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <BrainCircuit className="h-4 w-4 text-slate-400" />
                        <span className="text-xs font-semibold">{g.topic}</span>
                        <Badge variant={g.status === "CONFIRMED" ? "success" : "dayout"} className="text-[9px]">
                          {g.status}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">{g.question}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        Asked by {g.abstentionCount} students · @agent abstained
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="shrink-0 text-[10px]" onClick={() => setActiveGap(expanded ? null : g.clusterId)}>
                      {expanded ? "Collapse" : "Answer & Teach"}
                    </Button>
                  </div>

                  {expanded && g.status === "OPEN" && (
                    <div className="space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
                      <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        rows={3}
                        placeholder="Official answer — will be posted to the Student Class Feed and taught to @agent…"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => publish(g.clusterId, false)} disabled={busy || !answer.trim()}>
                          <Send className="h-3.5 w-3.5" /> Private DM Only
                        </Button>
                        <Button size="sm" onClick={() => publish(g.clusterId, true)} disabled={busy || !answer.trim()}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Publish as Official & Teach @agent
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 2: Private Student Vault */}
      {tab === "vault" && (
        <div className="space-y-3">
          {vault.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-xs text-slate-400">
                No open private disputes. SLA queue clear.
              </CardContent>
            </Card>
          )}
          {vault.map((d) => {
            const locked = isPrivate(d);
            return (
              <Card key={d.disputeId} className={cn(locked && "border-rose-300 dark:border-rose-700")}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Lock className={cn("h-3.5 w-3.5", locked ? "text-rose-500" : "text-slate-400")} />
                        <span className="text-xs font-semibold">{d.roll} · {d.name}</span>
                        <Badge variant={locked ? "error" : "success"} className="text-[9px]">
                          {d.category.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">{d.question}</div>
                    </div>
                    {d.slaHours != null && (
                      <div className={cn("flex shrink-0 items-center gap-1 text-[11px] font-semibold", d.slaHours <= 0 ? "text-rose-600" : "text-amber-600")}>
                        <Timer className="h-3 w-3" /> {d.slaHours}h / {slaHours ?? "—"}h SLA
                      </div>
                    )}
                  </div>

                  {locked ? (
                    <div className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 dark:bg-rose-900/40">
                      <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
                        Privacy Lock — this thread is hard-locked to private DM. Public class-feed broadcast is disabled by routing policy.
                      </div>
                      <span className="text-[10px] text-rose-500/70">1-click amendment available</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Public class-feed broadcast enabled.</span>
                      <Badge variant="success" className="text-[9px]">UNLOCKED</Badge>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 3: Escalated */}
      {tab === "escalated" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Escalated to HOD / OIE</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {escalated.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">No SLA breaches escalated yet.</div>
            )}
            {escalated.map((d) => (
              <div key={d.disputeId} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/60">
                <div className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-medium">{d.roll} · {d.category}</span>
                </div>
                <Badge variant="error" className="text-[9px]">SLA BREACHED</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
