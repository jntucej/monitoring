"use client";

import { useState, useEffect } from "react";
import {
  Layers,
  Cpu,
  Users,
  Shield,
  GitBranch,
  Server,
  Network,
  Database,
  Globe,
  RefreshCw,
  Zap,
  CloudCog,
  AlertTriangle,
  CheckCircle2,
  Brain,
  Play,
  X,
  Clock,
  Activity,
  type LucideIcon,
} from "lucide-react";
import { studioFetch } from "@/lib/studio/studioClient";
import { StudioAssistant } from "@/components/cejos/studio/StudioAssistant";

interface Division {
  id: string;
  name: string;
  agents: string[];
}

interface ManifestRow {
  agent_key?: string;
  name?: string;
}

interface SelfImprovementGap {
  id: string;
  classId: string | null;
  subjectCode: string | null;
  sectionTag: string | null;
  topic: string;
  question: string;
  sampleQuestions: string[];
  abstentionCount: number;
  status: string;
  createdAt: string | null;
}

interface SelfImprovementPromotion {
  id: string;
  questionPattern: string;
  answerText: string;
  topic: string;
  classId: string | null;
  subjectCode: string | null;
  confirmedByRole: string;
  sourceKind: string;
  sourceRef: string | null;
  createdAt: string | null;
}

interface SelfImprovementData {
  gaps: SelfImprovementGap[];
  promotions: SelfImprovementPromotion[];
  confirmed: { total: number; last7d: number };
  abstentions: { open: number; clustered: number; promoted: number; dismissed: number };
  loop: {
    enabled: boolean | null;
    effectiveEnabled: boolean;
    controlReason: string | null;
    disabledAt: string | null;
    profileVersion: number | null;
    knobs: {
      minCount: number | null;
      cosineThreshold: number | null;
      circuitFailSec: number | null;
      halfOpenProbeSec: number | null;
    } | null;
  };
  outbox: {
    gapCards: { pending: number; sent: number; dead: number };
    kbConfirmed: { pending: number; sent: number; dead: number };
  };
  meta: {
    as_of: string;
    source: string;
    errors?: Partial<Record<string, string>>;
  };
}

interface SysadminStateData {
  identity: { name: string | null; role: string };
  kernel: {
    outbox: { pending: number; sent: number; deadLetter: number; total: number };
    llmCircuit: { open: boolean; lastProbeAt: string | null; consecutiveFailures: number };
    retention: Array<{
      artifactType: string;
      hotTtlDays: number;
      coldTtlYears: number;
      status: string;
      exportFormat: string;
    }>;
    deadlineSweep: { open: number; breached: number };
  };
  outboxDlq: Array<{
    id: string;
    eventType: string;
    attempts: number;
    lastError: string | null;
    payload: string | null;
    createdAt: string;
  }>;
  dedupHits: Array<{
    key: string;
    source: string;
    eventType: string;
    processedAt: string;
  }>;
  runtimeProfiles: Array<{
    key: string;
    version: number;
    status: string;
    config: Record<string, unknown>;
  }>;
  adapters: Array<{
    key: string;
    direction: string;
    status: string;
    transport: string | null;
    idempotencyTemplate: string | null;
  }>;
  automationWorkflows: Array<{
    key: string;
    trigger: string;
    status: string;
    pipeline: string[];
  }>;
  programBlueprints: Array<{ key: string; name: string; status: string }>;
  rbacQuorum: {
    governance: Array<{
      actionKey: string;
      channel: string;
      requiredApprovers: number;
      status: string;
      isMetaRule: boolean;
    }>;
    pendingQuorum: Array<{
      actionKey: string;
      requestedBy: string | null;
      createdAt: string;
    }>;
    roles: Array<{ code: string; name: string | null }>;
  };
  llmCircuitOpen: boolean;
  observability: {
    redis: { reachable: boolean; source: string; cacheHitRatio: number | null };
    infrastructure: {
      hostname: string;
      uptimeSeconds: number;
      loadAvg: number[];
      cpuCount: number;
      memory: { totalBytes: number; usedPercent: number };
    } | null;
    database: {
      available: boolean;
      connections: { total: number; active: number; idle: number };
      dbSizeBytes: number | null;
      lockCount: number;
    };
    prometheus: { ok: boolean; latencyMs: number | null };
    workerJobs: Array<{ job: string; status: string; lastRun: string | null }> | null;
  };
  backup: {
    deployments: Array<{ id: string; label: string | null; status: string; createdAt: string }> | null;
    lastBackupAt: string | null;
  };
}

type LoadStatus = "loading" | "ready" | "error";

const TOPIC_OPTIONS = [
  "academic",
  "timetable",
  "exam",
  "hostel",
  "curfew",
  "campus",
  "policy",
] as const;

type TopicOption = (typeof TOPIC_OPTIONS)[number];

function isTopicOption(value: string): value is TopicOption {
  return (TOPIC_OPTIONS as readonly string[]).includes(value);
}

function csrfHeaders(): Record<string, string> {
  const token = document.cookie.match(/__Host-gate_csrf=([^;]+)/)?.[1] ?? "csrf";
  return { "Content-Type": "application/json", "x-csrf-token": token };
}

// `extractErrorMessage` removed — envelope parsing now lives in the
// authoritative studioClient (src/lib/studio/studioClient.ts).
// The GapCard promote/dismiss POST paths below keep their own small
// `error`/`message` extraction because those are raw fetch calls that go
// through `csrfHeaders()` rather than `studioFetch` (the studioClient does
// not carry the CSRF cookie the POST paths need).

function extractPostError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  const record = body as { message?: unknown; error?: unknown };
  if (typeof record.message === "string" && record.message) return record.message;
  if (typeof record.error === "string" && record.error) return record.error;
  if (record.error && typeof record.error === "object") {
    const nested = record.error as { message?: unknown; code?: unknown };
    if (typeof nested.message === "string" && nested.message) return nested.message;
    if (typeof nested.code === "string" && nested.code) return nested.code;
  }
  return fallback;
}

/**
 * Studio reader via the unified client. No local envelope logic — the
 * studioClient is the single authoritative parser for studio API responses.
 */
function fetchJson<T>(url: string): Promise<T> {
  return studioFetch<T>(url, { method: "GET" });
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString();
}

function formatDuration(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    const text = JSON.stringify(value);
    return text.length > 80 ? `${text.slice(0, 77)}…` : text;
  } catch {
    return String(value);
  }
}

type View =
  | "system"
  | "engines"
  | "agents"
  | "governance"
  | "self-improvement"
  | "reliability"
  | "integrations"
  | "deployment";

const views: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "system", label: "System", icon: Layers },
  { id: "engines", label: "Engines", icon: Cpu },
  { id: "agents", label: "Agents", icon: Users },
  { id: "governance", label: "Governance", icon: Shield },
  { id: "self-improvement", label: "Self-improvement", icon: Brain },
  { id: "reliability", label: "Reliability", icon: GitBranch },
  { id: "integrations", label: "Integrations", icon: Server },
  { id: "deployment", label: "Deployment", icon: Network },
];

const DIVISION_ACCENTS = [
  "from-teal-500 to-emerald-400",
  "from-sky-500 to-cyan-400",
  "from-violet-500 to-fuchsia-400",
  "from-amber-500 to-orange-400",
  "from-rose-500 to-pink-400",
  "from-indigo-500 to-blue-400",
  "from-emerald-500 to-lime-400",
  "from-cyan-500 to-sky-400",
];

const PLANE_META: {
  icon: LucideIcon;
  label: string;
  bar: string;
  tile: string;
  chip: string;
}[] = [
  {
    icon: CloudCog,
    label: "Control",
    bar: "from-blue-500 to-sky-400",
    tile: "bg-blue-50 text-blue-700 border-blue-100",
    chip: "border-blue-100 bg-blue-50/50 text-blue-900/80",
  },
  {
    icon: Database,
    label: "Data",
    bar: "from-violet-500 to-fuchsia-400",
    tile: "bg-violet-50 text-violet-700 border-violet-100",
    chip: "border-violet-100 bg-violet-50/50 text-violet-900/80",
  },
  {
    icon: Globe,
    label: "Execution",
    bar: "from-teal-500 to-emerald-400",
    tile: "bg-teal-50 text-teal-700 border-teal-100",
    chip: "border-teal-100 bg-teal-50/50 text-teal-900/80",
  },
];

function ViewHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-6 max-w-2xl">
      <p className="studio-eyebrow">{eyebrow}</p>
      <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{subtitle}</p>
    </div>
  );
}

function StateError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="studio-surface flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="max-w-md text-xs leading-relaxed text-slate-500">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
      >
        <RefreshCw className="size-3.5" />
        Retry
      </button>
    </div>
  );
}

function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="studio-surface p-5">
          <div className="studio-skeleton h-9 w-9 rounded-xl" />
          <div className="studio-skeleton mt-4 h-3.5 w-28" />
          <div className="studio-skeleton mt-2 h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

function SystemTopology({
  planes,
  rootSummary,
}: {
  planes: Array<{ label: string; purpose: string; components: string[] }>;
  rootSummary: string;
}) {
  const linkCount = planes.reduce((n, p) => n + p.components.length, 0);
  return (
    <section
      className="studio-surface p-4 sm:p-5"
      aria-label="Connected live system topology"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600">
            <Network className="size-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-slate-900">
              Connected live topology
            </h3>
            <p className="text-[11px] text-slate-500">
              Each link is a live containment relationship from the fetched state.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-500">
          {planes.length} planes · {linkCount} linked components
        </span>
      </div>

      <div className="mt-5">
        <div className="flex justify-center">
          <div className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center shadow-[0_10px_24px_-18px_rgba(15,23,42,0.35)]">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400">
              Live state
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-900">
              Runtime snapshot
            </p>
            <p className="mx-auto mt-0.5 max-w-[18rem] text-[10px] leading-snug text-slate-500">
              {rootSummary}
            </p>
          </div>
        </div>

        <div className="hidden md:block" aria-hidden>
          <div className="mx-auto h-4 w-px bg-slate-200" />
          <div className="mx-[calc(16.666%+0.5rem)] h-px bg-slate-200" />
        </div>

        <div className="mt-2 grid gap-5 md:mt-0 md:grid-cols-3">
          {planes.map((plane, i) => {
            const meta = PLANE_META[i] ?? PLANE_META[2];
            const Icon = meta.icon;
            return (
              <div key={plane.label} className="flex min-w-0 flex-col">
                <div className="mx-auto h-4 w-px bg-slate-200" aria-hidden />
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.3)]">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg border ${meta.tile}`}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {plane.label}
                      </p>
                      <p className="truncate text-[10px] text-slate-500">
                        {plane.purpose}
                      </p>
                    </div>
                  </div>
                </div>

                {plane.components.length > 0 && (
                  <div className="relative ml-4 mt-3 pl-4">
                    <span
                      aria-hidden
                      className="absolute -top-3 bottom-3 left-0 w-px bg-slate-200"
                    />
                    <span
                      aria-hidden
                      className="absolute left-0 top-1/2 h-px w-4 bg-slate-200"
                    />
                    <ul className="space-y-2">
                      {plane.components.map((component) => (
                        <li key={component} className="relative">
                          <span
                            aria-hidden
                            className="absolute -left-4 top-1/2 h-px w-4 bg-slate-200"
                          />
                          <span
                            className={`block rounded-lg border px-2.5 py-1.5 text-[11px] font-medium leading-snug ${meta.chip}`}
                          >
                            {component}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-400">
        Links describe ownership only: runtime profiles, workflows, adapters,
        retention rules and kernel queues are grouped under the live plane they
        are reported in. No inferred dependencies are drawn.
      </p>
    </section>
  );
}

function EmptyCard({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="studio-surface p-8 text-center">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">{hint}</p>
    </div>
  );
}

function statusTone(status: string): string {
  const s = status.toUpperCase();
  if (["ACTIVE", "SENT", "CONFIRMED", "RESOLVED", "PROMOTED"].includes(s)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (["PENDING", "OPEN", "CLUSTERED", "DRAFT", "DRY_RUN_VERIFIED"].includes(s)) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  if (["DEAD_LETTER", "BREACHED", "FAILED", "DISMISSED", "RETIRED"].includes(s)) {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  return "border-slate-200 bg-slate-50 text-slate-600";
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider ${statusTone(status)}`}
    >
      {status}
    </span>
  );
}

function GapCard({
  gap,
  onPromoted,
}: {
  gap: SelfImprovementGap;
  onPromoted: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [topic, setTopic] = useState<TopicOption>(
    isTopicOption(gap.topic) ? gap.topic : "academic",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submitPromote = async () => {
    const trimmed = answer.trim();
    if (!trimmed) {
      setError("Write an answer before promoting this gap.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/sysadmin/self-improvement", {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({
          action: "promote",
          clusterId: gap.id,
          answer: trimmed,
          topic,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: unknown;
        message?: unknown;
        data?: { confirmedKnowledgeId?: string; abstentionsPromoted?: number };
      } | null;
      if (!res.ok || body?.success === false) {
        throw new Error(extractPostError(body, `HTTP ${res.status}`));
      }
      setMessage(
        `Promoted to confirmed knowledge (${body?.data?.confirmedKnowledgeId ?? "saved"}) · ${body?.data?.abstentionsPromoted ?? 0} abstention(s) marked`,
      );
      setAnswer("");
      onPromoted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Promotion failed");
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    if (typeof window !== "undefined" && !window.confirm("Dismiss this knowledge gap?")) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/sysadmin/self-improvement", {
        method: "POST",
        headers: csrfHeaders(),
        body: JSON.stringify({ action: "dismiss", clusterId: gap.id }),
      });
      const body = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: unknown;
        message?: unknown;
      } | null;
      if (!res.ok || body?.success === false) {
        throw new Error(extractPostError(body, `HTTP ${res.status}`));
      }
      setMessage("Gap dismissed.");
      onPromoted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dismiss failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="studio-surface studio-lift p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700">
              {gap.topic || "uncategorized"}
            </span>
            {gap.subjectCode && (
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                {gap.subjectCode}
                {gap.sectionTag ? ` · ${gap.sectionTag}` : ""}
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold leading-snug tracking-tight text-slate-900">
            {gap.question}
          </h3>
        </div>
        <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-700">
          {gap.abstentionCount} miss{gap.abstentionCount === 1 ? "" : "es"}
        </span>
      </div>

      {gap.sampleQuestions.length > 0 && (
        <ul className="mb-3 space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] text-slate-600">
          {gap.sampleQuestions.slice(0, 4).map((q, i) => (
            <li key={`${gap.id}-sample-${i}`} className="truncate">
              · {q}
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="Write the confirmed answer to promote into institutional memory…"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={topic}
            onChange={(e) => {
              const v = e.target.value;
              if (isTopicOption(v)) setTopic(v);
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-300 focus:outline-none"
            aria-label="Knowledge topic"
          >
            {TOPIC_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={submitPromote}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="size-3.5" />
            {busy ? "Working…" : "Promote to confirmed knowledge"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={dismiss}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-3.5" />
            Dismiss
          </button>
        </div>
        {error && (
          <p className="flex items-center gap-1.5 text-[11px] text-rose-600">
            <AlertTriangle className="size-3.5 shrink-0" /> {error}
          </p>
        )}
        {message && (
          <p className="flex items-center gap-1.5 text-[11px] text-emerald-700">
            <CheckCircle2 className="size-3.5 shrink-0" /> {message}
          </p>
        )}
      </div>

      <p className="mt-3 font-mono text-[10px] text-slate-400">
        gap {gap.id.slice(0, 8)} · {formatDate(gap.createdAt)}
      </p>
    </div>
  );
}

export default function ArchitectureExplorer() {
  const [activeView, setActiveView] = useState<View>("system");

  const [divisions, setDivisions] = useState<Division[]>([]);
  const [registryStatus, setRegistryStatus] = useState<LoadStatus>("loading");

  const [sysState, setSysState] = useState<SysadminStateData | null>(null);
  const [stateStatus, setStateStatus] = useState<LoadStatus>("loading");

  const [loopData, setLoopData] = useState<SelfImprovementData | null>(null);
  const [loopStatus, setLoopStatus] = useState<LoadStatus>("loading");

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetchJson<{ divisions?: Record<string, ManifestRow[]> }>("/api/agent/manifests")
      .then((payload) => {
        if (cancelled) return;
        const divs = payload.divisions ?? {};
        setDivisions(
          Object.entries(divs).map(([divName, agents]) => ({
            id: divName,
            name: divName.charAt(0).toUpperCase() + divName.slice(1),
            agents: (agents ?? [])
              .map((a) => String(a.name ?? a.agent_key ?? "").trim())
              .filter(Boolean),
          })),
        );
        setRegistryStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setDivisions([]);
        setRegistryStatus("error");
      });

    fetchJson<SysadminStateData>("/api/sysadmin/state")
      .then((payload) => {
        if (cancelled) return;
        setSysState(payload);
        setStateStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setSysState(null);
        setStateStatus("error");
      });

    fetchJson<SelfImprovementData>("/api/sysadmin/self-improvement")
      .then((payload) => {
        if (cancelled) return;
        setLoopData(payload);
        setLoopStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setLoopData(null);
        setLoopStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryAll = () => {
    setRegistryStatus("loading");
    setStateStatus("loading");
    setLoopStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const retryRegistry = () => {
    setRegistryStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const retryState = () => {
    setStateStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const retryLoop = () => {
    setLoopStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const agentTotal = divisions.reduce((n, d) => n + (d.agents?.length ?? 0), 0);
  const activeIndex = views.findIndex((v) => v.id === activeView);

  const planeRows = (() => {
    if (!sysState) return [];

    const activeProfiles = sysState.runtimeProfiles.filter((p) => p.status === "ACTIVE").length;
    const confirmed =
      loopStatus === "ready" && loopData
        ? `${loopData.confirmed.total} confirmed knowledge entries`
        : "confirmed knowledge unavailable";
    const gaps =
      loopStatus === "ready" && loopData
        ? `${loopData.gaps.length} open knowledge gaps`
        : "knowledge gaps unavailable";
    const loopStatusText =
      loopStatus === "ready" && loopData
        ? `self-improvement loop ${loopData.loop.effectiveEnabled ? "enabled" : "disabled"}`
        : "self-improvement status unavailable";
    return [
      {
        label: "Control Plane",
        purpose: "Live runtime control surfaces",
        components: [
          registryStatus === "ready"
            ? `${agentTotal} active agent manifests across ${divisions.length} divisions`
            : "agent registry unavailable",
          `${sysState.runtimeProfiles.length} runtime profiles · ${activeProfiles} active`,
          `${sysState.automationWorkflows.length} automation workflows`,
          loopStatusText,
        ],
      },
      {
        label: "Data Plane",
        purpose: "Live institutional data & memory",
        components: [
          `database ${sysState.observability.database.available ? "available" : "unavailable"} · ${formatBytes(sysState.observability.database.dbSizeBytes)}`,
          `${sysState.kernel.retention.length} retention policies`,
          confirmed,
          gaps,
        ],
      },
      {
        label: "Execution Plane",
        purpose: "Live edge execution & integration",
        components: [
          `${sysState.adapters.length} integration adapters`,
          `outbox ${sysState.kernel.outbox.pending} pending · ${sysState.kernel.outbox.deadLetter} dead-letter`,
          `LLM circuit ${sysState.kernel.llmCircuit.open ? "OPEN" : "closed"}`,
          `deadline watches ${sysState.kernel.deadlineSweep.open} open · ${sysState.kernel.deadlineSweep.breached} breached`,
        ],
      },
    ];
  })();

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Page header + tab switcher */}
      <div className="studio-glass shrink-0 border-b border-slate-200/80">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-[0_10px_22px_-12px_rgba(2,132,199,0.8)]">
              <Network className="size-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                Architecture Explorer
              </h1>
              <p className="text-xs text-slate-500">
                Live mechanisms, runtime profiles, governance and self-improvement
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider ${
                registryStatus === "ready"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : registryStatus === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  registryStatus === "ready"
                    ? "animate-pulse-dot bg-emerald-500"
                    : registryStatus === "error"
                      ? "bg-rose-500"
                      : "bg-slate-400"
                }`}
              />
              {registryStatus === "ready"
                ? `Registry · ${agentTotal} agents`
                : registryStatus === "error"
                  ? "Registry unavailable"
                  : "Loading registry…"}
            </span>
            <button
              type="button"
              onClick={retryAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
              title="Reload live data"
            >
              <RefreshCw className="size-3" />
              Refresh
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-6xl px-4 pb-4 sm:px-6 lg:px-8">
          <div className="studio-scroll inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white/80 p-1 shadow-sm">
            {views.map((v) => {
              const Icon = v.icon;
              const active = activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveView(v.id)}
                  aria-pressed={active}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon
                    className={`size-3.5 ${active ? "text-teal-300" : "text-slate-400"}`}
                  />
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="relative studio-scroll flex-1 overflow-y-auto">
        {/* Studio-wide read-only, evidence-grounded assistant (Workstream B). */}
        <StudioAssistant workspace="architecture" selectedEntity={null} />

        <div key={activeView} className="studio-reveal mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeView === "system" && (
            <div className="max-w-4xl">
              <ViewHeading
                eyebrow="Topology"
                title="Live System Topology"
                subtitle="Control, data and execution surfaces derived from live sysadmin state, agent manifests and the self-improvement loop."
              />
              {stateStatus === "loading" && <SkeletonGrid count={3} />}
              {stateStatus === "error" && (
                <StateError
                  title="Live system state is unavailable"
                  message="Could not load /api/sysadmin/state. No static topology is substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-4">
                  <SystemTopology
                    planes={planeRows}
                    rootSummary={`${sysState.runtimeProfiles.length} runtime profiles · ${sysState.adapters.length} adapters · ${sysState.automationWorkflows.length} workflows`}
                  />
                  <div className="space-y-3">
                    {planeRows.map((plane, i) => {
                      const meta = PLANE_META[i] ?? PLANE_META[2];
                      const Icon = meta.icon;
                      return (
                        <div
                          key={plane.label}
                          className="studio-surface studio-lift relative overflow-hidden p-5 sm:p-6"
                        >
                          <span
                            aria-hidden
                            className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${meta.bar}`}
                          />
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                            <div className="flex items-center gap-3 sm:w-56 sm:shrink-0">
                              <span
                                className={`grid size-10 place-items-center rounded-xl border ${meta.tile}`}
                              >
                                <Icon className="size-4.5" />
                              </span>
                              <div>
                                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
                                  Plane 0{i + 1}
                                </span>
                                <h3 className="text-sm font-semibold tracking-tight text-slate-900">
                                  {plane.label}
                                </h3>
                              </div>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="mb-2 flex items-center justify-between gap-3">
                                <p className="text-xs leading-relaxed text-slate-500">
                                  {plane.purpose}
                                </p>
                                <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-500">
                                  {meta.label}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {plane.components.map((c) => (
                                  <span
                                    key={c}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${meta.chip}`}
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeView === "engines" && (
            <div>
              <ViewHeading
                eyebrow="Kernel"
                title="Runtime Profiles & Automation Workflows"
                subtitle="The live runtime knobs and declarative automation pipelines loaded from sysadmin state."
              />
              {stateStatus === "loading" && <SkeletonGrid count={6} />}
              {stateStatus === "error" && (
                <StateError
                  title="Runtime mechanisms are unavailable"
                  message="Could not load /api/sysadmin/state. No static engine list is substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-8">
                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <Cpu className="size-4 text-violet-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Runtime profiles ({sysState.runtimeProfiles.length})
                      </h3>
                    </div>
                    {sysState.runtimeProfiles.length === 0 ? (
                      <EmptyCard
                        title="No runtime profiles"
                        hint="runtime_profiles returned no rows."
                      />
                    ) : (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {sysState.runtimeProfiles.map((profile) => (
                          <div key={`${profile.key}-${profile.version}`} className="studio-surface studio-lift p-5">
                            <div className="mb-3 flex items-start justify-between gap-2">
                              <div>
                                <h4 className="font-mono text-xs font-semibold text-slate-900">
                                  {profile.key}
                                </h4>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  version {profile.version}
                                </p>
                              </div>
                              <StatusBadge status={profile.status} />
                            </div>
                            {Object.keys(profile.config).length === 0 ? (
                              <p className="text-[11px] text-slate-400">No config entries.</p>
                            ) : (
                              <dl className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px]">
                                {Object.entries(profile.config)
                                  .slice(0, 12)
                                  .map(([k, v]) => (
                                    <div key={k} className="flex items-start justify-between gap-3">
                                      <dt className="font-mono text-slate-500">{k}</dt>
                                      <dd className="truncate text-right font-mono text-slate-800">
                                        {formatValue(v)}
                                      </dd>
                                    </div>
                                  ))}
                              </dl>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <Zap className="size-4 text-amber-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Automation workflows ({sysState.automationWorkflows.length})
                      </h3>
                    </div>
                    {sysState.automationWorkflows.length === 0 ? (
                      <EmptyCard
                        title="No automation workflows"
                        hint="automation_workflows returned no rows."
                      />
                    ) : (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {sysState.automationWorkflows.map((wf) => (
                          <div key={wf.key} className="studio-surface studio-lift p-5">
                            <div className="mb-2 flex items-start justify-between gap-2">
                              <h4 className="font-mono text-xs font-semibold text-slate-900">
                                {wf.key}
                              </h4>
                              <StatusBadge status={wf.status} />
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Trigger: <span className="font-mono text-slate-700">{wf.trigger}</span>
                            </p>
                            {wf.pipeline.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {wf.pipeline.map((step, i) => (
                                  <span
                                    key={`${wf.key}-${i}-${step}`}
                                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                                  >
                                    {i + 1}. {step}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {activeView === "agents" && (
            <div>
              <ViewHeading
                eyebrow="Agent fabric"
                title={
                  registryStatus === "ready"
                    ? `${agentTotal} Logical Agents · ${divisions.length} Divisions`
                    : "Logical Agents"
                }
                subtitle="Live agent manifests from /api/agent/manifests grouped by division."
              />

              {registryStatus === "loading" && <SkeletonGrid count={6} />}

              {registryStatus === "error" && (
                <StateError
                  title="Agent registry is unavailable"
                  message="Could not load live manifests from /api/agent/manifests. No placeholder divisions are shown."
                  onRetry={retryRegistry}
                />
              )}

              {registryStatus === "ready" && divisions.length === 0 && (
                <EmptyCard
                  title="No active agent manifests"
                  hint="The live registry returned no divisions. Seed the logical agent records to populate this view."
                />
              )}

              {registryStatus === "ready" && divisions.length > 0 && (
                <>
                  <div className="mb-5 flex flex-wrap gap-2">
                    <div className="studio-surface flex items-center gap-3 px-4 py-3">
                      <span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-teal-700">
                        <Users className="size-4" />
                      </span>
                      <div>
                        <p className="font-mono text-lg font-semibold leading-none tabular-nums text-slate-900">
                          {agentTotal}
                        </p>
                        <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">
                          Logical agents
                        </p>
                      </div>
                    </div>
                    <div className="studio-surface flex items-center gap-3 px-4 py-3">
                      <span className="grid size-8 place-items-center rounded-lg bg-indigo-50 text-indigo-700">
                        <Layers className="size-4" />
                      </span>
                      <div>
                        <p className="font-mono text-lg font-semibold leading-none tabular-nums text-slate-900">
                          {divisions.length}
                        </p>
                        <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">
                          Divisions
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {divisions.map((div, i) => {
                      const accent = DIVISION_ACCENTS[i % DIVISION_ACCENTS.length];
                      return (
                        <div
                          key={div.id}
                          className="studio-surface studio-lift flex flex-col p-5"
                        >
                          <div className="mb-4 flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span
                                className={`grid size-9 place-items-center rounded-xl bg-gradient-to-br ${accent} text-xs font-bold uppercase text-white`}
                              >
                                {div.name.slice(0, 2)}
                              </span>
                              <div>
                                <h3 className="text-sm font-semibold tracking-tight text-slate-900">
                                  {div.name}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                  {div.agents.length} logical agents
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="mt-auto flex flex-wrap gap-1.5">
                            {div.agents.slice(0, 6).map((a) => (
                              <span
                                key={a}
                                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                              >
                                {a}
                              </span>
                            ))}
                            {div.agents.length > 6 && (
                              <span className="px-1 py-0.5 text-[10px] font-medium text-slate-400">
                                +{div.agents.length - 6} more
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {activeView === "governance" && (
            <div className="max-w-4xl">
              <ViewHeading
                eyebrow="Governance"
                title="Governance Matrix & Quorum"
                subtitle="Live governance actions, pending quorum requests, roles and the autonomous loop kill switch."
              />
              {stateStatus === "loading" && <SkeletonGrid count={3} />}
              {stateStatus === "error" && (
                <StateError
                  title="Governance state is unavailable"
                  message="Could not load /api/sysadmin/state. No static autonomy matrix is substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-6">
                  <section className="studio-surface p-5">
                    <div className="mb-4 flex items-center gap-2">
                      <Shield className="size-4 text-rose-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Governance actions ({sysState.rbacQuorum.governance.length})
                      </h3>
                    </div>
                    {sysState.rbacQuorum.governance.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        governance_matrix returned no rows.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sysState.rbacQuorum.governance.map((row) => (
                          <div
                            key={row.actionKey}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-900">
                                {row.actionKey}
                              </span>
                              {row.isMetaRule && (
                                <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-rose-700">
                                  Immutable meta-rule
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                              <span className="font-mono">{row.channel}</span>
                              <span>· {row.requiredApprovers} approver(s)</span>
                              <StatusBadge status={row.status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="studio-surface p-5">
                    <div className="mb-4 flex items-center gap-2">
                      <Clock className="size-4 text-amber-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Pending quorum ({sysState.rbacQuorum.pendingQuorum.length})
                      </h3>
                    </div>
                    {sysState.rbacQuorum.pendingQuorum.length === 0 ? (
                      <p className="text-xs text-slate-500">No pending quorum requests.</p>
                    ) : (
                      <div className="space-y-2">
                        {sysState.rbacQuorum.pendingQuorum.map((q, i) => (
                          <div
                            key={`${q.actionKey}-${i}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs"
                          >
                            <span className="font-mono text-slate-800">{q.actionKey}</span>
                            <span className="text-slate-500">
                              requested by {q.requestedBy ?? "—"} · {formatDate(q.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="studio-surface p-5">
                    <div className="mb-4 flex items-center gap-2">
                      <Users className="size-4 text-indigo-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Roles ({sysState.rbacQuorum.roles.length})
                      </h3>
                    </div>
                    {sysState.rbacQuorum.roles.length === 0 ? (
                      <p className="text-xs text-slate-500">role_catalog returned no rows.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {sysState.rbacQuorum.roles.map((r) => (
                          <span
                            key={r.code}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-700"
                          >
                            {r.code}
                            {r.name ? ` · ${r.name}` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="studio-surface p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Brain className="size-4 text-violet-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Autonomous loop kill switch
                      </h3>
                    </div>
                    {loopStatus === "loading" && (
                      <p className="text-xs text-slate-500">Loading loop control…</p>
                    )}
                    {loopStatus === "error" && (
                      <p className="text-xs text-rose-600">
                        Loop control state is unavailable.
                      </p>
                    )}
                    {loopStatus === "ready" && loopData && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <StatusBadge
                            status={
                              loopData.loop.enabled === null
                                ? "UNKNOWN"
                                : loopData.loop.enabled
                                  ? "ENABLED"
                                  : "DISABLED"
                            }
                          />
                          <span className="text-slate-600">
                            effective:{" "}
                            <span className="font-mono text-slate-900">
                              {String(loopData.loop.effectiveEnabled)}
                            </span>
                          </span>
                          {loopData.loop.controlReason && (
                            <span className="text-slate-500">
                              reason: {loopData.loop.controlReason}
                            </span>
                          )}
                        </div>
                        {loopData.loop.knobs ? (
                          <dl className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                            {[
                              ["min count", loopData.loop.knobs.minCount],
                              ["cosine threshold", loopData.loop.knobs.cosineThreshold],
                              ["circuit fail (s)", loopData.loop.knobs.circuitFailSec],
                              ["half-open probe (s)", loopData.loop.knobs.halfOpenProbeSec],
                            ].map(([label, value]) => (
                              <div
                                key={String(label)}
                                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
                              >
                                <dt className="text-slate-500">{label}</dt>
                                <dd className="font-mono text-slate-900">
                                  {value === null ? "—" : String(value)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            No ACTIVE runtime profile knobs found.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {activeView === "self-improvement" && (
            <div>
              <ViewHeading
                eyebrow="Closed loop"
                title="Self-improvement Loop"
                subtitle="Agent abstentions cluster into Knowledge Gap Cards; a confirmed answer is promoted transactionally into institutional memory."
              />

              {loopStatus === "loading" && <SkeletonGrid count={4} />}
              {loopStatus === "error" && (
                <StateError
                  title="Self-improvement state is unavailable"
                  message="Could not load /api/sysadmin/self-improvement. No gap or promotion data is fabricated."
                  onRetry={retryLoop}
                />
              )}

              {loopStatus === "ready" && loopData && (
                <div className="space-y-8">
                  {loopData.meta.errors && Object.keys(loopData.meta.errors).length > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-800">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      <div>
                        <p className="font-semibold">Some loop sections degraded</p>
                        <ul className="mt-1 space-y-0.5">
                          {Object.entries(loopData.meta.errors).map(([section, message]) => (
                            <li key={section}>
                              {section}: {String(message)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Loop control
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <StatusBadge
                          status={
                            loopData.loop.enabled === null
                              ? "UNKNOWN"
                              : loopData.loop.enabled
                                ? "ENABLED"
                                : "DISABLED"
                          }
                        />
                        <span className="text-[11px] text-slate-500">
                          effective {String(loopData.loop.effectiveEnabled)}
                        </span>
                      </div>
                      {loopData.loop.controlReason && (
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          {loopData.loop.controlReason}
                        </p>
                      )}
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Confirmed knowledge
                      </p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                        {loopData.confirmed.total}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        +{loopData.confirmed.last7d} in last 7 days
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Abstentions
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                        <span>open {loopData.abstentions.open}</span>
                        <span>clustered {loopData.abstentions.clustered}</span>
                        <span>promoted {loopData.abstentions.promoted}</span>
                        <span>dismissed {loopData.abstentions.dismissed}</span>
                      </div>
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Outbox loop events
                      </p>
                      <div className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                        <p>
                          gap cards: {loopData.outbox.gapCards.pending} pending ·{" "}
                          {loopData.outbox.gapCards.sent} sent ·{" "}
                          {loopData.outbox.gapCards.dead} dead
                        </p>
                        <p>
                          kb confirmed: {loopData.outbox.kbConfirmed.pending} pending ·{" "}
                          {loopData.outbox.kbConfirmed.sent} sent ·{" "}
                          {loopData.outbox.kbConfirmed.dead} dead
                        </p>
                      </div>
                    </div>
                  </div>

                  {loopData.loop.knobs && (
                    <div className="studio-surface flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">Loop knobs</span>
                      <span>min count {loopData.loop.knobs.minCount ?? "—"}</span>
                      <span>
                        cosine threshold {loopData.loop.knobs.cosineThreshold ?? "—"}
                      </span>
                      <span>circuit fail {loopData.loop.knobs.circuitFailSec ?? "—"}s</span>
                      <span>
                        half-open probe {loopData.loop.knobs.halfOpenProbeSec ?? "—"}s
                      </span>
                      {loopData.loop.profileVersion !== null && (
                        <span>profile v{loopData.loop.profileVersion}</span>
                      )}
                    </div>
                  )}

                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <AlertTriangle className="size-4 text-amber-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Open knowledge gaps ({loopData.gaps.length})
                      </h3>
                    </div>
                    {loopData.gaps.length === 0 ? (
                      <EmptyCard
                        title="No open knowledge gaps"
                        hint="When agents abstain on repeated questions, clustered gaps appear here for a sysadmin-confirmed answer."
                      />
                    ) : (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {loopData.gaps.map((gap) => (
                          <GapCard key={gap.id} gap={gap} onPromoted={retryLoop} />
                        ))}
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="mb-3 flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Recent promotions ({loopData.promotions.length})
                      </h3>
                    </div>
                    {loopData.promotions.length === 0 ? (
                      <EmptyCard
                        title="No confirmed knowledge yet"
                        hint="Promoted answers will appear here with their source and confirming role."
                      />
                    ) : (
                      <div className="space-y-2">
                        {loopData.promotions.map((p) => (
                          <div key={p.id} className="studio-surface p-4">
                            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                                {p.topic}
                              </span>
                              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                                {p.sourceKind}
                              </span>
                              {p.subjectCode && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  {p.subjectCode}
                                </span>
                              )}
                              <span className="ml-auto text-[10px] text-slate-400">
                                {formatDate(p.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900">
                              {p.questionPattern}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                              {p.answerText}
                            </p>
                            <p className="mt-1.5 font-mono text-[10px] text-slate-400">
                              by {p.confirmedByRole}
                              {p.sourceRef ? ` · ${p.sourceRef}` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {activeView === "reliability" && (
            <div>
              <ViewHeading
                eyebrow="Kernel health"
                title="Reliability & Closed Loops"
                subtitle="Live outbox, circuit breaker, deadline sweep, dead-letter queue and learner state."
              />
              {stateStatus === "loading" && <SkeletonGrid count={6} />}
              {stateStatus === "error" && (
                <StateError
                  title="Reliability telemetry is unavailable"
                  message="Could not load /api/sysadmin/state. No static loop guards are substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Domain outbox
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
                        {sysState.kernel.outbox.pending} pending
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {sysState.kernel.outbox.sent} sent ·{" "}
                        {sysState.kernel.outbox.deadLetter} dead ·{" "}
                        {sysState.kernel.outbox.total} total
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        LLM circuit
                      </p>
                      <div className="mt-2">
                        <StatusBadge
                          status={sysState.kernel.llmCircuit.open ? "OPEN" : "CLOSED"}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        {sysState.kernel.llmCircuit.consecutiveFailures} consecutive failure(s)
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Deadline watches
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
                        {sysState.kernel.deadlineSweep.open} open
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {sysState.kernel.deadlineSweep.breached} breached
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Retention rules
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
                        {sysState.kernel.retention.length}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {sysState.kernel.retention.filter((r) => r.status === "ACTIVE").length} active
                      </p>
                    </div>
                  </div>

                  <section>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Brain className="size-4 text-violet-600" />
                        <h3 className="text-sm font-semibold text-slate-900">
                          Self-improvement loop
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveView("self-improvement")}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        Open loop →
                      </button>
                    </div>
                    {loopStatus === "loading" && (
                      <p className="text-xs text-slate-500">Loading loop state…</p>
                    )}
                    {loopStatus === "error" && (
                      <p className="text-xs text-rose-600">Loop state unavailable.</p>
                    )}
                    {loopStatus === "ready" && loopData && (
                      <div className="studio-surface grid grid-cols-2 gap-3 p-4 text-[11px] text-slate-600 sm:grid-cols-4">
                        <div>
                          <p className="text-slate-500">Loop</p>
                          <p className="mt-0.5 font-mono text-slate-900">
                            {loopData.loop.effectiveEnabled ? "enabled" : "disabled"}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Open gaps</p>
                          <p className="mt-0.5 font-mono text-slate-900">{loopData.gaps.length}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Confirmed knowledge</p>
                          <p className="mt-0.5 font-mono text-slate-900">
                            {loopData.confirmed.total}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Promoted abstentions</p>
                          <p className="mt-0.5 font-mono text-slate-900">
                            {loopData.abstentions.promoted}
                          </p>
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="studio-surface p-5">
                      <h3 className="mb-3 text-sm font-semibold text-slate-900">
                        Dead-letter queue ({sysState.outboxDlq.length})
                      </h3>
                      {sysState.outboxDlq.length === 0 ? (
                        <p className="text-xs text-slate-500">No dead-lettered outbox events.</p>
                      ) : (
                        <div className="space-y-2">
                          {sysState.outboxDlq.map((row) => (
                            <div
                              key={row.id}
                              className="rounded-xl border border-rose-100 bg-rose-50/50 px-3 py-2 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-rose-800">
                                  {row.eventType}
                                </span>
                                <span className="text-slate-500">
                                  {row.attempts} attempts
                                </span>
                              </div>
                              <p className="mt-0.5 text-slate-600">
                                {row.lastError ?? "No error recorded."}
                              </p>
                              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                {formatDate(row.createdAt)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="studio-surface p-5">
                      <h3 className="mb-3 text-sm font-semibold text-slate-900">
                        Dedup ledger ({sysState.dedupHits.length})
                      </h3>
                      {sysState.dedupHits.length === 0 ? (
                        <p className="text-xs text-slate-500">No processed events recorded.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {sysState.dedupHits.map((hit) => (
                            <div
                              key={hit.key}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px]"
                            >
                              <span className="truncate font-mono text-slate-700">
                                {hit.eventType}
                              </span>
                              <span className="text-slate-500">{hit.source}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="studio-surface p-5">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Retention policies ({sysState.kernel.retention.length})
                    </h3>
                    {sysState.kernel.retention.length === 0 ? (
                      <p className="text-xs text-slate-500">No retention rules configured.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {sysState.kernel.retention.map((r) => (
                          <div
                            key={r.artifactType}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs"
                          >
                            <span className="font-mono text-slate-800">{r.artifactType}</span>
                            <span className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span>hot {r.hotTtlDays}d</span>
                              <span>· cold {r.coldTtlYears}y</span>
                              <span>· {r.exportFormat}</span>
                              <StatusBadge status={r.status} />
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {activeView === "integrations" && (
            <div className="max-w-4xl">
              <ViewHeading
                eyebrow="Integrations"
                title="Integration Adapters"
                subtitle="Live adapter registry from integration_adapters with direction, transport and idempotency templates."
              />
              {stateStatus === "loading" && <SkeletonGrid count={4} />}
              {stateStatus === "error" && (
                <StateError
                  title="Integration state is unavailable"
                  message="Could not load /api/sysadmin/state. No static integration list is substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-8">
                  {sysState.adapters.length === 0 ? (
                    <EmptyCard
                      title="No integration adapters"
                      hint="integration_adapters returned no rows."
                    />
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {sysState.adapters.map((adapter) => (
                        <div key={adapter.key} className="studio-surface studio-lift p-5">
                          <div className="mb-2 flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span className="grid size-9 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700">
                                <Database className="size-4" />
                              </span>
                              <div>
                                <h3 className="font-mono text-xs font-semibold text-slate-900">
                                  {adapter.key}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                  {adapter.direction}
                                </p>
                              </div>
                            </div>
                            <StatusBadge status={adapter.status} />
                          </div>
                          <dl className="mt-3 space-y-1 text-[11px]">
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-500">transport</dt>
                              <dd className="font-mono text-slate-700">
                                {adapter.transport ?? "—"}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-500">idempotency</dt>
                              <dd className="truncate font-mono text-slate-700">
                                {adapter.idempotencyTemplate ?? "—"}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      ))}
                    </div>
                  )}

                  <section>
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Program blueprints ({sysState.programBlueprints.length})
                    </h3>
                    {sysState.programBlueprints.length === 0 ? (
                      <EmptyCard
                        title="No program blueprints"
                        hint="program_blueprints returned no rows."
                      />
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {sysState.programBlueprints.map((bp) => (
                          <div
                            key={bp.key}
                            className="studio-surface flex items-center justify-between gap-2 p-4"
                          >
                            <div>
                              <p className="font-mono text-xs font-semibold text-slate-900">
                                {bp.key}
                              </p>
                              <p className="text-[11px] text-slate-500">{bp.name}</p>
                            </div>
                            <StatusBadge status={bp.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {activeView === "deployment" && (
            <div className="max-w-4xl">
              <ViewHeading
                eyebrow="Deployment"
                title="Live Runtime Environment"
                subtitle="Instance, database, dependency and backup status reported by sysadmin state."
              />
              {stateStatus === "loading" && <SkeletonGrid count={4} />}
              {stateStatus === "error" && (
                <StateError
                  title="Deployment state is unavailable"
                  message="Could not load /api/sysadmin/state. No static deployment profiles are substituted."
                  onRetry={retryState}
                />
              )}
              {stateStatus === "ready" && sysState && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="studio-surface p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <Server className="size-4 text-slate-600" />
                        <h3 className="text-sm font-semibold text-slate-900">Infrastructure</h3>
                      </div>
                      {sysState.observability.infrastructure ? (
                        <dl className="space-y-1.5 text-[11px]">
                          {[
                            ["hostname", sysState.observability.infrastructure.hostname],
                            [
                              "uptime",
                              formatDuration(sysState.observability.infrastructure.uptimeSeconds),
                            ],
                            ["cpu cores", String(sysState.observability.infrastructure.cpuCount)],
                            [
                              "load avg",
                              sysState.observability.infrastructure.loadAvg
                                .map((n) => n.toFixed(2))
                                .join(" / "),
                            ],
                            [
                              "memory used",
                              `${sysState.observability.infrastructure.memory.usedPercent}% of ${formatBytes(sysState.observability.infrastructure.memory.totalBytes)}`,
                            ],
                          ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3">
                              <dt className="text-slate-500">{label}</dt>
                              <dd className="font-mono text-slate-800">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-xs text-slate-500">No infrastructure telemetry.</p>
                      )}
                    </div>

                    <div className="studio-surface p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <Database className="size-4 text-slate-600" />
                        <h3 className="text-sm font-semibold text-slate-900">Database</h3>
                      </div>
                      <dl className="space-y-1.5 text-[11px]">
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">available</dt>
                          <dd>
                            <StatusBadge
                              status={
                                sysState.observability.database.available
                                  ? "ACTIVE"
                                  : "UNAVAILABLE"
                              }
                            />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">size</dt>
                          <dd className="font-mono text-slate-800">
                            {formatBytes(sysState.observability.database.dbSizeBytes)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">connections</dt>
                          <dd className="font-mono text-slate-800">
                            {sysState.observability.database.connections.active} active /{" "}
                            {sysState.observability.database.connections.idle} idle /{" "}
                            {sysState.observability.database.connections.total} total
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">locks</dt>
                          <dd className="font-mono text-slate-800">
                            {sysState.observability.database.lockCount}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="studio-surface p-4">
                      <Activity className="mb-2 size-4 text-teal-600" />
                      <p className="text-[11px] font-semibold text-slate-800">Redis</p>
                      <div className="mt-2">
                        <StatusBadge
                          status={sysState.observability.redis.reachable ? "REACHABLE" : "DOWN"}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        source: {sysState.observability.redis.source}
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <Activity className="mb-2 size-4 text-blue-600" />
                      <p className="text-[11px] font-semibold text-slate-800">Prometheus</p>
                      <div className="mt-2">
                        <StatusBadge
                          status={sysState.observability.prometheus.ok ? "REACHABLE" : "DOWN"}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        latency:{" "}
                        {sysState.observability.prometheus.latencyMs === null
                          ? "—"
                          : `${sysState.observability.prometheus.latencyMs}ms`}
                      </p>
                    </div>
                    <div className="studio-surface p-4">
                      <Shield className="mb-2 size-4 text-violet-600" />
                      <p className="text-[11px] font-semibold text-slate-800">Last backup</p>
                      <p className="mt-1.5 font-mono text-[11px] text-slate-700">
                        {formatDate(sysState.backup.lastBackupAt)}
                      </p>
                    </div>
                  </div>

                  <section className="studio-surface p-5">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Backup deployments (
                      {sysState.backup.deployments?.length ?? 0})
                    </h3>
                    {!sysState.backup.deployments ||
                    sysState.backup.deployments.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No backup deployment records available.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {sysState.backup.deployments.map((dep) => (
                          <div
                            key={dep.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs"
                          >
                            <span className="font-mono text-slate-800">
                              {dep.label ?? dep.id}
                            </span>
                            <span className="flex items-center gap-2">
                              <StatusBadge status={dep.status} />
                              <span className="text-[10px] text-slate-400">
                                {formatDate(dep.createdAt)}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-slate-200/80 pt-4 text-[11px] text-slate-400">
            <span>
              View {activeIndex + 1} of {views.length}
            </span>
            <span className="font-mono uppercase tracking-wider">
              {views[activeIndex]?.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
