// src/app/api/sysadmin/autonomous-monitoring/route.ts
// GET/POST /api/sysadmin/autonomous-monitoring — autonomous control-plane
// health mirroring /api/sysadmin/autonomous-cejos (docker ps + /opt/hermes-data
// files). Returns ok({ containers, gateJobs, findings, deployment, backup, gateMode })
// which /sysadmin/autonomous reads from json.data.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";

async function handleGet(_req: NextRequest) {
  const data: Record<string, unknown> = {};

  try {
    const { execSync } = await import("child_process");
    const raw = execSync("docker ps --format '{{.Names}}\\t{{.Status}}' 2>/dev/null", {
      timeout: 5000,
      encoding: "utf-8",
    });
    const containers: Array<{ name: string; running: boolean; status: string }> = raw
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [name, status] = line.split("\t");
        return {
          name: name ?? "unknown",
          running: status?.includes("Up") ?? false,
          status: status ?? "unknown",
        };
      });
    data.containers = {
      total: containers.length,
      running: containers.filter((c) => c.running).length,
      list: containers,
    };
  } catch {
    data.containers = { error: "docker not available" };
  }

  const readJsonlLatest = async (file: string, label: string) => {
    try {
      const { readFileSync } = await import("fs");
      const { join } = await import("path");
      const lines = readFileSync(join("/opt/hermes-data", file), "utf-8")
        .trim()
        .split("\n")
        .filter(Boolean);
      return lines.length > 0 ? JSON.parse(lines[lines.length - 1]) : { error: "no data" };
    } catch {
      return { error: `${label} not found` };
    }
  };

  data.gateJobs = await readJsonlLatest("gate-jobs-health.jsonl", "gate-jobs-health.jsonl");
  data.backup = await readJsonlLatest("backup-health.jsonl", "backup-health.jsonl");
  data.gateMode = await readJsonlLatest("mode-events.jsonl", "mode-events.jsonl");

  try {
    const { readFileSync } = await import("fs");
    const { join } = await import("path");
    const findings: Array<{ id: string; title: string; severity: string; status: string }> = JSON.parse(
      readFileSync(join("/opt/hermes-data", "findings.json"), "utf-8"),
    );
    const byStatus: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    for (const f of findings) {
      byStatus[f.status ?? "UNKNOWN"] = (byStatus[f.status ?? "UNKNOWN"] ?? 0) + 1;
      bySeverity[f.severity ?? "P?"] = (bySeverity[f.severity ?? "P?"] ?? 0) + 1;
    }
    data.findings = {
      total: findings.length,
      byStatus,
      bySeverity,
      active: findings.filter(
        (f) => !["RESOLVED", "FALSE_POSITIVE", "ACCEPTED"].includes(f.status),
      ),
    };
  } catch {
    data.findings = { error: "findings.json not found" };
  }

  try {
    const { readFileSync } = await import("fs");
    const { join } = await import("path");
    data.deployment = JSON.parse(
      readFileSync(join("/opt/hermes-data", "deployment-state.json"), "utf-8"),
    );
  } catch {
    data.deployment = { error: "deployment-state.json not found" };
  }

  return ok(data);
}

export const GET = withAuthorization(withRateLimit(handleGet), {
  requiredRole: ["sysadmin", "admin"],
});

export const POST = withMutationGuard(handleGet, {
  requiredRole: ["sysadmin", "admin"],
});
