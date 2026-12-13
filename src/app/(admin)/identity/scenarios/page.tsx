"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityEmptyState,
  IdentityErrorState,
} from "@/components/identity/identity-primitives";
import { useEffect, useState } from "react";
import { FlaskConical, CheckCircle2, XCircle, GitMerge, RefreshCw } from "lucide-react";
import type { Scenario, ScenarioResult, ScenarioInput } from "@/lib/identity/scenarios";

type Size = "small" | "medium" | "performance";

interface SuiteResponse {
  size: Size;
  dataset: { users: number; identities: number; sessions: number };
  sizes: Record<string, number>;
  scenarios: Array<{ scenario: Scenario; input: ScenarioInput; result: ScenarioResult }>;
}

const SIZES: Array<{ id: Size; label: string; hint: string }> = [
  { id: "small", label: "Small", hint: "30 records — default dev seed" },
  { id: "medium", label: "Medium", hint: "120 records — testing dataset" },
  { id: "performance", label: "Performance", hint: "400 records — larger dataset" },
];

export default function IdentityScenariosPage() {
  const [size, setSize] = useState<Size>("small");
  const [focus, setFocus] = useState<string | null>(null);

  const qs = focus ? `?size=${size}&scenario=${focus}` : `?size=${size}`;
  const res = useIdentityApi<SuiteResponse>(`/api/v1/identity/scenarios${qs}`, [size, focus]);

  const report = res.data?.scenarios ?? [];
  const focused = focus
    ? report.find((r) => r.scenario.id === focus)
    : null;

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;

  return (
    <div className="space-y-6">
      <IdentityPageHeader
        title="Mock Scenarios"
        subtitle="Deterministic failure & success simulation for the identity service layer. No credentials, no personal data."
        actions={
          <button
            onClick={() => res.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-surface"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Re-run
          </button>
        }
      />

      {/* Dataset size picker */}
      <div className="flex flex-wrap gap-2">
        {SIZES.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSize(s.id);
              setFocus(null);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs ${
              size === s.id
                ? "border-action-primary/40 bg-action-primary/12 text-action-primary font-medium"
                : "border-border text-text-muted hover:bg-bg-surface"
            }`}
          >
            {s.label} <span className="text-[10px] opacity-70">({s.hint})</span>
          </button>
        ))}
      </div>

      {res.data && (
        <p className="text-xs text-text-muted">
          Dataset <code className="font-mono">{res.data.size}</code> ·{" "}
          {res.data.dataset.users} users · {res.data.dataset.identities} linked ·{" "}
          {res.data.dataset.sessions} sessions
        </p>
      )}

      {/* Single-scenario focus view */}
      {focused && (
        <ScenarioCard report={focused} onClearFocus={() => setFocus(null)} />
      )}

      {/* Full suite table */}
      {report.length ? (
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-xs">
            <thead className="bg-bg-surface">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-text-muted">Scenario</th>
                <th className="px-3 py-2 text-left font-semibold text-text-muted">Outcome</th>
                <th className="px-3 py-2 text-left font-semibold text-text-muted">Code</th>
                <th className="px-3 py-2 text-left font-semibold text-text-muted">Result</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.map((r) => (
                <tr key={r.scenario.id} className="hover:bg-bg-elevated/40">
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-text-primary">{r.scenario.name}</div>
                    <div className="text-[11px] text-text-muted max-w-md">{r.scenario.summary}</div>
                  </td>
                  <td className="px-3 py-2.5"><OutcomeBadge outcome={r.result.outcome} /></td>
                  <td className="px-3 py-2.5"><code className="font-mono text-[11px] text-text-secondary">{r.result.code}</code></td>
                  <td className="px-3 py-2.5 text-text-secondary max-w-xs truncate" title={r.result.note}>{r.result.note}</td>
                  <td className="px-3 py-2.5 text-right">
                    <button onClick={() => setFocus(r.scenario.id)} className="text-action-primary hover:underline">
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !res.data && <IdentityEmptyState title="Running scenarios…" />
      )}
    </div>
  );
}

function ScenarioCard({ report, onClearFocus }: { report: SuiteResponse["scenarios"][number]; onClearFocus: () => void }) {
  const r = report.result;
  return (
    <div className="rounded-xl border border-border bg-bg-elevated p-5">
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <FlaskConical className="w-4 h-4 text-action-primary" />
            {report.scenario.name}
          </div>
          <p className="text-xs text-text-muted mt-1">{report.scenario.summary}</p>
        </div>
        <button onClick={onClearFocus} className="text-xs text-text-muted hover:text-text-primary">← Back to suite</button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <OutcomeBadge outcome={r.outcome} />
        <code className="font-mono text-xs text-text-secondary">{r.code}</code>
      </div>

      <p className="text-sm text-text-secondary mb-3">{r.note}</p>

      {/* Deterministic input echo */}
      <details className="text-xs text-text-muted">
        <summary className="cursor-pointer hover:text-text-primary">Deterministic input</summary>
        <pre className="mt-2 rounded-lg border border-border bg-bg-surface p-3 font-mono text-[11px] overflow-auto">{JSON.stringify(report.input, null, 2)}</pre>
      </details>

      {r.import && (
        <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
          <Stat value={r.import.total} label="Rows" />
          <Stat value={r.import.valid} label="Valid" tone="text-emerald-400" />
          <Stat value={r.import.rejected} label="Rejected" tone="text-rose-400" />
          <Stat value={r.import.duplicates} label="Duplicates" tone="text-amber-400" />
        </div>
      )}
    </div>
  );
}

function Stat({ value, label, tone = "text-text-primary" }: { value: number; label: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-border bg-bg-surface p-2">
      <div className={`text-lg font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="text-[10px] text-text-muted">{label}</div>
    </div>
  );
}

function OutcomeBadge({ outcome }: { outcome: "success" | "failure" | "conflict" }) {
  const map = {
    success: { icon: CheckCircle2, cls: "text-emerald-400 bg-emerald-500/15" },
    failure: { icon: XCircle, cls: "text-rose-400 bg-rose-500/15" },
    conflict: { icon: GitMerge, cls: "text-amber-400 bg-amber-500/15" },
  };
  const m = map[outcome];
  const Icon = m.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${m.cls}`}>
      <Icon className="w-3.5 h-3.5" /> {outcome}
    </span>
  );
}
