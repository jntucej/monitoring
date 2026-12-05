// /api/campus/events/[id]
// GET — one campus event with live registration counts and the caller's own
// registration state. Powers the shared event detail page at
// /campus/events/[id] (linked from EventCard, My Events, and admin events).
//
// Mirrors the list route's shape so the same CampusEvent type works on both
// surfaces. Degrades to 404 (not 500) when campus_events is not seeded yet.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import type { AuthContext } from "@/lib/authContext";

function getEventId(req: NextRequest): string {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("events");
  return idx >= 0 ? decodeURIComponent(parts[idx + 1] ?? "") : "";
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const eventId = getEventId(req);
  if (!eventId) {
    return NextResponse.json(
      { success: false, error: { code: "MISSING_EVENT_ID", message: "event id required" } },
      { status: 400 },
    );
  }

  const supabase = getSupabaseServiceClient();
  const { data: e, error } = await supabase
    .from("campus_events")
    .select(
      "id, title, description, category, location, starts_at, ends_at, capacity, is_published, is_public, published_by, created_at",
    )
    .eq("id", eventId)
    .maybeSingle();

  if (error) {
    const missingTable = /does not exist|relation.*campus_events|schema cache/i.test(
      error.message ?? "",
    );
    if (missingTable) {
      return NextResponse.json(
        { success: false, error: { code: "EVENT_NOT_FOUND", message: "Event not found" } },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 },
    );
  }
  if (!e) {
    return NextResponse.json(
      { success: false, error: { code: "EVENT_NOT_FOUND", message: "Event not found" } },
      { status: 404 },
    );
  }

  // Registration counts + the caller's state. A missing table (fresh dev DB)
  // should not break the event itself, so this is best-effort.
  let registrations = 0;
  let myStatus: string | null = null;
  let regs: Array<{ user_id: string; status: string }> = [];
  try {
    const regRes = await supabase
      .from("event_registrations")
      .select("user_id, status")
      .eq("event_id", eventId);
    regs = (regRes.data ?? []) as Array<{ user_id: string; status: string }>;
  } catch {
    regs = [];
  }
  for (const r of regs) {
    if (r.status === "cancelled") continue;
    registrations += 1;
    if (r.user_id === auth.userId) myStatus = r.status;
  }

  const isRegistered = myStatus === "registered" || myStatus === "attended";

  return NextResponse.json({
    success: true,
    data: {
      event: {
        id: e.id,
        title: e.title,
        description: e.description,
        category: e.category,
        location: e.location,
        startsAt: e.starts_at,
        endsAt: e.ends_at,
        capacity: e.capacity,
        registrations,
        isRegistered,
        registrationStatus: myStatus,
        isPublished: e.is_published,
        isPublic: e.is_public,
        publishedBy: e.published_by,
        createdAt: e.created_at,
      },
    },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/campus/events/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "campus_event_detail", maxRequests: 60 },
});
