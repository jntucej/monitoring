// src/app/api/admin/events/ics/route.ts
// ICS (text/calendar) export of published campus events for a date window.
// Read-only, admin-gated. Produces a calendar the institution can import into
// any calendar client; no server-side calendar engine is invented here.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

/** tz-safe UTC stamp: YYYYMMDDTHHMMSSZ */
function icsTs(iso: string | null): string {
  if (!iso) return new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15) + "Z";
  return new Date(iso).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}
function fold(line: string): string {
  // RFC5545 line folding at 75 octets (best-effort, ASCII safe).
  if (line.length <= 75) return line;
  let out = "";
  let first = true;
  while (line.length > 0) {
    const n = first ? 74 : 73;
    const chunk = line.slice(0, n);
    line = line.slice(n);
    out += (first ? "" : " ") + chunk + "\r\n";
    first = false;
  }
  return out.trimEnd();
}
function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

async function implGet(req: NextRequest, _ctx: Ctx) {
  const url = new URL(req.url);
  // Window: from (YYYY-MM-DD, default today) to (YYYY-MM-DD, default +30d).
  const from = url.searchParams.get("from") ?? new Date().toISOString().slice(0, 10);
  const to = url.searchParams.get("to") ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const includeUnpublished = url.searchParams.get("include") === "all";

  const { rows } = await query<{
    id: string; title: string; description: string; category: string | null;
    location: string | null; starts_at: string; ends_at: string | null;
    is_published: boolean;
  }>(
    `SELECT id, title, description, category, location, starts_at, ends_at, is_published
       FROM public.campus_events
      WHERE date_trunc('day', starts_at::timestamp)::date BETWEEN $1::date AND $2::date
        AND ($3 OR is_published)
      ORDER BY starts_at ASC
      LIMIT 2000`,
    [from, to, includeUnpublished],
  );

  const now = icsTs(null);
  const lines: Array<string | null> = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GateMonitor//Campus Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const r of rows) {
    const end = r.ends_at ? icsTs(r.ends_at) : icsTs(r.starts_at);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${r.id}@gatemonitor`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsTs(r.starts_at)}`,
      `DTEND:${end}`,
      fold(`SUMMARY:${icsEscape(r.title)}`),
      fold(`DESCRIPTION:${icsEscape([r.description, r.category ? `[${r.category}]` : ""].filter(Boolean).join(" "))}`),
      r.location ? fold(`LOCATION:${icsEscape(r.location)}`) : null,
      `CATEGORIES:${icsEscape(r.category ?? "general")}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const ics = lines.filter((l) => l !== null).join("\r\n");

  return NextResponse.json(ok({ ics, from, to, count: rows.length }));
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
