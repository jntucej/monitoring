/**
 * CSV header extraction for the Systems B/C adapters.
 *
 * The wizard's client preview MUST use the single canonical parser
 * (src/lib/csv-parse.ts `parseCsv`) — not a second competing parser. A second
 * parser creates inconsistent duplicate-header / malformed-row behavior.
 *
 * Row parsing is therefore delegated entirely to the canonical `parseCsv`
 * (awaited in RowImportAdapter.parse). This module only recovers the header
 * line, using the same RFC-4180 quote handling as the canonical parser so the
 * header names line up 1:1 with the parsed record keys.
 *
 * The authoritative parse always happens server-side on /validate; the raw CSV
 * text is re-sent verbatim, so client-side parse nuance is never the source of
 * truth.
 */

/**
 * Extract the header row from CSV text, mirroring the canonical parser's
 * quote/escape handling so header names match the parsed record keys.
 * Returns [] for empty input.
 */
export function extractHeaders(csvText: string): string[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  return splitQuotedLine(lines[0]);
}

/**
 * Split one CSV line into trimmed cells with RFC-4180 quote handling:
 * double-quotes toggle quoting, and an escaped quote ("") inside a quoted
 * cell becomes a literal quote. Mirrors src/lib/csv-parse.ts splitLine.
 */
export function splitQuotedLine(rawLine: string): string[] {
  const values: string[] = [];
  let insideQuote = false;
  let currentVal = "";
  for (let c = 0; c < rawLine.length; c++) {
    const char = rawLine[c];
    const next = rawLine[c + 1];
    if (char === '"') {
      if (insideQuote && next === '"') {
        currentVal += '"';
        c += 1; // consume the escaped second quote
        continue;
      }
      insideQuote = !insideQuote;
    } else if (char === "," && !insideQuote) {
      values.push(currentVal.trim());
      currentVal = "";
    } else {
      currentVal += char;
    }
  }
  values.push(currentVal.trim());
  return values;
}
