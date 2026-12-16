// src/components/faculty/BridgePanel.tsx
//
// Authority Bridge & Self-Teaching KB Loop.
//   - Warning alert when catalog llmCircuitOpen.
//   - Section 1: Knowledge Gap Cards — clustered @agent abstentions, answer
//     composer, "Publish as Official & Teach @agent".
//   - Section 2: Private Student Vault — hard-locked privacy guardrail; any
//     thread in catalog routing.privateOnlyCategories has its public
//     broadcast toggle DISABLED with a Privacy Lock alert.
//   - Section 3: Escalated to HOD / OIE — tracks SLA-breach escalations.

"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import {
  BrainCircuit,
  Lock,
  Send,
  CheckCircle2,
  ShieldAlert,
  Users,
  Timer,
  ShieldCheck,
} from "lucide-react";
import type { FacultyGKPrivateVault } from "@/lib/faculty-gatekeeper-types";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

type SectionKey = "gaps" | "vault" | "escalated";

const SECTIONS: Array<{ k: SectionKey; label: string }> = [
  { k: "gaps", label: "Knowledge Gap Cards" },
  { k: "vault", label: "Private Student Vault" },
  { k: "escalated", label: "Escalated to HOD / OIE" },
];

export default function FacultyBridgePage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const [section, setSection] = useState<SectionKey>("gaps");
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
    () =>
      vault.filter(
        (d) => (d.slaHours != null && (d.slaHours as number) <= 0) || d.dueAt,
      ),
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
      <FacultyCard title="Authority Bridge" icon={ShieldCheck}>
        <FacultyInlineLoading label="Loading bridge…" />
      </FacultyCard>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {catalog?.llmCircuitOpen && (
        <FacultyAlert tone="warning">
          @agent Circuit Breaker Open — Fast-Lookup Mode. Replies post to the KB
          loop, not the LLM.
        </FacultyAlert>
      )}

      {/* Section switcher */}
      <div
        className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Bridge sections"
      >
        {SECTIONS.map((s) => {
          const active = section === s.k;
          return (
            <button
              key={s.k}
              type="button"
              aria-pressed={active}
              onClick={() => setSection(s.k)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                active
                  ? "border-action-primary bg-action-primary text-white"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {result && (
        <FacultyAlert tone={result.includes("failed") ? "danger" : "success"}>
          {result}
        </FacultyAlert>
      )}

      {/* Knowledge Gap Cards */}
      {section === "gaps" && (
        <div className="space-y-3">
          {gaps.length === 0 && (
            <FacultyCard title="Knowledge Gap Cards" icon={BrainCircuit}>
              <p className="py-6 text-center text-sm text-text-muted">
                No open knowledge gap cards. @agent KB loop is current.
              </p>
            </FacultyCard>
          )}
          {gaps.map((g) => {
            const expanded = activeGap === g.clusterId;
            return (
              <FacultyCard key={g.clusterId}>
                <div className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <BrainCircuit
                          className="size-4 shrink-0 text-text-muted"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-text-primary">
                          {g.topic}
                        </span>
                        <Badge
                          variant={g.status === "CONFIRMED" ? "success" : "dayout"}
                          className="text-[10px]"
                        >
                          {g.status}
                        </Badge>
                      </div>
                      <div className="mt-1 text-sm text-text-secondary">{g.question}</div>
                      <div className="mt-1 text-xs text-text-muted">
                        Asked by {g.abstentionCount} students · @agent abstained
                      </div>
                    </div>
                    <button
                      type="button"
                      className={facultyButtonClass("secondary", "md", "shrink-0 self-start")}
                      aria-expanded={expanded}
                      onClick={() => setActiveGap(expanded ? null : g.clusterId)}
                    >
                      {expanded ? "Collapse" : "Answer & Teach"}
                    </button>
                  </div>

                  {expanded && g.status === "OPEN" && (
                    <div className="space-y-2 rounded-xl border border-border bg-bg-elevated p-3">
                      <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        rows={3}
                        aria-label={`Official answer for ${g.topic}`}
                        placeholder="Official answer — will be posted to the Student Class Feed and taught to @agent…"
                        className="w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
                      />
                      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          className={facultyButtonClass("secondary", "md")}
                          onClick={() => publish(g.clusterId, false)}
                          disabled={busy || !answer.trim()}
                        >
                          <Send className="size-4" aria-hidden="true" /> Private DM Only
                        </button>
                        <button
                          type="button"
                          className={facultyButtonClass("primary", "md")}
                          onClick={() => publish(g.clusterId, true)}
                          disabled={busy || !answer.trim()}
                        >
                          <CheckCircle2 className="size-4" aria-hidden="true" /> Publish as
                          Official &amp; Teach @agent
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </FacultyCard>
            );
          })}
        </div>
      )}

      {/* Private Student Vault */}
      {section === "vault" && (
        <div className="space-y-3">
          {vault.length === 0 && (
            <FacultyCard title="Private Student Vault" icon={Lock}>
              <p className="py-6 text-center text-sm text-text-muted">
                No open private disputes. SLA queue clear.
              </p>
            </FacultyCard>
          )}
          {vault.map((d) => {
            const locked = isPrivate(d);
            return (
              <FacultyCard
                key={d.disputeId}
                className={cn(locked && "border-action-danger/40")}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Lock
                          className={cn(
                            "size-4 shrink-0",
                            locked ? "text-action-danger" : "text-text-muted",
                          )}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-text-primary">
                          {d.roll} · {d.name}
                        </span>
                        <Badge
                          variant={locked ? "error" : "success"}
                          className="text-[10px]"
                        >
                          {d.category.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="mt-1 text-sm text-text-secondary">{d.question}</div>
                    </div>
                    {d.slaHours != null && (
                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums",
                          d.slaHours <= 0 ? "text-action-danger" : "text-action-warning",
                        )}
                      >
                        <Timer className="size-3.5" aria-hidden="true" /> {d.slaHours}h /{" "}
                        {slaHours ?? "—"}h SLA
                      </div>
                    )}
                  </div>

                  {locked ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-action-danger/25 bg-action-danger/10 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-xs font-medium text-action-danger">
                        <ShieldAlert
                          className="mr-1 inline size-3.5"
                          aria-hidden="true"
                        />
                        Privacy Lock — this thread is hard-locked to private DM. Public
                        class-feed broadcast is disabled by routing policy.
                      </div>
                      <span className="shrink-0 text-[11px] text-action-danger/80">
                        1-click amendment available
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
                      <span>Public class-feed broadcast enabled.</span>
                      <Badge variant="success" className="text-[10px]">
                        UNLOCKED
                      </Badge>
                    </div>
                  )}
                </div>
              </FacultyCard>
            );
          })}
        </div>
      )}

      {/* Escalated */}
      {section === "escalated" && (
        <FacultyCard title="Escalated to HOD / OIE" icon={Users}>
          <div className="space-y-2">
            {escalated.length === 0 && (
              <div className="py-6 text-center text-sm text-text-muted">
                No SLA breaches escalated yet.
              </div>
            )}
            {escalated.map((d) => (
              <div
                key={d.disputeId}
                className="flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Users
                    className="size-4 shrink-0 text-text-muted"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-text-primary">
                    {d.roll} · {d.category}
                  </span>
                </div>
                <Badge variant="error" className="shrink-0 text-[10px]">
                  SLA BREACHED
                </Badge>
              </div>
            ))}
          </div>
        </FacultyCard>
      )}
    </div>
  );
}
