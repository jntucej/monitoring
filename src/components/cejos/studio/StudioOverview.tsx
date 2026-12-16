"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  PenTool,
  Network,
  Cpu,
  Shield,
  Users,
  CheckCircle2,
  AlertTriangle,
  Circle,
  Clock,
} from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import {
  divisions,
  kernelEngines,
  loopGuards,
  heroMetrics,
} from "@/lib/cejos/proposal-data";
import { MockNotice } from "@/components/cejos/common/Feedback";

const workspaces = [
  {
    href: "/sysadmin/cejos/studio/brainstorm",
    label: "Brainstorm Canvas",
    icon: PenTool,
    desc: "Infinite canvas, nodes, connections, notes",
  },
  {
    href: "/sysadmin/cejos/studio/architecture",
    label: "Architecture Explorer",
    icon: Network,
    desc: "Structured diagrams: planes, engines, agents",
  },
  {
    href: "/sysadmin/cejos/studio/knowledge-graph",
    label: "Knowledge Graph",
    icon: LayoutGrid,
    desc: "5-layer memory graph over the institutional context engine",
  },
  {
    href: "/sysadmin/cejos/studio/control-studio",
    label: "Control Studio",
    icon: Cpu,
    desc: "Policy & CI/CD, task timeline, wave orchestrator",
  },
];

export default function StudioOverview() {
  const [agentCount, setAgentCount] = useState<number | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    cejosAdapter
      .listAgents()
      .then((agents) => {
        if (!cancelled) setAgentCount(agents.length);
      })
      .catch((err) => {
        if (!cancelled)
          setAgentError(err instanceof Error ? err.message : "Failed to load agents");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const agentTotal =
    agentCount ?? divisions.reduce((n, d) => n + d.agents.length, 0);

  const coverage = [
    { label: "3-Plane Topology", status: "complete" as const, progress: 100 },
    { label: "Kernel Engines", status: "complete" as const, progress: 100 },
    { label: "Agent Catalog", status: "complete" as const, progress: 100 },
    { label: "Autonomy Matrix", status: "in-progress" as const, progress: 60 },
    { label: "Role Workbenches", status: "in-progress" as const, progress: 45 },
    { label: "Workflow Diagrams", status: "not-started" as const, progress: 0 },
    { label: "Integration Map", status: "not-started" as const, progress: 0 },
    { label: "Deployment Topology", status: "not-started" as const, progress: 0 },
  ];

  const statusColors: Record<string, string> = {
    complete: "bg-emerald",
    "in-progress": "bg-amber",
    "not-started": "bg-muted",
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-3xl">
        {cejosAdapter.mode === "mock" && (
          <MockNotice>
            Studio statistics are derived from the fixture agent catalog. In live
            mode the agent count is read from the real manifest registry.
          </MockNotice>
        )}

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground mb-1">
            UniversityOS + AUTOPILOT
          </h1>
          <p className="text-sm text-muted">
            Zero-Hardcoded Autonomous Campus Agent-as-a-Service · JNTUHCEJ Pilot
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          <div className="rounded-xl border border-border bg-surface p-4 text-center">
            <div className="flex items-center justify-center mb-1">
              <Users className="size-4 text-teal" />
            </div>
            <p className="text-xl font-bold text-foreground">
              {agentTotal}
            </p>
            <p className="text-[10px] text-muted">Agents</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4 text-center">
            <div className="flex items-center justify-center mb-1">
              <Cpu className="size-4 text-violet" />
            </div>
            <p className="text-xl font-bold text-foreground">
              {kernelEngines.length}
            </p>
            <p className="text-[10px] text-muted">Kernel Engines</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4 text-center">
            <div className="flex items-center justify-center mb-1">
              <Shield className="size-4 text-emerald" />
            </div>
            <p className="text-xl font-bold text-foreground">
              {loopGuards.length}
            </p>
            <p className="text-[10px] text-muted">Reliability Guards</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4 text-center">
            <div className="flex items-center justify-center mb-1">
              <Network className="size-4 text-amber" />
            </div>
            <p className="text-xl font-bold text-foreground">
              {divisions.length}
            </p>
            <p className="text-[10px] text-muted">Divisions</p>
          </div>
        </div>

        {agentError && (
          <p className="text-[10px] text-amber mb-4">
            Live agent count unavailable ({agentError}); showing fixture catalog
            total.
          </p>
        )}

        <div className="mb-8">
          <h2 className="text-sm font-semibold text-foreground mb-3">
            Architecture Coverage
          </h2>
          <div className="space-y-2">
            {coverage.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2.5"
              >
                {item.status === "complete" ? (
                  <CheckCircle2 className="size-3.5 text-emerald shrink-0" />
                ) : item.status === "in-progress" ? (
                  <AlertTriangle className="size-3.5 text-amber shrink-0" />
                ) : (
                  <Circle className="size-3.5 text-muted shrink-0" />
                )}
                <span className="text-xs text-foreground/80 flex-1">
                  {item.label}
                </span>
                <div className="w-24 h-1.5 rounded-full bg-background overflow-hidden">
                  <div
                    className={`h-full rounded-full ${statusColors[item.status]}`}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <span className="text-[10px] text-muted w-8 text-right">
                  {item.progress}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">
              Studio Surfaces
            </h2>
            <Link
              href="/sysadmin/cejos/studio/brainstorm"
              className="text-xs text-teal hover:text-teal/80"
            >
              Open brainstorm →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workspaces.map((w) => {
              const Icon = w.icon;
              return (
                <Link
                  key={w.href}
                  href={w.href}
                  className="rounded-xl border border-border bg-surface p-4 text-left hover:bg-surface-2 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className="size-4 text-teal" />
                    <span className="text-xs font-medium text-foreground">
                      {w.label}
                    </span>
                  </div>
                  <p className="text-[10px] text-muted">
                    {w.desc}
                    <span className="inline-flex items-center gap-1 mt-1">
                      <Clock className="size-3" />
                      Reference / fixture data unless wired to a live endpoint
                    </span>
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
