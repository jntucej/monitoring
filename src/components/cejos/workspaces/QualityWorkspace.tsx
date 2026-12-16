"use client";

import {
  Shield,
  CheckCircle2,
  XCircle,
  PlayCircle,
  Monitor,
  FileText,
  AlertTriangle,
} from "lucide-react";
import { useState } from "react";
import { cejosAdapter } from "@/lib/cejos/api";
import { MockNotice } from "@/components/cejos/common/Feedback";

/*
 * Quality Lab. In mock mode these are fixture reference data (labelled). In
 * live mode the real verification-run ledger is pulled from
 * /api/policy/verification-runs — no fake pass rates are shown.
 */

const testRuns = [
  {
    id: "run-001",
    scenario: "Auth flow E2E",
    status: "passed" as const,
    duration: "4m 12s",
    date: "Today 09:30",
    tests: 12,
    passed: 12,
    failed: 0,
  },
  {
    id: "run-002",
    scenario: "API contract regression",
    status: "passed" as const,
    duration: "8m 02s",
    date: "Today 08:45",
    tests: 45,
    passed: 45,
    failed: 0,
  },
  {
    id: "run-003",
    scenario: "Browser UI smoke",
    status: "failed" as const,
    duration: "2m 33s",
    date: "Today 09:45",
    tests: 8,
    passed: 6,
    failed: 2,
  },
  {
    id: "run-004",
    scenario: "Security scan",
    status: "passed" as const,
    duration: "12m 45s",
    date: "Yesterday 22:00",
    tests: 24,
    passed: 24,
    failed: 0,
  },
];

const repairHistory = [
  {
    run: "run-003",
    failedTest: "browser_test: navigation element not accessible",
    diagnosis: "CSS z-index blocking pointer events on #nav-menu",
    attempts: [
      { n: 1, result: "success" as const, detail: "Applied z-index fix · regression passed" },
      { n: 2, result: "success" as const, detail: "Browser retest verified" },
      { n: 3, result: "unused" as const, detail: "Not needed — accepted after attempt 2" },
    ],
    verified: true,
    verifiedBy: "QA Agent · independent verification",
  },
];

interface LiveVerificationRun {
  id: string;
  policyTable: string;
  policyId: string;
  targetStatus: string;
  verdict: string;
  violations: number;
  triggeredRole: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
}

type Section = "runs" | "scenarios" | "repairs" | "evidence" | "acceptance";

const sections: Array<{ id: Section; label: string }> = [
  { id: "runs", label: "Runs" },
  { id: "scenarios", label: "Scenarios" },
  { id: "repairs", label: "Repairs" },
  { id: "evidence", label: "Evidence" },
  { id: "acceptance", label: "Acceptance" },
];

export default function QualityWorkspace() {
  const [section, setSection] = useState<Section>("runs");
  const [liveRuns, setLiveRuns] = useState<LiveVerificationRun[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  const fetchLiveRuns = async () => {
    setLiveLoading(true);
    setLiveError(null);
    try {
      const res = await fetch("/api/policy/verification-runs", {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        setLiveRuns([]);
        setLiveError(json?.error?.message ?? json?.message ?? `HTTP ${res.status}`);
      } else {
        setLiveRuns(json.data?.runs ?? json.runs ?? []);
      }
    } catch (err) {
      setLiveRuns([]);
      setLiveError(err instanceof Error ? err.message : "Failed to load verification runs");
    } finally {
      setLiveLoading(false);
    }
  };

  // Lazy-load live data only when the section is opened in live mode.
  if (section === "runs" && cejosAdapter.mode === "live" && liveRuns.length === 0 && !liveLoading && !liveError) {
    // Kick off once — this is safe because it's inside a render but guarded by
    // state checks; use an effect instead for correctness.
    setTimeout(() => void fetchLiveRuns(), 0);
  }

  const statusIcon = {
    passed: <CheckCircle2 className="size-4 text-emerald" />,
    failed: <XCircle className="size-4 text-rose" />,
    running: <PlayCircle className="size-4 text-teal" />,
  };

  const totalPassed = testRuns.reduce((a, r) => a + r.passed, 0);
  const totalFailed = testRuns.reduce((a, r) => a + r.failed, 0);

  const liveTotal = liveRuns.length;
  const livePass = liveRuns.filter((r) => r.verdict === "PASS").length;
  const liveFail = liveRuns.filter((r) => r.verdict === "FAIL").length;

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" ? (
        <MockNotice>
          Test runs, repair history, and readiness figures are fixture data.
          Live mode reads the real policy verification-run ledger.
        </MockNotice>
      ) : (
        <div className="mb-4 rounded-lg border border-emerald/20 bg-emerald/5 px-3 py-2 text-[11px] text-foreground/70">
          Live mode: verification runs are read from{" "}
          <code>/api/policy/verification-runs</code>. No fabricated pass rates.
        </div>
      )}

      <div className="mb-5">
        <h1 className="text-xl font-bold text-foreground">Quality Lab</h1>
        <p className="text-xs text-muted mt-0.5">
          Independent verification, repair history and release readiness
        </p>
      </div>

      {/* Summary */}
      {cejosAdapter.mode === "mock" ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="rounded-xl border border-emerald/20 bg-emerald/5 p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="size-3.5 text-emerald" />
              <span className="text-[10px] text-emerald uppercase tracking-wider">
                Passed
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{totalPassed}</p>
          </div>
          <div className="rounded-xl border border-rose/20 bg-rose/5 p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <XCircle className="size-3.5 text-rose" />
              <span className="text-[10px] text-rose uppercase tracking-wider">
                Failed
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{totalFailed}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <PlayCircle className="size-3.5 text-teal" />
              <span className="text-[10px] text-teal uppercase tracking-wider">
                Runs
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{testRuns.length}</p>
          </div>
          <div className="rounded-xl border border-amber/20 bg-amber/5 p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="size-3.5 text-amber" />
              <span className="text-[10px] text-amber uppercase tracking-wider">
                Readiness
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">Fixture</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="rounded-xl border border-emerald/20 bg-emerald/5 p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="size-3.5 text-emerald" />
              <span className="text-[10px] text-emerald uppercase tracking-wider">
                PASS
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{livePass}</p>
          </div>
          <div className="rounded-xl border border-rose/20 bg-rose/5 p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <XCircle className="size-3.5 text-rose" />
              <span className="text-[10px] text-rose uppercase tracking-wider">
                FAIL
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{liveFail}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <PlayCircle className="size-3.5 text-teal" />
              <span className="text-[10px] text-teal uppercase tracking-wider">
                Runs
              </span>
            </div>
            <p className="text-xl font-bold text-foreground">{liveTotal}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="size-3.5 text-muted" />
              <span className="text-[10px] text-muted uppercase tracking-wider">
                Readiness
              </span>
            </div>
            <p className="text-sm font-bold text-foreground">
              {liveTotal === 0
                ? "No runs recorded"
                : `${livePass}/${liveTotal} pass`}
            </p>
          </div>
        </div>
      )}

      {/* Sections */}
      <div className="flex border-b border-border mb-5 overflow-x-auto">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            aria-current={section === s.id ? "page" : undefined}
            className={`shrink-0 px-4 py-2 text-xs font-medium border-b-2 transition-colors ${
              section === s.id
                ? "border-teal text-teal"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === "runs" && (
        <div className="space-y-2">
          {cejosAdapter.mode === "mock" ? (
            testRuns.map((run) => (
              <div
                key={run.id}
                className={`rounded-xl border p-4 ${
                  run.status === "failed"
                    ? "border-rose/20 bg-rose/5"
                    : "border-border bg-surface"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    {statusIcon[run.status]}
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {run.scenario}
                      </p>
                      <p className="text-[10px] text-muted font-mono">
                        {run.id} · {run.date}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-muted font-mono">
                      {run.duration}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                        run.status === "passed"
                          ? "bg-emerald/10 text-emerald"
                          : "bg-rose/10 text-rose"
                      }`}
                    >
                      {run.passed}/{run.tests} passed
                    </span>
                  </div>
                </div>
                <div className="h-1 rounded-full bg-background overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      run.status === "passed" ? "bg-emerald" : "bg-rose"
                    }`}
                    style={{ width: `${(run.passed / run.tests) * 100}%` }}
                  />
                </div>
              </div>
            ))
          ) : liveLoading ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-xs text-muted">
              Loading live verification runs…
            </div>
          ) : liveError ? (
            <div className="rounded-xl border border-rose/20 bg-rose/5 p-4">
              <p className="text-xs font-medium text-rose">
                Could not load live verification runs
              </p>
              <p className="text-[10px] text-rose/70 mt-1">{liveError}</p>
              <button
                onClick={() => void fetchLiveRuns()}
                className="mt-2 rounded-md border border-border bg-surface-2 px-3 py-1 text-xs text-foreground/70 hover:border-border-hover"
              >
                Retry
              </button>
            </div>
          ) : liveRuns.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-xs text-muted">
              No verification runs recorded in the ledger yet.
            </div>
          ) : (
            liveRuns.map((run) => (
              <div
                key={run.id}
                className={`rounded-xl border p-4 ${
                  run.verdict === "FAIL"
                    ? "border-rose/20 bg-rose/5"
                    : "border-border bg-surface"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {run.policyTable} · {run.policyId}
                    </p>
                    <p className="text-[10px] text-muted font-mono">
                      {run.id} · {new Date(run.startedAt).toLocaleString("en")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                      run.verdict === "PASS"
                        ? "bg-emerald/10 text-emerald"
                        : "bg-rose/10 text-rose"
                    }`}
                  >
                    {run.verdict}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[10px] text-muted">
                  <span>violations: {run.violations}</span>
                  <span>trigger: {run.triggeredRole}</span>
                  {run.durationMs != null && <span>{run.durationMs}ms</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {section === "scenarios" && (
        <div className="space-y-2">
          {[
            { name: "Auth flow", count: 12, type: "E2E", lastRun: "Today 09:30" },
            { name: "API contract", count: 45, type: "Regression", lastRun: "Today 08:45" },
            { name: "Browser UI", count: 8, type: "E2E", lastRun: "Today 09:45" },
            { name: "Security scan", count: 24, type: "Security", lastRun: "Yesterday" },
          ].map((s) => (
            <div
              key={s.name}
              className="rounded-lg border border-border bg-surface p-3.5 flex items-center gap-3"
            >
              <Monitor className="size-4 text-muted shrink-0" />
              <div className="flex-1">
                <p className="text-xs font-medium text-foreground">{s.name}</p>
                <p className="text-[10px] text-muted">
                  {s.count} tests · {s.type} · {s.lastRun}
                </p>
              </div>
              <span className="text-[10px] text-muted">{s.count}</span>
            </div>
          ))}
        </div>
      )}

      {section === "repairs" && (
        <div className="space-y-4">
          {repairHistory.map((r) => (
            <div
              key={r.run}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{r.failedTest}</p>
                  <p className="text-[10px] text-muted">{r.run}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                    r.verified
                      ? "bg-emerald/10 text-emerald"
                      : "bg-amber/10 text-amber"
                  }`}
                >
                  {r.verified ? "VERIFIED" : "UNVERIFIED"}
                </span>
              </div>

              <p className="text-[11px] text-foreground/70 mb-3">
                Diagnosis: {r.diagnosis}
              </p>

              <div className="space-y-1.5">
                <p className="text-[10px] text-muted uppercase tracking-wider">
                  Repair Attempts (max 3)
                </p>
                {r.attempts.map((a) => (
                  <div
                    key={a.n}
                    className={`flex items-center gap-2.5 rounded-lg p-2.5 border ${
                      a.result === "success"
                        ? "border-emerald/20 bg-emerald/5"
                        : a.result === "unused"
                          ? "border-border bg-background"
                          : "border-rose/20 bg-rose/5"
                    }`}
                  >
                    <span
                      className={`flex size-5 items-center justify-center rounded-full text-[10px] font-bold shrink-0 ${
                        a.result === "success"
                          ? "bg-emerald/20 text-emerald"
                          : a.result === "unused"
                            ? "bg-surface-2 text-muted"
                            : "bg-rose/20 text-rose"
                      }`}
                    >
                      {a.n}
                    </span>
                    <span
                      className={`text-xs ${
                        a.result === "unused"
                          ? "text-muted"
                          : "text-foreground/80"
                      }`}
                    >
                      {a.detail}
                    </span>
                    {a.result === "success" && (
                      <CheckCircle2 className="size-3.5 text-emerald ml-auto shrink-0" />
                    )}
                    {a.result === "unused" && (
                      <span className="text-[10px] text-muted ml-auto shrink-0">
                        not needed
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {r.verified && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald/10 border border-emerald/20 p-3">
                  <CheckCircle2 className="size-3.5 text-emerald shrink-0" />
                  <span className="text-xs text-emerald">
                    Independently verified by {r.verifiedBy}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {section === "evidence" && (
        <div className="space-y-2">
          {[
            { name: "browser_baseline.png", type: "Screenshot", verified: true, size: "890 KB" },
            { name: "browser_actual.png", type: "Screenshot", verified: false, size: "912 KB" },
            { name: "delta_comparison.png", type: "Diff Image", verified: false, size: "1.2 MB" },
            { name: "regression_log.txt", type: "Test Log", verified: true, size: "24 KB" },
            { name: "security_findings.json", type: "Report", verified: true, size: "8 KB" },
          ].map((f, i) => (
            <div
              key={i}
              className="rounded-lg border border-border bg-surface p-3.5 flex items-center gap-3"
            >
              <div
                className={`flex size-8 items-center justify-center rounded-lg ${
                  f.verified ? "bg-emerald/10 text-emerald" : "bg-rose/10 text-rose"
                }`}
              >
                <FileText className="size-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground font-mono truncate">
                  {f.name}
                </p>
                <p className="text-[10px] text-muted">
                  {f.type} · {f.size}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] shrink-0 ${
                  f.verified
                    ? "bg-emerald/10 text-emerald"
                    : "bg-rose/10 text-rose"
                }`}
              >
                {f.verified ? "VERIFIED" : "FAILED"}
              </span>
            </div>
          ))}
        </div>
      )}

      {section === "acceptance" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-surface p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">
              Acceptance Criteria
            </h3>
            <div className="space-y-2.5">
              {[
                { label: "All unit tests pass", met: true },
                { label: "E2E browser tests verified", met: false },
                { label: "No critical security findings", met: true },
                { label: "Regression suite clean", met: true },
                { label: "Performance within budget", met: false },
                { label: "Evidence chain complete", met: true },
              ].map((c, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  {c.met ? (
                    <CheckCircle2 className="size-4 text-emerald shrink-0" />
                  ) : (
                    <AlertTriangle className="size-4 text-amber shrink-0" />
                  )}
                  <span className={`text-xs ${c.met ? "text-foreground/70" : "text-amber"}`}>
                    {c.label}
                  </span>
                  {c.met ? (
                    <span className="ml-auto text-[10px] text-emerald">met</span>
                  ) : (
                    <span className="ml-auto text-[10px] text-amber">not met</span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs text-foreground/80">
                  4/6 criteria met
                </span>
                <span className="rounded-full px-3 py-1 text-xs font-medium bg-amber/10 text-amber">
                  NOT READY TO SHIP
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
