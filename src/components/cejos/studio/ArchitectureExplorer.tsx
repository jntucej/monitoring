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
} from "lucide-react";
import {
  divisions as staticDivisions,
  kernelEngines,
  loopGuards,
  planes,
  autonomyLevels,
} from "@/lib/cejos/proposal-data";

type Division = (typeof staticDivisions)[number];

/**
 * Live agent manifests (when the adapter is in "live" mode and the endpoint
 * is reachable). The static `divisions` from proposal-data is the design
 * specification; the live registry reflects the actually-deployed 48-manifest
 * catalog. When live data is available it replaces the fixture; when the
 * endpoint is unreachable the fixture remains as a labelled fallback.
 */
interface LiveAgentManifest {
  agent_key: string;
  division: string;
  name: string;
  description?: string;
}

async function fetchLiveDivisions(): Promise<Division[] | null> {
  try {
    const res = await fetch("/api/agent/manifests", { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { divisions?: Record<string, LiveAgentManifest[]> };
    };
    const divs = json.data?.divisions;
    if (!divs) return null;
    // Map the live manifest shape to the static Division shape so the
    // "agents" view (div.id, div.name, div.agents: string[]) works
    // unchanged. The live registry has 48 agents across 8 divisions;
    // each agent's display name is the key used as the label in the
    // fixture (agents: string[] of agent names).
    return Object.entries(divs).map(([divName, agents]) => ({
      id: divName,
      name: divName.charAt(0).toUpperCase() + divName.slice(1),
      agents: agents.map((a) => a.name ?? a.agent_key) as unknown as Division["agents"],
      pilotPriority: 0,
      phase: "live-registry",
    })) as unknown as Division[];
  } catch {
    return null;
  }
}

type View =
  | "system"
  | "engines"
  | "agents"
  | "governance"
  | "reliability"
  | "integrations"
  | "deployment";

const views: { id: View; label: string; icon: any }[] = [
  { id: "system", label: "System", icon: Layers },
  { id: "engines", label: "Engines", icon: Cpu },
  { id: "agents", label: "Agents", icon: Users },
  { id: "governance", label: "Governance", icon: Shield },
  { id: "reliability", label: "Reliability", icon: GitBranch },
  { id: "integrations", label: "Integrations", icon: Server },
  { id: "deployment", label: "Deployment", icon: Network },
];

export default function ArchitectureExplorer() {
  const [activeView, setActiveView] = useState<View>("system");
  const [divisions, setDivisions] = useState<Division[]>(staticDivisions);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLiveDivisions().then((d) => {
      if (!cancelled && d && d.length > 0) {
        setDivisions(d);
        setLive(true);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const agentTotal = divisions.reduce((n, d) => n + (d.agents?.length ?? 0), 0);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="h-11 shrink-0 border-b border-border bg-surface flex items-center gap-0.5 px-4 overflow-x-auto">
        <span className="text-xs font-semibold text-foreground mr-4 whitespace-nowrap">
          Architecture Explorer
        </span>
        {views.map((v) => {
          const Icon = v.icon;
          return (
            <button
              key={v.id}
              onClick={() => setActiveView(v.id)}
              aria-pressed={activeView === v.id}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors ${
                activeView === v.id
                  ? "bg-teal/10 text-teal"
                  : "text-foreground/60 hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              <Icon className="size-3" />
              {v.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {activeView === "system" && (
          <div className="max-w-4xl space-y-4">
            <div>
              <h2 className="text-xl font-bold text-foreground mb-1">
                3-Plane Hybrid SaaS Topology
              </h2>
              <p className="text-sm text-muted">
                Control · Data · Execution — zero-hardcoded institutional boundary
              </p>
            </div>
            {planes.map((plane, i) => (
              <div
                key={plane.plane}
                className={`rounded-xl border p-5 ${
                  i === 0
                    ? "border-blue/30 bg-blue/5"
                    : i === 1
                      ? "border-violet/30 bg-violet/5"
                      : "border-teal/30 bg-teal/5"
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {plane.plane}
                    </h3>
                    <p className="text-[11px] text-muted mt-1">{plane.purpose}</p>
                  </div>
                  <span
                    className={`text-[9px] font-mono uppercase tracking-wider ${
                      i === 0 ? "text-blue" : i === 1 ? "text-violet" : "text-teal"
                    }`}
                  >
                    {i === 0 ? "Cloud" : i === 1 ? "Per-Tenant" : "Campus Edge"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {plane.components.map((c) => (
                    <span
                      key={c}
                      className="rounded-lg bg-background border border-border px-3 py-1.5 text-[11px] text-foreground/80"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeView === "engines" && (
          <div className="max-w-5xl">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-foreground mb-1">
                {kernelEngines.length} Permanent Kernel Engines
              </h2>
              <p className="text-sm text-muted">
                Zero-hardcoded law — identical behavior on backend and frontend
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {kernelEngines.map((engine, i) => (
                <div
                  key={engine.name}
                  className="rounded-xl border border-border bg-surface p-5 hover:bg-surface-2 transition-colors"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-violet/10 border border-violet/20 text-violet font-bold text-xs">
                      {i + 1}
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {engine.name}
                    </h3>
                  </div>
                  <p className="text-[11px] text-foreground/70 leading-relaxed">
                    {engine.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeView === "agents" && (
          <div className="max-w-5xl">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-foreground mb-1">
                {agentTotal} Logical Agents · {divisions.length} Divisions
              </h2>
              <p className="text-sm text-muted">
                1 reusable AUTOPILOT runtime · logical agents, not independent
                model processes
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {divisions.map((div) => (
                <div
                  key={div.id}
                  className={`rounded-xl border p-4 ${
                    div.pilotPriority
                      ? "border-teal/20 bg-teal/5"
                      : "border-border bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      {div.name}
                    </h3>
                    {div.pilotPriority ? (
                      <span className="rounded-full bg-teal/10 text-teal text-[9px] px-2 py-0.5 font-bold">
                        P{div.pilotPriority}
                      </span>
                    ) : div.phase ? (
                      <span className="rounded-full bg-surface-2 text-muted text-[9px] px-2 py-0.5">
                        {div.phase.split("—")[0]?.trim()}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[10px] text-muted mb-2">
                    {div.agents.length} logical agents
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {div.agents.slice(0, 4).map((a) => (
                      <span
                        key={a}
                        className="rounded-md bg-background border border-border px-1.5 py-0.5 text-[9px] text-foreground/60 font-mono"
                      >
                        {a}
                      </span>
                    ))}
                    {div.agents.length > 4 && (
                      <span className="text-[9px] text-muted">
                        +{div.agents.length - 4}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeView === "governance" && (
          <div className="max-w-4xl space-y-4">
            <div>
              <h2 className="text-xl font-bold text-foreground mb-1">
                Autonomy & Safety Matrix
              </h2>
              <p className="text-sm text-muted">
                The LLM proposes a plan; the deterministic Policy Engine decides
                whether it may execute.
              </p>
            </div>
            {autonomyLevels.map((level) => (
              <div
                key={level.tier}
                className={`rounded-xl border p-4 ${
                  level.tier === "auto"
                    ? "border-emerald/20 bg-emerald/5"
                    : level.tier === "approval"
                      ? "border-amber/20 bg-amber/5"
                      : "border-rose/20 bg-rose/5"
                }`}
              >
                <p
                  className={`text-[10px] font-bold uppercase tracking-wider mb-2 ${
                    level.tier === "auto"
                      ? "text-emerald"
                      : level.tier === "approval"
                        ? "text-amber"
                        : "text-rose"
                  }`}
                >
                  {level.label}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {level.items.map((item) => (
                    <div
                      key={item}
                      className="rounded-lg bg-background border border-border px-3 py-2 text-[11px] text-foreground/80"
                    >
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="rounded-xl border border-rose/20 bg-rose/5 p-4">
              <p className="text-xs font-semibold text-rose mb-1">
                Immutable Meta-Rule
              </p>
              <p className="text-[11px] text-foreground/80">
                Editing governance_matrix always requires PRINCIPAL + SYSADMIN
                two-person quorum. No agent or LLM can lower this threshold.
              </p>
            </div>
          </div>
        )}

        {activeView === "reliability" && (
          <div className="max-w-4xl">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-foreground mb-1">
                {loopGuards.length} Reliability Guards & Closed Loops
              </h2>
              <p className="text-sm text-muted">
                Autonomous self-healing for known blind spots
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {loopGuards.map((guard) => (
                <div
                  key={guard.id}
                  className="rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-bold text-violet">
                      #{guard.id.split("-")[1]}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground">
                      {guard.name}
                    </h3>
                  </div>
                  <p className="text-[10px] text-muted mb-1">
                    Trigger: {guard.trigger}
                  </p>
                  <p className="text-[11px] text-foreground/80">
                    {guard.mechanism}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeView === "integrations" && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-foreground mb-4">
                Integration Hub
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-emerald/20 bg-emerald/5 p-4">
                  <p className="text-[10px] font-medium text-emerald uppercase mb-2">
                    Priority 1 · Campus-Controlled
                  </p>
                  <div className="space-y-1.5">
                    {["CEJOS", "PostgreSQL", "Prometheus/Grafana", "Document Repo", "Email"].map(
                      (name) => (
                        <div key={name} className="flex items-center gap-2 text-xs text-foreground/80">
                          <Database className="size-3 text-emerald" />
                          {name}
                        </div>
                      )
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-blue/20 bg-blue/5 p-4">
                  <p className="text-[10px] font-medium text-blue uppercase mb-2">
                    Priority 2 · Institutional Portals
                  </p>
                  <div className="space-y-1.5">
                    {["Academic System", "Exam Portal", "SBI Collect/UPI", "Network Monitoring", "HR"].map(
                      (name) => (
                        <div key={name} className="flex items-center gap-2 text-xs text-foreground/80">
                          <Server className="size-3 text-blue" />
                          {name}
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeView === "deployment" && (
          <div className="max-w-4xl space-y-4">
            <div>
              <h2 className="text-xl font-bold text-foreground mb-1">
                Deployment Topology
              </h2>
              <p className="text-sm text-muted">Three profiles from dev to enterprise</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { name: "Profile A", desc: "Docker Compose · single machine dev", badge: "Dev" },
                { name: "Profile B", desc: "8 GB Debian edge · outbound tunnel · CPU-only", badge: "Recommended" },
                { name: "Profile C", desc: "Kubernetes multi-cluster · HA", badge: "Enterprise" },
              ].map((p) => (
                <div
                  key={p.name}
                  className={`rounded-xl border p-4 ${
                    p.badge === "Recommended"
                      ? "border-teal/30 bg-teal/5"
                      : "border-border bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono text-muted">{p.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] ${
                        p.badge === "Recommended"
                          ? "bg-teal/10 text-teal"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {p.badge}
                    </span>
                  </div>
                  <p className="text-xs text-foreground/80">{p.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
