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

type Handler = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let installed = false;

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

  // ── Mock mutations: any non-GET/HEAD write to a known route returns a
  //    per-route success envelope so forms don't 405 in dev. The payload is a
  //    synthetic ack — never a real DB write (mock mode is dev-only + gated).
  //    Unknown write routes get a generic { success: true, data: { id } }
  //    ack so the UI's generic "saved" path resolves too.
  if (method !== "GET" && method !== "HEAD") {
    const cleanPath = path.split("?")[0];
    const mutationAck = mockMutation(cleanPath, method, init?.body as BodyInit | string | null);
    if (mutationAck) return mutationAck;
    // Generic catch-all for write routes not in the switch above.
    return mockResponse({ success: true, data: { id: `mock-${Date.now()}`, acknowledged: true } });
  }

  // ── Per-route mock mutation acks. Dev-only: returns a synthetic success
//    envelope for writes so forms resolve instead of 405. Never touches a DB.
//    Unknown routes fall through to the generic mutation ack below.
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
        deptSummary: { sections: [], totalStudents: 0, eligibility: { eligible: 0, condonationRequired: 0, detained: 0, total: 0, hasAttendanceData: false } },
        courseOfferings: [],
        countersignQueue: [],
        facultyRoster: [],
        approvals: { labSwaps: 0, classReschedules: 0, leaveDelegations: 0 },
        authorityBridge: { slaQueue: [], knowledgeGaps: [], privateVault: [], oieEscalations: [], circulars: [], escalationChain: [] },
        committees: { iqacEntries: 0, boEntries: 0, drcEntries: 0, examResultVerification: { pending: false } },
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
    return mockResponse({
      success: true,
      data: {
        schedule: [
          { id: "s1", subject: "Data Structures", section: "CSE-A", room: "101", startsAt: "09:00", endsAt: "10:00", marked: true, dayOfWeek: 1, periodNumber: 1, facultyName: "Dr. A. Faculty", attendanceCount: 42, totalStudents: 50, completionStatus: "completed", reviewRating: 4.5, reviewCompleted: true },
          { id: "s2", subject: "Operating Systems", section: "CSE-A", room: "102", startsAt: "10:00", endsAt: "11:00", marked: false, dayOfWeek: 1, periodNumber: 2, facultyName: "Dr. A. Faculty", attendanceCount: 38, totalStudents: 50, completionStatus: "completed", reviewRating: 4.2, reviewCompleted: false },
          { id: "s3", subject: "Database Systems", section: "CSE-B", room: "103", startsAt: "11:00", endsAt: "12:00", marked: true, dayOfWeek: 2, periodNumber: 3, facultyName: "Dr. B. Faculty", attendanceCount: 45, totalStudents: 55, completionStatus: "scheduled", reviewRating: null, reviewCompleted: false },
          { id: "s4", subject: "Computer Networks", section: "CSE-B", room: "104", startsAt: "09:00", endsAt: "10:00", marked: false, dayOfWeek: 3, periodNumber: 1, facultyName: "Dr. B. Faculty", attendanceCount: 0, totalStudents: 55, completionStatus: "scheduled", reviewRating: null, reviewCompleted: false },
          { id: "s5", subject: "Data Structures", section: "CSE-A", room: "101", startsAt: "09:00", endsAt: "10:00", marked: true, dayOfWeek: 3, periodNumber: 1, facultyName: "Dr. A. Faculty", attendanceCount: 42, totalStudents: 50, completionStatus: "completed", reviewRating: 4.6, reviewCompleted: true },
          { id: "s6", subject: "Data Structures", section: "CSE-A", room: "101", startsAt: "10:00", endsAt: "11:00", marked: true, dayOfWeek: 3, periodNumber: 2, facultyName: "Dr. A. Faculty", attendanceCount: 44, totalStudents: 50, completionStatus: "completed", reviewRating: 4.4, reviewCompleted: true },
          { id: "s7", subject: "Database Systems", section: "CSE-B", room: "103", startsAt: "11:00", endsAt: "12:00", marked: false, dayOfWeek: 3, periodNumber: 3, facultyName: "Dr. B. Faculty", attendanceCount: 48, totalStudents: 55, completionStatus: "completed", reviewRating: 4.1, reviewCompleted: true },
          { id: "s8", subject: "Computer Networks", section: "CSE-B", room: "104", startsAt: "09:00", endsAt: "10:00", marked: false, dayOfWeek: 4, periodNumber: 1, facultyName: "Dr. B. Faculty", attendanceCount: 50, totalStudents: 55, completionStatus: "scheduled", reviewRating: null, reviewCompleted: false },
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

  // ── Stopped students list ──
  const stoppedPath = path.split("?")[0];
  if (stoppedPath === "/api/students" && String(method) === "GET") {
    const qs = path.split("?")[1] ?? "";
    const hasSusp = qs.includes("SUSPENDED");
    return mockResponse({
      success: true,
      data: hasSusp ? [
        { id: "std-1", name: "Aarav", roll: "2711201", section: "A", year: 2, department: "CSE", hostelBlock: "BOYS-2", status: "SUSPENDED" },
        { id: "std-2", name: "Priya", roll: "2711203", section: "A", year: 2, department: "CSE", hostelBlock: "GIRLS-1", status: "SUSPENDED" },
      ] : [
        { id: "std-1", name: "Aarav", roll: "2711201", section: "A", year: 2, department: "CSE", hostelBlock: "BOYS-2", status: "SUSPENDED" },
        { id: "std-3", name: "Rohan", roll: "2711202", section: "A", year: 2, department: "CSE", hostelBlock: "BOYS-2", status: "ACTIVE" },
      ],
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
    return mockResponse({
      success: true,
      data: [
        { id: "mock-class-1", departmentId: "cse", year: 2, section: "A", name: "Data Structures – CSE A", classTeacherId: null, roomNumber: "101", capacity: 60, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: "mock-class-2", departmentId: "cse", year: 2, section: "B", name: "Operating Systems – CSE B", classTeacherId: null, roomNumber: "102", capacity: 60, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ],
    });
  }
  const clsMatch = repPath.match(/^\/api\/classes\/([^/]+)\/?$/);
  if (clsMatch && String(method) === "GET") {
    return mockResponse({
      success: true,
      data: { id: clsMatch[1], departmentId: "cse", year: 2, section: "A", name: "Data Structures – CSE A", classTeacherId: null, roomNumber: "101", capacity: 60, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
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

  // ── General data routes: serve from MOCK_DATA, else a safe empty envelope
  //    so the UI renders an empty state instead of crashing on a 500.
  //    The fallback includes the field names components most often iterate
  //    over (items, events, categories, followedCategories, predictions) so
  //    that an unknown route never hands back a `data` missing those keys —
  //    which is what caused `for (const ev of events)` to throw on
  //    `undefined` in UnifiedCampusCalendar. ──
  const cleanPath = path.split("?")[0];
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
