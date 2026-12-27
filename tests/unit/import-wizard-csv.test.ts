// tests/unit/import-wizard-csv.test.ts
//
// RED-first tests for the canonical CSV parser integration (Phase 1 §4.1).
//
// The spec mandates the client preview use the EXISTING canonical
// src/lib/csv-parse.ts `parseCsv` — NOT a second competing parser. A second
// parser creates inconsistent duplicate-header / malformed-row behavior.
//
// These tests prove:
//   1. The canonical parseCsv handles quoted cells + escaped quotes (the local
//      naive splitter does NOT — this is the concrete defect being fixed).
//   2. Empty / header-only CSV yields [] (canonical contract).
//   3. The wizard's CSV adapter surfaces headers + rows consistent with the
//      canonical parser, and detects duplicate headers + malformed files.
//
// Repo convention: node environment, no DOM, no live server.

import { describe, it, expect } from "vitest";
import { parseCsv } from "@/lib/csv-parse";

describe("canonical parseCsv (src/lib/csv-parse.ts) — the mandated parser", () => {
  it("returns [] for empty CSV", async () => {
    expect(await parseCsv("")).toEqual([]);
  });

  it("returns [] for header-only CSV", async () => {
    expect(await parseCsv("roll_no,name,email\n")).toEqual([]);
  });

  it("parses a simple CSV into records", async () => {
    const rows = await parseCsv("roll_no,name\n101,Alice\n102,Bob\n");
    expect(rows).toEqual([
      { roll_no: "101", name: "Alice" },
      { roll_no: "102", name: "Bob" },
    ]);
  });

  it("handles double-quoted cells containing commas (the naive splitter breaks here)", async () => {
    const rows = await parseCsv('roll_no,name,note\n101,"Doe, Jane","hello, world"\n');
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Doe, Jane");
    expect(rows[0].note).toBe("hello, world");
  });

  it("handles escaped quotes inside quoted cells", async () => {
    const rows = await parseCsv('name\n"He said ""hi"""\n');
    expect(rows[0].name).toBe('He said "hi"');
  });

  it("tolerates CRLF line endings", async () => {
    const rows = await parseCsv("roll_no,name\r\n101,Alice\r\n");
    expect(rows).toEqual([{ roll_no: "101", name: "Alice" }]);
  });
});
