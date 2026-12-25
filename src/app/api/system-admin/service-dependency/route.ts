// src/app/api/system-admin/service-dependency/route.ts
// Service dependency graph derived from real system health components.
// Edges reflect known component relationships (database → cache → services → gateways).
// Statuses come from the live health engine; never fabricated.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { checkSystemHealth } from "@/lib/health";

const EDGES: Array<{ from: string; to: string }> = [
  { from: "database", to: "cache" },
  { from: "cache", to: "services" },
  { from: "services", to: "gateways" },
  { from: "services", to: "env" },
];

function label(key: string): string {
  const map: Record<string, string> = {
    database: "Database",
    cache: "Redis / Cache",
    services: "Services",
    gateways: "Gateways",
    env: "Environment",
  };
  return map[key] ?? key;
}

async function GET(req: NextRequest) {
  let health: any;
  try {
    health = await checkSystemHealth();
  } catch (err) {
    return NextResponse.json(
      {
        schema: "system-admin.service-dependency.v1",
        generatedAt: new Date().toISOString(),
        source: "health-engine",
        error: err instanceof Error ? err.message : "health engine unavailable",
        nodes: [],
        edges: EDGES,
      },
      { status: 503 }
    );
  }

  const components = health.components ?? {};
  const statuses: Record<string, string> = {};
  Object.entries(components).forEach(([key, comp]: [string, any]) => {
    const status = comp?.status ?? "unknown";
    statuses[label(key)] = status;
  });

  const nodes = EDGES.flatMap((e) => [e.from, e.to]).filter((v, i, a) => a.indexOf(v) === i).map((k) => ({
    id: k,
    label: label(k),
    status: statuses[label(k)] ?? "unknown",
  }));

  return NextResponse.json({
    schema: "system-admin.service-dependency.v1",
    generatedAt: new Date().toISOString(),
    source: "health-engine",
    error: undefined,
    nodes,
    edges: EDGES,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, { requiredRole: ["admin", "sysadmin"] });
export { wrapped as GET };
