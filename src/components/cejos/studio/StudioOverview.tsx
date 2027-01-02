"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  LayoutGrid,
  Network,
  PenTool,
  Play,
  RefreshCw,
  Server,
  Sparkles,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { liveAdapter } from "@/lib/cejos/api";
import { StudioAssistant } from "@/components/cejos/studio/StudioAssistant";
import { makeEvidence } from "@/lib/studio/evidence";
import { EvidenceBadge } from "@/components/cejos/studio/EvidenceBadge";

const workspaces = [
  {
    href: "/sysadmin/cejos/studio/brainstorm",
    label: "Brainstorm Canvas",
    icon: PenTool,
    desc: "Infinite canvas for nodes, connections and architecture notes.",
    meta: "Server-saved board · live assistant",
    accent: "from-violet-500 to-fuchsia-400",
    tint: "bg-violet-50 text-violet-700 border-violet-100",
    preview: "nodes" as const,
  },
  {
    href: "/sysadmin/cejos/studio/architecture",
    label: "Architecture Explorer",
    icon: Network,
    desc: "Live runtime state, agent manifests, governance and the self-improvement loop.",
    meta: "Live state · manifests",
    accent: "from-sky-500 to-cyan-400",
    tint: "bg-sky-50 text-sky-700 border-sky-100",
    preview: "planes" as const,
  },
  {
    href: "/sysadmin/cejos/studio/knowledge-graph",
    label: "Knowledge Graph",
    icon: LayoutGrid,
    desc: "Institutional memory: confirmed knowledge, docs and open gaps.",
    meta: "memory-graph API",
    accent: "from-emerald-500 to-teal-400",
    tint: "bg-emerald-50 text-emerald-700 border-emerald-100",
    preview: "graph" as const,
  },
  {
    href: "/sysadmin/cejos/studio/control-studio",
    label: "Control Studio",
    icon: Cpu,
    desc: "Live topology, agent mesh, policy verification, timelines and wave runs.",
    meta: "Live control surfaces",
    accent: "from-indigo-500 to-blue-400",
    tint: "bg-indigo-50 text-indigo-700 border-indigo-100",
    preview: "control" as const,
  },
];

const operations = [
  { href: "/sysadmin/cejos/missions", label: "Missions", icon: Play },
  { href: "/sysadmin/cejos/agents", label: "Agents", icon: Users },
  { href: "/sysadmin/cejos/memory", label: "Memory", icon: BrainCircuit },
  { href: "/sysadmin/cejos/approvals", label: "Approvals", icon: CheckCircle2 },
];

interface Stats {
  agents: number | null;
  missions: number | null;
  workers: number | null;
  tools: number | null;
}

const emptyStats = (): Stats => ({
  agents: null,
  missions: null,
  workers: null,
  tools: null,
});

function WorkspacePreview({ kind }: { kind: "nodes" | "planes" | "graph" | "control" }) {
  if (kind === "nodes") {
    return (
      <div className="relative h-16 w-28">
        <span className="absolute left-1 top-6 size-2.5 rounded-full bg-violet-400" />
        <span className="absolute left-10 top-2 size-3 rounded-full bg-fuchsia-400" />
        <span className="absolute left-12 top-10 size-2.5 rounded-full bg-sky-400" />
        <span className="absolute left-20 top-5 size-2 rounded-full bg-teal-400" />
        <span className="absolute left-[22px] top-[15px] h-px w-8 rotate-[-22deg] bg-violet-200" />
        <span className="absolute left-[50px] top-[21px] h-px w-6 rotate-[38deg] bg-violet-200" />
        <span className="absolute left-[58px] top-[28px] h-px w-5 rotate-[-26deg] bg-violet-200" />
      </div>
    );
  }
  if (kind === "planes") {
    return (
      <div className="flex h-16 w-28 flex-col justify-center gap-1.5">
        <div className="h-3 w-24 rounded-md bg-sky-200/90" />
        <div className="ml-2 h-3 w-22 rounded-md bg-indigo-200/90" />
        <div className="ml-4 h-3 w-20 rounded-md bg-teal-200/90" />
      </div>
    );
  }
  if (kind === "graph") {
    return (
      <div className="flex h-16 w-28 items-center justify-center">
        <div className="relative size-14 rounded-full border border-dashed border-emerald-200">
          <span className="absolute left-2 top-4 size-2 rounded-full bg-emerald-400" />
          <span className="absolute right-2 top-6 size-2 rounded-full bg-sky-400" />
          <span className="absolute left-6 bottom-1 size-2 rounded-full bg-amber-400" />
          <span className="absolute left-6 top-6 size-2 rounded-full bg-teal-400" />
          <span className="absolute left-[14px] top-[19px] h-px w-6 rotate-[18deg] bg-emerald-200" />
          <span className="absolute left-[28px] top-[28px] h-px w-5 rotate-[48deg] bg-emerald-200" />
        </div>
      </div>
    );
  }
  return (
    <div className="grid h-16 w-28 grid-cols-4 items-end gap-1.5">
      <div className="h-6 rounded-sm bg-indigo-200" />
      <div className="h-10 rounded-sm bg-indigo-300" />
      <div className="h-8 rounded-sm bg-blue-200" />
      <div className="h-12 rounded-sm bg-teal-300" />
    </div>
  );
}

export default function StudioOverview() {
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      liveAdapter.listAgents().then((agents) => agents.length).catch(() => null),
      liveAdapter.listMissions().then((result) => result.items.length).catch(() => null),
      liveAdapter.listWorkers().then((workers) => workers.length).catch(() => null),
      liveAdapter.listTools().then((tools) => tools.length).catch(() => null),
    ]).then(([agents, missions, workers, tools]) => {
      if (cancelled) return;
      setStats({ agents, missions, workers, tools });
      if (agents === null && missions === null && workers === null && tools === null) {
        setError("Live CEJ statistics are unavailable right now.");
      } else {
        setLoadedAt(new Date().toISOString());
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [tick]);

  const value = (n: number | null) => (loading ? "…" : n ?? "—");

  const kpis = [
    {
      label: "Agents",
      value: stats.agents,
      hint: "Registered agent manifests",
      icon: Users,
      tile: "bg-teal-50 text-teal-700",
      bar: "from-teal-400 to-emerald-400",
    },
    {
      label: "Missions",
      value: stats.missions,
      hint: "Autonomous mission runs",
      icon: Sparkles,
      tile: "bg-violet-50 text-violet-700",
      bar: "from-violet-400 to-fuchsia-400",
    },
    {
      label: "Workers",
      value: stats.workers,
      hint: "Execution workers in pool",
      icon: Server,
      tile: "bg-emerald-50 text-emerald-700",
      bar: "from-emerald-400 to-teal-400",
    },
    {
      label: "Tools",
      value: stats.tools,
      hint: "Tools exposed to agents",
      icon: Wrench,
      tile: "bg-sky-50 text-sky-700",
      bar: "from-sky-400 to-indigo-400",
    },
  ];

  const heroStats = [
    { label: "Agents", value: stats.agents, icon: Users },
    { label: "Missions", value: stats.missions, icon: Sparkles },
    { label: "Workers", value: stats.workers, icon: Server },
  ];

  return (
    <div className="relative studio-scroll h-full overflow-y-auto">
      {/* Studio-wide read-only, evidence-grounded assistant (Workstream B). */}
      <StudioAssistant workspace="overview" />
      <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
        {/* ── Hero ── */}
        <section className="studio-reveal relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_30px_80px_-52px_rgba(15,23,42,0.35)]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.5]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.16) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              maskImage: "radial-gradient(ellipse at 30% 0%, black 25%, transparent 72%)",
              WebkitMaskImage:
                "radial-gradient(ellipse at 30% 0%, black 25%, transparent 72%)",
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-28 size-[420px] rounded-full bg-teal-300/20 blur-[110px]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-36 left-1/3 size-[360px] rounded-full bg-indigo-300/15 blur-[110px]"
          />

          <div className="relative grid gap-8 px-6 py-8 sm:px-9 sm:py-10 lg:grid-cols-[1.35fr_0.9fr] lg:items-center">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                <span className="animate-pulse-dot size-1.5 rounded-full bg-teal-500" />
                JNTUHCEJ · Autonomous Campus OS
              </div>
              <h1 className="text-3xl font-semibold leading-[1.08] tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem]">
                UniversityOS
                <span className="mx-2 font-light text-slate-300">+</span>
                <span className="bg-gradient-to-r from-teal-600 via-sky-600 to-indigo-600 bg-clip-text text-transparent">
                  AUTOPILOT
                </span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600">
                One control room for the institutional agent fabric — live
                manifests, policy-gated execution, memory and architecture
                design in a single studio.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/sysadmin/cejos/studio/control-studio"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
                >
                  <Zap className="size-3.5 text-teal-300" />
                  Open Control Studio
                  <ArrowRight className="size-3.5" />
                </Link>
                <Link
                  href="/sysadmin/cejos/studio/architecture"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Network className="size-3.5 text-sky-600" />
                  Explore Architecture
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    setTick((t) => t + 1);
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                >
                  <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Runtime snapshot */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                  Runtime snapshot
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                  <span className="animate-pulse-dot size-1.5 rounded-full bg-emerald-500" />
                  Live APIs
                </span>
              </div>
              <div className="space-y-1.5">
                {heroStats.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.label}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                    >
                      <span className="grid size-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                        <Icon className="size-3.5" />
                      </span>
                      <span className="text-xs text-slate-600">{s.label}</span>
                      <span className="ml-auto font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {loading ? (
                          <span className="studio-skeleton inline-block h-4 w-8 align-middle" />
                        ) : (
                          s.value ?? "—"
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              {error && (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  {error}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* ── KPI cards ── */}
        <section className="studio-reveal" style={{ animationDelay: "70ms" }}>
          <div className="mb-3 flex items-end justify-between gap-4">
            <div>
              <p className="studio-eyebrow">Runtime</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
                Live inventory
              </h2>
            </div>
            {!loading && !error && (
              <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:inline-flex">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Counts refreshed from live APIs
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {kpis.map((k) => {
              const Icon = k.icon;
              const evidence = makeEvidence({
                value: k.value,
                source: `liveAdapter.${k.label.toLowerCase()}`,
                dataTimestamp: loadedAt,
                retrievedAt: loadedAt,
                status: k.value == null ? "unavailable" : "source-derived",
                provenance: "GET liveAdapter",
              });
              return (
                <div
                  key={k.label}
                  className="studio-surface studio-lift group relative overflow-hidden p-4 sm:p-5"
                >
                  <span
                    aria-hidden
                    className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${k.bar} opacity-80`}
                  />
                  <div className="flex items-center justify-between">
                    <span
                      className={`grid size-9 place-items-center rounded-xl ${k.tile}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    {/* Workstream D: freshness is derived from the data timestamp, not
                        from a successful HTTP call — a 200 with no data shows "unavailable". */}
                    <EvidenceBadge
                      evidence={evidence}
                      renderValue={(v) => (loading ? "…" : (v == null ? "—" : String(v)))}
                    />
                  </div>
                  <p className="mt-4 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
                    {value(k.value)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-700">{k.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    {k.hint}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Studio surfaces ── */}
        <section className="studio-reveal" style={{ animationDelay: "140ms" }}>
          <div className="mb-3 flex items-end justify-between gap-4">
            <div>
              <p className="studio-eyebrow">Workspaces</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
                Studio surfaces
              </h2>
            </div>
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              4 workspaces · one shared shell
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {workspaces.map((w) => {
              const Icon = w.icon;
              return (
                <Link
                  key={w.href}
                  href={w.href}
                  className="studio-surface studio-lift group relative flex flex-col overflow-hidden p-5 sm:p-6"
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${w.accent} text-white shadow-[0_10px_24px_-12px_rgba(15,23,42,0.6)]`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-base font-semibold tracking-tight text-slate-900">
                          {w.label}
                        </h3>
                        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-400 transition-all duration-200 group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white">
                          <ArrowUpRight className="size-3.5" />
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                        {w.desc}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-4 border-t border-slate-100 pt-4">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${w.tint}`}
                    >
                      <span className="size-1.5 rounded-full bg-current opacity-70" />
                      {w.meta}
                    </span>
                    <div className="opacity-80 transition-opacity duration-200 group-hover:opacity-100">
                      <WorkspacePreview kind={w.preview} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* ── Operations shortcuts ── */}
        <section className="studio-reveal" style={{ animationDelay: "210ms" }}>
          <div className="studio-surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="studio-eyebrow">Operations</p>
              <h2 className="mt-1 text-sm font-semibold text-slate-900">
                Jump back into the control plane
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                The studio designs and inspects; the workspace runs the agents.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {operations.map((op) => {
                const Icon = op.icon;
                return (
                  <Link
                    key={op.href}
                    href={op.href}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Icon className="size-3.5 text-slate-400" />
                    {op.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
