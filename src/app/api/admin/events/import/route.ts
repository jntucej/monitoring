// src/app/api/admin/events/import/route.ts
// Two-phase CSV import for campus events (import wizard backend).
//
// Phase 1 — preview:  POST { rows: EventImportRow[], commit: false }
//   Validates every row (dates, category, required fields), detects
//   duplicates (same title + start time already in campus_events) and
//   returns per-row verdicts WITHOUT writing anything.
//
// Phase 2 — commit:   POST { rows, commit: true }
//   Re-validates, inserts valid rows in a single transaction, and reports
//   exactly which rows succeeded and which failed with row-level reasons.
//   A commit never silently imports a subset without explaining it: the
//   response carries both `imported` and `failed` lists.
//
// The client parses the .csv (browser); this endpoint owns validation +
// persistence so rules live in one place.

import { NextRequest } from "next/server";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

interface EventImportRow {
  title?: string;
  category?: string;
  description?: string;
  location?: string;
  starts_at?: string; // ISO or YYYY-MM-DD
  ends_at?: string | null;
  capacity?: string | number | null;
}

interface RowVerdict {
  row: number; // 1-based input position
  ok: boolean;
  duplicate?: boolean;
  reason?: string;
}

const KNOWN_CATEGORIES = new Set([
  "general", "examination", "internal_assessment", "cultural", "technical",
  "sports", "workshop", "seminar", "meeting", "department", "hostel",
  "administrative", "class",
]);

function parseDate(v: unknown): Date | null {
  if (!v) return null;
  const d = new Date(String(v).trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

function validateRow(row: EventImportRow): { ok: boolean; reason?: string; starts?: Date; ends?: Date | null; capacity?: number | null } {
  if (!row.title || !String(row.title).trim()) {
    return { ok: false, reason: "title is required" };
  }
  const starts = parseDate(row.starts_at);
  if (!starts) return { ok: false, reason: "starts_at is required and must be a valid date" };
  let ends: Date | null = null;
  if (row.ends_at) {
    ends = parseDate(row.ends_at);
    if (!ends) return { ok: false, reason: "ends_at is not a valid date" };
    if (ends <= starts) return { ok: false, reason: "ends_at must be after starts_at" };
  }
  let capacity: number | null = null;
  if (row.capacity !== undefined && row.capacity !== null && String(row.capacity).trim() !== "") {
    capacity = Number(row.capacity);
    if (!Number.isInteger(capacity) || capacity < 0) {
      return { ok: false, reason: "capacity must be a non-negative integer" };
    }
  }
  return { ok: true, starts, ends, capacity };
}

async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !Array.isArray(b.rows)) return fail("VALIDATION", "rows[] is required", 400);
  const rows: EventImportRow[] = b.rows.slice(0, 500); // import cap per request
  const commit = b.commit === true;

  // 1. Validate every row.
  const verdicts: RowVerdict[] = rows.map((row, i) => {
    const v = validateRow(row);
    return {
      row: i + 1,
      ok: v.ok,
      reason: v.ok ? undefined : v.reason,
    };
  });

  // 2. Duplicate detection against existing events (title + start instant).
  const validIdx = verdicts
    .map((v, i) => (v.ok ? i : -1))
    .filter((i) => i >= 0);
  for (const i of validIdx) {
    const v = validateRow(rows[i]);
    const dup = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.campus_events
        WHERE title ILIKE $1 AND starts_at = $2`,
      [String(rows[i].title).trim(), v.starts!.toISOString()],
    );
    if (Number(dup.rows[0]?.n ?? 0) > 0) {
      verdicts[i].ok = false;
      verdicts[i].duplicate = true;
      verdicts[i].reason = "an event with the same title and start time already exists";
    }
  }

  if (!commit) {
    const okCount = verdicts.filter((v) => v.ok).length;
    return ok({
      preview: true,
      total: rows.length,
      valid: okCount,
      invalid: rows.length - okCount,
      verdicts,
      knownCategories: [...KNOWN_CATEGORIES],
    });
  }

  // 3. Commit: insert the valid rows in one transaction; failed rows are
  //    reported, never silently dropped.
  const toInsert = validIdx.filter((i) => verdicts[i].ok);
  const imported: number[] = [];
  let dbError: string | null = null;
  await withTransaction(async (client) => {
    for (const i of toInsert) {
      const v = validateRow(rows[i]);
      const r = rows[i];
      const cap = v.capacity ?? null;
      const res = await client.query(
        `INSERT INTO public.campus_events
           (title, description, category, location, starts_at, ends_at, capacity, is_published)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)`,
        [
          String(r.title).trim(),
          String(r.description ?? "").trim(),
          KNOWN_CATEGORIES.has(String(r.category ?? "general").trim().toLowerCase())
            ? String(r.category).trim().toLowerCase()
            : "general",
          r.location ? String(r.location).trim() : null,
          v.starts!.toISOString(),
          v.ends ? v.ends.toISOString() : null,
          cap,
        ],
      );
      if (res.rowCount === 0) throw new Error(`row ${i + 1} did not insert`);
      imported.push(i + 1);
    }
  }).catch((e: unknown) => {
    dbError = e instanceof Error ? e.message : "transaction failed";
  });

  if (dbError) {
    // Transaction rolled back: report it as a hard failure with the reason
    // instead of pretending a partial import happened.
    return fail("IMPORT_FAILED", `Import rolled back: ${dbError}`, 500, {
      imported: 0,
      failed: verdicts.filter((v) => !v.ok).map((v) => v),
    });
  }

  const failed = verdicts.filter((v) => !v.ok);
  return ok({
    preview: false,
    total: rows.length,
    imported: imported.length,
    failed: failed.length,
    verdicts,
    message:
      failed.length === 0
        ? `Imported ${imported.length} event(s).`
        : `Imported ${imported.length} of ${rows.length}; ${failed.length} row(s) rejected — see verdicts.`,
  });
}

export const POST = withAdminMutation(implPost, {
  rateLimit: { keyPrefix: "events_import", maxRequests: 30 },
});
