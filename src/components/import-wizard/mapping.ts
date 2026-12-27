/**
 * Pure CSV column-mapping helpers. Framework-agnostic and unit-tested.
 *
 * These NEVER mutate the payload. They only suggest and validate the
 * header→canonical-field map; the actual import data is always re-validated
 * server-side after any persisted correction.
 */

export interface CanonicalField {
  /** Canonical key the adapter expects in each row. */
  key: string;
  /** Human label for the mapping UI. */
  label: string;
  /** When true the field must be mapped (and present in the file). */
  required: boolean;
  /** Alternate header names that auto-bind to this field. */
  aliases?: string[];
}

export interface MappingSuggestion {
  /** Original header → canonical key. Unmapped headers map to "". */
  mapping: Record<string, string>;
  /** Canonical keys with no header (required ones will be flagged). */
  missingRequired: string[];
  /** Headers that are duplicated (detected by the caller/parser). */
  duplicateHeaders: string[];
  /** Headers that map to more than one canonical key. */
  ambiguous: boolean;
}

/**
 * Build a case-insensitive, trimmed auto-mapping from file headers to canonical
 * fields using a normalized alias match. Exact/alias hits win; unmapped headers
 * are left empty for the user to resolve.
 */
export function suggestMapping(
  headers: string[],
  fields: CanonicalField[],
): MappingSuggestion {
  const normalized = headers.map((h) => normalizeHeader(h));
  const usedTargets = new Set<string>();
  const mapping: Record<string, string> = {};

  // First pass: exact normalized matches.
  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i];
    const target = fields.find(
      (f) => normalizeHeader(f.key) === normalized[i] || f.aliases?.includes(normalized[i]),
    );
    if (target && !usedTargets.has(target.key)) {
      mapping[header] = target.key;
      usedTargets.add(target.key);
    }
  }

  // Second pass: alias fallback for still-unmapped headers.
  if (Object.keys(mapping).length === 0) {
    for (let i = 0; i < headers.length; i += 1) {
      const header = headers[i];
      const target = fields.find(
        (f) => !usedTargets.has(f.key) && f.aliases?.includes(normalized[i]),
      );
      if (target) {
        mapping[header] = target.key;
        usedTargets.add(target.key);
      }
    }
  }

  const missingRequired = fields.filter((f) => f.required && !usedTargets.has(f.key)).map((f) => f.key);

  const counts = new Map<string, number>();
  for (const key of Object.values(mapping)) {
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ambiguous = [...counts.entries()].some(([, c]) => c > 1);

  return { mapping, missingRequired, duplicateHeaders: detectDuplicateHeaders(headers), ambiguous };
}

const NON_DATA_HEADERS = new Set(["", "#", "index", "row_number", "line"]);

export function detectDuplicateHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  const duplicates: string[] = [];
  for (const h of headers) {
    const n = normalizeHeader(h);
    if (NON_DATA_HEADERS.has(n)) continue;
    seen.set(n, (seen.get(n) ?? 0) + 1);
  }
  for (const [name, count] of seen) {
    if (count > 1) duplicates.push(name);
  }
  return duplicates;
}

export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/** A mapping is complete when every required canonical key is bound exactly once. */
export function isMappingComplete(
  mapping: Record<string, string>,
  fields: CanonicalField[],
): boolean {
  const bound = new Set(Object.values(mapping).filter(Boolean));
  return fields.filter((f) => f.required).every((f) => bound.has(f.key));
}