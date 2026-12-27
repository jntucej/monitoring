/**
 * CSV header extraction for the Systems B/C adapters.
 *
 * The wizard's client preview MUST use the single canonical parser
 * (src/lib/csv-parse.ts `parseCsv`) — not a second competing parser. A second
 * parser creates inconsistent duplicate-header / malformed-row behavior.
 *
 * Row parsing is delegated entirely to the canonical `parseCsv` (awaited in
 * RowImportAdapter.parse). Header extraction reuses the canonical parser's OWN
 * exported line splitter (`splitCsvLine`) so there is exactly ONE quote/escape
 * implementation in the client — no duplicated logic that can drift.
 *
 * The authoritative parse always happens server-side on /validate; the raw CSV
 * text is re-sent verbatim, so client-side parse nuance is never the source of
 * truth.
 */

import { splitCsvLine } from "@/lib/csv-parse";

/**
 * Extract the header row from CSV text using the canonical parser's line
 * splitter, so header names line up 1:1 with the parsed record keys.
 * Returns [] for empty input.
 */
export function extractHeaders(csvText: string): string[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  return splitCsvLine(lines[0]);
}
