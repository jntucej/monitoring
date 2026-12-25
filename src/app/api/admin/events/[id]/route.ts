// src/app/api/admin/events/[id]/route.ts
// Admin event lifecycle for /admin/events detail + edit:
//   GET    — single event (+ registration count)
//   PATCH  — edit fields, publish/unpublish, cancel (ends_at in the past +
//            is_published=false), archive (is_published=false)
//   DELETE — archive by default; hard delete ONLY when the event has no
//            registrations yet, so history is never destroyed silently.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };
function eventId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = segments.lastIndexOf("events");
  return segments[idx + 1] ?? "";
}

async function implGet(req: NextRequest, _ctx: Ctx) {
  const id = eventId(req);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("VALIDATION", "Invalid event id", 400);
  const { rows } = await query<{
    id: string; title: string; description: string; category: string | null; location: string | null;
    starts_at: string; ends_at: string | null; capacity: number | null;
    is_public: boolean; is_published: boolean; published_by: string; created_at: string;
  }>(
    `SELECT id, title, description, category, location, starts_at, ends_at, capacity,
            is_public, is_published, published_by, created_at
       FROM public.campus_events WHERE id = $1`,
    [id],
  );
  if (!rows[0]) return fail("NOT_FOUND", "Event not found", 404);
  const { rows: regRows } = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM public.event_registrations WHERE event_id = $1`,
    [id],
  );
  return ok({ event: rows[0], registrations: Number(regRows[0]?.n ?? 0) });
}

async function implPatch(req: NextRequest, _ctx: Ctx) {
  const id = eventId(req);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("VALIDATION", "Invalid event id", 400);
  const b = await req.json().catch(() => null);
  if (!b) return fail("VALIDATION", "Body required", 400);

  const sets: string[] = [];
  const params: unknown[] = [];
  const push = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };
  if (b.title !== undefined) push("title", String(b.title));
  if (b.description !== undefined) push("description", String(b.description ?? ""));
  if (b.category !== undefined) push("category", b.category ? String(b.category) : null);
  if (b.location !== undefined) push("location", b.location ? String(b.location) : null);
  if (b.starts_at !== undefined) push("starts_at", String(b.starts_at));
  if (b.ends_at !== undefined) push("ends_at", b.ends_at ? String(b.ends_at) : null);
  if (b.capacity !== undefined) push("capacity", b.capacity == null ? null : Number(b.capacity));
  // Lifecycle flags (publish/unpublish/cancel/archive):
  if (b.is_published !== undefined) push("is_published", Boolean(b.is_published));
  if (b.is_public !== undefined) push("is_public", Boolean(b.is_public));
  if (Object.keys(b).length === 0) return fail("VALIDATION", "No fields to update", 400);

  sets.push("updated_at = NOW()");
  params.push(id);
  const { rows, rowCount } = await query(
    `UPDATE public.campus_events SET ${sets.join(", ")} WHERE id = $${params.length}
     RETURNING id, title, category, location, starts_at, ends_at, capacity, is_published`,
    params,
  );
  if (!rowCount) return fail("NOT_FOUND", "Event not found", 404);
  return ok({ event: rows[0] });
}

async function implDelete(req: NextRequest, _ctx: Ctx) {
  const id = eventId(req);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("VALIDATION", "Invalid event id", 400);
  const b = await req.json().catch(() => ({}));

  const { rows } = await query<{ registrations: string; published: boolean }>(
    `SELECT (SELECT COUNT(*)::text FROM public.event_registrations WHERE event_id = $1) AS registrations,
            is_published AS published
       FROM public.campus_events WHERE id = $1`,
    [id],
  );
  if (!rows[0]) return fail("NOT_FOUND", "Event not found", 404);

  const registrations = Number(rows[0].registrations);
  // Default: archive (unpublish) — event history and registration data are
  // preserved. Hard delete only when nothing references the event and the
  // caller explicitly asks for it.
  if (b?.hardDelete === true && registrations === 0) {
    await query(`DELETE FROM public.campus_events WHERE id = $1`, [id]);
    return ok({ mode: "deleted" });
  }
  await query(
    `UPDATE public.campus_events SET is_published = FALSE, updated_at = NOW() WHERE id = $1`,
    [id],
  );
  return ok({ mode: "archived", registrations });
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const PATCH = withAdminMutation(implPatch);
export const DELETE = withAdminMutation(implDelete);
