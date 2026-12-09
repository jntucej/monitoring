// Frontend-independence (U2/U3): install a dev-only window.fetch interceptor.
//
// When mock mode is ON, every `/api/*` request from the client is answered
// from the in-memory MOCK_DATA corpus instead of reaching the network. This
// is what lets the entire UI run with zero backend. When mock mode is OFF,
// the shim passes every request through to the real fetch untouched.
//
// Safety:
//  - Only installed in a browser ("use client" entry).
//  - Only active when isMockMode() AND we are not in a production build.
//  - Never mutates global response caches used by the real API path; it
//    replaces the global fetch but still calls the captured original when
//    off, so integrated mode is byte-identical to before.

import { isMockMode } from "./mode";
import { MOCK_DATA, MOCK_USERS, findMockUser, MOCK_PASSWORD, type MockUser } from "./data";
import { mockPositions, mockHierarchy, mockDirectory } from "./orgData";

type Handler = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let installed = false;


// Workforce attendance mock: manual IN/OUT recorded from the admin panel in
// mock mode, so "Mark IN/OUT" visibly changes the record on the next refresh.
const MOCK_WORKFORCE_MANUAL: Array<{
  personId: string;
  direction: "IN" | "OUT";
  timestamp: string;
  reason: string | null;
}> = [];

// ── Live attendance session store (mock) ────────────────────────────────
// In-memory store so the faculty "live attendance" flow works end-to-end in
// mock mode: open a session, students confirm (online pool), faculty counts
// people in the room, faculty/CR add offline students, then close & finalize.
interface LiveSessionStudent { studentId: string; name: string; roll: string; }
interface LiveSessionConfirm { studentId: string; name: string; roll: string; confirmedAt: string; }
interface LiveSessionOffline { studentId: string; name: string; roll: string; reason: string; addedBy: string; addedAt: string; }
interface LiveSession {
  id: string;
  classId: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  periodLabel: string;
  facultyId: string;
  openedAt: string;
  status: "open" | "closed";
  physicalCount: number;
  onlinePool: LiveSessionConfirm[];
  offlineAdded: LiveSessionOffline[];
  roster: { studentId: string; name: string; roll: string; status: string; note?: string }[];
  seenBy: string[];
  photo?: string;
  closedAt?: string;
  finalCount?: number;
  notes?: string;
}
const MOCK_ROSTER: LiveSessionStudent[] = [
  { studentId: "s1", roll: "C20240001", name: "Aarav Mehta" },
  { studentId: "s2", roll: "C20240002", name: "Diya Nair" },
  { studentId: "s3", roll: "C20240003", name: "Rohan Iyer" },
  { studentId: "s4", roll: "C20240004", name: "Meera Pillai" },
  { studentId: "s5", roll: "C20240005", name: "Kabir Singh" },
  { studentId: "s6", roll: "C20240006", name: "Ananya Rao" },
  { studentId: "s7", roll: "C20240007", name: "Vikram Joshi" },
  { studentId: "s8", roll: "C20240008", name: "Priya Sharma" },
];
const liveSessions: Map<string, LiveSession> = new Map();

// ── HOD attendance roster (mock) ─────────────────────────────────────────
// Deterministic CSE roster shared by /api/hod/students/attendance and the
// per-class attendance drill-down. Every record mirrors the live endpoint
// shape so the HOD student directory + class overview render REAL-looking
// attendance instead of index-modulo fabrication.
type MockTodayStatus = "present" | "absent" | "late" | "none";
interface HodMockStudent {
  id: string;
  name: string;
  roll: string;
  year: number;
  section: string;
  hostelBlock: string | null;
  roomNumber: string | null;
  present: number;
  absent: number;
  late: number;
  todayStatus: MockTodayStatus;
}
const HOD_STUDENTS: HodMockStudent[] = [
  // Year 2 · Section A
  { id: "std-1", name: "Aarav Mehta", roll: "2711201", year: 2, section: "A", hostelBlock: "BOYS-2", roomNumber: "B-204", present: 17, absent: 3, late: 0, todayStatus: "present" },
  { id: "std-2", name: "Priya Sharma", roll: "2711203", year: 2, section: "A", hostelBlock: "GIRLS-1", roomNumber: "G-112", present: 12, absent: 6, late: 2, todayStatus: "absent" },
  { id: "std-3", name: "Rohan Iyer", roll: "2711202", year: 2, section: "A", hostelBlock: "BOYS-2", roomNumber: "B-208", present: 19, absent: 0, late: 1, todayStatus: "present" },
  { id: "std-4", name: "Meera Pillai", roll: "2711204", year: 2, section: "A", hostelBlock: null, roomNumber: null, present: 14, absent: 4, late: 1, todayStatus: "late" },
  // Year 2 · Section B
  { id: "std-5", name: "Kabir Singh", roll: "2711211", year: 2, section: "B", hostelBlock: "BOYS-2", roomNumber: "B-311", present: 18, absent: 2, late: 0, todayStatus: "present" },
  { id: "std-6", name: "Ananya Rao", roll: "2711212", year: 2, section: "B", hostelBlock: "GIRLS-1", roomNumber: "G-207", present: 15, absent: 4, late: 1, todayStatus: "present" },
  { id: "std-7", name: "Vikram Joshi", roll: "2711213", year: 2, section: "B", hostelBlock: "BOYS-2", roomNumber: "B-315", present: 10, absent: 8, late: 2, todayStatus: "absent" },
  { id: "std-8", name: "Diya Nair", roll: "2711214", year: 2, section: "B", hostelBlock: null, roomNumber: null, present: 16, absent: 3, late: 1, todayStatus: "none" },
  // Year 3 · Section A
  { id: "std-9", name: "Ishaan Gupta", roll: "2711301", year: 3, section: "A", hostelBlock: "BOYS-3", roomNumber: "B-102", present: 19, absent: 1, late: 0, todayStatus: "present" },
  { id: "std-10", name: "Sneha Reddy", roll: "2711302", year: 3, section: "A", hostelBlock: "GIRLS-2", roomNumber: "G-304", present: 13, absent: 5, late: 2, todayStatus: "absent" },
  { id: "std-11", name: "Arjun Menon", roll: "2711303", year: 3, section: "A", hostelBlock: "BOYS-3", roomNumber: "B-109", present: 17, absent: 2, late: 1, todayStatus: "present" },
  { id: "std-12", name: "Kavya Nair", roll: "2711304", year: 3, section: "A", hostelBlock: null, roomNumber: null, present: 11, absent: 7, late: 2, todayStatus: "none" },
  // Year 3 · Section B
  { id: "std-13", name: "Aditya Verma", roll: "2711311", year: 3, section: "B", hostelBlock: "BOYS-3", roomNumber: "B-210", present: 18, absent: 2, late: 0, todayStatus: "present" },
  { id: "std-14", name: "Riya Kapoor", roll: "2711312", year: 3, section: "B", hostelBlock: "GIRLS-2", roomNumber: "G-211", present: 14, absent: 4, late: 2, todayStatus: "late" },
  { id: "std-15", name: "Nisha Patel", roll: "2711313", year: 3, section: "B", hostelBlock: "GIRLS-2", roomNumber: "G-215", present: 19, absent: 1, late: 0, todayStatus: "present" },
  { id: "std-16", name: "Sahil Khan", roll: "2711314", year: 3, section: "B", hostelBlock: "BOYS-3", roomNumber: "B-218", present: 9, absent: 9, late: 2, todayStatus: "absent" },
];

const HOD_CLASSES = [
  { id: "mock-class-1", departmentId: "cse", year: 2, section: "A", name: "Data Structures – CSE 2A", classTeacherId: "u-fac-1", teacherName: "Dr. A. Faculty", roomNumber: "101", capacity: 60, isActive: true },
  { id: "mock-class-2", departmentId: "cse", year: 2, section: "B", name: "Operating Systems – CSE 2B", classTeacherId: "u-fac-2", teacherName: "Dr. B. Faculty", roomNumber: "102", capacity: 60, isActive: true },
  { id: "mock-class-3", departmentId: "cse", year: 3, section: "A", name: "Computer Networks – CSE 3A", classTeacherId: "u-fac-3", teacherName: "Dr. C. Faculty", roomNumber: "201", capacity: 60, isActive: true },
  { id: "mock-class-4", departmentId: "cse", year: 3, section: "B", name: "Database Systems – CSE 3B", classTeacherId: "u-fac-4", teacherName: "Dr. D. Faculty", roomNumber: "202", capacity: 60, isActive: true },
];

interface MockCampusEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  registrations: number;
  isRegistered: boolean;
  registrationStatus: "registered" | "attended" | "cancelled" | null;
}

const inDays = (n: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const MOCK_CAMPUS_EVENTS: MockCampusEvent[] = [
  {
    id: "evt-1",
    title: "TechSprint 2026 — 24h Hackathon",
    description:
      "Build a working product in 24 hours. Teams of 2–4, mentors on the floor all night, and a demo showcase to the whole campus. Bring your own laptop; power and Wi-Fi are provided.",
    category: "technical",
    location: "Innovation Lab, Block C",
    startsAt: inDays(3, 9),
    endsAt: inDays(4, 9),
    capacity: 120,
    registrations: 87,
    isRegistered: false,
    registrationStatus: null,
  },
  {
    id: "evt-2",
    title: "Placement Readiness Workshop",
    description:
      "Aptitude refresher, resume teardown, and mock HR rounds with the placement cell. Open to all pre-final year students.",
    category: "career",
    location: "Seminar Hall 2",
    startsAt: inDays(1, 14),
    endsAt: inDays(1, 17),
    capacity: 60,
    registrations: 54,
    isRegistered: true,
    registrationStatus: "registered",
  },
  {
    id: "evt-3",
    title: "Annual Cultural Night — Rhythm",
    description:
      "Music, dance, and drama from every department. Guest performers at 7pm. Entry with campus ID.",
    category: "cultural",
    location: "Open Air Theatre",
    startsAt: inDays(6, 18),
    endsAt: inDays(6, 22),
    capacity: 500,
    registrations: 412,
    isRegistered: false,
    registrationStatus: null,
  },
  {
    id: "evt-4",
    title: "Blood Donation Camp",
    description:
      "Partnered with the city blood bank. Donors receive a fitness check and refreshments. Walk-ins welcome.",
    category: "social",
    location: "Health Centre",
    startsAt: inDays(-2, 10),
    endsAt: inDays(-2, 16),
    capacity: 200,
    registrations: 188,
    isRegistered: true,
    registrationStatus: "attended",
  },
];

function hodAttendanceRate(s: HodMockStudent): number | null {
  const total = s.present + s.absent + s.late;
  return total > 0 ? Number(((s.present / total) * 100).toFixed(1)) : null;
}
function hodRisk(rate: number | null): "ok" | "warn" | "critical" {
  if (rate == null) return "ok";
  if (rate < 60) return "critical";
  if (rate < 75) return "warn";
  return "ok";
}
function mapHodStudent(s: HodMockStudent) {
  const rate = hodAttendanceRate(s);
  return {
    id: s.id,
    name: s.name,
    roll: s.roll,
    department: "CSE",
    year: s.year,
    section: s.section,
    hostelBlock: s.hostelBlock,
    roomNumber: s.roomNumber,
    present: s.present,
    absent: s.absent,
    late: s.late,
    totalClasses: s.present + s.absent + s.late,
    attendanceRate: rate,
    todayStatus: s.todayStatus,
    riskLevel: hodRisk(rate),
  };
}
function hodAttendanceSummary(students: ReturnType<typeof mapHodStudent>[]) {
  const rated = students.filter((s) => s.attendanceRate != null);
  return {
    total: students.length,
    present: students.filter((s) => s.todayStatus === "present").length,
    absent: students.filter((s) => s.todayStatus === "absent").length,
    late: students.filter((s) => s.todayStatus === "late").length,
    notMarked: students.filter((s) => s.todayStatus === "none").length,
    atRisk: students.filter((s) => s.riskLevel !== "ok").length,
    averageRate:
      rated.length > 0
        ? Number(
            (rated.reduce((acc, s) => acc + (s.attendanceRate ?? 0), 0) / rated.length).toFixed(1),
          )
        : null,
  };
}

function mockResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// Build a fake JWT so the session/auth store has a token to persist in dev.
// The value is opaque to the UI; only its presence matters for mock mode.
function mockJwt(user: MockUser): string {
  const payload = { sub: user.id, role: user.role, email: user.email, mock: true, exp: 9999999999 };
  return `mock.${btoa(JSON.stringify(payload))}.sig`;
}

function handleMock(input: RequestInfo | URL, init?: RequestInit): Response | null {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : (input as Request).url;

  const path = url.replace(/^https?:\/\/[^/]+/, "");
  const method = (init?.method ?? "GET").toUpperCase();
  const isApi = path.startsWith("/api/");

  if (!isApi) return null; // let non-api requests (static, cdn) through

  // ── SSE / stream endpoints: return a stream that immediately closes so
  //    EventSource-style consumers don't hang or error in dev. ──
  if (path.includes("/stream") || path.endsWith("/events")) {
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
      { status: 200, headers: { "Content-Type": "text/event-stream" } },
    );
  }

  // ── Auth endpoints ──
  if (path === "/api/auth/login" && method === "POST") {
    try {
      const rawBody = init?.body;
      const parsed =
        typeof rawBody === "string" ? JSON.parse(rawBody) : (rawBody as unknown as Record<string, string>);
      const identifier = (parsed?.login || parsed?.email || "").toString();
      const password = (parsed?.password || "").toString();
      const user = findMockUser(identifier);
      if (!user || password !== MOCK_PASSWORD) {
        return mockResponse(
          { success: false, error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials or user not found." } },
          401,
        );
      }
      const token = mockJwt(user);
      return mockResponse({
        success: true,
        data: {
          token,
          refreshToken: token + ".refresh",
          user,
        },
      });
    } catch {
      return mockResponse({ success: false, error: { code: "BAD_REQUEST", message: "Malformed login." } }, 400);
    }
  }

  if (path === "/api/auth/session") {
    const auth = init?.headers as Record<string, string> | Headers | undefined;
    let bearer: string | undefined;
    if (auth) {
      if (auth instanceof Headers) bearer = auth.get("Authorization") ?? undefined;
      else bearer = auth.Authorization ?? auth.authorization;
    }
    const token = bearer?.replace(/^Bearer\s+/i, "");
    if (!token) {
      return mockResponse({ success: false, error: { code: "UNAUTHENTICATED", message: "No session." } }, 401);
    }
    // Decode the mock JWT (format: "mock.<base64(payload)>.sig") to get the
    // logged-in user's id, then return THAT user — not a hardcoded admin.
    // This keeps mock mode deterministic while making the student UI
    // reachable when a student logs in.
    let sub: string | null = null;
    try {
      const parts = token.split(".");
      if (parts.length >= 2 && parts[0] === "mock") {
        const payload = JSON.parse(atob(parts[1])) as { sub?: string };
        sub = payload.sub ?? null;
      }
    } catch {
      sub = null;
    }
    const user = sub
      ? (MOCK_USERS.find((u) => u.id === sub) ?? findMockUser(sub))
      : null;
    if (!user) {
      return mockResponse(
        { success: false, error: { code: "UNAUTHENTICATED", message: "Unknown session." } },
        401,
      );
    }
    return mockResponse({ success: true, user });
  }

  if (path === "/api/auth/logout") {
    return mockResponse({ success: true });
  }

  // ── Universal profile / position / hierarchy endpoints (U3–U5) ─────────
  // Served from the in-memory mock corpus so the profile preview, directory
  // and hierarchy explorer render with data in mock mode (no backend).
  // These are read endpoints; POST/PATCH/DELETE fall through to the generic
  // mutation ack below.
  if (method === "GET") {
    const profResp = resolveMockProfileRoute(path, init);
    if (profResp) return profResp;
  }

  // ── Mock mutations: any non-GET/HEAD write to a known route returns a
  //    per-route success envelope so forms don't 405 in dev. The payload is a
  //    synthetic ack — never a real DB write (mock mode is dev-only + gated).
  //    Unknown write routes get a generic { success: true, data: { id } }
  //    ack so the UI's generic "saved" path resolves too.
  if (method !== "GET" && method !== "HEAD") {
    const cleanPath = path.split("?")[0];
    // Prefer an explicit MOCK_DATA entry for this route (any method) so
    // purpose-built mock payloads (e.g. bulk validate/commit) are honored.
    const hit = MOCK_DATA[cleanPath];
    if (hit) return mockResponse(hit);
    // Org-mutation resolvers (hierarchy create, position-occupant assign) so
    // the admin UI shows live results in mock mode instead of a blind ack.
    const orgAck = resolveMockOrgMutation(method, cleanPath, init);
    if (orgAck) return orgAck;
    const mutationAck = mockMutation(cleanPath, method, init?.body as BodyInit | string | null);
    if (mutationAck) return mutationAck;
    // Generic catch-all for write routes not in the switch above.
    return mockResponse({ success: true, data: { id: `mock-${Date.now()}`, acknowledged: true } });
  }

  // ── Per-route mock mutation acks. Dev-only: returns a synthetic success
//    envelope for writes so forms resolve instead of 405. Never touches a DB.
//    Unknown routes fall through to the generic mutation ack below.

// ── Mock resolvers for the universal profile / position / hierarchy routes.
//    Read-only; returns a synthetic envelope built from the in-memory org
//    corpus so the UI renders with data when there is no live backend. ──
function resolveMockProfileRoute(
  path: string,
  init?: RequestInit,
): Response | null {
  const cleanPath = path.split("?")[0];
  const sp = new URLSearchParams(path.split("?")[1] ?? "");

  // GET /api/profiles/:userId
  if (cleanPath.startsWith("/api/profiles/")) {
    const userId = cleanPath.replace("/api/profiles/", "");
    const person =
      MOCK_USERS.find((u) => u.id === userId) ??
      findMockUser(userId) ??
      null;
    if (!person) {
      return mockResponse({ success: false, error: { code: "NOT_FOUND", message: "Profile not found." } }, 404);
    }
    const outgoing = mockHierarchy
      .filter((r) => r.sourceType === "user" && r.sourceId === person.id && r.status === "active")
      .map((r) => ({
        relationship: r.relationship,
        target_type: r.targetType,
        target_id: r.targetId,
        status: r.status,
        target_name: r.targetName,
        target_position: r.targetPosition,
      }));
    const incoming = mockHierarchy
      .filter((r) => r.targetType === "user" && r.targetId === person.id && r.status === "active")
      .map((r) => ({
        relationship: r.relationship,
        source_type: r.sourceType,
        source_id: r.sourceId,
        status: r.status,
        source_name: r.sourceName,
        source_position: r.sourcePosition,
      }));
    const positions = mockPositions
      .filter((p) => p.occupants.some((o) => o.userId === person.id && o.isOccupant))
      .map((p) => ({
        id: p.id,
        position_key: p.position_key,
        display_title: p.display_title,
        is_active: true,
        effective_from: "2024-01-01",
        effective_to: null,
      }));
    const dirEntry = mockDirectory.find((d) => d.userId === person.id) ?? null;
    return mockResponse({
      success: true,
      data: {
        person: {
          id: person.id,
          name: person.name,
          email: person.email,
          officialPhone: dirEntry?.officialPhone ?? person.phone ?? null,
          role: person.role,
          status: person.status,
          departmentId: person.departmentId ?? null,
          uniqueId: person.uniqueId ?? null,
          lastLoginAt: null,
        },
        professional:
          person.role === "student"
            ? { type: "student", roll: "C20240001", year: 3, branch: "CSE", department: "CSE" }
            : { type: "employee", designation: person.role, department_id: person.departmentId ?? null, staff_category: "faculty" },
        positions,
        relationships: { outgoing, incoming },
      },
    });
  }

  // GET /api/positions (list) or /api/positions/:id
  if (cleanPath === "/api/positions" || cleanPath.startsWith("/api/positions/")) {
    if (cleanPath === "/api/positions") {
      const scopeType = sp.get("scope_type");
      const list = mockPositions.filter((p) => !scopeType || p.scope_type === scopeType);
      return mockResponse({
        success: true,
        data: {
          positions: list.map((p) => ({
            id: p.id,
            position_key: p.position_key,
            display_title: p.display_title,
            description: p.description,
            scope_type: p.scope_type,
            associated_roles: p.associated_roles,
            occupancy_policy: "single",
            is_active: true,
            occupant_name: p.occupants[0]?.name ?? null,
            occupant_id: p.occupants[0]?.userId ?? null,
          })),
        },
      });
    }
    const positionId = cleanPath.replace("/api/positions/", "");
    const pos = mockPositions.find((p) => p.id === positionId);
    if (!pos) {
      return mockResponse({ success: false, error: { code: "NOT_FOUND", message: "Position not found." } }, 404);
    }
    const outgoing = mockHierarchy
      .filter((r) => r.sourceType === "position" && r.sourceId === pos.id && r.status === "active")
      .map((r) => ({ relationship: r.relationship, target_type: r.targetType, target_id: r.targetId, status: r.status, scope_type: r.scope_type }));
    const incoming = mockHierarchy
      .filter((r) => r.targetType === "position" && r.targetId === pos.id && r.status === "active")
      .map((r) => ({ relationship: r.relationship, source_type: r.sourceType, source_id: r.sourceId, status: r.status, scope_type: r.scope_type }));
    return mockResponse({
      success: true,
      data: {
        position: {
          id: pos.id,
          position_key: pos.position_key,
          display_title: pos.display_title,
          description: pos.description,
          scope_type: pos.scope_type,
          associated_roles: pos.associated_roles,
          occupancy_policy: "single",
          is_active: true,
        },
        occupants: pos.occupants.map((o) => ({
          id: o.userId, user_id: o.userId, name: o.name,
          email: MOCK_USERS.find((u) => u.id === o.userId)?.email ?? null,
          is_occupant: o.isOccupant,
          effective_from: "2024-01-01",
          effective_to: null,
          notes: o.acting ? "Acting appointment" : null,
        })),
        relationships: { outgoing, incoming },
      },
    });
  }

  // GET /api/hierarchy
  if (cleanPath === "/api/hierarchy" || cleanPath.startsWith("/api/hierarchy/")) {
    const relationship = sp.get("relationship");
    const scopeType = sp.get("scope_type");
    const rels = mockHierarchy.filter(
      (r) => r.status === "active" &&
        (!relationship || r.relationship === relationship) &&
        (!scopeType || r.scope_type === scopeType),
    );
    // Normalize to the same snake_case shape the real /api/hierarchy returns
    // (and the admin explorer + spatial tree expect).
    const normalized = rels.map((r) => {
      const srcPos = mockPositions.find((p) => p.id === r.sourceId);
      const tgtPos = mockPositions.find((p) => p.id === r.targetId);
      const srcUser = MOCK_USERS.find((u) => u.id === r.sourceId);
      const tgtUser = MOCK_USERS.find((u) => u.id === r.targetId);
      return {
        id: r.id,
        source_type: r.sourceType,
        source_id: r.sourceId,
        target_type: r.targetType,
        target_id: r.targetId,
        relationship: r.relationship,
        scope_type: r.scope_type,
        scope_id: r.scope_id,
        status: r.status,
        description: r.description,
        effective_from: r.effective_from,
        effective_to: r.effective_to,
        source_name: r.sourceType === "position" ? srcPos?.display_title ?? r.sourceName : (srcUser?.name ?? r.sourceName),
        source_position: r.sourceType === "position" ? srcPos?.position_key ?? null : null,
        target_name: r.targetType === "position" ? tgtPos?.display_title ?? r.targetName : (tgtUser?.name ?? r.targetName),
        target_position: r.targetType === "position" ? tgtPos?.position_key ?? null : null,
      };
    });
    return mockResponse({ success: true, data: { relationships: normalized } });
  }

  // GET /api/directory (contact directory)
  if (cleanPath === "/api/directory" || cleanPath.startsWith("/api/directory/")) {
    return mockResponse({ success: true, data: { directory: mockDirectory } });
  }

  return null;
}

// ── Mock-mode write handlers for the hierarchy / position-occupant APIs.
//    Dev-only: mutates the in-memory org corpus so the admin UI shows live
//    results. Never touches a DB. (GETs are handled in resolveMockProfileRoute.)
function resolveMockOrgMutation(
  method: string,
  cleanPath: string,
  init?: RequestInit,
): Response | null {
  if (method === "POST" && cleanPath === "/api/hierarchy/relationships") {
    let body: Record<string, unknown> = {};
    try {
      const raw = init?.body as unknown;
      if (typeof raw === "string") body = JSON.parse(raw);
      else if (raw && typeof raw === "object") body = raw as Record<string, unknown>;
    } catch {
      body = {};
    }
    const sourceId = typeof body.sourceId === "string" ? body.sourceId : null;
    const targetId = typeof body.targetId === "string" ? body.targetId : null;
    const relationship = typeof body.relationship === "string" ? body.relationship : null;
    if (!sourceId || !targetId || !relationship) {
      return mockResponse({ success: false, error: { code: "VALIDATION_ERROR", message: "Missing fields." } }, 400);
    }
    const srcName: string | null = MOCK_USERS.find((u) => u.id === sourceId)?.name ?? sourceId;
    const tgtName: string | null = MOCK_USERS.find((u) => u.id === targetId)?.name ?? targetId;
    mockHierarchy.push({
      id: `rel-mock-${Date.now()}`,
      sourceType: "user", sourceId, sourceName: srcName, sourcePosition: null,
      targetType: "user", targetId, targetName: tgtName, targetPosition: null,
      relationship: relationship as MockRelationshipShape["relationship"],
      scope_type: "institutional", scope_id: null,
      status: "active", effective_from: new Date().toISOString().slice(0, 10), effective_to: null,
      description: null,
    });
    return mockResponse({ success: true, data: { created: true } }, 201);
  }
  return null;
}

type MockRelationshipShape = {
  relationship:
    | "reports_to" | "supervises" | "delegates_to" | "escalates_to"
    | "coordinates_with" | "collaborates_with" | "acts_on_behalf_of" | "associated_with";
};

function mockMutation(
  path: string,
  _method: string,
  body?: unknown,
): Response | null {
  // Parse the JSON body once for acks that echo it back (e.g. isAnonymous).
  let bodyJson: Record<string, unknown> = {};
  if (body && typeof body === "string") {
    try {
      bodyJson = JSON.parse(body);
    } catch {
      bodyJson = {};
    }
  }
  const id = () => `mock-${Date.now()}`;
  switch (path) {
    case "/api/student/attendance/condonation":
      return mockResponse({ success: true, data: { id: id(), status: "PENDING_HOD", submittedPct: 72 } });
    case "/api/student/attendance/dispute":
      return mockResponse({ success: true, data: { id: id(), status: "OPEN" } });
    case "/api/student/guardian-link":
      return mockResponse({ success: true, data: { linkId: id(), sent: true } });
    case "/api/student/parent-visits":
      return mockResponse({ success: true, data: { id: id(), status: "PENDING" } });
    case "/api/student/emergency-alert":
      return mockResponse({ success: true, data: { alertId: id(), raised: true } });
    case "/api/student/facility-feedback":
      return mockResponse({ success: true, data: { id: id(), recorded: true } });
    case "/api/student/curfew-acknowledge":
      return mockResponse({ success: true, data: { acknowledgedAt: new Date().toISOString() } });
    case "/api/student/identity":
      return mockResponse({ success: true, data: { updated: true } });
    case "/api/student/commute":
      return mockResponse({ success: true, data: { updated: true } });
    case "/api/student/outpass-defaults":
      return mockResponse({ success: true, data: { updated: true } });
    case "/api/student/fees":
      return mockResponse({ success: true, data: { utrRef: "MOCK-UTR-0001", status: "PENDING_WEBHOOK" } });
    case "/api/student/meal-opt-out":
      return mockResponse({ success: true, data: { optOutId: id(), success: true } });
    case "/api/class-sessions/live":
      return mockResponse({
        success: true,
        data: { sessions: [], counts: { total: 0, live: 0, upcoming: 0, missed: 0, substituted: 0 } },
      });
    case "/api/faculty/marks": {
      const entries = Array.isArray(bodyJson?.entries) ? bodyJson.entries : [];
      return mockResponse({ success: true, data: { inserted: entries.length, acknowledged: true } });
    }
    case "/api/faculty/marks/submit":
      return mockResponse({ success: true, data: { locked: 3, acknowledged: true } });
    case "/api/faculty/assignments":
      return mockResponse({
        success: true,
        data: { id: id(), title: bodyJson?.title ?? "Assignment", status: "OPEN" },
      });
    case "/api/faculty/internal-exam/propose":
      return mockResponse({ success: true, data: { id: id(), status: "PROPOSED" } });
    case "/api/faculty/study-materials":
      return mockResponse(
        {
          success: true,
          data: {
            id: id(),
            class_id: bodyJson?.class_id ?? "",
            subject_code: bodyJson?.subject_code ?? null,
            title: bodyJson?.title ?? "Material",
            description: bodyJson?.description ?? null,
            url: bodyJson?.file_url ?? bodyJson?.url ?? "",
            file_url: bodyJson?.file_url ?? bodyJson?.url ?? "",
            kind: bodyJson?.kind ?? "LINK",
            created_at: new Date().toISOString(),
            faculty_name: "Dr. A. Faculty",
          },
        },
        201,
      );
    default:
      // Dynamic class-session confirm (POST /api/class-sessions/:id/confirm).
      if (/^\/api\/class-sessions\/[^/]+\/confirm$/.test(path) && _method === "POST") {
        return mockResponse({ success: true, data: { confirmationState: "CONFIRMED" } });
      }
      if (/^\/api\/class-sessions\/[^/]+\/review$/.test(path)) {
        // Class-session review submit (dynamic [sessionId]). Dev-only ack —
        // the real route enforces "one review per student per session".
        return mockResponse({
          success: true,
          data: {
            id: id(),
            submitted: true,
            isAnonymous: Boolean(bodyJson?.isAnonymous),
          },
        });
      }
      // Dynamic mess interests (POST /api/mess/special-events/:id/interests).
      if (/^\/api\/mess\/special-events\/[^/]+\/interests$/.test(path)) {
        return mockResponse({ success: true, data: { saved: true } });
      }
      // Dynamic mess interest-poll vote (POST /api/mess/interest-polls/:id/vote).
      if (/^\/api\/mess\/interest-polls\/[^/]+\/vote$/.test(path)) {
        return mockResponse({ success: true, data: { poll_id: "mock", vote: bodyJson?.vote ?? "yes" } });
      }
      // POST /api/mess/preference — save meal preference (VEG/NON_VEG + will_be_present).
      if (path === "/api/mess/preference") {
        return mockResponse({ success: true, data: { saved: true, messDayId: bodyJson?.messDayId ?? "mock-day" } });
      }
      // POST /api/mess/reviews — submit meal rating.
      if (path === "/api/mess/reviews") {
        return mockResponse({ success: true, data: { review: { id: id(), satisfaction: bodyJson?.satisfaction ?? "GOOD" } } });
      }
      return null;
  }
}

// ── HOD OS state: minimal valid shape so /hod/dashboard renders in mock mode ──
  const hodCleanPath = path.split("?")[0];
  if (hodCleanPath === "/api/hod/os/state" && method === "GET") {
    return mockResponse({
      success: true,
      data: {
        identity: { name: "HOD CSE", role: "hod", department: { code: "CSE", name: "Computer Science & Engineering" } },
        deptSummary: {
          totalStudents: 220,
          sections: [
            { code: "CSE-A", year: 2, name: "CSE Year 2 A", students: 55, capacity: 60, teacher: "Dr. A. Faculty" },
            { code: "CSE-B", year: 2, name: "CSE Year 2 B", students: 50, capacity: 60, teacher: "Dr. B. Faculty" },
            { code: "CSE-A", year: 3, name: "CSE Year 3 A", students: 58, capacity: 60, teacher: "Dr. C. Faculty" },
            { code: "CSE-B", year: 3, name: "CSE Year 3 B", students: 57, capacity: 60, teacher: "Dr. D. Faculty" },
          ],
          eligibility: { eligible: 186, condonationRequired: 22, detained: 12, total: 220, hasAttendanceData: true },
        },
        courseOfferings: [
          { code: "DS", name: "Data Structures", year: 2, credits: 4 },
          { code: "OS", name: "Operating Systems", year: 2, credits: 4 },
          { code: "DBMS", name: "Database Systems", year: 2, credits: 4 },
          { code: "CN", name: "Computer Networks", year: 2, credits: 3 },
        ],
        countersignQueue: [
          { id: "cs-1", type: "lab-swap", title: "Lab swap: OS P3 → P5", requestedBy: "Dr. A. Faculty", createdAt: new Date().toISOString(), status: "PENDING" },
          { id: "cs-2", type: "class-reschedule", title: "Reschedule CN lecture to Fri", requestedBy: "Dr. B. Faculty", createdAt: new Date(Date.now() - 3600000).toISOString(), status: "PENDING" },
        ],
        facultyRoster: [
          { id: "u-fac-1", name: "Dr. A. Faculty", department: "CSE", role: "Asst. Prof.", classes: 4, email: "a.faculty@gate.local" },
          { id: "u-fac-2", name: "Dr. B. Faculty", department: "CSE", role: "Asst. Prof.", classes: 3, email: "b.faculty@gate.local" },
          { id: "u-fac-3", name: "Dr. C. Faculty", department: "CSE", role: "Assoc. Prof.", classes: 2, email: "c.faculty@gate.local" },
          { id: "u-fac-4", name: "Dr. D. Faculty", department: "CSE", role: "Prof.", classes: 3, email: "d.faculty@gate.local" },
        ],
        approvals: { labSwaps: 3, classReschedules: 2, leaveDelegations: 1 },
        authorityBridge: { slaQueue: [], knowledgeGaps: [], privateVault: [], oieEscalations: [], circulars: [], escalationChain: [] },
        committees: { iqacEntries: 4, boEntries: 2, drcEntries: 1, examResultVerification: { pending: true } },
        llmCircuitOpen: false,
        deptPulse: {
          attendance: { todayRate: 87, weekRate: 82, delta: 5 },
          facultyWorkload: [
            { facultyId: "u-fac-1", name: "Dr. A. Faculty", classes: 4, pendingSwaps: 1 },
            { facultyId: "u-fac-2", name: "Dr. B. Faculty", classes: 3, pendingSwaps: 0 },
          ],
          recentIncidents: [
            { id: "inc-1", type: "complaint", title: "Hostel water issue", severity: "medium", occurredAt: new Date().toISOString() },
            { id: "inc-2", type: "escalation", title: "Lab swap request", severity: "high", occurredAt: new Date(Date.now() - 86400000).toISOString() },
          ],
        },
        bosIqacLogs: [],
        quorumProposals: [],
        projectCommittees: [],
        resultAnalysis: null,
        leaveNomination: null,
      },
    });
  }

  // ── HOD schedule: minimal valid shape so /hod/schedule renders in mock mode ──
  const hodSchedPath = path.split("?")[0];
  if (hodSchedPath === "/api/hod/schedule" && method === "GET") {
    const DOW = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const mk = (id: string, subject: string, section: string, room: string, dow: number, periodNumber: number, start: string, end: string, marked: boolean) => ({
      id, subject, section, room, startsAt: start, endsAt: end, marked,
      day: DOW[dow], dayOfWeek: dow, periodNumber,
      facultyName: "Dr. A. Faculty",
      isHoliday: dow === 4, holidayReason: dow === 4 ? "Founders Day" : null,
    });
    return mockResponse({
      success: true,
      data: {
        week: { from: "2026-11-30", to: "2026-12-06" },
        holidays: [
          { id: "hol-1", target_type: "campus", target_id: "all", exception_date: "2026-12-03", reason: "Founders Day" },
        ],
        schedule: [
          mk("s1", "Data Structures", "CSE-A", "101", 1, 1, "09:00", "10:00", true),
          mk("s2", "Operating Systems", "CSE-A", "102", 1, 2, "10:00", "11:00", false),
          mk("s3", "Database Systems", "CSE-B", "103", 2, 3, "11:00", "12:00", true),
          mk("s4", "Computer Networks", "CSE-B", "104", 3, 1, "09:00", "10:00", false),
          mk("s5", "Data Structures", "CSE-A", "101", 3, 1, "09:00", "10:00", true),
          mk("s8", "Computer Networks", "CSE-B", "104", 4, 1, "09:00", "10:00", false),
        ],
      },
    });
  }

  // ── HOD schedule POST: mock echo for timetable configuration ──
  const hodSchedPostPath = path.split("?")[0];
  if (hodSchedPostPath === "/api/hod/schedule" && String(method) === "POST") {
    return mockResponse({
      success: true,
      data: { id: `mock-timetable-${Date.now()}` },
    });
  }

  // ── Student detail pages: attendance, complaints ──
  const stdPath = path.split("?")[0];
  if (stdPath === "/api/student/attendance" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: { totalClasses: 42, presentClasses: 37, absentClasses: 5, attendanceRate: 88 },
    });
  }
  if (stdPath === "/api/complaints" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: {
        items: [
          { id: "cmp-1", subject: "Hostel issue", status: "RESOLVED", date: "2026-05-10", category: "housing" },
          { id: "cmp-2", subject: "Exam query", status: "OPEN", date: "2026-05-20", category: "academic" },
        ],
      },
    });
  }

  // ── Per-student attendance aggregate (shared StudentDetail) ──
  const studentAttMatch = path.split("?")[0].match(/^\/api\/students\/([^/]+)\/attendance$/);
  if (studentAttMatch && String(method) === "GET") {
    const sid = decodeURIComponent(studentAttMatch[1]);
    const roster = HOD_STUDENTS.find((s) => s.id === sid);
    const total = roster ? roster.present + roster.absent + roster.late : 0;
    return mockResponse({
      success: true,
      data: {
        studentId: sid,
        totalClasses: total,
        presentClasses: roster?.present ?? 0,
        absentClasses: roster?.absent ?? 0,
        lateClasses: roster?.late ?? 0,
        attendanceRate:
          roster && total > 0 ? Number(((roster.present / total) * 100).toFixed(1)) : null,
      },
    });
  }

  // ── Student movements (in/out) ──
  const movMatch = path.split("?")[0].match(/^\/api\/students\/([^/]+)\/movements$/);
  if (movMatch && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: {
        studentId: movMatch[1],
        movements: [
          { id: "mv-1", direction: "IN", reason: "Morning entry", gate_name: "Main Gate", timestamp: new Date().toISOString(), category: "Regular", curfew_violation: false },
          { id: "mv-2", direction: "OUT", reason: "Lunch break", gate_name: "Main Gate", timestamp: new Date(Date.now() - 86400000).toISOString(), category: "Break", curfew_violation: false },
          { id: "mv-3", direction: "IN", reason: "Evening return", gate_name: "Hostel Gate", timestamp: new Date(Date.now() - 172800000).toISOString(), category: "Hostel", curfew_violation: true },
        ],
      },
    });
  }

  // ── Student roster (used by shared StudentDetail + stopped-student views) ──
  const stoppedPath = path.split("?")[0];
  if (stoppedPath === "/api/students" && String(method) === "GET") {
    const qs = new URLSearchParams(path.split("?")[1] ?? "");
    const search = (qs.get("search") ?? "").trim().toLowerCase();
    const suspendedOnly = qs.toString().toUpperCase().includes("SUSPENDED");
    // Keep two students suspended so the movement-stop / freeze views have data.
    const suspendedIds = new Set(["std-1", "std-2"]);
    let rows = HOD_STUDENTS.map((s) => ({
      id: s.id,
      name: s.name,
      roll: s.roll,
      uniqueId: s.roll,
      section: s.section,
      year: s.year,
      department: "CSE",
      hostelBlock: s.hostelBlock,
      roomNumber: s.roomNumber,
      status: suspendedIds.has(s.id) ? "SUSPENDED" : "ACTIVE",
      email: `${s.roll}@student.local`,
      phone: "+91 90000 00000",
      gender: s.hostelBlock?.startsWith("GIRLS")
        ? "female"
        : s.hostelBlock?.startsWith("BOYS")
          ? "male"
          : null,
      studentDetails: {
        studentType: s.hostelBlock ? "Hosteller" : "Day Scholar",
        guardianName: `Guardian of ${s.name.split(" ")[0]}`,
        guardianPhone: "+91 90000 00000",
        guardianEmail: `guardian.${s.roll}@example.com`,
      },
    }));
    if (suspendedOnly) rows = rows.filter((r) => r.status === "SUSPENDED");
    if (search) {
      rows = rows.filter(
        (r) =>
          r.id.toLowerCase() === search ||
          `${r.name} ${r.roll}`.toLowerCase().includes(search),
      );
    }
    return mockResponse({ success: true, data: rows });
  }

  // ── Per-student professional overview (infographic data source) ──
  // GET /api/students/:id/overview — HOD / Principal / VP / Supervisor / Admin.
  const overviewMatch = path.split("?")[0].match(/^\/api\/students\/([^/]+)\/overview$/);
  if (overviewMatch && String(method) === "GET") {
    const sid = overviewMatch[1];
    const src = HOD_STUDENTS.find((s) => s.id === sid || s.roll === sid);
    const name = src?.name ?? "Unknown Student";
    const roll = src?.roll ?? sid;
    // Deterministic pseudo-random 14-day series so the trend chart has data.
    const days = 14;
    const timeline: Array<{ day: string; present: number; absent: number; late: number }> = [];
    const byDay: Array<{ day: string; ins: number; outs: number }> = [];
    const now = new Date();
    let present = 0, absent = 0, late = 0, total = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      const p = i % 3 === 0 ? 0 : 1; // a couple of no-record days
      const a = i % 5 === 0 ? 1 : 0;
      const l = i % 4 === 0 ? 1 : 0;
      timeline.push({ day: dayStr, present: p, absent: a, late: l });
      byDay.push({ day: dayStr, ins: p, outs: p });
      present += p; absent += a; late += l; total += p + a + l;
    }
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    const eligibleMinPct = 75;
    return mockResponse({
      success: true,
      data: {
        studentId: sid,
        identity: {
          name, roll, year: src?.year ?? 3, section: src?.section ?? "CSE",
          studentType: src?.hostelBlock ? "HM" : "DM",
          hostelBlock: src?.hostelBlock ?? null,
          roomNumber: src?.roomNumber ?? null,
          hostelCurfewTime: "21:00",
          wardenName: src?.hostelBlock ? "Ms. Warden" : null,
          departmentId: "dept-cse", status: "ACTIVE",
        },
        attendance: { present, absent, late, total, pct },
        verdict: {
          status: pct >= eligibleMinPct ? "ELIGIBLE" : "CONDONATION_REQUIRED",
          aggregatePct: pct, targetPct: eligibleMinPct, condonationFloorPct: 50,
          conductedPeriods: total, hallTicketLocked: pct < 50,
          safeBunksOrNeeded: { type: pct >= eligibleMinPct ? "SAFE_BUNKS" : "CLASSES_NEEDED", count: Math.abs(total - eligibleMinPct) },
          condonationRemedyAvailable: pct < eligibleMinPct,
        },
        timeline,
        movement: {
          byDay,
          today: { day: now.toISOString().slice(0, 10), check_in: "08:10", check_out: null, curfew_violations: 0 },
        },
        complaints: { open: sid === "std-2" ? 1 : 0, total: sid === "std-2" ? 3 : 0 },
      },
    });
  }

  // ── Student movement stop/allow ──
  const movStopMatch = path.split("?")[0].match(/^\/api\/students\/([^/]+)\/movement-stop$/);
  if (movStopMatch && String(method) === "POST") {
    let body: Record<string, unknown> = {};
    try { body = typeof init?.body === "string" ? JSON.parse(init.body) : ((init?.body as unknown) as Record<string, unknown>) ?? {}; } catch { body = {}; }
    return mockResponse({
      success: true,
      data: { studentId: movStopMatch[1], stopped: body.stop !== false, status: body.stop !== false ? "SUSPENDED" : "ACTIVE", reason: (body.reason as string) ?? null },
    });
  }

  // ── HOD attendance/performance ──
  const perfPath = path.split("?")[0];
  if (perfPath === "/api/hod/attendance/performance" && String(method) === "GET") {
    const qs = path.split("?")[1] ?? "";
    const isFaculty = qs.includes("role=faculty");
    return mockResponse({
      success: true,
      data: {
        role: isFaculty ? "faculty" : "student",
        deptId: "CSE",
        count: 4,
        members: isFaculty ? [
          { id: "u-fac-1", name: "Dr. A. Faculty", roll: "FAC-001", role: "faculty", department: "CSE", totalClasses: 4, present: 18, absent: 2, late: 1, attendanceRate: 85.0, avgReviewRating: 4.5, reviewCount: 12, status: "ACTIVE" },
          { id: "u-fac-2", name: "Dr. B. Faculty", roll: "FAC-002", role: "faculty", department: "CSE", totalClasses: 3, present: 14, absent: 1, late: 0, attendanceRate: 90.0, avgReviewRating: 4.1, reviewCount: 8, status: "ACTIVE" },
          { id: "u-fac-3", name: "Dr. C. Faculty", roll: "FAC-003", role: "faculty", department: "CSE", totalClasses: 2, present: 5, absent: 3, late: 2, attendanceRate: 45.0, avgReviewRating: 3.2, reviewCount: 5, status: "ACTIVE" },
        ] : [
          { id: "std-1", name: "Aarav", roll: "2711201", role: "student", department: "CSE", year: 2, section: "A", totalClasses: 20, present: 17, absent: 3, late: 0, attendanceRate: 80.0, avgReviewRating: null, reviewCount: 0, status: "ACTIVE" },
          { id: "std-2", name: "Priya", roll: "2711203", role: "student", department: "CSE", year: 2, section: "A", totalClasses: 20, present: 12, absent: 6, late: 2, attendanceRate: 55.0, avgReviewRating: null, reviewCount: 0, status: "ACTIVE" },
          { id: "std-3", name: "Rohan", roll: "2711202", role: "student", department: "CSE", year: 2, section: "A", totalClasses: 20, present: 19, absent: 0, late: 1, attendanceRate: 92.0, avgReviewRating: null, reviewCount: 0, status: "SUSPENDED" },
        ],
      },
    });
  }

  // ── HOD student attendance (real per-student today status + 30-day rate) ──
  if (perfPath === "/api/hod/students/attendance" && String(method) === "GET") {
    const qs = new URLSearchParams(path.split("?")[1] ?? "");
    const year = qs.get("year");
    const section = qs.get("section");
    const search = (qs.get("search") ?? "").trim().toLowerCase();
    let list = HOD_STUDENTS.map(mapHodStudent);
    if (year && year !== "all") list = list.filter((s) => s.year === Number(year));
    if (section && section !== "all") list = list.filter((s) => s.section === section);
    if (search) list = list.filter((s) => `${s.name} ${s.roll}`.toLowerCase().includes(search));
    return mockResponse({
      success: true,
      data: { students: list, summary: hodAttendanceSummary(list) },
    });
  }

  // ── HOD class attendance drill-down ──
  const classAttMatch = path.split("?")[0].match(/^\/api\/hod\/classes\/([^/]+)\/attendance$/);
  if (classAttMatch && String(method) === "GET") {
    const classId = decodeURIComponent(classAttMatch[1]);
    const cls = HOD_CLASSES.find((c) => c.id === classId) ?? HOD_CLASSES[0];
    const students = HOD_STUDENTS.filter(
      (s) => s.year === cls.year && s.section === cls.section,
    ).map(mapHodStudent);
    return mockResponse({
      success: true,
      data: {
        class: {
          id: cls.id,
          name: cls.name,
          year: cls.year,
          section: cls.section,
          department: "CSE",
          room: cls.roomNumber,
          teacherId: cls.classTeacherId,
          teacherName: cls.teacherName,
        },
        students,
        summary: hodAttendanceSummary(students),
      },
    });
  }

  // ── Campus lockdown / visitor freeze ──
  if (perfPath === "/api/admin/lockdown/state" && String(method) === "GET") {
    return mockResponse({ success: true, data: { frozen: false, frozenBy: null, frozenAt: null, reason: null } });
  }
  if (perfPath === "/api/visitors/freeze" && String(method) === "GET") {
    return mockResponse({ success: true, data: { frozen: false } });
  }

  // ── Open complaints ──
  const cmpPath = path.split("?")[0];
  if (cmpPath === "/api/complaints" && String(method) === "GET") {
    const qs = path.split("?")[1] ?? "";
    const isOpen = qs.includes("OPEN");
    return mockResponse({
      success: true,
      data: {
        items: isOpen ? [
          { id: "cmp-1", subject: "Hostel water shortage", status: "OPEN", severity: "high", date: new Date().toISOString() },
          { id: "cmp-2", subject: "Exam schedule change", status: "OPEN", severity: "medium", date: new Date(Date.now() - 86400000).toISOString() },
        ] : [],
      },
    });
  }

  // ── Live sessions (auto-detect) ──
  const liveSessPath = path.split("?")[0];
  if (liveSessPath === "/api/class-sessions/live" && String(method) === "GET") {
    const now = new Date();
    const hour = now.getHours();
    const nowTime = `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const make = (p: number, start: number, end: number, name: string, fac: string, room: string) => {
      const st = `${String(start).padStart(2, "0")}:00`;
      const et = `${String(end).padStart(2, "0")}:00`;
      const status = nowTime >= st && nowTime < et ? "live" : nowTime >= et ? "ended" : "upcoming";
      return {
        sessionId: `mock-${p}`,
        classId: `cls-${p}`,
        className: name,
        section: "A",
        periodNo: p,
        startTime: st,
        endTime: et,
        room,
        facultyId: `u-fac-${p}`,
        facultyName: fac,
        confirmationStatus: status === "live" ? "CONFIRMED" : "PENDING",
        status,
      };
    };
    return mockResponse({
      success: true,
      data: {
        live: [make(2, 10, 11, "Data Structures", "Dr. A. Faculty", "B-101")].filter((s) => s.status === "live"),
        upcoming: [make(3, 11, 12, "Database Systems", "Dr. B. Faculty", "B-102"), make(4, 13, 14, "Computer Networks", "Dr. C. Faculty", "B-103")].filter((s) => s.status === "upcoming"),
        ended: [make(1, 9, 10, "Operating Systems", "Dr. A. Faculty", "B-101")].filter((s) => s.status === "ended"),
        now: now.toISOString(),
      },
    });
  }

  // ── HOD pulse: dept vs college attendance comparison ──
  const pulsePath = path.split("?")[0];
  if (pulsePath === "/api/hod/pulse" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: { myDept: "CSE", myRate: "87", collegeAvg: "82", myRank: "3", totalDepts: "12" },
    });
  }

  // ── HOD dashboard live classes + satisfaction ──
  const hodDashPath = path.split("?")[0];
  if (hodDashPath === "/api/hod/dashboard" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: {
        liveClasses: [
          { id: "lc1", classLabel: "CSE-A · P3", period: 3, facultyName: "Dr. A. Faculty", startTime: "11:00", endTime: "12:00", status: "live", attendanceRate: 85, facultyId: "u-fac-1" },
          { id: "lc2", classLabel: "CSE-B · P1", period: 1, facultyName: "Dr. B. Faculty", startTime: "09:00", endTime: "10:00", status: "upcoming", attendanceRate: undefined, facultyId: "u-fac-2" },
          { id: "lc3", classLabel: "CSE-A · P2", period: 2, facultyName: "Dr. A. Faculty", startTime: "10:00", endTime: "11:00", status: "completed", attendanceRate: 92, facultyId: "u-fac-1" },
        ],
        overallAttendanceRate: 87,
      },
    });
  }

  // ── Class review summary (dept) ──
  const reviewSummaryPath = path.split("?")[0];
  if (reviewSummaryPath === "/api/class-sessions/reviews/summary" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: {
        averageRating: 4.2,
        totalReviews: 156,
      },
    });
  }

  // ── Faculty assignments: mock echo ──
  const faPath = path.split("?")[0];
  if (faPath === "/api/faculty-assignments" && String(method) === "POST") {
    return mockResponse({
      success: true,
      data: { id: `mock-assignment-${Date.now()}` },
    });
  }
  if (faPath === "/api/faculty-assignments" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "fa-1", facultyId: "u-faculty", classId: "mock-class-1", subjectCode: "DS", role: "subject_faculty", isActive: true },
        { id: "fa-2", facultyId: "u-faculty", classId: "mock-class-2", subjectCode: "DBMS", role: "subject_faculty", isActive: true },
      ],
    });
  }

  // ── Live attendance session API (mock) ────────────────────────────────
  const sessPath = path.split("?")[0];
  if (sessPath.startsWith("/api/faculty/attendance/session")) {
    // GET /api/faculty/attendance/session?id=X  → get one session
    // GET /api/faculty/attendance/session        → list open sessions
    if (String(method) === "GET") {
      const id = new URL(path, "http://localhost").searchParams.get("id") ?? "";
      if (id) {
        const s = liveSessions.get(id);
        if (!s) return mockResponse({ success: false, error: "Session not found" }, 404);
        return mockResponse({ success: true, data: s });
      }
      const open = [...liveSessions.values()]
        .filter((s) => s.status === "open")
        .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
      return mockResponse({ success: true, data: { sessions: open } });
    }

    if (String(method) === "POST") {
      let body: Record<string, unknown> = {};
      try {
        body = typeof init?.body === "string" ? JSON.parse(init.body) : ((init?.body as unknown) as Record<string, unknown>) ?? {};
      } catch {
        body = {};
      }
      const action = String(body.action ?? "");

      // ── Start a session ──────────────────────────────────────────────
      if (action === "start") {
        const classId = String(body.classId ?? "");
        const classLabel = String(body.classLabel ?? `Class ${classId}`);
        const subjectCode = String(body.subjectCode ?? "");
        const hall = String(body.hall ?? "");
        const periodNo = Number(body.periodNo ?? 1);
        const facultyId = String(body.facultyId ?? "u-faculty");
        const id = `sess-${Date.now()}`;
        const now = new Date().toISOString();
        const provided = Array.isArray(body.students) ? (body.students as Array<Record<string, unknown>>) : [];
        const roster = provided.length > 0
          ? provided
              .map((s) => {
                const sid = String(s.studentId ?? s.id ?? "");
                const known = MOCK_ROSTER.find((r) => r.studentId === sid);
                return {
                  studentId: sid,
                  name: String(s.name ?? known?.name ?? `Student ${sid}`),
                  roll: String(s.roll ?? s.uniqueId ?? known?.roll ?? ""),
                  status: "unconfirmed",
                };
              })
              .filter((r) => r.studentId)
          : MOCK_ROSTER.map((r) => ({ ...r, status: "unconfirmed" as const }));
        const session: LiveSession = {
          id, classId, classLabel, subjectCode, hall, periodNo,
          periodLabel: `Period ${periodNo}`,
          facultyId, openedAt: now, status: "open",
          physicalCount: 0, onlinePool: [], offlineAdded: [], roster, seenBy: [],
        };
        liveSessions.set(id, session);
        return mockResponse({ success: true, data: session });
      }

      // ── Student confirms presence (online pool) ──────────────────────
      if (action === "confirm") {
        const id = String(body.sessionId ?? "");
        const studentId = String(body.studentId ?? "");
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "No open session" }, 400);
        const already = s.onlinePool.some((c) => c.studentId === studentId);
        if (!already) {
          const stu = MOCK_ROSTER.find((r) => r.studentId === studentId);
          s.onlinePool.push({
            studentId, name: stu?.name ?? `Student ${studentId}`,
            roll: stu?.roll ?? `ROLL-${studentId}`,
            confirmedAt: new Date().toISOString(),
          });
        }
        if (s.roster) { const r = s.roster.find((e: { studentId: string }) => e.studentId === studentId); if (r) r.status = "present_online"; }
        return mockResponse({ success: true, data: { onlinePool: s.onlinePool, total: s.onlinePool.length } });
      }

      // ── Faculty/CR adds an offline student ───────────────────────────
      if (action === "add-offline") {
        const id = String(body.sessionId ?? "");
        const studentId = String(body.studentId ?? "");
        const name = String(body.name ?? "Offline student");
        const roll = String(body.roll ?? "");
        const reason = String(body.reason ?? "Unable to join online");
        const addedBy = String(body.addedBy ?? "faculty");
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "No open session" }, 400);
        if (!s.offlineAdded.some((o) => o.studentId === studentId)) {
          s.offlineAdded.push({ studentId, name, roll, reason, addedBy, addedAt: new Date().toISOString() });
        }
        if (s.roster) { const r = s.roster.find((e: { studentId: string }) => e.studentId === studentId); if (r) r.status = "present_offline"; }
        return mockResponse({ success: true, data: { offlineAdded: s.offlineAdded, total: s.onlinePool.length + s.offlineAdded.length } });
      }

      // ── Undo an offline addition ─────────────────────────────────────
      if (action === "remove-offline") {
        const id = String(body.sessionId ?? "");
        const studentId = String(body.studentId ?? "");
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "Session is not open" }, 400);
        s.offlineAdded = s.offlineAdded.filter((o) => o.studentId !== studentId);
        const entry = (s.roster ?? []).find((r) => r.studentId === studentId);
        if (entry) {
          entry.status = s.onlinePool.some((c) => c.studentId === studentId)
            ? "present_online"
            : "unconfirmed";
        }
        return mockResponse({ success: true, data: { offlineAdded: s.offlineAdded, roster: s.roster } });
      }

      // ── Bulk-finalize remaining unconfirmed students ─────────────────
      if (action === "mark-remaining") {
        const id = String(body.sessionId ?? "");
        const status = String(body.status ?? "present_counted") === "absent" ? "absent" : "present_counted";
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "Session is not open" }, 400);
        let updated = 0;
        (s.roster ?? []).forEach((r) => {
          if (r.status === "unconfirmed") { r.status = status; updated += 1; }
        });
        return mockResponse({ success: true, data: { roster: s.roster, updated } });
      }

      // ── Manual mark: set student present/absent with optional note ────
      if (action === "mark") {
        const sid = String(body.studentId ?? "");
        const status = String(body.status ?? "absent");
        const id = String(body.sessionId ?? "");
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "No open session" }, 400);
        const r = s.roster?.find((e: { studentId: string }) => e.studentId === sid);
        if (r) { r.status = status as any; r.note = body.note ? String(body.note) : r.note; }
        return mockResponse({ success: true, data: { roster: s.roster } });
      }

      // ── Upload proof photo ───────────────────────────────────────────
      if (action === "photo") {
        const id = String(body.sessionId ?? "");
        const s = liveSessions.get(id);
        if (!s) return mockResponse({ success: false, error: "Session not found" }, 404);
        s.photo = String(body.photo ?? "");
        return mockResponse({ success: true, data: { hasPhoto: !!s.photo } });
      }

      // ── Close / finalize session ─────────────────────────────────────
      if (action === "close") {
        const id = String(body.sessionId ?? "");
        const s = liveSessions.get(id);
        if (!s) return mockResponse({ success: false, error: "Session not found" }, 404);
        s.status = "closed";
        s.closedAt = new Date().toISOString();
        if (s.roster) s.roster.forEach((r: { status: string }) => { if (r.status === "unconfirmed") r.status = "absent"; });
        s.finalCount = (s.roster ?? []).filter((r) => r.status.startsWith("present_")).length;
        if (body.notes) s.notes = String(body.notes);
        return mockResponse({ success: true, data: s });
      }

      // ── Update physical count ────────────────────────────────────────
      if (action === "count") {
        const id = String(body.sessionId ?? "");
        const count = Number(body.count ?? 0);
        const s = liveSessions.get(id);
        if (!s || s.status !== "open") return mockResponse({ success: false, error: "No open session" }, 400);
        s.physicalCount = Math.max(0, count);
        return mockResponse({ success: true, data: { physicalCount: s.physicalCount } });
      }
    }
    return mockResponse({ success: false, error: "Unknown session action" }, 400);
  }

  // ── Pre-class confirmation & period attendance (mock) ──────────────────
  const pcPath = path.split("?")[0];
  if (pcPath === "/api/faculty/attendance" && method === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "p1", subject: "Data Structures", periodNumber: 1, startsAt: "09:00", endsAt: "10:00", room: "LH-1", classId: "cse-3a", section: "CSE-A", totalStudents: 50, atRiskCount: 3, confirmed: null },
        { id: "p2", subject: "Operating Systems", periodNumber: 2, startsAt: "10:00", endsAt: "11:00", room: "LH-2", classId: "cse-3a", section: "CSE-A", totalStudents: 50, atRiskCount: 5, confirmed: true },
        { id: "p3", subject: "Database Systems", periodNumber: 3, startsAt: "11:00", endsAt: "12:00", room: "LH-3", classId: "cse-3b", section: "CSE-B", totalStudents: 45, atRiskCount: 2, confirmed: false },
      ],
    });
  }
  if (pcPath === "/api/faculty/attendance/roster" && method === "GET") {
    const students = [
      { id: "s1", name: "Aarav Sharma", roll: "2711201", subjectPct: 82, attended: 18, total: 22, standing: "SAFE", present: true },
      { id: "s2", name: "Priya Patel", roll: "2711202", subjectPct: 71, attended: 15, total: 22, standing: "CONDONATION", present: true },
      { id: "s3", name: "Rohan Kumar", roll: "2711203", subjectPct: 58, attended: 12, total: 22, standing: "DETAINED", present: false },
      { id: "s4", name: "Ananya Singh", roll: "2711204", subjectPct: 90, attended: 20, total: 22, standing: "SAFE", present: true },
      { id: "s5", name: "Vikram Mehta", roll: "2711205", subjectPct: 67, attended: 14, total: 22, standing: "CONDONATION", present: true },
    ];
    return mockResponse({ success: true, data: students });
  }
  if (pcPath === "/api/faculty/attendance/confirm" && String(method) === "POST") {
    return mockResponse({ success: true, data: { confirmed: true } });
  }
  if (pcPath === "/api/faculty/attendance/take" && String(method) === "POST") {
    return mockResponse({ success: true, data: { committed: true } });
  }

  // ── CCTV & Emergency Notification Handoffs (mock) ─────────────────────
  const cctvPath = path.split("?")[0];
  if (cctvPath === "/api/security/cctv/feeds" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "c1", gateId: "g1", gateName: "Main Gate", cameraId: "CAM-01", status: "LIVE", lastHeartbeat: new Date().toISOString() },
        { id: "c2", gateId: "g2", gateName: "Hostel Block A", cameraId: "CAM-02", status: "LIVE", lastHeartbeat: new Date().toISOString() },
        { id: "c3", gateId: "g3", gateName: "Library", cameraId: "CAM-03", status: "FAULT", lastHeartbeat: new Date(Date.now() - 3600000).toISOString(), faultTicketId: "FT-001" },
      ],
    });
  }
  if (cctvPath === "/api/emergency/alerts" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "a1", type: "SMS", severity: "INFO", message: "Gate opened for morning entry", targetRoles: ["STUDENT", "PARENT"], createdAt: new Date().toISOString(), delivered: true },
        { id: "a2", type: "APP", severity: "WARNING", message: "Curfew overdue alert", targetRoles: ["PARENT", "DEPUTY_WARDEN"], createdAt: new Date().toISOString(), delivered: false },
      ],
    });
  }
  if (cctvPath === "/api/emergency/commands" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "cmd1", state: "NORMAL", reviewStatus: "OK", createdAt: new Date().toISOString() },
      ],
    });
  }

  // ── Student live attendance API (mock) ────────────────────────────────
  if (sessPath === "/api/student/attendance/live") {
    const statusLabel = (status: string) =>
      status === "present_online" ? "Present (confirmed online)"
        : status === "present_offline" ? "Present (added by faculty/CR)"
          : status === "present_counted" ? "Present (counted in room)"
            : status === "absent" ? "Absent" : "Unconfirmed";

    if (String(method) === "GET") {
      const studentId = new URL(path, "http://localhost").searchParams.get("studentId") ?? "s1";
      const all = [...liveSessions.values()];
      const belongs = (s: LiveSession) => (s.roster ?? []).some((r) => r.studentId === studentId);

      const open = all
        .filter((s) => s.status === "open" && belongs(s))
        .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
        .map((s) => {
          const conf = s.onlinePool.find((c) => c.studentId === studentId);
          return {
            id: s.id, classLabel: s.classLabel, subjectCode: s.subjectCode,
            hall: s.hall, periodNo: s.periodNo, openedAt: s.openedAt,
            alreadyConfirmed: !!conf, confirmedAt: conf?.confirmedAt ?? null,
            totalConfirmed: s.onlinePool.length,
          };
        });

      const recent = all
        .filter((s) => s.status === "closed" && belongs(s))
        .sort((a, b) => (b.closedAt ?? b.openedAt).localeCompare(a.closedAt ?? a.openedAt))
        .slice(0, 25)
        .map((s) => {
          const entry = (s.roster ?? []).find((r) => r.studentId === studentId);
          const status = entry?.status ?? "absent";
          return {
            id: s.id, classLabel: s.classLabel, subjectCode: s.subjectCode,
            hall: s.hall, periodNo: s.periodNo, openedAt: s.openedAt,
            closedAt: s.closedAt ?? null, status, present: status.startsWith("present_"),
            label: statusLabel(status), note: entry?.note ?? null,
            acknowledged: (s.seenBy ?? []).includes(studentId),
          };
        });

      return mockResponse({
        success: true,
        data: {
          studentId, open, recent,
          pendingCount: open.filter((o) => !o.alreadyConfirmed).length,
          unreadResults: recent.filter((r) => !r.acknowledged).length,
        },
      });
    }

    if (String(method) === "POST") {
      let body: Record<string, unknown> = {};
      try {
        body = typeof init?.body === "string" ? JSON.parse(init.body) : ((init?.body as unknown) as Record<string, unknown>) ?? {};
      } catch {
        body = {};
      }
      const action = String(body.action ?? "");
      const sessionId = String(body.sessionId ?? "");
      const studentId = String(body.studentId ?? "s1");
      const s = liveSessions.get(sessionId);
      if (!s) return mockResponse({ success: false, error: "Session not found" }, 404);

      if (action === "confirm") {
        if (s.status !== "open") return mockResponse({ success: false, error: "This session is no longer open" }, 400);
        if (!s.onlinePool.some((c) => c.studentId === studentId)) {
          const stu = MOCK_ROSTER.find((r) => r.studentId === studentId);
          s.onlinePool.push({
            studentId, name: stu?.name ?? `Student ${studentId}`,
            roll: stu?.roll ?? `ROLL-${studentId}`,
            confirmedAt: new Date().toISOString(),
          });
        }
        const entry = (s.roster ?? []).find((r) => r.studentId === studentId);
        if (entry) entry.status = "present_online";
        return mockResponse({ success: true, data: { confirmed: true, total: s.onlinePool.length } });
      }

      if (action === "ack") {
        if (!s.seenBy) s.seenBy = [];
        if (!s.seenBy.includes(studentId)) s.seenBy.push(studentId);
        return mockResponse({ success: true, data: { acknowledged: true } });
      }

      return mockResponse({ success: false, error: "Unknown action" }, 400);
    }
  }

  // ── Create class (HOD): mock echo so /hod/classes/create works offline ──
  const createClassPath = path.split("?")[0];
  if (createClassPath === "/api/classes" && String(method) === "POST") {
    let body: Record<string, unknown> = {};
    try {
      body = typeof init?.body === "string" ? JSON.parse(init.body) : ((init?.body as unknown) as Record<string, unknown>) ?? {};
    } catch {
      body = {};
    }
    const name = String(body.name ?? "New Class").trim() || "New Class";
    return mockResponse({
      success: true,
      data: {
        id: `mock-class-${Date.now()}`,
        departmentId: body.departmentId,
        year: body.year ?? 1,
        section: body.section ?? "A",
        name,
        classTeacherId: null,
        roomNumber: body.roomNumber ?? null,
        capacity: body.capacity ?? null,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  }

  // ── HOD class representatives: mock so /hod/representatives works offline ──
  const repPath = path.split("?")[0];
  if (repPath === "/api/classes" && String(method) === "GET") {
    const now = new Date().toISOString();
    return mockResponse({
      success: true,
      data: HOD_CLASSES.map((c) => ({
        ...c,
        createdAt: now,
        updatedAt: now,
      })),
    });
  }
  const clsMatch = repPath.match(/^\/api\/classes\/([^/]+)\/?$/);
  if (clsMatch && String(method) === "GET") {
    const found = HOD_CLASSES.find((c) => c.id === decodeURIComponent(clsMatch[1])) ?? HOD_CLASSES[0];
    return mockResponse({
      success: true,
      data: { ...found, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    });
  }
  const studentsMatch = repPath.match(/^\/api\/classes\/([^/]+)\/students$/);
  if (studentsMatch && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [
        { id: "s1", name: "Aarav", roll: "2711201", year: 2, section: "A", gender: "male" },
        { id: "s2", name: "Rohan", roll: "2711202", year: 2, section: "A", gender: "male" },
        { id: "s3", name: "Ananya", roll: "2711203", year: 2, section: "A", gender: "female" },
        { id: "s4", name: "Priya", roll: "2711204", year: 2, section: "A", gender: "female" },
      ],
    });
  }
  if (repPath === "/api/class-coordinators" && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: [],
    });
  }
  if (repPath === "/api/class-coordinators" && String(method) === "POST") {
    return mockResponse({
      success: true,
      data: { id: `mock-rep-${Date.now()}` },
    });
  }

  // ── Faculty class roster (dynamic /api/faculty/my-class/:id) ───────────
  {
    const myClassPath = path.split("?")[0];
    const match = myClassPath.match(/^\/api\/faculty\/my-class\/([^/]+)$/);
    if (match && String(method) === "GET") {
      const classId = decodeURIComponent(match[1]);
      const students = MOCK_ROSTER.map((s) => ({
        id: s.studentId,
        name: s.name,
        roll: s.roll,
        year: 3,
        section: "A",
      }));
      return mockResponse({
        success: true,
        data: {
          classRow: { id: classId, department_id: "cse", year: 3, section: "A", name: "CSE-3A", room_number: "B-101" },
          students,
          totalStudents: students.length,
          todayPresent: 0,
          todayAbsent: 0,
          weekPresent: 0,
          weekAbsent: 0,
          disputesThisWeek: [],
        },
      });
    }
  }

  // ── Workforce attendance (mock): staff / faculty / security / workers ───
  {
    const wfPath = path.split("?")[0];
    if (wfPath === "/api/admin/workforce/attendance") {
      const qs = new URLSearchParams(path.split("?")[1] ?? "");
      const date = qs.get("date") || new Date().toISOString().slice(0, 10);
      const category = (qs.get("category") || "all").toLowerCase();

      if (String(method) === "POST") {
        try {
          const rawBody = init?.body;
          const parsed =
            typeof rawBody === "string"
              ? JSON.parse(rawBody)
              : (rawBody as unknown as Record<string, unknown>);
          const personId = String(parsed?.personId ?? "");
          const direction = String(parsed?.direction ?? "").toUpperCase();
          if (personId && (direction === "IN" || direction === "OUT")) {
            MOCK_WORKFORCE_MANUAL.push({
              personId,
              direction: direction as "IN" | "OUT",
              timestamp: new Date().toISOString(),
              reason: parsed?.reason ? String(parsed.reason) : null,
            });
          }
          return mockResponse({ success: true, data: { recorded: true } }, 201);
        } catch {
          return mockResponse({ success: false, error: "Bad request" }, 400);
        }
      }

      const at = (h: number, m: number) =>
        new Date(
          `${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`,
        ).toISOString();

      type MockWf = {
        id: string;
        name: string;
        role: string;
        category: "faculty" | "staff" | "security" | "worker";
        employeeId: string;
        designation: string;
        department: string;
        inAt: string | null;
        outAt: string | null;
      };

      const base: MockWf[] = [
        { id: "wf-fac-1", name: "Dr. A. Faculty", role: "faculty", category: "faculty", employeeId: "FAC001", designation: "Professor", department: "cse", inAt: at(8, 55), outAt: at(17, 10) },
        { id: "wf-fac-2", name: "Dr. K. Rao", role: "faculty", category: "faculty", employeeId: "FAC002", designation: "Associate Professor", department: "cse", inAt: at(9, 40), outAt: null },
        { id: "wf-staff-1", name: "Support Staff", role: "staff", category: "staff", employeeId: "STF001", designation: "Office Assistant", department: "admin", inAt: at(9, 2), outAt: at(18, 5) },
        { id: "wf-sec-1", name: "Gate Operator", role: "operator", category: "security", employeeId: "SEC001", designation: "Gate Operator", department: "security", inAt: at(7, 45), outAt: null },
        { id: "wf-sec-2", name: "Shift Supervisor", role: "supervisor", category: "security", employeeId: "SEC002", designation: "Security Supervisor", department: "security", inAt: at(7, 30), outAt: at(19, 15) },
        { id: "wf-wrk-1", name: "Ramesh Kumar", role: "worker", category: "worker", employeeId: "WRK001", designation: "Housekeeping", department: "housekeeping", inAt: at(6, 5), outAt: at(14, 10) },
        { id: "wf-wrk-2", name: "Suresh Patil", role: "worker", category: "worker", employeeId: "WRK002", designation: "Electrician", department: "maintenance", inAt: at(7, 58), outAt: null },
        { id: "wf-wrk-3", name: "Lakshmi Devi", role: "worker", category: "worker", employeeId: "WRK003", designation: "Kitchen", department: "kitchen", inAt: null, outAt: null },
      ];

      const lateCutoff: Record<string, number> = {
        faculty: 9 * 60 + 15,
        staff: 9 * 60 + 15,
        security: 8 * 60,
        worker: 8 * 60,
      };

      const people = base
        .filter((p) => category === "all" || p.category === category)
        .map((p) => {
          const movements: Array<{
            id: string;
            direction: "IN" | "OUT";
            timestamp: string;
            gateName: string | null;
            reason: string | null;
            isManual: boolean;
            isCorrection: boolean;
            source: "gate" | "worker";
          }> = [];
          const source = p.category === "worker" ? "worker" : "gate";
          const gateName = p.category === "worker" ? p.department : "Main Gate";
          if (p.inAt) {
            movements.push({ id: `${p.id}-in`, direction: "IN", timestamp: p.inAt, gateName, reason: null, isManual: false, isCorrection: false, source });
          }
          if (p.outAt) {
            movements.push({ id: `${p.id}-out`, direction: "OUT", timestamp: p.outAt, gateName, reason: null, isManual: false, isCorrection: false, source });
          }
          for (const m of MOCK_WORKFORCE_MANUAL.filter((x) => x.personId === p.id)) {
            movements.push({
              id: `${p.id}-manual-${movements.length}`,
              direction: m.direction,
              timestamp: m.timestamp,
              gateName: "Manual entry (Admin)",
              reason: m.reason,
              isManual: true,
              isCorrection: false,
              source,
            });
          }
          movements.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

          const firstIn = movements.find((m) => m.direction === "IN") ?? null;
          const lastOut = [...movements].reverse().find((m) => m.direction === "OUT") ?? null;
          const last = movements[movements.length - 1] ?? null;
          const status: "on_campus" | "left" | "absent" =
            !firstIn && !lastOut ? "absent" : last?.direction === "IN" ? "on_campus" : "left";
          let late = false;
          if (firstIn) {
            const parts = new Intl.DateTimeFormat("en-GB", {
              timeZone: "Asia/Kolkata",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).formatToParts(new Date(firstIn.timestamp));
            const hh = Number(parts.find((x) => x.type === "hour")?.value ?? 0);
            const mm = Number(parts.find((x) => x.type === "minute")?.value ?? 0);
            late = hh * 60 + mm > (lateCutoff[p.category] ?? 9 * 60 + 15);
          }

          return {
            id: p.id,
            name: p.name,
            role: p.role,
            category: p.category,
            employeeId: p.employeeId,
            designation: p.designation,
            department: p.department,
            firstIn: firstIn?.timestamp ?? null,
            lastOut: lastOut?.timestamp ?? null,
            lastDirection: last?.direction ?? null,
            status,
            late,
            movementCount: movements.length,
            movements,
          };
        });

      const rank: Record<string, number> = { on_campus: 0, left: 1, absent: 2 };
      people.sort(
        (a, b) =>
          (rank[a.status] ?? 9) - (rank[b.status] ?? 9) ||
          Number(b.late) - Number(a.late) ||
          a.name.localeCompare(b.name),
      );

      return mockResponse({
        success: true,
        data: {
          date,
          category,
          summary: {
            total: people.length,
            present: people.filter((p) => p.status !== "absent").length,
            onCampus: people.filter((p) => p.status === "on_campus").length,
            left: people.filter((p) => p.status === "left").length,
            absent: people.filter((p) => p.status === "absent").length,
            late: people.filter((p) => p.late).length,
            movements: people.reduce((n, p) => n + p.movementCount, 0),
            byCategory: {
              faculty: people.filter((p) => p.category === "faculty").length,
              staff: people.filter((p) => p.category === "staff").length,
              security: people.filter((p) => p.category === "security").length,
              worker: people.filter((p) => p.category === "worker").length,
            },
          },
          people,
        },
      });
    }
  }

  // ── HOD department workforce (mock): staff/faculty under this HOD ──────
  {
    const hodWfPath = path.split("?")[0];
    if (hodWfPath === "/api/hod/workforce" && String(method) === "GET") {
      const qs = new URLSearchParams(path.split("?")[1] ?? "");
      const date = qs.get("date") || new Date().toISOString().slice(0, 10);
      const at = (h: number, m: number) =>
        new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`).toISOString();

      type MockHodWf = {
        id: string;
        name: string;
        role: string;
        category: "faculty" | "staff" | "security" | "worker";
        employeeId: string;
        designation: string;
        staffCategory: string | null;
        inAt: string | null;
        outAt: string | null;
      };
      const base: MockHodWf[] = [
        { id: "hod-fac-1", name: "Dr. A. Faculty", role: "faculty", category: "faculty", employeeId: "FAC001", designation: "Professor", staffCategory: "professor", inAt: at(8, 55), outAt: at(17, 10) },
        { id: "hod-fac-2", name: "Dr. K. Rao", role: "faculty", category: "faculty", employeeId: "FAC002", designation: "Associate Professor", staffCategory: "associate_professor", inAt: at(9, 40), outAt: null },
        { id: "hod-stf-1", name: "Support Staff", role: "staff", category: "staff", employeeId: "STF001", designation: "Office Assistant", staffCategory: "office_staff", inAt: at(9, 2), outAt: at(18, 5) },
        { id: "hod-stf-2", name: "Lab Assistant", role: "staff", category: "staff", employeeId: "STF002", designation: "Lab Assistant", staffCategory: "lab_assistant", inAt: at(8, 50), outAt: null },
        { id: "hod-sec-1", name: "Gate Operator", role: "operator", category: "security", employeeId: "SEC001", designation: "Gate Operator", staffCategory: "security", inAt: at(7, 45), outAt: null },
        { id: "hod-wrk-1", name: "Ramesh Kumar", role: "worker", category: "worker", employeeId: "WRK001", designation: "Housekeeping", staffCategory: "maintenance", inAt: at(6, 5), outAt: at(14, 10) },
      ];

      const people = base.map((p) => {
        const movements: Array<{
          id: string;
          direction: "IN" | "OUT";
          timestamp: string;
          gateName: string | null;
          reason: string | null;
          isManual: boolean;
          isCorrection: boolean;
          source: "gate" | "worker";
        }> = [];
        const source = p.category === "worker" ? "worker" : "gate";
        if (p.inAt) movements.push({ id: `${p.id}-in`, direction: "IN", timestamp: p.inAt, gateName: "Main Gate", reason: null, isManual: false, isCorrection: false, source });
        if (p.outAt) movements.push({ id: `${p.id}-out`, direction: "OUT", timestamp: p.outAt, gateName: "Main Gate", reason: null, isManual: false, isCorrection: false, source });
        const firstIn = movements.find((m) => m.direction === "IN") ?? null;
        const lastOut = [...movements].reverse().find((m) => m.direction === "OUT") ?? null;
        const last = movements[movements.length - 1] ?? null;
        const status: "on_campus" | "left" | "absent" =
          !firstIn && !lastOut ? "absent" : last?.direction === "IN" ? "on_campus" : "left";
        let late = false;
        if (firstIn) {
          const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(firstIn.timestamp));
          const hh = Number(parts.find((x) => x.type === "hour")?.value ?? 0);
          const mm = Number(parts.find((x) => x.type === "minute")?.value ?? 0);
          const cutoff = p.category === "faculty" || p.category === "staff" ? 9 * 60 + 15 : 8 * 60;
          late = hh * 60 + mm > cutoff;
        }
        return {
          id: p.id, name: p.name, role: p.role, category: p.category,
          employeeId: p.employeeId, designation: p.designation, staffCategory: p.staffCategory,
          department: "cse", firstIn: firstIn?.timestamp ?? null, lastOut: lastOut?.timestamp ?? null,
          lastDirection: last?.direction ?? null, status, late,
          movementCount: movements.length, movements,
        };
      });

      const order: Array<"faculty" | "staff" | "security" | "worker"> = ["faculty", "staff", "security", "worker"];
      const categories = order.map((key) => {
        const members = people.filter((p) => p.category === key);
        return {
          key,
          label: key === "worker" ? "Workers" : key.charAt(0).toUpperCase() + key.slice(1),
          count: members.length,
          onCampus: members.filter((p) => p.status === "on_campus").length,
          absent: members.filter((p) => p.status === "absent").length,
          late: members.filter((p) => p.late).length,
          people: members,
        };
      });
      const byStaffCategory: Record<string, number> = {};
      for (const p of people) {
        if (p.category !== "staff") continue;
        const k = p.staffCategory ?? "unclassified";
        byStaffCategory[k] = (byStaffCategory[k] ?? 0) + 1;
      }
      return mockResponse({
        success: true,
        data: {
          department: { id: "cse", code: "cse", name: "CSE" },
          date,
          summary: {
            total: people.length,
            present: people.filter((p) => p.status !== "absent").length,
            onCampus: people.filter((p) => p.status === "on_campus").length,
            left: people.filter((p) => p.status === "left").length,
            absent: people.filter((p) => p.status === "absent").length,
            late: people.filter((p) => p.late).length,
            movements: people.reduce((n, p) => n + p.movementCount, 0),
            byCategory: {
              faculty: people.filter((p) => p.category === "faculty").length,
              staff: people.filter((p) => p.category === "staff").length,
              security: people.filter((p) => p.category === "security").length,
              worker: people.filter((p) => p.category === "worker").length,
            },
          },
          categories,
          byStaffCategory,
        },
      });
    }
  }

  // ── Study materials feed (mock): students read what faculty publish ─────
  {
    const matPath = path.split("?")[0];
    if (matPath === "/api/faculty/study-materials" && String(method) === "GET") {
      const now = Date.now();
      return mockResponse({
        success: true,
        data: {
          materials: [
            {
              id: "mat-1",
              class_id: "mock-class-1",
              faculty_id: "u-faculty",
              subject_code: "DS",
              title: "Unit 3 — Trees & Graph Traversal",
              description: "Slides and worked examples for BFS/DFS, spanning trees and shortest paths.",
              url: "https://example.edu/materials/ds-unit3.pdf",
              file_url: "https://example.edu/materials/ds-unit3.pdf",
              kind: "PDF",
              created_at: new Date(now - 2 * 86_400_000).toISOString(),
              faculty_name: "Dr. A. Faculty",
            },
            {
              id: "mat-2",
              class_id: "mock-class-1",
              faculty_id: "u-faculty",
              subject_code: "DBMS",
              title: "Normalisation walkthrough (video)",
              description: "20-minute recording: 1NF → BCNF with a worked schema.",
              url: "https://example.edu/materials/dbms-normalisation",
              file_url: "https://example.edu/materials/dbms-normalisation",
              kind: "VIDEO",
              created_at: new Date(now - 5 * 86_400_000).toISOString(),
              faculty_name: "Dr. B. Faculty",
            },
            {
              id: "mat-3",
              class_id: "mock-class-1",
              faculty_id: "u-faculty",
              subject_code: "DS",
              title: "Reference: Python data-structures cheat sheet",
              description: null,
              url: "https://example.edu/materials/python-ds-cheatsheet",
              file_url: "https://example.edu/materials/python-ds-cheatsheet",
              kind: "LINK",
              created_at: new Date(now - 9 * 86_400_000).toISOString(),
              faculty_name: "Dr. A. Faculty",
            },
          ],
        },
      });
    }
  }

  // ── Student mentor relationship (mock) ─────────────────────────────────
  {
    const mentorPath = path.split("?")[0];
    if (mentorPath === "/api/student/mentor" && String(method) === "GET") {
      return mockResponse({
        success: true,
        data: {
          mentor: {
            assignmentId: "ma-mock-1",
            status: "ACTIVE",
            academicYear: 2027,
            id: "u-faculty",
            name: "Dr. A. Faculty",
            email: "faculty@campus.edu",
            department: "cse",
          },
          stats: { attendancePct: 87, openComplaints: 0, advisingNotes: 2 },
        },
      });
    }
  }

  // ── Campus events: list + single-event detail + register (mock) ─────────
  const campusEventsPath = path.split("?")[0];
  if (campusEventsPath === "/api/campus/events" && String(method) === "GET") {
    return mockResponse({ success: true, data: { events: MOCK_CAMPUS_EVENTS } });
  }
  const campusEventMatch = campusEventsPath.match(/^\/api\/campus\/events\/([^/]+)\/?$/);
  if (campusEventMatch && String(method) === "GET") {
    const id = decodeURIComponent(campusEventMatch[1]);
    const found = MOCK_CAMPUS_EVENTS.find((e) => e.id === id);
    if (!found) {
      return mockResponse(
        { success: false, error: { code: "EVENT_NOT_FOUND", message: "Event not found" } },
        404,
      );
    }
    return mockResponse({
      success: true,
      data: {
        event: {
          ...found,
          isPublished: true,
          isPublic: true,
          publishedBy: "campus",
          createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString(),
        },
      },
    });
  }
  const campusRegisterMatch = campusEventsPath.match(
    /^\/api\/campus\/events\/([^/]+)\/register$/,
  );
  if (campusRegisterMatch && String(method) === "POST") {
    const id = decodeURIComponent(campusRegisterMatch[1]);
    const ev = MOCK_CAMPUS_EVENTS.find((e) => e.id === id);
    const already = ev?.isRegistered ?? false;
    if (ev && !already) {
      ev.isRegistered = true;
      ev.registrationStatus = "registered";
      ev.registrations += 1;
    }
    return mockResponse({
      success: true,
      data: {
        eventId: id,
        status: already ? "already_registered" : "registered",
        registrations: ev?.registrations ?? 0,
      },
    });
  }

  // ── Alert detail (mock) ─────────────────────────────────────────────────
  const alertDetailMatch = campusEventsPath.match(/^\/api\/alerts\/([^/]+)\/?$/);
  if (alertDetailMatch && String(method) === "GET") {
    const alertId = decodeURIComponent(alertDetailMatch[1]);
    return mockResponse({
      success: true,
      data: {
        id: alertId,
        severity: "high",
        title: "Unauthorized exit at Main Gate",
        message:
          "A student scanned OUT after curfew without an approved gate pass. The gate operator was notified and the guardian contact is on file.",
        gateId: "gate-1",
        studentRoll: "2711201",
        timestamp: new Date(Date.now() - 45 * 60_000).toISOString(),
        resolved: false,
      },
    });
  }

  // ── Gate movement detail (mock) ─────────────────────────────────────────
  const movementMatch = campusEventsPath.match(/^\/api\/gate\/scan\/([^/]+)\/?$/);
  if (movementMatch && String(method) === "GET") {
    const movementId = decodeURIComponent(movementMatch[1]);
    const person = HOD_STUDENTS[0];
    return mockResponse({
      success: true,
      data: {
        movement: {
          id: movementId,
          personId: person.id,
          personName: person.name,
          personRole: "student",
          personUniqueId: person.roll,
          personDepartment: "CSE",
          direction: "OUT",
          reason: "Evening errand",
          gateId: "gate-1",
          gateName: "Main Gate",
          operatorName: "Operator R. Kumar",
          timestamp: new Date(Date.now() - 30 * 60_000).toISOString(),
          isManual: false,
          isCorrection: false,
          correctionReason: null,
          originalLogId: null,
          eventType: "student_exit",
          verificationMethod: "face",
          purposeCode: "personal",
          outcome: "approved",
          watchlistHit: false,
          curfewViolation: false,
          duplicateScan: false,
          photoUrl: null,
          subjectRef: null,
        },
        corrections: [],
        original: null,
      },
    });
  }

  // ── Class session detail (mock) ─────────────────────────────────────────
  const sessionMatch = campusEventsPath.match(/^\/api\/class-sessions\/([^/]+)\/?$/);
  if (sessionMatch && String(method) === "GET") {
    const sessionId = decodeURIComponent(sessionMatch[1]);
    const cls = HOD_CLASSES[0];
    const roster = HOD_STUDENTS.filter(
      (s) => s.year === cls.year && s.section === cls.section,
    ).map((s) => ({
      id: s.id,
      name: s.name,
      roll: s.roll,
      status: s.todayStatus === "none" ? "none" : s.todayStatus,
      timeIn: null,
    }));
    return mockResponse({
      success: true,
      data: {
        session: {
          sessionId,
          classId: cls.id,
          className: cls.name,
          section: cls.section,
          year: cls.year,
          department: cls.departmentId,
          periodNo: 2,
          startTime: "10:00",
          endTime: "11:00",
          room: cls.roomNumber,
          facultyId: cls.classTeacherId,
          facultyName: cls.teacherName,
          sessionDate: new Date().toISOString().slice(0, 10),
          dayOfWeek: 1,
          dayName: "Monday",
          status: "ended",
        },
        students: roster,
        summary: {
          total: roster.length,
          present: roster.filter((r) => r.status === "present").length,
          absent: roster.filter((r) => r.status === "absent").length,
          late: roster.filter((r) => r.status === "late").length,
          notMarked: roster.filter((r) => r.status === "none").length,
        },
        reviews: { count: 12, average: 4.3 },
      },
    });
  }

  // ── Complaint detail (mock) ─────────────────────────────────────────────
  const complaintDetailMatch = campusEventsPath.match(/^\/api\/complaints\/([^/]+)\/?$/);
  // Skip sub-routes that have an explicit MOCK_DATA entry (e.g. monthly-review),
  // otherwise this catch-all would shadow them and return a single complaint.
  if (complaintDetailMatch && !MOCK_DATA[campusEventsPath] && String(method) === "GET") {
    const complaintId = decodeURIComponent(complaintDetailMatch[1]);
    return mockResponse({
      success: true,
      data: {
        complaint: {
          id: complaintId,
          complaintNumber: "CMP-2026-0042",
          title: "Hostel water shortage",
          description:
            "No running water in the CSE hostel block since morning. Students have been carrying buckets from the mess.",
          category: "facility",
          categoryLabel: "Facility / Maintenance",
          status: "in_progress",
          severity: "high",
          currentOwnerRole: "hod",
          raised_by_user_id: "std-1",
          raisedByName: "Aarav Sharma",
          created_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
          slaDeadline: new Date(Date.now() + 86_400_000).toISOString(),
        },
        tasks: [],
        attachments: [],
        feedback: null,
        timeline: [
          { id: "t1", action: "created", actorName: "Aarav Sharma", at: new Date(Date.now() - 2 * 86_400_000).toISOString() },
          { id: "t2", action: "acknowledged", actorName: "Hostel Office", at: new Date(Date.now() - 86_400_000).toISOString() },
        ],
      },
    });
  }

  // ── General data routes: serve from MOCK_DATA, else a safe empty envelope
  //    so the UI renders an empty state instead of crashing on a 500.
  //    The fallback includes the field names components most often iterate
  //    over (items, events, categories, followedCategories, predictions) so
  //    that an unknown route never hands back a `data` missing those keys —
  //    which is what caused `for (const ev of events)` to throw on
  //    `undefined` in UnifiedCampusCalendar. ──
  const cleanPath = path.split("?")[0];
  // Campus-people presence (exec dashboard infographic source). Kept INLINE in
  // the catch-all body (not a separate const / not the shared MOCK_DATA corpus)
  // so EVERY compiled copy of this catch-all produces it — Turbopack can split
  // a module-level mock map into a chunk the live page doesn't load, leaving
  // the catch-all's view of the corpus empty.
  if (cleanPath === "/api/admin/presence") {
    return mockResponse({
      success: true,
      data: {
        byBranch: [
          { key: "CSE", label: "CSE", inside: 24, outside: 6, unknown: 1, total: 31 },
          { key: "IT", label: "IT", inside: 19, outside: 8, unknown: 2, total: 29 },
          { key: "ECE", label: "ECE", inside: 22, outside: 5, unknown: 0, total: 27 },
          { key: "EEE", label: "EEE", inside: 16, outside: 9, unknown: 3, total: 28 },
        ],
        byHostelBlock: [
          { key: "BOYS-2", label: "BOYS-2", inside: 28, outside: 7, unknown: 0, total: 35 },
          { key: "GIRLS-1", label: "GIRLS-1", inside: 24, outside: 5, unknown: 1, total: 30 },
          { key: "day_scholar", label: "Day scholar", inside: 29, outside: 16, unknown: 5, total: 50 },
        ],
        totals: { inside: 81, outside: 28, unknown: 6, total: 115 },
        people: [
          { id: "std-1", name: "Aarav Mehta", unique_id: "2711201", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "BOYS-2", campus_state: "IN", in_class_today: true, is_hostel_student: true },
          { id: "std-2", name: "Priya Sharma", unique_id: "2711203", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "GIRLS-1", campus_state: "IN", in_class_today: false, is_hostel_student: true },
          { id: "std-3", name: "Rohan Iyer", unique_id: "2711202", role: "student", branch_key: "IT", branch_label: "IT", hostel_block: "BOYS-2", campus_state: "IN", in_class_today: true, is_hostel_student: true },
          { id: "std-4", name: "Meera Pillai", unique_id: "2711204", role: "student", branch_key: "ECE", branch_label: "ECE", hostel_block: null, campus_state: "OUT", in_class_today: false, is_hostel_student: false },
          { id: "std-5", name: "Kabir Singh", unique_id: "2711211", role: "student", branch_key: "EEE", branch_label: "EEE", hostel_block: "BOYS-2", campus_state: "OUT", in_class_today: false, is_hostel_student: true },
          { id: "std-6", name: "Ananya Rao", unique_id: "2711212", role: "student", branch_key: "CSE", branch_label: "CSE", hostel_block: "GIRLS-1", campus_state: "IN", in_class_today: true, is_hostel_student: true },
          { id: "f-1", name: "Dr. N. Reddy", unique_id: "FAC-104", role: "faculty", branch_key: "CSE", branch_label: "CSE", hostel_block: null, campus_state: "IN", in_class_today: true, is_hostel_student: false },
          { id: "s-1", name: "Ravi Kumar", unique_id: "STF-220", role: "staff", branch_key: "IT", branch_label: "IT", hostel_block: null, campus_state: "OUT", in_class_today: false, is_hostel_student: false },
        ],
        atRisk: {
          in_hostel_not_in_class: [
            { id: "std-2", name: "Priya Sharma", unique_id: "2711203", branch: "CSE", hostel_block: "GIRLS-1" },
          ],
          out_no_checkin: [
            { id: "std-5", name: "Kabir Singh", unique_id: "2711211", branch: "EEE", hostel_block: "BOYS-2" },
          ],
          counts: { in_hostel_not_in_class: 1, out_no_checkin: 1 },
        },
        generated_at: "2026-12-09T09:00:00.000Z",
      },
    });
  }
  const hit = MOCK_DATA[cleanPath];
  if (hit) return mockResponse(hit);
  return mockResponse({
    success: true,
    data: {
      items: [],
      count: 0,
      events: [],
      categories: [],
      followedCategories: [],
      predictions: [],
      trend: "stable",
    },
  });
}

export function installMockFetch(): { active: boolean } {
  if (installed) return { active: isMockMode() };
  if (typeof window === "undefined") return { active: false };
  if (!isMockMode()) return { active: false };

  const original = window.fetch.bind(window) as Handler;
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const mock = handleMock(input, init);
    if (mock) return Promise.resolve(mock);
    return original(input, init);
  }) as typeof fetch;
  installed = true;
  // eslint-disable-next-line no-console
  console.info("[mock] frontend-independence active: /api/* served from in-memory corpus");
  return { active: true };
}

export function uninstallMockFetch(): void {
  // Best-effort restore. The real fetch is captured on install; without
  // storing it we rely on the page being fresh. Kept as a no-op hook so the
  // install/uninstall contract is symmetric and testable.
  installed = false;
}
