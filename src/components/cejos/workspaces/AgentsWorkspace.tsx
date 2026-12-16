"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Users, Cpu, Brain, Wrench, Search } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type { Agent } from "@/lib/cejos/contracts";
import { CejosSpinner, ErrorNotice, MockNotice } from "@/components/cejos/common/Feedback";

const agentStateColor: Record<Agent["state"], string> = {
  active: "bg-emerald",
  idle: "bg-muted",
  waiting: "bg-amber",
  degraded: "bg-amber",
  unavailable: "bg-rose",
};

export default function AgentsWorkspace() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAgents(await cejosAdapter.listAgents());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.agentType.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
    );
  }, [agents, search]);

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" && (
        <MockNotice>
          Logical agents shown from the mock fixture catalog.
        </MockNotice>
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Agents</h1>
          <p className="text-xs text-muted mt-0.5">
            {agents.length} logical agents registered
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-md bg-surface-2 border border-border px-3 py-2 focus-within:border-teal/40">
          <Search className="size-3.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agents…"
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted outline-none sm:w-44"
          />
        </div>
      </div>

      {loading ? (
        <CejosSpinner label="Loading agents…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          {agents.length === 0 ? "No agents registered." : "No agents match your search."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((agent) => (
            <div
              key={agent.id}
              className="rounded-xl border border-border bg-surface p-4 hover:bg-surface-2 transition-colors"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-violet/15 border border-violet/20">
                    <Users className="size-4 text-violet" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {agent.name}
                    </h3>
                    <p className="text-[10px] text-muted">{agent.agentType}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`size-2 rounded-full ${agentStateColor[agent.state]} ${
                      agent.state === "active" ? "animate-pulse-dot" : ""
                    }`}
                  />
                  <span className="text-[10px] text-muted">
                    {agent.state.charAt(0).toUpperCase() + agent.state.slice(1)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-foreground/70 line-clamp-2 mb-3">
                {agent.description}
              </p>

              <div className="flex flex-wrap gap-1 mb-3">
                {agent.capabilities.slice(0, 3).map((c) => (
                  <span
                    key={c}
                    className="rounded-full bg-surface-2 border border-border px-2 py-0.5 text-[9px] text-foreground/60"
                  >
                    {c}
                  </span>
                ))}
                {agent.capabilities.length > 3 && (
                  <span className="text-[9px] text-muted">
                    +{agent.capabilities.length - 3} more
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4 pt-3 border-t border-border">
                <div className="flex items-center gap-1.5">
                  <Cpu className="size-3 text-muted" />
                  <span className="text-[10px] text-muted">
                    {agent.assignedMissionIds.length} missions
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Brain className="size-3 text-muted" />
                  <span className="text-[10px] text-muted">
                    {agent.modelId ?? "no model"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Wrench className="size-3 text-muted" />
                  <span className="text-[10px] text-muted">
                    {agent.permittedToolIds.length} tools
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
