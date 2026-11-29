// src/app/faculty/page.tsx
//
// Overview — Action-First Command Strip.
//   Band 1: Stage-1 Gatekeeper hero (pending register locks, open knowledge
//           gaps, 1-click Roll Call / Answer Gaps triggers).
//   Band 2: 4-card command strip (Today's Classes & Labs, Private SLA Queue,
//           Knowledge Gap Cards, Mentees Below Threshold) — all values live.
//   Band 3: Split workspace — today's teaching & lab schedule beside
//           @cej_server_bot 1-click approval cards + live outbox relay.

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFacultyGatekeeper } from "@/hooks/useFacultyGatekeeper";
import { getAuthHeaders, cn } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import {
  ClipboardCheck,
  Timer,
  BrainCircuit,
  Users,
  ArrowRight,
  CheckCircle2,
  Lock,
  Unlock,
  PlayCircle,
  BookOpen,
  Send,
} from "lucide-react";

export default function FacultyOverviewPage() {
  const { state, catalog, loading } = useFacultyGatekeeper(true);
  const [locking, setLocking] = useState(false);
  const [lockResult, setLockResult] = useState<string | null>(null);

  const minCiePct = catalog?.attendancePolicy?.minCiePct ?? null;
  const passPct = catalog?.attendancePolicy?.passCiePct ?? null;
  const slaHours = catalog?.routing?.slaTimeoutHours ?? null;

  const openLocks = useMemo(() => (state?.registerLocks ?? []).filter((l) => l.lockStatus === "OPEN"), [state]);
  const lockedCount = useMemo(() => (state?.registerLocks ?? []).filter((l) => l.lockStatus === "LOCKED").length, [state]);
  const openGaps = useMemo(() => (state?.knowledgeGaps ?? []).filter((g) => g.status === "OPEN"), [state]);
  const atRiskMentees = useMemo(() => (state?.mentees ?? []).filter((m) => m.atRisk), [state]);
  const slaItems = useMemo(() => (state?.privateVault ?? []).filter((d) => d.slaHours != null), [state]);
  const outbox = state?.outbox ?? [];

  const lockOpenRegister = async () => {
    const target = openLocks[0];
    if (!target) return;
    setLocking(true);
    setLockResult(null);
    const res = await fetch("/api/faculty/attendance/lock", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      credentials: "include",
      body: JSON.stringify({
        classId: target.classId,
        periodLabel: target.periodLabel,
        periodStart: "",
        periodEnd: "",
        totalPeriods: target.totalPeriods,
        midTermBonusApplied: target.midTermBonusApplied,
      }),
    });
    setLocking(false);
    if (res.ok) {
      setLockResult("Register sealed — ATTENDANCE_LOCKED relayed.");
      invalidateApiCache("/api/faculty/state/gatekeeper");
    } else {
      const j = await res.json().catch(() => ({}));
      setLockResult(j.message ?? `Lock failed (${res.status}).`);
    }
  };

  if (loading && !state) {
    return (
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex items-center gap-2 py-20 text-sm text-slate-400">
          <Lock className="h-4 w-4" /> Loading gatekeeper state…
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4">
      {/* Band 1: Stage-1 Gatekeeper hero */}
      <Card className="border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white dark:border-slate-700">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Stage-1 Gatekeeper</div>
              <div className="mt-1 text-lg font-semibold">
                {openLocks.length > 0
                  ? `${openLocks.length} fortnightly register${openLocks.length > 1 ? "s" : ""} awaiting lock · ${openGaps.length} knowledge gap card${openGaps.length !== 1 ? "s" : ""} waiting to teach @agent`
                  : "All registers sealed · @agent KB loop current"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => (location.href = "/faculty/attendance")}>
                <PlayCircle className="h-3.5 w-3.5" /> Start Live Roll Call
              </Button>
              <Button size="sm" variant="primary" onClick={() => (location.href = "/faculty/bridge")}>
                <BookOpen className="h-3.5 w-3.5" /> Answer Knowledge Gaps
              </Button>
            </div>
          </div>

          {openLocks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white/10 px-3 py-2.5">
              <div className="text-xs text-slate-200">
                <Unlock className="mr-1.5 inline h-3.5 w-3.5 text-amber-300" />
                {openLocks[0].classLabel} · {openLocks[0].periodLabel} — <span className="font-semibold">OPEN for lock</span>
              </div>
              <div className="flex items-center gap-2">
                {lockResult && (
                  <span className={cn("text-[11px]", lockResult.startsWith("Register sealed") ? "text-emerald-300" : "text-rose-300")}>
                    {lockResult}
                  </span>
                )}
                <Button size="sm" variant="primary" onClick={lockOpenRegister} disabled={locking}>
                  <Lock className="h-3.5 w-3.5" /> {locking ? "Sealing…" : "Lock Fortnight Register"}
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span>{lockedCount} locked register{lockedCount !== 1 ? "s" : ""}</span>
            <span>·</span>
            <span>min CIE {minCiePct ?? "—"}% (catalog)</span>
            <span>·</span>
            <span>SLA {slaHours ?? "—"}h</span>
            {catalog?.llmCircuitOpen && (
              <>
                <span>·</span>
                <span className="text-amber-300">fast-lookup mode</span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Band 2: 4-card command strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <ClipboardCheck className="h-3.5 w-3.5" /> Today's Classes & Labs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="text-2xl font-bold">{openLocks.length + lockedCount}</div>
            <div className="text-[11px] text-slate-500">
              {openLocks.length > 0 ? "live slot — roll call open" : "registers sealed"}
            </div>
            <Button variant="ghost" size="sm" className="w-full justify-between" onClick={() => (location.href = "/faculty/attendance")}>
              Roll Call <ArrowRight className="h-3 w-3" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Timer className="h-3.5 w-3.5" /> Private SLA Queue
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline gap-1">
              <span className={cn("text-2xl font-bold", slaItems.length > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>
                {slaItems.length}
              </span>
              <span className="text-[11px] text-slate-500">active vs {slaHours ?? "—"}h SLA</span>
            </div>
            {slaItems[0] && (
              <div className="truncate text-[11px] text-slate-500">
                {slaItems[0].roll} · {slaItems[0].slaHours}h left
              </div>
            )}
            <Button variant="ghost" size="sm" className="w-full justify-between" onClick={() => (location.href = "/faculty/bridge")}>
              Open Vault <ArrowRight className="h-3 w-3" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <BrainCircuit className="h-3.5 w-3.5" /> Knowledge Gap Cards
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{openGaps.length}</span>
              <span className="text-[11px] text-slate-500">@agent abstentions</span>
            </div>
            <div className="text-[11px] text-slate-500">
              clustered ≥ {catalog?.routing?.abstentionClusterThreshold ?? "—"} asks
            </div>
            <Button variant="ghost" size="sm" className="w-full justify-between" onClick={() => (location.href = "/faculty/bridge")}>
              Teach @agent <ArrowRight className="h-3 w-3" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Users className="h-3.5 w-3.5" /> Mentees Below Threshold
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="flex items-baseline gap-1">
              <span className={cn("text-2xl font-bold", atRiskMentees.length > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}>
                {atRiskMentees.length}
              </span>
              <span className="text-[11px] text-slate-500">&lt;{minCiePct ?? "—"}% watchlist</span>
            </div>
            {atRiskMentees[0] && (
              <div className="truncate text-[11px] text-slate-500">
                {atRiskMentees[0].roll} · {atRiskMentees[0].attendancePct}%
              </div>
            )}
            <Button variant="ghost" size="sm" className="w-full justify-between" onClick={() => (location.href = "/faculty/mentees")}>
              Advise <ArrowRight className="h-3 w-3" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Band 3: Split workspace */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400">Today's Teaching & Lab Schedule</CardTitle>
          </CardHeader>
          <CardContent>
            {openLocks.length === 0 && lockedCount === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No assigned registers found for today.</div>
            ) : (
              <div className="space-y-2">
                {(state?.registerLocks ?? []).map((l) => (
                  <div key={l.classId + l.periodLabel} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                    <div className="text-xs">
                      <div className="font-medium">{l.classLabel} · {l.periodLabel}</div>
                      <div className="text-[10px] text-slate-500">
                        {l.totalPeriods} periods {l.midTermBonusApplied && "· +2 Mid-Term"}
                      </div>
                    </div>
                    <Badge variant={l.lockStatus === "LOCKED" ? "success" : "dayout"} className="text-[10px]">
                      {l.lockStatus === "LOCKED" ? "LOCKED" : "OPEN"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400">@cej_server_bot · 1-Click Approvals & Outbox</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {outbox.length === 0 && <div className="py-4 text-center text-xs text-slate-400">Outbox clear.</div>}
            {outbox.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-900/60">
                <div className="flex items-center gap-2 overflow-hidden">
                  <Send className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate font-mono">{o.eventType}</span>
                </div>
                <Badge variant={o.status === "RELAYED" || o.status === "SENT" ? "success" : o.status === "PENDING" ? "dayout" : "error"} className="shrink-0 text-[9px]">
                  {o.status}
                </Badge>
              </div>
            ))}
            {outbox.length > 0 && (
              <div className="flex items-center gap-1.5 pt-1 text-[10px] text-slate-400">
                <CheckCircle2 className="h-3 w-3" />
                {outbox.filter((o) => o.status === "RELAYED" || o.status === "SENT").length} relayed · {outbox.filter((o) => o.status === "PENDING").length} pending
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
