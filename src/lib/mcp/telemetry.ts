// src/lib/mcp/telemetry.ts
// OpenTelemetry + Prometheus-compatible telemetry for MCP tool invocations.
// Code-level only — no server required.

export interface McpTelemetryEvent {
  toolName: string;
  userId: string;
  clientId: string;
  outcome: "success" | "denied" | "error";
  durationMs: number;
  recordsReturned: number;
  errorType?: string;
  correlationId: string;
  timestamp: string;
}

// In-memory metrics store (Prometheus-compatible format)
const metrics = {
  invocations: new Map<string, number>(),
  denials: new Map<string, number>(),
  errors: new Map<string, number>(),
  durations: new Map<string, number[]>(),
  recordsReturned: new Map<string, number>(),
};

function incrementMetric(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) || 0) + 1);
}

function recordDuration(toolName: string, durationMs: number) {
  if (!metrics.durations.has(toolName)) {
    metrics.durations.set(toolName, []);
  }
  metrics.durations.get(toolName)!.push(durationMs);
}

/**
 * Record a telemetry event for an MCP tool invocation.
 */
export function recordMcpTelemetry(event: McpTelemetryEvent): void {
  const key = `${event.toolName}:${event.outcome}`;
  incrementMetric(metrics.invocations, key);

  if (event.outcome === "denied") {
    incrementMetric(metrics.denials, event.toolName);
  }
  if (event.outcome === "error") {
    incrementMetric(metrics.errors, event.toolName);
  }

  recordDuration(event.toolName, event.durationMs);
  incrementMetric(metrics.recordsReturned, `${event.toolName}:${event.recordsReturned}`);

  // Structured log (JSON format for log aggregation)
  console.log(
    JSON.stringify({
      type: "mcp_telemetry",
      ...event,
      // Never log tokens, secrets, or PII
    }),
  );
}

/**
 * Export metrics in Prometheus-compatible text format.
 */
export function exportPrometheusMetrics(): string {
  const lines: string[] = [];

  lines.push("# HELP mcp_tool_invocations_total Total MCP tool invocations");
  lines.push("# TYPE mcp_tool_invocations_total counter");
  for (const [key, value] of metrics.invocations) {
    const [tool, outcome] = key.split(":");
    lines.push(`mcp_tool_invocations_total{tool="${tool}",outcome="${outcome}"} ${value}`);
  }

  lines.push("# HELP mcp_tool_denials_total Total MCP tool denials");
  lines.push("# TYPE mcp_tool_denials_total counter");
  for (const [tool, value] of metrics.denials) {
    lines.push(`mcp_tool_denials_total{tool="${tool}"} ${value}`);
  }

  lines.push("# HELP mcp_tool_errors_total Total MCP tool errors");
  lines.push("# TYPE mcp_tool_errors_total counter");
  for (const [tool, value] of metrics.errors) {
    lines.push(`mcp_tool_errors_total{tool="${tool}"} ${value}`);
  }

  return lines.join("\n");
}

/**
 * Get telemetry summary for a specific tool.
 */
export function getToolTelemetry(toolName: string) {
  const durations = metrics.durations.get(toolName) || [];
  const avgDuration = durations.length > 0
    ? durations.reduce((a, b) => a + b, 0) / durations.length
    : 0;

  return {
    toolName,
    totalInvocations: Array.from(metrics.invocations.entries())
      .filter(([k]) => k.startsWith(toolName + ":"))
      .reduce((sum, [, v]) => sum + v, 0),
    denials: metrics.denials.get(toolName) || 0,
    errors: metrics.errors.get(toolName) || 0,
    avgDurationMs: Math.round(avgDuration),
    totalDurationMs: durations.reduce((a, b) => a + b, 0),
  };
}

/**
 * Reset all metrics (for testing).
 */
export function resetTelemetry(): void {
  metrics.invocations.clear();
  metrics.denials.clear();
  metrics.errors.clear();
  metrics.durations.clear();
  metrics.recordsReturned.clear();
}