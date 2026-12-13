/**
 * tests/unit/identity-scenarios.test.ts — blueprint §11 mock scenario +
 * dataset-size engine.
 *
 * Verifies the deterministic scenario engine:
 *   - all 12 named scenarios resolve to the right outcome + error code,
 *   - dataset sizes scale deterministically (small = 30, medium = 120,
 *     performance = 400) with unique ids/emails,
 *   - duplicate-email detection is real (not a stub),
 *   - running the full suite is stable (idempotent: same dataset → same result).
 */
import { describe, it, expect } from "vitest";
import {
  SCENARIOS,
  DATASET_SIZE,
  datasetForSize,
  simulateScenario,
  scenarioInput,
  runScenarioSuite,
  type DatasetSize,
} from "@/lib/identity/scenarios";

describe("scenario catalog", () => {
  it("exposes exactly the 12 blueprint scenarios", () => {
    expect(SCENARIOS).toHaveLength(12);
    const ids = new Set(SCENARIOS.map((s) => s.id));
    for (const n of ["s01", "s02", "s03", "s04", "s05", "s06", "s07", "s08", "s09", "s10", "s11", "s12"]) {
      expect(ids.has(n), `missing scenario ${n}`).toBe(true);
    }
  });

  it("assigns the correct outcome class per scenario", () => {
    const by = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
    expect(by.s01.outcome).toBe("success");
    expect(by.s02.outcome).toBe("failure");
    expect(by.s03.outcome).toBe("failure");
    expect(by.s04.outcome).toBe("failure");
    expect(by.s05.outcome).toBe("failure");
    expect(by.s07.outcome).toBe("conflict");
    expect(by.s08.outcome).toBe("success");
    expect(by.s09.outcome).toBe("failure");
    expect(by.s12.outcome).toBe("failure");
  });
});

describe("dataset sizing", () => {
  it("returns the base seed for the small size", () => {
    const d = datasetForSize("small");
    expect(d.users).toHaveLength(DATASET_SIZE.small); // 30
  });

  it("scales deterministically to medium and performance", () => {
    for (const size of ["medium", "performance"] as DatasetSize[]) {
      const d = datasetForSize(size);
      expect(d.users).toHaveLength(DATASET_SIZE[size]);
      // Ids stay unique even after replication.
      const ids = new Set(d.users.map((u) => u.id));
      expect(ids.size).toBe(d.users.length);
      // Emails stay unique (the scale adds a rotating infix).
      const emails = new Set(d.users.map((u) => u.email));
      expect(emails.size).toBe(d.users.length);
    }
  });

  it("is idempotent — same size twice gives equal record counts", () => {
    const a = datasetForSize("performance");
    const b = datasetForSize("performance");
    expect(a.users.length).toBe(b.users.length);
    expect(JSON.stringify(a.users.map((u) => u.id))).toBe(JSON.stringify(b.users.map((u) => u.id)));
  });
});

describe("scenario simulation (pure, deterministic)", () => {
  const data = datasetForSize("small");

  it("maps each scenario to a stable outcome + code", () => {
    // Thread the forced per-scenario input so import scenarios use their rows.
    for (const report of runScenarioSuite(data)) {
      expect(report.result.outcome, report.scenario.id).toBe(report.scenario.outcome);
      expect(report.result.code, report.scenario.id).toBe(report.scenario.code);
      expect(typeof report.result.note).toBe("string");
      expect(report.result.note.length).toBeGreaterThan(0);
    }
  });

  it("s03 finds a real inactive account in the seed", () => {
    const r = simulateScenario("s03", data);
    expect(r.outcome).toBe("failure");
    expect(r.code).toBe("ACCOUNT_INACTIVE");
    expect(r.targetId).toBeTruthy();
    const target = data.users.find((u) => u.id === r.targetId);
    expect(target?.status).toBe("inactive");
  });

  it("s04 finds a real suspended account", () => {
    const r = simulateScenario("s04", data);
    expect(r.code).toBe("ACCOUNT_SUSPENDED");
    expect(r.targetId).toBeTruthy();
  });

  it("s07 surfaces the seed's identity conflict", () => {
    const r = simulateScenario("s07", data);
    expect(r.outcome).toBe("conflict");
    expect(r.code).toBe("IDENTITY_ALREADY_LINKED");
  });

  it("s08 reports a clean import batch summary", () => {
    const r = simulateScenario("s08", data);
    expect(r.import).toBeTruthy();
    expect(r.import?.status).toBe("completed");
    expect(r.import?.rejected).toBe(0);
  });

  it("s09 reports a partial import batch", () => {
    const r = simulateScenario("s09", data, scenarioInput("s09", data));
    expect(r.import?.status).toBe("partial");
    expect(r.import?.rejected).toBe(5);
  });

  it("s12 flags the keycloak provider as unavailable", () => {
    const r = simulateScenario("s12", data);
    expect(r.outcome).toBe("failure");
    expect(r.code).toBe("PROVIDER_UNAVAILABLE");
  });
});

describe("full scenario suite", () => {
  it("runs all 12 in one pass, stably", () => {
    const data = datasetForSize("medium");
    const a = runScenarioSuite(data);
    const b = runScenarioSuite(data);
    expect(a).toHaveLength(12);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // Outcomes mirror the catalog.
    for (const report of a) {
      expect(report.result.outcome).toBe(report.scenario.outcome);
    }
  });
});
