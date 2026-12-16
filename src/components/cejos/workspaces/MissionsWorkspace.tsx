"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Play,
  Search,
  Plus,
  ChevronRight,
  RefreshCw,
  X,
} from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type { Mission, MissionState } from "@/lib/cejos/contracts";
import {
  MISSION_STATES,
  MISSION_STATE_LABELS,
  isTerminalMissionState,
} from "@/lib/cejos/mission-states";
import { CejosSpinner, ErrorNotice, MockNotice } from "@/components/cejos/common/Feedback";

export const stateBadge: Record<MissionState, string> = {
  executing: "bg-teal/10 text-teal",
  completed: "bg-emerald/10 text-emerald",
  failed: "bg-rose/10 text-rose",
  blocked: "bg-amber/10 text-amber",
  waiting_approval: "bg-amber/10 text-amber",
  retrying: "bg-violet/10 text-violet",
  retry_scheduled: "bg-violet/10 text-violet",
  paused: "bg-amber/10 text-amber",
  suspended: "bg-rose/10 text-rose",
  cancel_requested: "bg-amber/10 text-amber",
  queued: "bg-surface-2 text-muted",
  created: "bg-surface-2 text-muted",
  planning: "bg-violet/10 text-violet",
  policy_check: "bg-amber/10 text-amber",
  context_assembly: "bg-blue/10 text-blue",
  validating: "bg-teal/10 text-teal",
  cancelled: "bg-surface-2 text-muted",
  expired: "bg-surface-2 text-muted",
};

const verificationBadge: Record<string, string> = {
  passed: "bg-emerald/10 text-emerald",
  failed: "bg-rose/10 text-rose",
  pending: "bg-amber/10 text-amber",
  not_started: "bg-surface-2 text-muted",
  inconclusive: "bg-surface-2 text-muted",
};

function label(value: string) {
  return value.replace(/_/g, " ");
}

export default function MissionsWorkspace() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [stateFilter, setStateFilter] = useState<MissionState | "all">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [objective, setObjective] = useState("");
  const [acceptance, setAcceptance] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await cejosAdapter.listMissions();
      setMissions(result.items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const map = new Map<MissionState, number>();
    for (const m of missions) map.set(m.state, (map.get(m.state) ?? 0) + 1);
    return map;
  }, [missions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return missions.filter((m) => {
      if (stateFilter !== "all" && m.state !== stateFilter) return false;
      if (
        q &&
        !m.objective.toLowerCase().includes(q) &&
        !m.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [missions, stateFilter, search]);

  const submitCreate = async () => {
    if (!objective.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      await cejosAdapter.createMission({
        objective: objective.trim(),
        missionType: "general",
        constraints: {},
        acceptanceCriteria: acceptance
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setObjective("");
      setAcceptance("");
      setShowCreate(false);
      await load();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Mission creation failed");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" && (
        <MockNotice>
          Mutations are kept in browser memory for this session and reset on reload.
        </MockNotice>
      )}

      <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Missions</h1>
          <p className="text-xs text-muted mt-0.5">
            {missions.length} missions ·{" "}
            {missions.filter((m) => !isTerminalMissionState(m.state)).length} active
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="flex flex-1 items-center gap-2 rounded-md bg-surface-2 border border-border px-3 py-2 sm:flex-none focus-within:border-teal/40">
            <Search className="size-3.5 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search missions…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted outline-none sm:w-40"
            />
          </div>
          <button
            onClick={() => void load()}
            className="rounded-md border border-border bg-surface-2 p-2 text-muted hover:text-foreground"
            aria-label="Refresh missions"
          >
            <RefreshCw className="size-3.5" />
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-teal/10 border border-teal/20 text-teal text-xs px-3 py-2 hover:bg-teal/20 transition-colors"
          >
            <Plus className="size-3" />
            New Mission
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="mb-5 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">New Mission</h2>
            <button
              onClick={() => setShowCreate(false)}
              className="text-muted hover:text-foreground"
              aria-label="Close create mission"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="space-y-3">
            <div>
              <label htmlFor="mission-objective" className="block text-[10px] text-muted mb-1">
                Objective
              </label>
              <input
                id="mission-objective"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="What should the mission accomplish?"
                className="w-full rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground placeholder:text-muted outline-none focus:border-teal/40"
              />
            </div>
            <div>
              <label htmlFor="mission-acceptance" className="block text-[10px] text-muted mb-1">
                Acceptance criteria (one per line)
              </label>
              <textarea
                id="mission-acceptance"
                value={acceptance}
                onChange={(e) => setAcceptance(e.target.value)}
                rows={3}
                placeholder="Evidence recorded for each criterion"
                className="w-full rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground placeholder:text-muted outline-none focus:border-teal/40"
              />
            </div>
            {createError && (
              <p className="text-xs text-rose">{createError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={() => void submitCreate()}
                disabled={creating || !objective.trim()}
                className="rounded-md bg-teal/10 border border-teal/20 text-teal text-xs px-3 py-2 hover:bg-teal/20 disabled:opacity-40"
              >
                {creating ? "Creating…" : "Create Mission"}
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-md border border-border bg-surface-2 text-xs px-3 py-2 text-foreground/70 hover:border-border-hover"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* State filter */}
      <div className="flex items-center gap-1.5 mb-4 flex-wrap">
        <button
          onClick={() => setStateFilter("all")}
          className={`rounded-full px-3 py-1 text-[10px] font-medium transition-colors ${
            stateFilter === "all"
              ? "bg-teal/20 text-teal border border-teal/30"
              : "bg-surface-2 text-muted border border-border hover:text-foreground"
          }`}
        >
          All States ({missions.length})
        </button>
        {MISSION_STATES.filter((s) => (counts.get(s) ?? 0) > 0).map((s) => (
          <button
            key={s}
            onClick={() => setStateFilter(s)}
            className={`rounded-full px-3 py-1 text-[10px] font-medium transition-colors ${
              stateFilter === s
                ? "bg-teal/20 text-teal border border-teal/30"
                : "bg-surface-2 text-muted border border-border hover:text-foreground"
            }`}
          >
            {MISSION_STATE_LABELS[s]} ({counts.get(s)})
          </button>
        ))}
      </div>

      {loading ? (
        <CejosSpinner label="Loading missions…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">No missions match your filters.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  {["Mission", "Objective", "State", "Verification", "Workers", "Started", "Duration"].map(
                    (h) => (
                      <th
                        key={h}
                        className="px-4 py-2.5 text-[9px] font-medium text-muted uppercase tracking-wider whitespace-nowrap"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-border last:border-b-0 hover:bg-surface-2/50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/sysadmin/cejos/missions/${encodeURIComponent(m.id)}`}
                        className="flex items-center gap-2 group"
                      >
                        <Play className="size-3 text-teal shrink-0" />
                        <span className="font-mono text-xs text-foreground group-hover:text-teal">
                          {m.id}
                        </span>
                        <ChevronRight className="size-3 text-muted group-hover:text-teal" />
                      </Link>
                      <p className="text-[10px] text-muted mt-0.5">
                        {m.missionType} · {m.initiator}
                      </p>
                    </td>
                    <td className="px-4 py-3 max-w-[240px]">
                      <p className="text-xs text-foreground/80 truncate">
                        {m.objective}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          stateBadge[m.state] ?? "bg-surface-2 text-muted"
                        }`}
                      >
                        {label(m.state)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          verificationBadge[m.verification] ?? "bg-surface-2 text-muted"
                        }`}
                      >
                        {label(m.verification)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted font-mono whitespace-nowrap">
                      {m.workerTaskIds.length}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted font-mono whitespace-nowrap">
                      {m.startedAt
                        ? new Date(m.startedAt).toLocaleTimeString("en", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted font-mono whitespace-nowrap">
                      {m.resourceUsage?.elapsedMs
                        ? `${Math.round(m.resourceUsage.elapsedMs / 1000)}s`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
