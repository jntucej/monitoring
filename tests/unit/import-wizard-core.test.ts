// tests/unit/import-wizard-core.test.ts
//
// Offline, node-environment tests for the reusable import wizard core:
//   - pure CSV column-mapping helpers
//   - the seven-stage state machine + gating rules
//   - all three lifecycle adapters (System A academic-config, System B staff,
//     System C students) against injected fetch — exact request payloads and
//     faithful response mapping, with no live server.
//
// Repo convention: no DOM. React presentation is statically verified via
// typecheck/lint; this suite proves the logic and the exact API contracts.

import { describe, it, expect, vi } from "vitest";
import {
  suggestMapping,
  isMappingComplete,
  detectDuplicateHeaders,
  normalizeHeader,
  type CanonicalField,
} from "@/components/import-wizard/mapping";
import {
  wizardReducer,
  INITIAL_WIZARD_STATE,
  canAdvanceTo,
  STAGE_ORDER,
  type WizardAction,
} from "@/components/import-wizard/importWizardState";
import { AcademicConfigAdapter } from "@/components/import-wizard/adapters/AcademicConfigAdapter";
import { StudentImportAdapter } from "@/components/import-wizard/adapters/StudentImportAdapter";
import { StaffImportAdapter } from "@/components/import-wizard/adapters/StaffImportAdapter";
import { buildAdapter } from "@/components/import-wizard/adapters/index";
import type { JsonClient, JsonResult } from "@/components/import-wizard/adapters/http";

function jsonClient(handler: (path: string, body: unknown) => Promise<JsonResult> | JsonResult): JsonClient {
  return {
    post: async (path: string, body: unknown): Promise<JsonResult> =>
      await handler(path, body),
  };
}

function ok(body: unknown): JsonResult {
  return { ok: true, status: 200, body: { success: true, data: body } };
}
function httpError(status: number, message: string): JsonResult {
  return { ok: false, status, body: { success: false, error: "BAD_REQUEST", message } };
}

// ---------------------------------------------------------------------------
// Mapping helpers
// ---------------------------------------------------------------------------

describe("mapping helpers", () => {
  const fields: CanonicalField[] = [
    { key: "roll_no", label: "Roll", required: true, aliases: ["roll", "roll_number"] },
    { key: "full_name", label: "Name", required: true, aliases: ["fullname"] },
    { key: "email", label: "Email", required: false },
  ];

  it("auto-binds headers by normalized alias and leaves unmapped empty", () => {
    const s = suggestMapping(["Roll Number", "Full Name", "Email"], fields);
    expect(s.mapping["Roll Number"]).toBe("roll_no");
    expect(s.mapping["Full Name"]).toBe("full_name");
    expect(s.mapping["Email"]).toBe("email");
    expect(s.missingRequired).toEqual([]);
    expect(s.ambiguous).toBe(false);
  });

  it("detects duplicate headers", () => {
    expect(detectDuplicateHeaders(["name", "Name", "email"])).toEqual(["name"]);
    expect(detectDuplicateHeaders(["a", "b"])).toEqual([]);
  });

  it("flags missing required fields", () => {
    const s = suggestMapping(["email"], fields);
    expect(s.missingRequired.sort()).toEqual(["full_name", "roll_no"]);
  });

  it("isMappingComplete requires every required key bound exactly once", () => {
    expect(isMappingComplete({ "Roll Number": "roll_no", "Full Name": "full_name" }, fields)).toBe(true);
    expect(isMappingComplete({ "Roll Number": "roll_no" }, fields)).toBe(false);
    expect(isMappingComplete({}, fields)).toBe(false);
  });

  it("normalizeHeader is case/space/separator insensitive", () => {
    expect(normalizeHeader(" Roll No ")).toBe("roll_no");
    expect(normalizeHeader("Full-Name")).toBe("full_name");
  });
});

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

describe("seven-stage state machine", () => {
  const csvParsed = {
    fileName: "s.csv",
    csv: "a,b",
    rows: [],
    headers: ["a", "b"],
    mappingRequired: true,
    mapping: {},
  };
  const jsonParsed = {
    fileName: "c.json",
    payload: { a: 1 },
    mappingRequired: false,
    mapping: {},
  };
  const validation = { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: { id: "B1", code: "B1" } };
  const commit = { ok: true, summary: { committed: 1 } };

  const run = (state: any, actions: WizardAction[]) =>
    actions.reduce(wizardReducer, state);

  it("selects a source and resets to upload with no stale data", () => {
    const stale = { ...INITIAL_WIZARD_STATE, stage: "results" as const, commit, validation, parsed: jsonParsed, error: "x" };
    const next = wizardReducer(stale, { type: "SELECT_SOURCE", source: "students" });
    expect(next.source).toBe("students");
    expect(next.stage).toBe("upload");
    expect(next.commit).toBeNull();
    expect(next.validation).toBeNull();
    expect(next.parsed).toBeNull();
    expect(next.error).toBeNull();
  });

  it("routes CSV parse to map and JSON parse straight to validate", () => {
    const s1 = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    const s2 = wizardReducer(s1, { type: "PARSE_SUCCEEDED", parsed: csvParsed });
    expect(s2.stage).toBe("map");
    const s3 = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "academic-config" });
    const s4 = wizardReducer(s3, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    expect(s4.stage).toBe("validate");
  });

  it("requires mapping before validate for CSV", () => {
    const base = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    const mapped = wizardReducer(base, { type: "PARSE_SUCCEEDED", parsed: csvParsed });
    expect(canAdvanceTo(mapped, "validate")).toBe(false);
    const resolved = wizardReducer(mapped, { type: "MAPPING_RESOLVED", mapping: { a: "roll_no", b: "name" } });
    expect(resolved.stage).toBe("validate");
    expect(canAdvanceTo(resolved, "validate")).toBe(true);
  });

  it("validate success advances to review; commit success reaches results", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    expect(s.stage).toBe("review");
    s = wizardReducer(s, { type: "COMMIT_SUCCEEDED", commit });
    expect(s.stage).toBe("results");
    expect(s.commit?.ok).toBe(true);
  });

  it("commit failure stays on confirm and never exposes results", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    s = wizardReducer(s, { type: "COMMIT_SUCCEEDED", commit });
    s = wizardReducer(s, { type: "BACK" }); // results -> confirm
    s = wizardReducer(s, { type: "COMMIT_FAILED", error: "boom" });
    expect(s.stage).toBe("confirm");
    expect(s.error).toBe("boom");
    expect(s.commit).toBeNull();
    expect(canAdvanceTo(s, "results")).toBe(false);
  });

  it("results are gated on a successful commit and cannot be skipped", () => {
    const noCommit = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    expect(canAdvanceTo(noCommit, "results")).toBe(false);
    const validated = wizardReducer(noCommit, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    expect(canAdvanceTo(validated, "results")).toBe(false);
    const committed = wizardReducer(validated, { type: "COMMIT_SUCCEEDED", commit });
    expect(canAdvanceTo(committed, "results")).toBe(true);
  });

  it("back navigation steps backward and reset clears everything", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "staff" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    expect(s.stage).toBe("validate");
    s = wizardReducer(s, { type: "BACK" });
    expect(s.stage).toBe("map"); // cannot go back past a parsed JSON to map? JSON mappingRequired=false
    s = wizardReducer(s, { type: "RESET" });
    expect(s).toEqual(INITIAL_WIZARD_STATE);
  });

  it("NEXT advances review→compare→confirm when validated, but never to results", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    expect(s.stage).toBe("review");
    s = wizardReducer(s, { type: "NEXT" });
    expect(s.stage).toBe("compare");
    s = wizardReducer(s, { type: "NEXT" });
    expect(s.stage).toBe("confirm");
    // Next after confirm would be results, but results require a commit.
    s = wizardReducer(s, { type: "NEXT" });
    expect(s.stage).toBe("confirm");
    expect(canAdvanceTo(s, "results")).toBe(false);
  });

  it("GO_TO allows back to confirm/review but refuses forward without data", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    expect(s.stage).toBe("review");
    s = wizardReducer(s, { type: "GO_TO", stage: "confirm" });
    expect(s.stage).toBe("confirm");
    // Forward to results without a commit is refused.
    s = wizardReducer(s, { type: "GO_TO", stage: "results" });
    expect(s.stage).toBe("confirm");
    // map is reachable (JSON has mappingRequired=false, so map gate blocks it).
    s = wizardReducer(s, { type: "GO_TO", stage: "map" });
    expect(s.stage).toBe("confirm");
  });

  it("STAGE_ORDER contains all seven decisions plus context/results", () => {
    expect(STAGE_ORDER).toEqual([
      "context",
      "upload",
      "map",
      "validate",
      "review",
      "compare",
      "confirm",
      "results",
    ]);
  });
});

// ---------------------------------------------------------------------------
// System A — Academic config adapter
// ---------------------------------------------------------------------------

describe("AcademicConfigAdapter (System A)", () => {
  const adapter = new AcademicConfigAdapter(
    jsonClient((path, body) => {
      if (path.endsWith("/bulk/validate")) {
        return ok({
          ok: true,
          summary: { total: 2, errors: 1, warnings: 0, regulations: {}, courses: {}, assignments: {}, policyRules: 0, bindings: 0 },
          items: [
            { kind: "regulation", index: 0, key: "R1", label: "Regulation R1", action: "CREATE", errors: [], warnings: [], diff: [] },
            {
              kind: "course",
              index: 1,
              key: "C1",
              label: "Course C1",
              action: "ERROR",
              errors: [{ path: "$.name", message: "name required" }],
              warnings: [],
              diff: [],
            },
          ],
          errors: [],
        });
      }
      if (path.endsWith("/bulk/commit")) {
        return ok({ ok: true, summary: { committed: 1 } });
      }
      return httpError(404, "nope");
    }),
  );

  it("parses JSON payload and does not require mapping", async () => {
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: '{"a":1}' });
    expect(parsed.payload).toEqual({ a: 1 });
    expect(parsed.mappingRequired).toBe(false);
  });

  it("rejects malformed JSON", async () => {
    await expect(adapter.parse({ fileName: "x.json", contentType: "application/json", text: "{bad" })).rejects.toThrow("not valid JSON");
  });

  it("validates via bulk/validate with payload+mode+skipInvalid and maps rows faithfully", async () => {
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: "{}" });
    const v = await adapter.validate(parsed, { mode: "courses", skipInvalid: true });
    expect(v.rows).toHaveLength(2);
    expect(v.rows[0].status).toBe("valid");
    expect(v.rows[1].status).toBe("invalid");
    expect(v.rows[1].issues[0].message).toBe("name required");
    expect(v.rows[1].issues[0].column).toBe("$.name");
    expect(v.summary.invalid).toBe(1);
    expect(v.summary.valid).toBe(1);
    expect(v.mode).toBe("courses");
  });

  it("commits by re-sending the validated payload (no rows, no batchCode)", async () => {
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: '{"x":1}' });
    const seen: { path: string; body: any }[] = [];
    const spy = jsonClient((path, body) => {
      seen.push({ path, body });
      if (path.endsWith("/bulk/commit")) return ok({ ok: true, summary: { committed: 1 } });
      return ok({ ok: true, summary: {}, items: [] });
    });
    const a = new AcademicConfigAdapter(spy);
    await a.commit(parsed, { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: null }, { mode: "all", skipInvalid: false });
    expect(seen[0].path).toBe("/api/admin/academic-config/bulk/commit");
    expect(seen[0].body).toEqual({ payload: { x: 1 }, mode: "all", skipInvalid: false });
    expect(seen[0].body).not.toHaveProperty("batchCode");
  });
});

// ---------------------------------------------------------------------------
// System C — Students adapter
// ---------------------------------------------------------------------------

describe("StudentImportAdapter (System C)", () => {
  const http = jsonClient((path, body) => {
    if (path.endsWith("/students/validate")) {
      return ok({
        batchId: "STU-1",
        total: 2,
        valid: 1,
        warning: 1,
        error: 0,
        rows: [
          { rowNo: 1, roll: "101", name: "A", status: "VALID", errors: [], warnings: [], error_codes: [], warning_codes: [] },
          { rowNo: 2, roll: "102", name: "B", status: "WARNING", errors: [], warnings: ["fmt"], error_codes: [], warning_codes: ["W_FMT"] },
        ],
      });
    }
    if (path.endsWith("/students/commit")) {
      return ok({ committed: 1, created: 1, skipped_duplicate: 0, errors: [] });
    }
    return httpError(400, "bad");
  });

  it("parses CSV into headers/rows and requires mapping", async () => {
    const a = new StudentImportAdapter(http);
    const parsed = await a.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    expect(parsed.mappingRequired).toBe(true);
    expect(parsed.headers).toEqual(["roll_no", "name"]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.csv).toBe("roll_no,name\n101,A\n");
  });

  it("validates by posting the raw CSV and normalizes batchId to the server batch", async () => {
    const a = new StudentImportAdapter(http);
    const parsed = await a.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await a.validate(parsed);
    expect(v.batch?.code).toBe("STU-1");
    expect(v.batch?.id).toBe("STU-1");
    expect(v.summary.total).toBe(2);
    expect(v.rows[0].status).toBe("valid");
    expect(v.rows[1].status).toBe("warning");
    expect(v.rows[1].issues[0].code).toBe("W_FMT");
  });

  it("commits only the server-owned batchCode (never rows)", async () => {
    const seen: { p: string; b: any }[] = [];
    const spy = jsonClient((p, b) => {
      seen.push({ p, b });
      if (p.endsWith("/students/validate")) {
        return ok({ batchId: "STU-X", total: 1, valid: 1, warning: 0, error: 0, rows: [] });
      }
      return ok({ committed: 1 });
    });
    const a = new StudentImportAdapter(spy);
    const parsed = await a.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await a.validate(parsed);
    expect(v.batch?.code).toBe("STU-X");
    const c = await a.commit(parsed, v, {});
    expect(c.ok).toBe(true);
    // The commit request carries ONLY the batchCode — never the CSV/rows.
    expect(seen).toHaveLength(2);
    expect(seen[0].p).toBe("/api/admin/imports/students/validate");
    expect(seen[1].p).toBe("/api/admin/imports/students/commit");
    expect(seen[1].b).toEqual({ batchCode: "STU-X" });
    expect(seen[1].b).not.toHaveProperty("csv");
    expect(seen[1].b).not.toHaveProperty("rows");
  });

  it("refuses to commit without a staged batch", async () => {
    const a = new StudentImportAdapter(http);
    await expect(a.commit({} as any, { rows: [], summary: {} as any, batch: null }, {})).rejects.toThrow("No staged batch");
  });
});

// ---------------------------------------------------------------------------
// System B — Staff adapter (batchCode key, not batchId)
// ---------------------------------------------------------------------------

describe("StaffImportAdapter (System B)", () => {
  it("validates against staff/validate and reads batchCode (not batchId)", async () => {
    const http = jsonClient((path) => {
      expect(path).toBe("/api/admin/imports/staff/validate");
      return ok({ batchCode: "STAFF-9", total: 1, valid: 1, warning: 0, error: 0, rows: [] });
    });
    const a = new StaffImportAdapter(http);
    const parsed = await a.parse({ fileName: "s.csv", contentType: "text/csv", text: "emp_id,name\n1,A\n" });
    const v = await a.validate(parsed);
    expect(v.batch?.code).toBe("STAFF-9");
    expect(v.summary.total).toBe(1);
  });

  it("commits to staff/commit with the batchCode", async () => {
    const seen: { path: string; body: any }[] = [];
    const http = jsonClient((path, body) => {
      seen.push({ path, body });
      if (path.endsWith("/staff/validate")) return ok({ batchCode: "STAFF-9", total: 1, valid: 1, warning: 0, error: 0, rows: [] });
      return ok({ committed: 1 });
    });
    const a = new StaffImportAdapter(http);
    const parsed = await a.parse({ fileName: "s.csv", contentType: "text/csv", text: "emp_id,name\n1,A\n" });
    const v = await a.validate(parsed);
    const c = await a.commit(parsed, v, {});
    expect(seen[1].path).toBe("/api/admin/imports/staff/commit");
    expect(seen[1].body).toEqual({ batchCode: "STAFF-9" });
    expect(c.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

describe("buildAdapter registry", () => {
  it("builds the correct adapter per source", () => {
    expect(buildAdapter("academic-config")).toBeInstanceOf(AcademicConfigAdapter);
    expect(buildAdapter("students")).toBeInstanceOf(StudentImportAdapter);
    expect(buildAdapter("staff")).toBeInstanceOf(StaffImportAdapter);
  });
});

// ---------------------------------------------------------------------------
// skipInvalid wiring + commit-failure gating (regression)
// ---------------------------------------------------------------------------

describe("skipInvalid and commit-failure gating", () => {
  const jsonParsed = {
    fileName: "c.json",
    payload: { a: 1 },
    mappingRequired: false,
    mapping: {},
  };
  const validation = { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: { id: "B1", code: "B1" } };

  it("SET_SKIP_INVALID toggles the flag and persists across a commit", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "academic-config" });
    s = wizardReducer(s, { type: "SET_SKIP_INVALID", value: true });
    expect(s.skipInvalid).toBe(true);
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    s = wizardReducer(s, { type: "COMMIT_SUCCEEDED", commit: { ok: true, committed: true, summary: { committed: 1 } } });
    expect(s.skipInvalid).toBe(true);
    expect(s.stage).toBe("results");
    s = wizardReducer(s, { type: "SET_SKIP_INVALID", value: false });
    expect(s.skipInvalid).toBe(false);
  });

  it("RESET clears skipInvalid", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "academic-config" });
    s = wizardReducer(s, { type: "SET_SKIP_INVALID", value: true });
    s = wizardReducer(s, { type: "RESET" });
    expect(s.skipInvalid).toBe(false);
    expect(s).toEqual(INITIAL_WIZARD_STATE);
  });

  it("SELECT_SOURCE resets skipInvalid when switching sources", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "students" });
    s = wizardReducer(s, { type: "SET_SKIP_INVALID", value: true });
    expect(s.skipInvalid).toBe(true);
    s = wizardReducer(s, { type: "SELECT_SOURCE", source: "staff" });
    expect(s.skipInvalid).toBe(false);
    expect(s.stage).toBe("upload");
  });

  it("COMMIT_FAILED stays on confirm and never reaches results", () => {
    let s = wizardReducer(INITIAL_WIZARD_STATE, { type: "SELECT_SOURCE", source: "academic-config" });
    s = wizardReducer(s, { type: "PARSE_SUCCEEDED", parsed: jsonParsed });
    s = wizardReducer(s, { type: "VALIDATE_SUCCEEDED", validation });
    s = wizardReducer(s, { type: "COMMIT_FAILED", error: "VALIDATION_FAILED" });
    expect(s.stage).toBe("confirm");
    expect(s.commit).toBeNull();
    expect(s.error).toBe("VALIDATION_FAILED");
    expect(canAdvanceTo(s, "results")).toBe(false);
  });
});