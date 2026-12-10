"use client";

/**
 * BentoPresetCanvas — Spec §1.1: Mission Control customizable bento canvas.
 *
 * Six widgets rendered in the user's chosen order, filtered by hiddenWidgets,
 * and highlighted per the active preset. Layout state is persisted via
 * /api/sysadmin/workspace-presets (per user/tenant in the DB).
 *
 * Widget keys:
 *   dlq      — Outbox DLQ summary + replay button
 *   llm      — LLM circuit breaker state + ECA workflow count
 *   fleet    — Container fleet status (from infrastructure section)
 *   quorum   — Pending quorum co-sign queue
 *   gates    — Gate status + H0201 biometric telemetry
 *   retention— Retention policy rules (30d casual / 1yr hot / 8yr cold)
 */
import { useCallback, useEffect, useState } from "react";
import { Server, Bot, Network, Users, DoorOpen, Database, Sliders, Save, X } from "lucide-react";
import { useSysadminState } from "@/hooks/useSysadminState";
import { useApiResource } from "@/hooks/useApiResource";
import type { SysadminState } from "@/app/api/sysadmin/state/route";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface Preset {
  id: string;
  presetKey: string;
  presetLabel: string;
  widgetOrder: string[];
  hiddenWidgets: string[];
  highlightedWidget: string | null;
  isDefault: boolean;
}

interface PresetsResponse {
  presets: Preset[];
  total: number;
}

type WidgetKey = "dlq" | "llm" | "fleet" | "quorum" | "gates" | "retention";

const WIDGETS: Record<WidgetKey, { title: string; icon: typeof Server }> = {
  dlq: { title: "Outbox DLQ", icon: Server },
  llm: { title: "LLM Circuit", icon: Bot },
  fleet: { title: "Fleet Status", icon: Network },
  quorum: { title: "Quorum Queue", icon: Users },
  gates: { title: "Gates & H0201", icon: DoorOpen },
  retention: { title: "R2 Retention", icon: Database },
};

export function BentoPresetCanvas() {
  const { state, loading: sysLoading, refetch } = useSysadminState();
  const { data: presetsData, loading: presetsLoading } = useApiResource<PresetsResponse>("/api/sysadmin/workspace-presets", { ttlMs: 60_000 });

  const [activePresetKey, setActivePresetKey] = useState<string>("normal_ops");
  const [customizeMode, setCustomizeMode] = useState(false);
  const [dragWidget, setDragWidget] = useState<WidgetKey | null>(null);

  const presets: Preset[] = presetsData?.presets ?? [];
  const activePreset = presets.find((p) => p.presetKey === activePresetKey) ?? presets[0];

  const savePreset = useCallback(async () => {
    if (!activePreset) return;
    const res = await fetch("/api/sysadmin/workspace-presets", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        presetKey: activePreset.presetKey,
        presetLabel: activePreset.presetLabel,
        widgetOrder: activePreset.widgetOrder,
        hiddenWidgets: activePreset.hiddenWidgets,
        highlightedWidget: activePreset.highlightedWidget,
        isDefault: activePreset.isDefault,
      }),
    });
    if (res.ok) setCustomizeMode(false);
  }, [activePreset]);

  const toggleHidden = useCallback((key: WidgetKey) => {
    setActivePresetKey((k) => {
      const p = presets.find((x) => x.presetKey === k);
      if (!p) return k;
      const hidden = new Set(p.hiddenWidgets);
      if (hidden.has(key)) hidden.delete(key);
      else hidden.add(key);
      // Persist immediately
      void fetch("/api/sysadmin/workspace-presets", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presetKey: p.presetKey,
          presetLabel: p.presetLabel,
          widgetOrder: p.widgetOrder,
          hiddenWidgets: [...hidden],
          highlightedWidget: p.highlightedWidget,
          isDefault: p.isDefault,
        }),
      });
      return k;
    });
  }, [presets]);

  const moveWidget = useCallback((key: WidgetKey, dir: -1 | 1) => {
    if (!activePreset) return;
    const order = [...activePreset.widgetOrder];
    const idx = order.indexOf(key);
    const swap = idx + dir;
    if (swap < 0 || swap >= order.length) return;
    [order[idx], order[swap]] = [order[swap], order[idx]];
    void fetch("/api/sysadmin/workspace-presets", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        presetKey: activePreset.presetKey,
        presetLabel: activePreset.presetLabel,
        widgetOrder: order,
        hiddenWidgets: activePreset.hiddenWidgets,
        highlightedWidget: activePreset.highlightedWidget,
        isDefault: activePreset.isDefault,
      }),
    });
    setActivePresetKey(activePreset.presetKey); // re-read
  }, [activePreset]);

  if (sysLoading || (presetsLoading && !presetsData)) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-32" />)}
      </div>
    );
  }

  if (!state) return null;

  const visibleOrder = activePreset?.widgetOrder.filter((k) => !activePreset?.hiddenWidgets.includes(k)) ??
    ["dlq", "llm", "fleet", "quorum", "gates", "retention"];
  const highlighted = activePreset?.highlightedWidget ?? null;

  return (
    <div className="space-y-4">
      {/* Preset selector + customize toggle */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <button
            key={p.presetKey}
            type="button"
            onClick={() => setActivePresetKey(p.presetKey)}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border ${
              p.presetKey === activePreset?.presetKey
                ? "border-primary bg-action-primary/10 text-primary"
                : "border-zinc-700 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sliders className="size-3" />
            {p.presetLabel}
            {p.isDefault && <Badge variant="leave" className="ml-1 text-[10px]">default</Badge>}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustomizeMode((c) => !c)}
          className={`px-2.5 py-1 text-xs rounded-lg border ${
            customizeMode ? "border-amber-500 bg-amber-500/10 text-amber-400" : "border-zinc-700 text-zinc-500 hover:text-zinc-300"
          }`}
        >
          {customizeMode ? "Save Layout" : "Customize"}
        </button>
        {customizeMode && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onPress={savePreset}>
            <Save className="mr-1 size-3" /> Save
          </Button>
        )}
      </div>

      {/* Bento grid */}
      <div className={`grid gap-3 sm:grid-cols-2 ${highlighted ? "lg:grid-cols-3" : "lg:grid-cols-3"}`}>
        {visibleOrder.map((key) => {
          const k = key as WidgetKey;
          const W = WIDGETS[k];
          if (!W) return null;
          const isHighlighted = highlighted === k;
          const isHidden = customizeMode && activePreset?.hiddenWidgets.includes(k);
          if (isHidden) return null;
          const Icon = W.icon;

          return (
            <div
              key={k}
              draggable={customizeMode}
              onDragStart={() => setDragWidget(k)}
              onDragEnd={() => setDragWidget(null)}
              onDragOver={(e) => {
                if (dragWidget && dragWidget !== k) {
                  e.preventDefault();
                  moveWidget(dragWidget, e.clientY < (e.currentTarget as HTMLElement).getBoundingClientRect().top ? 1 : -1);
                }
              }}
              className={`relative rounded-xl border p-4 transition-colors ${
                isHighlighted
                  ? "border-amber-500/60 bg-amber-500/5"
                  : "border-zinc-800 bg-zinc-900/60"
              } ${dragWidget === k ? "opacity-50 ring-2 ring-amber-500" : ""}`}
            >
              {customizeMode && (
                <div className="absolute top-2 right-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveWidget(k, -1)}
                    className="text-zinc-600 hover:text-zinc-300 text-xs"
                    title="Move up/left"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidget(k, 1)}
                    className="text-zinc-600 hover:text-zinc-300 text-xs"
                    title="Move down/right"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHidden(k)}
                    className="text-zinc-600 hover:text-rose-400 text-xs"
                    title="Hide widget"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}
              <BentoWidgetBody k={k} state={state} isHighlighted={isHighlighted} Icon={Icon} title={W.title} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BentoWidgetBody({
  k,
  state,
  isHighlighted,
  Icon,
  title,
}: {
  k: WidgetKey;
  state: SysadminState;
  isHighlighted: boolean;
  Icon: typeof Server;
  title: string;
}) {
  const outbox = state.kernel.outbox;
  const retention = state.kernel.retention;

  return (
    <Card className="border-0 bg-transparent p-0">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm text-zinc-200">
          <Icon className="size-4 text-zinc-500" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-zinc-400 space-y-1">
        {k === "dlq" && (
          <>
            <div className="flex justify-between">
              <span>{outbox.pending} pending</span>
              <span>{outbox.sent} sent</span>
            </div>
            <div className={outbox.deadLetter > 0 ? "text-rose-400" : "text-emerald-400"}>
              {outbox.deadLetter} DEAD_LETTER
            </div>
          </>
        )}
        {k === "llm" && (
          <div>
            <div className={state.llmCircuitOpen ? "text-amber-400" : "text-emerald-400"}>
              {state.llmCircuitOpen ? "OPEN — KB fallback active" : "CLOSED — healthy"}
            </div>
            <div>{state.automationWorkflows.length} ECA workflows</div>
          </div>
        )}
        {k === "fleet" && (
          <div>
            <div>Host: {state.observability.infrastructure?.hostname ?? "—"}</div>
            <div>
              CPU {state.observability.infrastructure?.memory.usedPercent ?? 0}% mem used
            </div>
            <div>
              DB {state.observability.database.connections.active}/{state.observability.database.connections.total} active
            </div>
          </div>
        )}
        {k === "quorum" && (
          <div>
            <div>{state.rbacQuorum.pendingQuorum.length} pending co-signs</div>
            {state.rbacQuorum.pendingQuorum.slice(0, 3).map((q) => (
              <div key={q.actionKey} className="truncate text-zinc-500">
                {q.actionKey}
              </div>
            ))}
          </div>
        )}
        {k === "gates" && (
          <div>
            <div>{state.adapters.filter((a) => a.key.includes("h0201") || a.key.includes("biometric")).length} H0201 adapters</div>
            <div>{state.observability.prometheus.ok ? "Prometheus OK" : "Prometheus DOWN"}</div>
          </div>
        )}
        {k === "retention" && (
          <div>
            <div>{retention.length} retention policies</div>
            {retention.slice(0, 2).map((r) => (
              <div key={r.artifactType} className="text-zinc-500">
                {r.artifactType}: {r.hotTtlDays}d hot → {r.coldTtlYears}yr cold R2
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
