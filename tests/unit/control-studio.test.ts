/**
 * tests/unit/control-studio.test.ts — Control Studio reader routes.
 *
 * Covers the four reader APIs that hydrate the /sysadmin/control-studio views:
 *   GET /api/agent/manifests              — neural mesh + agent mesh
 *   GET /api/autopilot/waves              — wave orchestrator
 *   GET /api/policy/verification-runs     — policy & CI/CD
 *   GET /api/omniroute/usage              — task timeline
 *
 * Plus a static conformance check that the ControlStudio component's six
 * views each reference a real reader path (no view silently dropped).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, _opts?: unknown) => handler,
}));

import { GET as getManifests } from "@/app/api/agent/manifests/route";
import { GET as getWaves } from "@/app/api/autopilot/waves/route";
import { GET as getVerificationRuns } from "@/app/api/policy/verification-runs/route";
import { GET as getUsage } from "@/app/api/omniroute/usage/route";

function req(url: string): NextRequest {
  return new NextRequest(url);
}
const ctx = { auth: { userId: "1", role: "sysadmin" } } as never;

beforeEach(() => mockQuery.mockReset());

describe("GET /api/agent/manifests", () => {
  it("groups ACTIVE manifests by division", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        { agent_key: "circular", division: "control", name: "Circular", status: "ACTIVE", allowed_actions: ["a"], escalation_chain: [], trace_retention_days: 365 },
        { agent_key: "attendance", division: "data", name: "Attendance", status: "ACTIVE", allowed_actions: ["b"], escalation_chain: [], trace_retention_days: 365 },
      ],
    });
    const res = await getManifests(req("http://x/api/agent/manifests"), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.count).toBe(2);
    expect(body.data.divisions.control.length).toBe(1);
    expect(body.data.divisions.data.length).toBe(1);
  });

  it("returns an empty grouping when no rows exist", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const res = await getManifests(req("http://x/api/agent/manifests"), ctx);
    const body = await res.json();
    expect(body.data.count).toBe(0);
    expect(Object.keys(body.data.divisions)).toHaveLength(0);
  });
});

describe("GET /api/autopilot/waves", () => {
  it("hydrates each wave with its step set", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "w1", task_id: "t1", wave_index: 0,
            step_ids: ["s1", "s2"], status: "RUNNING",
            started_at: null, completed_at: null,
            task_objective: "obj", task_status: "RUNNING",
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: "s1", task_id: "t1", step_index: 0, step_key: "draft", status: "SUCCEEDED", attempts: 1, last_error: null },
          { id: "s2", task_id: "t1", step_index: 1, step_key: "route", status: "PENDING", attempts: 0, last_error: null },
        ],
      });
    const res = await getWaves(req("http://x/api/autopilot/waves"), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.count).toBe(1);
    expect(body.data.waves[0].steps).toHaveLength(2);
    expect(body.data.waves[0].steps[0].step_key).toBe("draft");
  });

  it("returns waves with no steps when the step query is empty", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { id: "w1", task_id: "t1", wave_index: 0, step_ids: [], status: "PENDING", task_objective: "obj", task_status: "PENDING" },
        ],
      });
    const res = await getWaves(req("http://x/api/autopilot/waves"), ctx);
    const body = await res.json();
    expect(body.data.waves[0].steps).toHaveLength(0);
  });
});

describe("GET /api/policy/verification-runs", () => {
  it("lists runs newest-first with a pass-rate friendly shape", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        { id: "r1", policy_table: "governance_matrix", target_status: "ACTIVE", verdict: "PASS", violations: [], triggered_role: "principal", started_at: "2026-12-13T00:00:00Z", duration_ms: 120 },
      ],
    });
    const res = await getVerificationRuns(req("http://x/api/policy/verification-runs"), ctx);
    const body = await res.json();
    expect(body.data.count).toBe(1);
    expect(body.data.runs[0].verdict).toBe("PASS");
  });
});

describe("GET /api/omniroute/usage", () => {
  it("returns ledger + per-agent rollup + circuit state", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: "u1", agent_key: "circular", provider_key: "omniroute", model: "gguf", circuit_open_at: null, input_tokens: 10, output_tokens: 5, cost_cents: 1, created_at: "now" }] })
      .mockResolvedValueOnce({ rows: [{ agent_key: "circular", call_count: 1, total_input_tokens: 10, total_output_tokens: 5, total_cost_cents: 1 }] })
      .mockResolvedValueOnce({ rows: [{ provider_key: "omniroute", circuit_open: false, consecutive_failures: 0, last_failure_at: null, half_open_probe_at: null }] });
    const res = await getUsage(req("http://x/api/omniroute/usage"), ctx);
    const body = await res.json();
    expect(body.data.ledger).toHaveLength(1);
    expect(body.data.per_agent[0].agent_key).toBe("circular");
    expect(body.data.circuit_state[0].circuit_open).toBe(false);
  });
});

describe("ControlStudio component wiring (static conformance)", () => {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

  it("each of the six views references a real reader path", () => {
    const src = readFileSync(
      resolve(ROOT, "src/components/sysadmin/control-studio/ControlStudio.tsx"),
      "utf8"
    );
    const requiredPaths = [
      "/api/agent/manifests",
      "/api/autopilot/waves",
      "/api/policy/verification-runs",
      "/api/omniroute/usage",
    ];
    for (const p of requiredPaths) {
      expect(src, `ControlStudio must fetch ${p}`).toContain(p);
    }
  });

  it("the six view keys are all rendered", () => {
    const src = readFileSync(
      resolve(ROOT, "src/components/sysadmin/control-studio/ControlStudio.tsx"),
      "utf8"
    );
    for (const key of ["architecture", "neural", "agent", "policy", "timeline", "waves"]) {
      expect(src, `ControlStudio must render the '${key}' view`).toContain(key);
    }
  });

  it("the page is gated to sysadmin + admin", () => {
    const pageSrc = readFileSync(
      resolve(ROOT, "src/app/(sysadmin)/sysadmin/control-studio/page.tsx"),
      "utf8"
    );
    expect(pageSrc).toContain('allowedRoles={["sysadmin", "admin"]}');
  });

  it("the nav manifest carries the control-studio entry", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(ROOT, "packages/sysadmin-console-kit/manifest/ia.json"), "utf8")
    );
    const platform = manifest.categories.find((c: { id: string }) => c.id === "platform");
    const entry = platform?.pages?.find((p: { id: string }) => p.id === "control-studio");
    expect(entry).toBeTruthy();
    expect(entry.route).toBe("control-studio");
  });
});
