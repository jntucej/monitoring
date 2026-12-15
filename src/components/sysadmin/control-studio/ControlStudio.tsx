"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box, BrainCircuit, Workflow, FileClock, Share2, Gauge, RefreshCw,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";

/**
 * ControlStudio — the Autonomous Campus Control Studio.
 *
 * Six views, each hydrating from a real reader API (no mock arrays):
 *   1. 3D Architecture      — the 4-plane topology (control / data /
 *                             execution / stewardship) as a layered diagram
 *   2. Neural Mesh 3D       — agent_manifests grouped by division (8 clusters)
 *   3. Agent Mesh           — agent_registry + manifest status
 *   4. Policy & CI/CD       — policy_verification_runs (dry-run/lint ledger)
 *   5. Task Timeline        — omniroute_usage_ledger per-agent rollup + circuit state
 *   6. Wave Orchestrator    — autopilot_waves + their parallel step lanes
 *
 * Every panel surfaces an explicit retryable error or empty state; nothing
 * is hidden. The 3D views are SVG (no WebGL dependency) so they run on the
 * 8 GB CPU-only node.
 */

type ViewKey = "architecture" | "neural" | "agent" | "policy" | "timeline" | "waves";

const VIEWS: Array<{ key: ViewKey; label: string; icon: typeof Box }> = [
  { key: "architecture", label: "3D Architecture", icon: Box },
  { key: "neural", label: "Neural Mesh 3D", icon: BrainCircuit },
  { key: "agent", label: "Agent Mesh", icon: Share2 },
  { key: "policy", label: "Policy & CI/CD", icon: FileClock },
  { key: "timeline", label: "Task Timeline", icon: Gauge },
  { key: "waves", label: "Wave Orchestrator", icon: Workflow },
];

interface Panel<T = unknown> {
  loading: boolean;
  error: string | null;
  data: T | undefined;
}

function usePanel<T>(fetcher: () => Promise<T>): Panel<T> & { reload: () => void } {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<T | undefined>(undefined);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetcher()
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : "load failed"))
      .finally(() => setLoading(false));
  }, [fetcher]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { loading, error, data, reload };
}

export function ControlStudio() {
  const [active, setActive] = useState<ViewKey>("architecture");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {VIEWS.map(({ key, label, icon: Icon }) => {
            const isActive = active === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActive(key)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-action-primary text-white"
                    : "bg-bg-surface text-text-muted hover:bg-bg-elevated hover:text-text-primary"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
        <RefreshHint />
      </div>

      {active === "architecture" && <ArchitectureView />}
      {active === "neural" && <NeuralMeshView />}
      {active === "agent" && <AgentMeshView />}
      {active === "policy" && <PolicyCicdView />}
      {active === "timeline" && <TaskTimelineView />}
      {active === "waves" && <WaveOrchestratorView />}
    </div>
  );
}

function RefreshHint() {
  return (
    <span className="text-[11px] text-text-muted">
      Live data · 8 GB CPU-only node · zero WebGL
    </span>
  );
}

/* ── 1. 3D Architecture ─────────────────────────────────────────────── */
const PLANES = [
  {
    key: "control",
    name: "Control Plane",
    detail: "Central tenant registry, 1 reusable AUTOPILOT orchestrator, 48 logical agent manifests, local Ollama model gateway.",
    color: "#3b82f6",
  },
  {
    key: "data",
    name: "Data Plane",
    detail: "Per-institution isolated PostgreSQL + pgvector, strict tenant_id + RLS, versioned policy_versions, 1-yr hot → 8-yr cold R2 archive.",
    color: "#10b981",
  },
  {
    key: "execution",
    name: "Execution Plane",
    detail: "Redis-backed Python/FastAPI workers + integration_adapters over the 8 GB RAM CPU-only Debian edge node (Tailscale / Cloudflare Tunnel).",
    color: "#f59e0b",
  },
  {
    key: "stewardship",
    name: "Stewardship",
    detail: "Steward → Owner → Custodian separation, StepUpModal + two-person quorum, immutable meta-rule on governance_matrix + RBAC.",
    color: "#a855f7",
  },
] as const;

function ArchitectureView() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-bg-surface p-5">
        <h2 className="text-sm font-semibold text-text-primary">3-Plane Hybrid SaaS</h2>
        <p className="mt-1 text-xs text-text-muted">
          The kernel is zero-hardcoding: every threshold, roll format, curfew, SLA and retention
          window hydrates from <code className="font-mono">GET /api/config/catalog</code>.
        </p>
        {/* Stacked isometric-ish planes (SVG, no WebGL). */}
        <svg viewBox="0 0 360 240" className="mt-4 w-full" role="img" aria-label="Four-plane architecture diagram">
          {PLANES.map((p, i) => {
            const y = 20 + i * 52;
            return (
              <g key={p.key}>
                <polygon
                  points={`20,${y + 26} 180,${y} 340,${y + 26} 180,${y + 52}`}
                  fill={p.color}
                  fillOpacity={0.14}
                  stroke={p.color}
                  strokeOpacity={0.6}
                />
                <text x={180} y={y + 34} textAnchor="middle" className="fill-[var(--text-primary)]" fontSize="13" fontWeight="600">
                  {p.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col gap-3">
        {PLANES.map((p) => (
          <div key={p.key} className="rounded-xl border border-border bg-bg-base p-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
              <span className="text-sm font-semibold text-text-primary">{p.name}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-text-muted">{p.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── shared data types ───────────────────────────────────────────────── */
interface ManifestRow {
  agent_key: string;
  division: string;
  name: string;
  status: string;
  allowed_actions: string[];
  escalation_chain: string[];
  trace_retention_days: number;
}
interface VerificationRun {
  id: string;
  policy_table: string;
  target_status: string;
  verdict: "PASS" | "FAIL";
  violations: unknown[];
  triggered_role: string;
  started_at: string;
  duration_ms: number | null;
}
interface UsageRollup {
  agent_key: string | null;
  call_count: number;
  total_input_tokens: number | null;
  total_output_tokens: number | null;
  total_cost_cents: number | null;
}
interface CircuitState {
  provider_key: string;
  circuit_open: boolean;
  consecutive_failures: number;
  half_open_probe_at: string | null;
}
interface WaveRow {
  id: string;
  task_id: string;
  wave_index: number;
  status: string;
  task_status: string | null;
  task_objective: string | null;
  steps: Array<{
    step_index: number;
    step_key: string;
    status: string;
    attempts: number;
    last_error: string | null;
  }>;
}

function StatusPill({ status }: { status: string }) {
  const tone: Record<string, string> = {
    ACTIVE: "bg-emerald-500/10 text-emerald-500",
    PASS: "bg-emerald-500/10 text-emerald-500",
    COMPLETED: "bg-emerald-500/10 text-emerald-500",
    SUCCEEDED: "bg-emerald-500/10 text-emerald-500",
    PENDING: "bg-slate-500/10 text-slate-400",
    RUNNING: "bg-blue-500/10 text-blue-500",
    OPEN: "bg-blue-500/10 text-blue-500",
    FAIL: "bg-rose-500/10 text-rose-500",
    FAILED: "bg-rose-500/10 text-rose-500",
    DEAD_LETTER: "bg-rose-500/10 text-rose-500",
    BREACHED: "bg-rose-500/10 text-rose-500",
    CANCELLED: "bg-slate-500/10 text-slate-400",
    DRAFT: "bg-amber-500/10 text-amber-500",
    ARCHIVED: "bg-slate-500/10 text-slate-400",
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
        tone[status] ?? "bg-border text-text-muted"
      }`}
    >
      {status}
    </span>
  );
}

function PanelError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-center">
      <p className="text-xs text-rose-500">{error}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/20"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-bg-base p-8 text-center">
      <p className="text-sm font-medium text-text-primary">{title}</p>
      {hint && <p className="mt-1 text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="rounded-xl border border-border bg-bg-base p-8 text-center">
      <RefreshCw className="mx-auto h-5 w-5 animate-spin text-text-muted" />
      <p className="mt-2 text-xs text-text-muted">Loading…</p>
    </div>
  );
}

/* ── 2. Neural Mesh 3D ──────────────────────────────────────────────── */
function NeuralMeshView() {
  const { request } = useApi();
  const fetcher = useCallback(
    async () =>
      (await request<{ divisions: Record<string, ManifestRow[]>; count: number }>(
        "/api/agent/manifests"
      )).data,
    [request]
  );
  const { loading, error, data, reload } = usePanel<
    { divisions: Record<string, ManifestRow[]>; count: number } | undefined
  >(fetcher);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;
  const divisions: Record<string, ManifestRow[]> = data?.divisions ?? {};
  const names = Object.keys(divisions);
  if (names.length === 0)
    return (
      <EmptyState
        title="No active agent manifests"
        hint="Seed the 48 logical agent records in agent_manifests to render the neural mesh."
      />
    );

  return (
    <div className="space-y-4">
      {/* The 8 division clusters as a mesh (SVG nodes + edges). */}
      <div className="rounded-xl border border-border bg-bg-surface p-5">
        <h2 className="text-sm font-semibold text-text-primary">
          Division Mesh <span className="text-text-muted">({data?.count ?? 0} agents)</span>
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {names.map((d) => (
            <div key={d} className="rounded-lg border border-border bg-bg-base p-3">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-action-primary" />
                <span className="text-xs font-semibold uppercase tracking-wide text-text-primary">
                  {d}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-text-muted">
                {(divisions[d] ?? []).length} agent(s)
              </p>
            </div>
          ))}
        </div>
      </div>

      {names.map((d) => (
        <div key={d} className="rounded-xl border border-border bg-bg-surface p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{d}</h3>
          <div className="mt-3 space-y-2">
            {(divisions[d] ?? []).map((m) => (
              <div key={m.agent_key} className="flex items-center justify-between gap-3 rounded-lg bg-bg-base px-3 py-2">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-semibold text-action-primary">{m.agent_key}</span>
                  <span className="ml-2 text-xs text-text-muted">{m.name}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[11px] text-text-muted">
                    {m.allowed_actions?.length ?? 0} action(s)
                  </span>
                  <StatusPill status={m.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── 3. Agent Mesh ──────────────────────────────────────────────────── */
function AgentMeshView() {
  const { request } = useApi();
  const fetcher = useCallback(
    async () => {
      const m = await request<{ count: number; divisions: Record<string, ManifestRow[]> }>(
        "/api/agent/manifests"
      );
      return { manifests: m.data?.divisions ?? {} };
    },
    [request]
  );
  const { loading, error, data, reload } = usePanel<{
    manifests: Record<string, ManifestRow[]>;
  } | undefined>(fetcher);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;
  const divisions: Record<string, ManifestRow[]> = data?.manifests ?? {};
  const names = Object.keys(divisions);
  if (names.length === 0)
    return <EmptyState title="No agent manifests registered" hint="The agent mesh is empty." />;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {names.map((d) => (
        <div key={d} className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{d}</h3>
            <StatusPill status="ACTIVE" />
          </div>
          <ul className="mt-3 space-y-1.5">
            {(divisions[d] ?? []).map((m) => (
              <li key={m.agent_key} className="text-xs text-text-secondary">
                <span className="font-mono font-medium text-text-primary">{m.name}</span>
                {m.escalation_chain?.length ? (
                  <span className="text-text-muted"> → {m.escalation_chain.join(" → ")}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ── 4. Policy & CI/CD ──────────────────────────────────────────────── */
function PolicyCicdView() {
  const { request } = useApi();
  const fetcher = useCallback(
    async () =>
      (await request<{ runs: VerificationRun[]; count: number }>("/api/policy/verification-runs"))
        .data,
    [request]
  );
  const { loading, error, data, reload } = usePanel<{
    runs: VerificationRun[];
    count: number;
  } | undefined>(fetcher);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;
  const runs: VerificationRun[] = data?.runs ?? [];
  if (runs.length === 0)
    return (
      <EmptyState
        title="No verification runs yet"
        hint="Dry-run / lint passes land here when a policy transitions DRAFT → DRY_RUN_VERIFIED."
      />
    );

  const passCount = runs.filter((r) => r.verdict === "PASS").length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <p className="text-xs text-text-muted">Total runs</p>
          <p className="text-2xl font-bold text-text-primary">{runs.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <p className="text-xs text-text-muted">Pass rate</p>
          <p className="text-2xl font-bold text-emerald-500">
            {Math.round((passCount / runs.length) * 100)}%
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-bg-base text-text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Policy</th>
              <th className="px-3 py-2 font-medium">Transition</th>
              <th className="px-3 py-2 font-medium">Verdict</th>
              <th className="px-3 py-2 font-medium">Triggered by</th>
              <th className="px-3 py-2 font-medium">When</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2 font-mono text-text-primary">{r.policy_table}</td>
                <td className="px-3 py-2 text-text-muted">{r.target_status}</td>
                <td className="px-3 py-2">
                  <StatusPill status={r.verdict} />
                  {r.verdict === "FAIL" && (
                    <span className="ml-2 text-[11px] text-rose-500">
                      {(r.violations ?? []).length} violation(s)
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-text-muted">{r.triggered_role}</td>
                <td className="px-3 py-2 text-text-muted">
                  {new Date(r.started_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── 5. Task Timeline ──────────────────────────────────────────────── */
function TaskTimelineView() {
  const { request } = useApi();
  const fetcher = useCallback(
    async () =>
      (
        await request<{
          per_agent: UsageRollup[];
          circuit_state: CircuitState[];
        }>("/api/omniroute/usage?days=30")
      ).data,
    [request]
  );
  const { loading, error, data, reload } = usePanel<{
    per_agent: UsageRollup[];
    circuit_state: CircuitState[];
  } | undefined>(fetcher);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;

  const rollups: UsageRollup[] = data?.per_agent ?? [];
  const circuits: CircuitState[] = data?.circuit_state ?? [];
  const maxCost = Math.max(1, ...rollups.map((r) => Number(r.total_cost_cents ?? 0)));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h2 className="text-sm font-semibold text-text-primary">Per-agent spend (30d)</h2>
        {rollups.length === 0 ? (
          <p className="mt-3 text-xs text-text-muted">No usage recorded in the window.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {rollups.map((r) => (
              <div key={r.agent_key ?? "ad-hoc"}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-text-primary">{r.agent_key ?? "ad-hoc"}</span>
                  <span className="text-text-muted">
                    {Number(r.total_cost_cents ?? 0).toLocaleString()}¢ · {Number(r.call_count)} call(s)
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-action-primary"
                    style={{
                      width: `${Math.round(
                        (Number(r.total_cost_cents ?? 0) / maxCost) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h2 className="text-sm font-semibold text-text-primary">LLM circuit state</h2>
        {circuits.length === 0 ? (
          <p className="mt-3 text-xs text-text-muted">
            No circuit-breaker state recorded (all providers closed).
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {circuits.map((c) => (
              <div key={c.provider_key} className="flex items-center justify-between text-xs">
                <span className="font-mono text-text-primary">{c.provider_key}</span>
                <span className={c.circuit_open ? "text-rose-500" : "text-emerald-500"}>
                  {c.circuit_open
                    ? `OPEN · ${c.consecutive_failures} fail · deterministic fallback`
                    : "closed"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 6. Wave Orchestrator ──────────────────────────────────────────── */
function WaveOrchestratorView() {
  const { request } = useApi();
  const fetcher = useCallback(
    async () =>
      (await request<{ waves: WaveRow[]; count: number }>("/api/autopilot/waves")).data,
    [request]
  );
  const { loading, error, data, reload } = usePanel<{
    waves: WaveRow[];
    count: number;
  } | undefined>(fetcher);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;
  const waves: WaveRow[] = data?.waves ?? [];
  if (waves.length === 0)
    return (
      <EmptyState
        title="No autopilot waves yet"
        hint="Waves are parallel step groups inside an autopilot task; they appear once a task is decomposed."
      />
    );

  return (
    <div className="space-y-3">
      {waves.map((w) => (
        <div key={w.id} className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-text-primary">
                wave #{w.wave_index}
              </span>
              <span className="text-xs text-text-muted">{w.task_objective ?? w.task_id}</span>
            </div>
            <StatusPill status={w.status} />
          </div>
          {/* Parallel step lanes. */}
          <div className="mt-3 flex flex-wrap gap-2">
            {(w.steps ?? []).map((s) => (
              <div
                key={`${s.step_index}-${s.step_key}`}
                className="rounded-lg border border-border bg-bg-base px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-text-primary">{s.step_key}</span>
                  <StatusPill status={s.status} />
                </div>
                {s.last_error && (
                  <p className="mt-1 truncate text-[10px] text-rose-500" title={s.last_error}>
                    {s.last_error}
                  </p>
                )}
              </div>
            ))}
            {(w.steps ?? []).length === 0 && (
              <span className="text-xs text-text-muted">No steps in this wave.</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
