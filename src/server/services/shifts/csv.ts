/**
 * Pure CSV serialization + injection guard for the Supervisor Command
 * Centre report exports (Part 10.2). Extracted here (no Next/DB imports)
 * so it is directly unit-testable and reusable by any CSV producer.
 */

/**
 * Neutralize CSV formula injection: cells beginning with = + - @ | ( ) TAB
 * or CR get a leading single-quote so spreadsheet apps treat them as text.
 * Benign cells pass through untouched.
 */
export function csvSafe(value: unknown): string {
  if (value == null) return "";
  const s = String(value);
  if (/^[=+\-@|()\t\r]/.test(s)) return `'${s}`;
  return s;
}

/** Quote a single CSV field per RFC 4180. */
export function csvCell(value: unknown): string {
  const s = csvSafe(value);
  if (s.includes('"') || s.includes("\n") || s.includes(","))
    return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serialize header + rows into a CSV document body (no BOM). */
export function toCsvRows(
  headers: string[],
  rows: Array<Record<string, unknown>>
): string {
  const out: string[] = [headers.map(csvCell).join(",")];
  for (const r of rows) out.push(headers.map((h) => csvCell(r[h])).join(","));
  return out.join("\n");
}
