// /api/class-sessions/live
// GET — which class sessions are LIVE right now (time-based, IST-aware).
//
// Built on the class_periods timetable (there is no class_sessions table):
//   state = f(confirmation × time × faculty on-campus), resolved by
//   src/lib/class-live-state.ts (getLiveSessions / resolveLiveScope).
//
// Scope is clamped server-side to the caller's role — the `?scope=` param is a
// REQUEST, never an authority:
//   student         → their own enrolled class(es) (MyDay / today-class)
//   faculty         → their own sessions (?facultyId=me)
//   hod             → the departments they chair (home + user_departments)
//   vice_principal  → the academic surface
//   principal/admin/sysadmin/supervisor → campus (or their dept for
//                  scope=department when they have one)
//
// Query params:
//   scope     — self | department | academic | campus (clamped to role)
//   facultyId — "me" → the caller's own sessions; an explicit uuid is honored
//               only for campus-wide roles.
//
// Response carries BOTH shapes so all consumers work off one endpoint:
//   modern (LiveClassCard / MyDayStrip / student today-class):
//     { now, counts: {total,live,upcoming,missed,substituted}, sessions: [...] }
//   legacy (LiveSessionsStrip / SessionControl):
//     { now, live: [...], upcoming: [...], ended: [...] } with lowercase
//     status and startTime/endTime/room/section/confirmationStatus fields.
// A legacy "live" row is a session in progress (state LIVE or SUBSTITUTED).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  getLiveSessions,
  resolveLiveScope,
  resolveStudentClassIds,
  type LiveScope,
  type LiveSession,
} from "@/lib/class-live-state";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface LegacySession {
  sessionId: string;
  classId: string;
  className: string;
  section: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string;
  facultyName: string | null;
  confirmationStatus: string;
  status: "live" | "upcoming" | "ended";
}

const CAMPSUS_WIDE = new Set([
  "principal",
  "vice_principal",
  "admin",
  "sysadmin",
  "supervisor",
]);

function toLegacy(s: LiveSession): LegacySession {
  const status: LegacySession["status"] =
    s.state === "LIVE" || s.state === "SUBSTITUTED"
      ? "live"
      : s.state === "UPCOMING"
        ? "upcoming"
        : "ended"; // ENDED or MISSED
  return {
    sessionId: s.sessionId,
    classId: s.classId,
    className: s.className,
    section: s.section ?? "",
    periodNo: s.periodNo,
    startTime: s.startAt,
    endTime: s.endAt,
    room: s.hall, // cp.hall is the room on the timetable
    facultyId: s.facultyId ?? "",
    facultyName: s.facultyName,
    confirmationStatus: s.confirmation ?? "PENDING",
    status,
  };
}

/** The HOD departments they chair: home dept + user_departments junction. */
async function resolveHodDepartmentIds(auth: AuthContext): Promise<string[]> {
  const junction = await query<{ department_id: string }>(
    `SELECT DISTINCT department_id FROM public.user_departments WHERE user_id = $1::uuid`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { department_id: string }[] }; });
  const home = auth.departmentId ? [auth.departmentId] : [];
  return Array.from(new Set([...home, ...junction.rows.map((r) => r.department_id)]));
}

async function implGet(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const url = new URL(req.url);
  const scopeParam = url.searchParams.get("scope");
  const facultyId = url.searchParams.get("facultyId");

  // 1. Self views — "?facultyId=me" is the faculty SessionControl path.
  if (facultyId === "me") {
    const sessions = await getLiveSessions({ facultyIds: [auth.userId] });
    return respond(sessions, "self");
  }

  // 2. Role-clamped scope.
  let liveScope: LiveScope;
  let scopeLabel: string;
  switch (auth.role) {
    case "student": {
      // A student only ever sees their own class(es), whatever they ask for.
      const classIds = await resolveStudentClassIds(auth.userId).catch(
        () => [] as string[],
      );
      liveScope = { facultyIds: null, classIds };
      scopeLabel = "self";
      break;
    }
    case "faculty":
      liveScope = { facultyIds: [auth.userId] };
      scopeLabel = "self";
      break;
    case "hod": {
      // An HOD can NOT widen to campus — clamp to the departments they chair.
      const departmentIds = await resolveHodDepartmentIds(auth);
      if (departmentIds.length === 0) {
        // No chaired department resolvable → fail closed to empty.
        liveScope = { facultyIds: [] };
      } else {
        liveScope = { facultyIds: null, departmentIds };
      }
      scopeLabel = "department";
      break;
    }
    case "vice_principal":
      // VP sees the whole academic surface; scope=department narrows to
      // their home dept when one is set.
      if (scopeParam === "department" && auth.departmentId) {
        liveScope = { facultyIds: null, departmentId: auth.departmentId };
        scopeLabel = "department";
      } else {
        liveScope = { facultyIds: null };
        scopeLabel = "academic";
      }
      break;
    default: {
      // principal / admin / sysadmin / supervisor (and any other role with
      // access): campus-wide unless they ask for their own/their-dept view.
      if (facultyId && CAMPSUS_WIDE.has(auth.role)) {
        liveScope = { facultyIds: [facultyId] };
        scopeLabel = "faculty";
      } else if (scopeParam === "self") {
        liveScope = { facultyIds: [auth.userId] };
        scopeLabel = "self";
      } else if (scopeParam === "department" && auth.departmentId) {
        liveScope = { facultyIds: null, departmentId: auth.departmentId };
        scopeLabel = "department";
      } else {
        liveScope = resolveLiveScope(auth); // campus-wide for these roles
        scopeLabel = "campus";
      }
      break;
    }
  }

  const sessions = await getLiveSessions(liveScope);
  return respond(sessions, scopeLabel);
}

function respond(sessions: LiveSession[], scopeLabel: string) {
  const counts = {
    total: sessions.length,
    live: 0,
    upcoming: 0,
    missed: 0,
    substituted: 0,
  };
  for (const s of sessions) {
    if (s.state === "LIVE") counts.live += 1;
    else if (s.state === "SUBSTITUTED") counts.substituted += 1;
    else if (s.state === "UPCOMING") counts.upcoming += 1;
    else if (s.state === "MISSED") counts.missed += 1;
    // ENDED sessions are in total but not a current-state counter.
  }

  const legacy = sessions.map(toLegacy);
  const live = legacy.filter((s) => s.status === "live");
  const upcoming = legacy.filter((s) => s.status === "upcoming");
  const ended = legacy.filter((s) => s.status === "ended");

  return ok({
    // modern shape
    now: new Date().toISOString(),
    counts,
    sessions,
    // legacy shape (LiveSessionsStrip / SessionControl)
    live,
    upcoming: upcoming.slice(0, 5),
    ended: ended.slice(0, 5),
    scope: scopeLabel,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/class-sessions/live",
  auth: "user",
  requiredRole: [
    "student",
    "faculty",
    "hod",
    "vice_principal",
    "principal",
    "admin",
    "sysadmin",
    "supervisor",
  ],
  rateLimit: { keyPrefix: "class-live", maxRequests: 60 },
});
