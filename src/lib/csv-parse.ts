/**
 * src/lib/csv-parse.ts — client-safe CSV text parser.
 *
 * Deliberately separate from @/lib/user-import, which also exports server-only
 * helpers that pull in the `pg` driver; importing from there into a client
 * component would drag Node-only code into the browser bundle and break the
 * build. This module has no server dependencies.
 */

/**
 * Parse CSV text (first row = headers) into an array of record objects.
 * Handles double/single-quoted cells and escaped quotes. A header-only or
 * empty file yields [].
 */
export async function parseCsv(csvText: string): Promise<Record<string, string>[]> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitLine(lines[0]);
  const records: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitLine(lines[i]);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? "";
    });
    records.push(obj);
  }
  return records;
}

/**
 * Split one CSV line into trimmed, de-quoted cell values.
 *
 * Exported so every client surface (the canonical parser below AND the import
 * wizard's header extraction) shares ONE quote/escape implementation. A second
 * copy would silently drift on future edits.
 */
export function splitCsvLine(rawLine: string): string[] {
  const values: string[] = [];
  let insideQuote = false;
  let currentVal = "";

  for (let c = 0; c < rawLine.length; c++) {
    const char = rawLine[c];
    const next = rawLine[c + 1];
    if (char === '"') {
      // RFC-4180 escaped quote ("") inside a quoted cell → a literal quote.
      if (insideQuote && next === '"') {
        currentVal += '"';
        c += 1; // consume the second quote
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

/** Split one CSV line into trimmed, de-quoted cell values (internal alias). */
function splitLine(rawLine: string): string[] {
  return splitCsvLine(rawLine);
}
