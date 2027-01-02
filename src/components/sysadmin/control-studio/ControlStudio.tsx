"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Box, BrainCircuit, Workflow, FileClock, Share2, Gauge, RefreshCw,
} from "lucide-react";
import { useStudioData } from "@/components/cejos/studio/hooks/useStudioData";
import { useStudioEvents } from "@/components/cejos/studio/hooks/useStudioEvents";
import { StudioAssistant } from "@/components/cejos/studio/StudioAssistant";
import { studioFetch } from "@/lib/studio/studioClient";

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

/**
 * Shared panel wrapper over `useStudioData`. `fetcher` receives an
 * AbortSignal; the hook aborts it on unmount so a stale response never
 * rewrites the panel state. `reloadKey` (optional) forces a re-fetch when
 * it changes — used for cross-workspace event-driven refresh.
 */
function usePanel<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  reloadKey?: number
): Panel<T> & { reload: () => void } {
  const result = useStudioData<T>(fetcher, [reloadKey]);
  return {
    loading: result.status === "loading",
    error: result.error?.message ?? null,
    data: result.data,
    reload: result.reload,
  };
}

const VALID_VIEWS: ViewKey[] = ["architecture", "neural", "agent", "policy", "timeline", "waves"];

export function ControlStudio() {
  // Deep-link support (?view=agent, ?view=policy, …): the command palette and
  // other surfaces can land directly on a specific panel. An unknown or
  // missing view falls back to the default (architecture).
  const searchParams = useSearchParams();
  const initialView = (() => {
    const v = searchParams?.get("view");
    return v && (VALID_VIEWS as string[]).includes(v) ? (v as ViewKey) : "architecture";
  })();

  const [active, setActive] = useState<ViewKey>(initialView);

  // Sync the active view when the ?view= deep link changes (e.g. the command
  // palette navigates here while the page is already mounted). Adjusted
  // during render (React's "derive state from props" pattern) — no effect.
  const viewParam = searchParams?.get("view") ?? null;
  const [lastViewParam, setLastViewParam] = useState<string | null>(viewParam);
  if (viewParam !== lastViewParam) {
    setLastViewParam(viewParam);
    if (viewParam && (VALID_VIEWS as string[]).includes(viewParam)) {
      setActive(viewParam as ViewKey);
    }
  }
  // Cross-workspace event refresh (Workstream C): when a policy-verification
  // or agent-manifest event arrives, bump this so the active view re-fetches.
  const [reloadKey, setReloadKey] = useState(0);
  const reloadControlStudio = useCallback(() => setReloadKey((k) => k + 1), []);

  useStudioEvents({
    "policy.verification.failed": reloadControlStudio,
    "agent.manifest.updated": reloadControlStudio,
    "system.health.changed": reloadControlStudio,
  });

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

      {active === "architecture" && <ArchitectureView reloadKey={reloadKey} />}
      {active === "neural" && <NeuralMeshView reloadKey={reloadKey} />}
      {active === "agent" && <AgentMeshView reloadKey={reloadKey} />}
      {active === "policy" && <PolicyCicdView reloadKey={reloadKey} />}
      {active === "timeline" && <TaskTimelineView reloadKey={reloadKey} />}
      {active === "waves" && <WaveOrchestratorView reloadKey={reloadKey} />}

      {/* Studio-wide read-only, evidence-grounded assistant (Workstream B). */}
      <div className="relative">
        <StudioAssistant workspace="control" />
      </div>
    </div>
  );
}

function RefreshHint() {
  return (
    <span className="text-[11px] text-text-muted">
      Live data · refreshed when a view loads
    </span>
  );
}

/* ── 1. 3D Architecture ─────────────────────────────────────────────── */
const PLANE_SHELL = [
  { key: "control", name: "Control Plane", color: "#3b82f6" },
  { key: "data", name: "Data Plane", color: "#10b981" },
  { key: "execution", name: "Execution Plane", color: "#f59e0b" },
  { key: "stewardship", name: "Stewardship", color: "#a855f7" },
] as const;

interface ArchitectureState {
  kernel: {
    outbox: { pending: number; sent: number; deadLetter: number; total: number };
    llmCircuit: { open: boolean };
    retention: unknown[];
    deadlineSweep: { open: number; breached: number };
  };
  runtimeProfiles: Array<{ status: string }>;
  automationWorkflows: Array<{ status: string }>;
  adapters: Array<{ status: string }>;
  rbacQuorum: {
    governance: Array<{ isMetaRule: boolean }>;
    pendingQuorum: unknown[];
    roles: unknown[];
  };
  llmCircuitOpen: boolean;
  observability: {
    database: { available: boolean; dbSizeBytes: number | null };
  };
}

function formatDbBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function ArchitectureView({ reloadKey }: { reloadKey?: number }) {
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      studioFetch<ArchitectureState>("/api/sysadmin/state", { method: "GET", signal }),
    []
  );
  const { loading, error, data, reload } = usePanel<ArchitectureState | undefined>(fetcher, reloadKey);

  if (loading) return <LoadingState />;
  if (error) return <PanelError error={error} onRetry={reload} />;
  if (!data) {
    return (
      <EmptyState
        title="No live system state"
        hint="GET /api/sysadmin/state returned no data. No static topology is shown."
      />
    );
  }

  const activeProfiles = data.runtimeProfiles.filter((p) => p.status === "ACTIVE").length;
  const metaRules = data.rbacQuorum.governance.filter((g) => g.isMetaRule).length;
  const details: Record<string, string[]> = {
    control: [
      `${data.runtimeProfiles.length} runtime profiles (${activeProfiles} active)`,
      `${data.automationWorkflows.length} automation workflows`,
      `LLM circuit ${data.llmCircuitOpen ? "OPEN" : "closed"}`,
    ],
    data: [
      `Database ${data.observability.database.available ? "available" : "unavailable"} (${formatDbBytes(data.observability.database.dbSizeBytes)})`,
      `${data.kernel.retention.length} retention rules`,
      `${data.kernel.deadlineSweep.open} open / ${data.kernel.deadlineSweep.breached} breached deadline watches`,
    ],
    execution: [
      `${data.adapters.length} integration adapters`,
      `Outbox: ${data.kernel.outbox.pending} pending · ${data.kernel.outbox.sent} sent · ${data.kernel.outbox.deadLetter} dead`,
      `${data.kernel.outbox.total} outbox events total`,
    ],
    stewardship: [
      `${data.rbacQuorum.governance.length} governance actions (${metaRules} immutable meta-rules)`,
      `${data.rbacQuorum.pendingQuorum.length} pending quorum requests`,
      `${data.rbacQuorum.roles.length} roles`,
    ],
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-border bg-bg-surface p-5">
        <h2 className="text-sm font-semibold text-text-primary">4-Plane Topology</h2>
        <p className="mt-1 text-xs text-text-muted">
          Live counts hydrate from <code className="font-mono">GET /api/sysadmin/state</code>.
        </p>
        {/* Stacked isometric-ish planes (SVG, no WebGL) with links between them. */}
        <svg
          viewBox="0 0 360 256"
          className="mt-4 w-full"
          role="img"
          aria-label="Four-plane architecture diagram with connections between planes"
        >
          <defs>
            <marker
              id="plane-link-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 z" fill="#94a3b8" />
            </marker>
          </defs>
          {PLANE_SHELL.map((p, i) => {
            const y = 12 + i * 64;
            const hasNext = i < PLANE_SHELL.length - 1;
            return (
              <g key={p.key}>
                {hasNext && (
                  <line
                    x1={180}
                    y1={y + 44}
                    x2={180}
                    y2={y + 60}
                    stroke="#94a3b8"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    markerEnd="url(#plane-link-arrow)"
                  />
                )}
                <polygon
                  points={`20,${y + 22} 180,${y} 340,${y + 22} 180,${y + 44}`}
                  fill={p.color}
                  fillOpacity={0.14}
                  stroke={p.color}
                  strokeOpacity={0.6}
                />
                <text
                  x={180}
                  y={y + 27}
                  textAnchor="middle"
                  className="fill-[var(--text-primary)]"
                  fontSize="13"
                  fontWeight="600"
                >
                  {p.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col gap-3">
        {PLANE_SHELL.map((p) => (
          <div key={p.key} className="rounded-xl border border-border bg-bg-base p-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
              <span className="text-sm font-semibold text-text-primary">{p.name}</span>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-xs leading-relaxed text-text-muted">
              {(details[p.key] ?? []).map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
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
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = el.clientWidth;
      if (next > 0) setWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function DivisionMeshGraph({
  divisions,
  total,
  selected,
  onSelect,
}: {
  divisions: Record<string, ManifestRow[]>;
  total: number;
  selected: string | null;
  onSelect: (division: string) => void;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const names = Object.keys(divisions);
  const measured = Math.max(width, 280);
  const compact = width > 0 && width < 560;
  const height = compact ? 92 + names.length * 60 : 360;
  const hub = compact
    ? { x: measured / 2, y: 30 }
    : { x: measured / 2, y: height / 2 };
  const positions = names.map((name, i) => {
    if (compact) {
      return { name, x: measured / 2, y: 82 + i * 60 };
    }
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(names.length, 1);
    const rx = Math.max(82, measured * 0.34);
    const ry = Math.max(86, height * 0.34);
    return {
      name,
      x: hub.x + Math.cos(angle) * rx,
      y: hub.y + Math.sin(angle) * ry,
    };
  });
  const hubW = compact ? Math.min(measured - 24, 250) : 180;
  const hubH = compact ? 46 : 58;
  const nodeW = compact ? Math.min(measured - 24, 250) : 144;
  const nodeH = 40;

  return (
    <div className="mt-4 space-y-2">
      <div
        ref={ref}
        className="relative w-full overflow-hidden rounded-xl border border-border bg-bg-base"
        style={{ height }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${measured} ${height}`}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="division-link-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#94a3b8" />
            </marker>
          </defs>
          {positions.map((pos) => (
            <line
              key={pos.name}
              x1={hub.x}
              y1={hub.y}
              x2={pos.x}
              y2={pos.y}
              stroke={selected === pos.name ? "#0d9488" : "#94a3b8"}
              strokeWidth={selected === pos.name ? 2 : 1.4}
              strokeOpacity={0.55}
              markerEnd="url(#division-link-arrow)"
            />
          ))}
        </svg>

        <div
          className="absolute z-10 grid place-items-center rounded-xl border border-action-primary/40 bg-bg-surface px-3 text-center shadow-sm"
          style={{
            left: hub.x - hubW / 2,
            top: hub.y - hubH / 2,
            width: hubW,
            height: hubH,
          }}
        >
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">
              Agent manifests
            </p>
            <p className="text-xs font-semibold text-text-primary">
              {total} agents · {names.length} divisions
            </p>
          </div>
        </div>

        {positions.map((pos) => {
          const active = selected === pos.name;
          return (
            <button
              key={pos.name}
              type="button"
              onClick={() => onSelect(pos.name)}
              aria-pressed={active}
              title={`${pos.name}: ${(divisions[pos.name] ?? []).length} agents`}
              className={`absolute z-10 flex flex-col items-center justify-center rounded-lg border px-2 text-center transition-colors ${
                active
                  ? "border-action-primary bg-action-primary/10 text-action-primary ring-2 ring-action-primary/15"
                  : "border-border bg-bg-surface text-text-primary hover:border-action-primary/40"
              }`}
              style={{
                left: pos.x - nodeW / 2,
                top: pos.y - nodeH / 2,
                width: nodeW,
                height: nodeH,
              }}
            >
              <span className="max-w-full truncate text-[11px] font-semibold capitalize">
                {pos.name}
              </span>
              <span className="text-[10px] text-text-muted">
                {(divisions[pos.name] ?? []).length} agent
                {(divisions[pos.name] ?? []).length === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="h-px w-4 bg-slate-400" /> linked to manifest registry
        </span>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(selected)}
            className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-text-muted hover:bg-bg-elevated"
          >
            Show all divisions
          </button>
        )}
        <span className="ml-auto font-mono">
          {names.length} division{names.length === 1 ? "" : "s"} · {total} agents
        </span>
      </div>
    </div>
  );
}

function NeuralMeshView({ reloadKey }: { reloadKey?: number }) {
  const [selectedDivision, setSelectedDivision] = useState<string | null>(null);
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      studioFetch<{ divisions: Record<string, ManifestRow[]>; count: number }>(
        "/api/agent/manifests",
        { method: "GET", signal }
      ),
    []
  );
  const { loading, error, data, reload } = usePanel<
    { divisions: Record<string, ManifestRow[]>; count: number } | undefined
  >(fetcher, reloadKey);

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

  const visibleDivisions = selectedDivision
    ? names.filter((d) => d === selectedDivision)
    : names;

  return (
    <div className="space-y-4">
      {/* Live division clusters as a connected mesh (SVG edges + node cards). */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-text-primary">
          Division Mesh <span className="text-text-muted">({data?.count ?? 0} agents)</span>
        </h2>
        <p className="mt-1 text-[11px] text-text-muted">
          Edges connect the live agent manifest registry to each division returned
          by <code className="font-mono">GET /api/agent/manifests</code>. Select a
          division to filter its agents below.
        </p>
        <DivisionMeshGraph
          divisions={divisions}
          total={data?.count ?? 0}
          selected={selectedDivision}
          onSelect={(division) =>
            setSelectedDivision((current) =>
              current === division ? null : division
            )
          }
        />
      </div>

      {visibleDivisions.map((d) => (
        <div key={d} className="rounded-xl border border-border bg-bg-surface p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{d}</h3>
          <div className="mt-3 space-y-2">
            {(divisions[d] ?? []).map((m) => (
              <div
                key={m.agent_key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg-base px-3 py-2 sm:gap-3"
              >
                <div className="min-w-0 flex-1 basis-40">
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
function AgentMeshView({ reloadKey }: { reloadKey?: number }) {
  const fetcher = useCallback(
    async (signal: AbortSignal) => {
      const m = await studioFetch<{ count: number; divisions: Record<string, ManifestRow[]> }>(
        "/api/agent/manifests",
        { method: "GET", signal }
      );
      return { manifests: m.divisions ?? {} };
    },
    []
  );
  const { loading, error, data, reload } = usePanel<{
    manifests: Record<string, ManifestRow[]>;
  } | undefined>(fetcher, reloadKey);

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
            <span className="text-[11px] text-text-muted">
              {(divisions[d] ?? []).length} agent(s)
            </span>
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
function PolicyCicdView({ reloadKey }: { reloadKey?: number }) {
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      studioFetch<{ runs: VerificationRun[]; count: number }>(
        "/api/policy/verification-runs",
        { method: "GET", signal }
      ),
    []
  );
  const { loading, error, data, reload } = usePanel<{
    runs: VerificationRun[];
    count: number;
  } | undefined>(fetcher, reloadKey);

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
function TaskTimelineView({ reloadKey }: { reloadKey?: number }) {
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      studioFetch<{
        per_agent: UsageRollup[];
        circuit_state: CircuitState[];
      }>("/api/omniroute/usage?days=30", { method: "GET", signal }),
    []
  );
  const { loading, error, data, reload } = usePanel<{
    per_agent: UsageRollup[];
    circuit_state: CircuitState[];
  } | undefined>(fetcher, reloadKey);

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
function WaveOrchestratorView({ reloadKey }: { reloadKey?: number }) {
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      studioFetch<{ waves: WaveRow[]; count: number }>(
        "/api/autopilot/waves",
        { method: "GET", signal }
      ),
    []
  );
  const { loading, error, data, reload } = usePanel<{
    waves: WaveRow[];
    count: number;
  } | undefined>(fetcher, reloadKey);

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
