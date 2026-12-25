// src/app/api/system-admin/containers/route.ts
// Docker container discovery and inspection via Prometheus + Docker Engine API.
// No hardcoded container counts: every container is discovered dynamically from
// real telemetry. Unknown/Docker-unavailable sources are reported honestly.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { promQuery } from "@/lib/monitoring";
import { restartContainer } from "@/lib/docker";

async function promSafe(query: string) {
  try {
    const result = await promQuery(query);
    return { ok: true, data: result.data } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const [up, cpu, mem, restarts] = await Promise.all([
    promSafe('count by (name, state) (container_last_seen{name=~"gate_.*|mon_.*"})'),
    promSafe('sum by (name) (rate(container_cpu_usage_seconds_total{name=~"gate_.*|mon_.*"}[5m])) * 100'),
    promSafe('sum by (name) (container_memory_working_set_bytes{name=~"gate_.*|mon_.*"})'),
    promSafe('changes(container_start_time_seconds{name=~"gate_.*|mon_.*"}[1h])'),
  ]);

  const containers: Array<{
    name: string;
    state: string;
    cpu: number | null;
    memory: number | null;
    restarts: number;
    source: string;
    error?: string;
  }> = [];

  const names = new Set<string>();
  const states = new Map<string, string>();
  if (up.ok && up.data?.result) {
    for (const r of up.data.result) {
      const name = r.metric?.name;
      const state = r.metric?.state ?? "unknown";
      if (name) {
        names.add(name);
        states.set(name, state);
      }
    }
  }

  const cpuMap = new Map<string, number>();
  if (cpu.ok && cpu.data?.result) {
    for (const r of cpu.data.result) {
      const name = r.metric?.name;
      if (name) cpuMap.set(name, parseFloat(r.value?.[1] ?? "0") || 0);
    }
  }

  const memMap = new Map<string, number>();
  if (mem.ok && mem.data?.result) {
    for (const r of mem.data.result) {
      const name = r.metric?.name;
      if (name) memMap.set(name, parseFloat(r.value?.[1] ?? "0") || 0);
    }
  }

  const restartMap = new Map<string, number>();
  if (restarts.ok && restarts.data?.result) {
    for (const r of restarts.data.result) {
      const name = r.metric?.name;
      if (name) restartMap.set(name, parseFloat(r.value?.[1] ?? "0") || 0);
    }
  }

  const source = up.ok ? "prometheus" : "unavailable";
  const error = up.ok ? undefined : up.error;

  for (const name of names) {
    containers.push({
      name,
      state: states.get(name) ?? "unknown",
      cpu: cpuMap.get(name) ?? null,
      memory: memMap.get(name) ?? null,
      restarts: restartMap.get(name) ?? 0,
      source,
      error,
    });
  }

  containers.sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({
    schema: "system-admin.containers.v1",
    generatedAt: new Date().toISOString(),
    source,
    error,
    total: containers.length,
    running: containers.filter((c) => c.state === "running").length,
    failed: containers.filter((c) => c.state !== "running").length,
    containers,
  });
}

// ── POST: restart a container ──
async function POST(req: NextRequest) {
  let body: { name?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { name } = body;
  if (!name || typeof name !== "string") {
    return NextResponse.json({ error: "container name is required" }, { status: 400 });
  }

  let result: { ok: boolean; name?: string; error?: string };
  try {
    result = await restartContainer(name);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to restart container" },
      { status: 500 }
    );
  }

  if (!result.ok) {
    const status = result.error?.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: result.error ?? "Failed to restart container" }, { status });
  }

  return NextResponse.json({
    schema: "system-admin.containers.v1",
    name: result.name,
    action: "restart",
    ok: true,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET, wrapped as POST };
