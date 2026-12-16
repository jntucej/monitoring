"use client";

import { useCallback, useEffect, useState } from "react";
import { Wrench, Shield } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type { ToolDefinition } from "@/lib/cejos/contracts";
import { CejosSpinner, ErrorNotice, MockNotice } from "@/components/cejos/common/Feedback";

const riskColor: Record<string, string> = {
  low: "bg-emerald/10 text-emerald",
  medium: "bg-amber/10 text-amber",
  high: "bg-rose/10 text-rose",
};

export default function ToolsWorkspace() {
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTools(await cejosAdapter.listTools());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {cejosAdapter.mode === "mock" && (
        <MockNotice>Tool registry from the mock fixture catalog.</MockNotice>
      )}

      <div className="mb-5">
        <h1 className="text-xl font-bold text-foreground">Tools</h1>
        <p className="text-xs text-muted mt-0.5">
          {tools.length} registered tool capabilities
        </p>
      </div>

      {loading ? (
        <CejosSpinner label="Loading tools…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : tools.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          No tools registered.
        </div>
      ) : (
        <div className="space-y-3">
          {tools.map((tool) => (
            <div
              key={tool.id}
              className="rounded-xl border border-border bg-surface p-4 hover:bg-surface-2 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-surface-2 border border-border">
                    <Wrench className="size-3.5 text-muted" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground font-mono">
                      {tool.name}
                    </h3>
                    <p className="text-[10px] text-muted">v{tool.version}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${riskColor[tool.riskClass] ?? "bg-surface-2 text-muted"}`}
                  >
                    {tool.riskClass} risk
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      tool.enabled ? "bg-emerald/10 text-emerald" : "bg-surface-2 text-muted"
                    }`}
                  >
                    {tool.enabled ? "enabled" : "disabled"}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-foreground/70 mb-3">{tool.description}</p>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <Shield className="size-3 text-muted" />
                  <span className="text-[10px] text-muted">{tool.sideEffectClass}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {tool.capabilities.map((c) => (
                    <span
                      key={c}
                      className="rounded-full bg-surface-2 border border-border px-2 py-0.5 text-[9px] text-foreground/60"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
