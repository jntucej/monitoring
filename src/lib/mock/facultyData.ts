// Faculty-role mock fixtures (FAC-01).
//
// Deterministic, closed corpus for the dev-only fetch shim. Shapes mirror
// the live API responses so the faculty UI renders real-looking data without
// a backend. No PII; names/roll numbers are synthetic.
//
// These are consumed via MOCK_DATA in src/lib/mock/data.ts. They are dev-only
// and NEVER reach production (mock mode hard-gates on NODE_ENV).

// ── Gatekeeper state ────────────────────────────────────────────────────
// Backs useFacultyGatekeeper() → all 6 subpages read from here.
// Deterministic percentages: 82%, 91%, 74%, 88% → 1 at-risk (< 75%).

export const FACULTY_GATEKEEPER_MOCK = {
  "/api/faculty/state/gatekeeper": {
    success: true,
    data: {
      identity: { name: "Dr. A. Faculty", role: "faculty" },
      leaveDelegate: {
        active: false,
        delegateLabel: null,
        window: null,
      },
      llmCircuitOpen: false,
      registerLocks: [
        {
          classId: "c0ffee00-0000-4c5e-a111-000000000001",
          classLabel: "CSE-3A",
          periodLabel: "Nov 16 – Nov 30 Fortnight",
          lockStatus: "OPEN",
          amendmentCount: 0,
          totalPeriods: 20,
          midTermBonusApplied: false,
        },
        {
          classId: "c0ffee00-0000-4c5e-a111-000000000002",
          classLabel: "CSE-3B",
          periodLabel: "Nov 01 – Nov 15 Fortnight",
          lockStatus: "LOCKED",
          amendmentCount: 1,
          totalPeriods: 20,
          midTermBonusApplied: true,
        },
      ],
      cieMarks: [
        {
          studentId: "s1",
          roll: "C20240001",
          name: "Aarav Mehta",
          scores: { "MID-1": 18, "ASSIGN": 8, "LAB": 7 },
          totalMax: 50,
          total: 33,
          passPct: 66,
          absent: false,
        },
        {
          studentId: "s2",
          roll: "C20240002",
          name: "Diya Nair",
          scores: { "MID-1": 21, "ASSIGN": 9, "LAB": 8 },
          totalMax: 50,
          total: 38,
          passPct: 76,
          absent: false,
        },
        {
          studentId: "s3",
          roll: "C20240103",
          name: "Rohan Iyer",
          scores: { "MID-1": 15, "ASSIGN": 5, "LAB": 6 },
          totalMax: 50,
          total: 26,
          passPct: 52,
          absent: false,
        },
      ],
      knowledgeGaps: [
        {
          clusterId: "kg-1",
          topic: "DBMS Normalization",
          question: "Can you explain BCNF vs 3NF with an example from our lecture?",
          abstentionCount: 4,
          status: "OPEN",
          sectionTag: "CSE-3A",
        },
        {
          clusterId: "kg-2",
          topic: "Graph Algorithms",
          question: "Why does Dijkstra's algorithm fail on negative weights?",
          abstentionCount: 3,
          status: "OPEN",
          sectionTag: "CSE-3B",
        },
      ],
      privateVault: [
        {
          disputeId: "pv-1",
          roll: "C20240001",
          name: "Aarav Mehta",
          category: "marks_dispute",
          question: "[PRIVATE:marks_dispute] Mid-1 score looks wrong — please verify",
          dueAt: "2026-12-05T18:00:00Z",
          slaHours: 12,
          amendmentReady: true,
        },
        {
          disputeId: "pv-2",
          roll: "C20240002",
          name: "Diya Nair",
          category: "medical",
          question: "[PRIVATE:medical] Absent for 2 days due to fever — please note",
          dueAt: "2026-12-06T09:00:00Z",
          slaHours: 24,
          amendmentReady: false,
        },
      ],
      mentees: [
        {
          studentId: "s1",
          roll: "C20240001",
          name: "Aarav Mehta",
          regStatus: "ACTIVE",
          attendancePct: 82,
          sgpa: 7.8,
          atRisk: false,
        },
        {
          studentId: "s2",
          roll: "C20240002",
          name: "Diya Nair",
          regStatus: "ACTIVE",
          attendancePct: 91,
          sgpa: 8.4,
          atRisk: false,
        },
        {
          studentId: "s3",
          roll: "C20240103",
          name: "Rohan Iyer",
          regStatus: "PENDING",
          attendancePct: 72,
          sgpa: 6.1,
          atRisk: true,
        },
      ],
      outbox: [
        {
          id: "ob-1",
          eventType: "CIE_MARKS_FROZEN",
          status: "RELAYED",
          createdAt: "2026-11-30T14:00:00Z",
        },
        {
          id: "ob-2",
          eventType: "ATTENDANCE_LOCKED",
          status: "PENDING",
          createdAt: "2026-12-01T09:30:00Z",
        },
      ],
    },
  },
};

// ── My-classes (the multi-class / multi-subject teaching scope) ──────────
// Backs useMyClassesFocus() → the ClassFocusSwitcher options + subject pills.

export const FACULTY_MY_CLASSES_MOCK = {
  "/api/faculty/my-classes": {
    success: true,
    data: {
      classes: [
        {
          id: "c0ffee00-0000-4c5e-a111-000000000001",
          departmentId: "cse",
          year: 3,
          section: "A",
          name: "CSE-3A",
          subjectCodes: ["DBMS", "DSA", "OS"],
          classTeacherId: "u-faculty",
          roomNumber: "B-101",
          capacity: 35,
          isActive: true,
        },
        {
          id: "c0ffee00-0000-4c5e-a111-000000000002",
          departmentId: "cse",
          year: 3,
          section: "B",
          name: "CSE-3B",
          subjectCodes: ["DBMS", "CSE"],
          classTeacherId: null,
          roomNumber: "B-102",
          capacity: 35,
          isActive: true,
        },
        {
          id: "c0ffee00-0000-4c5e-a111-000000000003",
          departmentId: "ece",
          year: 4,
          section: "A",
          name: "ECE-4A",
          subjectCodes: ["VLSI"],
          classTeacherId: "u-faculty",
          roomNumber: "E-201",
          capacity: 30,
          isActive: true,
        },
      ],
    },
  },
};

// ── Study materials (upload + manage feed) ────────────────────────────────

export const FACULTY_STUDY_MATERIALS_MOCK = {
  "/api/faculty/study-materials": {
    success: true,
    data: {
      materials: [
        {
          id: "sm-1",
          class_id: "c0ffee00-0000-4c5e-a111-000000000001",
          subject_code: "DBMS",
          title: "Week 4 — Normalization & Dependencies",
          description: "BCNF vs 3NF, FD notation, decomposition slides.",
          file_url: "https://lms.cej.edu/slides/dbms-wk4.pdf",
          faculty_name: "Dr. A. Faculty",
          created_at: "2026-12-03T08:00:00Z",
        },
        {
          id: "sm-2",
          class_id: "c0ffee00-0000-4c5e-a111-000000000001",
          subject_code: "DSA",
          title: "Graph Algorithms — Lecture 12",
          description: "Dijkstra, Bellman-Ford, topological sort worked examples.",
          file_url: "https://lms.cej.edu/slides/dsa-graphs.pdf",
          faculty_name: "Dr. A. Faculty",
          created_at: "2026-12-02T08:00:00Z",
        },
        {
          id: "sm-3",
          class_id: "c0ffee00-0000-4c5e-a111-000000000002",
          subject_code: "DBMS",
          title: "CSE-3B DBMS — Concurrency Control",
          description: "2PL, deadlocks, MVCC overview.",
          file_url: "https://lms.cej.edu/slides/dbms-concurrency.pdf",
          faculty_name: "Dr. A. Faculty",
          created_at: "2026-12-01T08:00:00Z",
        },
      ],
    },
  },
};

// ── Class-session review summary (student ratings) ────────────────────────

export const FACULTY_REVIEWS_MOCK = {
  "/api/class-sessions/reviews/summary": {
    success: true,
    data: {
      facultyId: "u-faculty",
      total: 42,
      averageRating: 4.3,
      byRating: { "5": 28, "4": 9, "3": 3, "2": 1, "1": 1 },
      bySession: [
        { sessionId: "sess-1", sessionDate: "2026-12-03", period: 1, count: 12, avg: 4.6 },
        { sessionId: "sess-2", sessionDate: "2026-12-03", period: 2, count: 9, avg: 4.1 },
        { sessionId: "sess-3", sessionDate: "2026-12-02", period: 1, count: 7, avg: 4.2 },
      ],
    },
  },
};

// ── Today's confirmations (next-class quick-action on the schedule page) ──

export const FACULTY_TODAY_CONFIRMATIONS_MOCK = {
  "/api/class-sessions/confirmations/today": {
    success: true,
    data: {
      sessions: [
        {
          sessionId: "sess-t1",
          classId: "c0ffee00-0000-4c5e-a111-000000000001",
          className: "CSE-3A",
          subjectCode: "DBMS",
          periodNo: 1,
          sessionDate: "2026-12-04",
          startTime: "09:00",
          hall: "B-101",
          confirmationState: "PENDING",
        },
        {
          sessionId: "sess-t2",
          classId: "c0ffee00-0000-4c5e-a111-000000000002",
          className: "CSE-3B",
          subjectCode: "CSE",
          periodNo: 2,
          sessionDate: "2026-12-04",
          startTime: "10:15",
          hall: "B-102",
          confirmationState: "CONFIRMED",
        },
      ],
      pendingToday: 1,
      canConfirmAll: true,
    },
  },
};

// ── Self-facing profile (identity + teaching load + achievements) ─────────

export const FACULTY_PROFILE_MOCK = {
  "/api/faculty/profile": {
    success: true,
    data: {
      identity: {
        userId: "u-faculty",
        name: "Dr. A. Faculty",
        email: "faculty@gate.local",
        phone: "+91-9000000111",
        role: "faculty",
        designation: "Professor",
        department: "cse",
        joiningDate: "2019-08-01",
        isHod: false,
      },
      teachingLoad: {
        classes: [
          { classId: "c0ffee00-0000-4c5e-a111-000000000001", label: "CSE-3A", role: "class_teacher", subjects: ["DBMS", "DSA", "OS"] },
          { classId: "c0ffee00-0000-4c5e-a111-000000000002", label: "CSE-3B", role: "subject_faculty", subjects: ["DBMS", "CSE"] },
          { classId: "c0ffee00-0000-4c5e-a111-000000000003", label: "ECE-4A", role: "class_teacher", subjects: ["VLSI"] },
        ],
        totalClasses: 3,
        totalSubjects: 6,
      },
      assignments: [
        { id: "fa-1", classLabel: "CSE-3A", subjectCode: "DBMS", role: "class_teacher", assignedAt: "2025-06-01T00:00:00Z", isActive: true },
        { id: "fa-2", classLabel: "CSE-3A", subjectCode: "DSA", role: "subject_faculty", assignedAt: "2025-06-01T00:00:00Z", isActive: true },
        { id: "fa-3", classLabel: "CSE-3A", subjectCode: "OS", role: "subject_faculty", assignedAt: "2025-09-01T00:00:00Z", isActive: true },
        { id: "fa-4", classLabel: "CSE-3B", subjectCode: "CSE", role: "subject_faculty", assignedAt: "2026-01-10T00:00:00Z", isActive: true },
        { id: "fa-5", classLabel: "CSE-2A", subjectCode: "DBMS", role: "subject_faculty", assignedAt: "2024-06-01T00:00:00Z", isActive: false },
      ],
      achievements: {
        reviewAverage: 4.3,
        reviewCount: 42,
        menteesAdvised: 3,
        knowledgeGapsClosed: 2,
        materialsPublished: 3,
      },
    },
  },
};

// ── Catalog: faculty gatekeeper layer ─────────────────────────────────────
// Backs useCatalog() → FacultyShell nav + all policy thresholds.

export const FACULTY_CATALOG_MOCK = {
  "/api/config/catalog": {
    success: true,
    data: {
      departments: [
        { code: "CSE", name: "Computer Science & Engineering", count: 3 },
        { code: "ECE", name: "Electronics & Communication", count: 0 },
        { code: "ME", name: "Mechanical Engineering", count: 0 },
      ],
      hostelBlocks: [
        { code: "BH-12", name: "Boys Hostel 12", count: 120 },
        { code: "BH-13", name: "Boys Hostel 13", count: 100 },
      ],
      yearSections: [
        { year: 3, section: "A" },
        { year: 3, section: "B" },
        { year: 4, section: "A" },
      ],
      gates: [
        { code: "MG", name: "Main Gate" },
        { code: "NG", name: "North Gate" },
        { code: "VG", name: "Visitor Gate" },
      ],
      passTypes: [
        { code: "OUT", name: "Outing Pass", requiresApproval: true, approvalFlow: "warden" },
        { code: "IN", name: "Entry Pass", requiresApproval: true, approvalFlow: "warden" },
      ],
      roles: [
        { code: "faculty", name: "Faculty" },
        { code: "hod", name: "Head of Department" },
        { code: "principal", name: "Principal" },
        { code: "admin", name: "Administrator" },
      ],
      complaintCategories: [
        { code: "technical", name: "Technical Issue" },
        { code: "complaint", name: "General Complaint" },
      ],
      orgUnits: [],
      facilities: [],
      activeRegulations: [],
      workflowSchemas: [],
      formSchemas: [],
      examEligibility: {
        minPct: 75,
        condonationPct: 65,
        absents: 2,
      },
      routingPolicies: [],
      governanceMatrix: [],
      retentionRules: [],
      spatialPolicies: [],
      programBlueprints: [],
      subjectEquivalency: [],
      lifecyclePlaybooks: [],
      integrationAdapters: [],
      facultyGatekeeper: {
        nav: [
          { key: "gauge", label: "Workbench", icon: "gauge", href: "/faculty" },
          { key: "clipboard", label: "Attendance", icon: "clipboard", href: "/faculty/attendance" },
          { key: "list", label: "Evaluations", icon: "list", href: "/faculty/evaluations" },
          { key: "users", label: "Mentees", icon: "users", href: "/faculty/mentees" },
          { key: "shield", label: "Bridge", icon: "shield", href: "/faculty/bridge" },
          { key: "calendar", label: "Schedule", icon: "calendar", href: "/faculty/schedule" },
          { key: "user", label: "Profile", icon: "user", href: "/faculty/profile" },
        ],
        attendancePolicy: {
          minCiePct: 75,
          midTermBonusPeriods: 2,
          condonationPct: 65,
          absentSentinel: -1,
          passCiePct: 40,
        },
        evaluationSchema: {
          theory: {
            components: [
              { key: "MID-1", label: "Mid-Sem 1", maxMarks: 30 },
              { key: "ASSIGN", label: "Assignments", maxMarks: 15 },
              { key: "LAB", label: "Lab Internal", maxMarks: 5 },
            ],
          },
          lab: {
            components: [
              { key: "DAYTO", label: "Day-to-Day", maxMarks: 10 },
              { key: "LABINT", label: "Lab Internal", maxMarks: 5 },
            ],
          },
        },
        routing: {
          privateOnlyCategories: ["medical", "disciplinary", "fees", "marks_dispute"],
          slaTimeoutHours: 48,
          abstentionClusterThreshold: 3,
          escalationChain: ["hod", "principal", "oie"],
        },
        llmCircuitOpen: false,
        formSchemas: [
          {
            key: "attendance_amendment",
            name: "Attendance Amendment",
            jsonSchema: {
              type: "object",
              properties: {
                classId: { type: "string" },
                date: { type: "string" },
                studentRoll: { type: "string" },
                reason: { type: "string" },
              },
              required: ["classId", "date", "studentRoll", "reason"],
            },
            uiSchema: {},
          },
          {
            key: "class_reschedule",
            name: "Class Reschedule / Makeup",
            jsonSchema: {
              type: "object",
              properties: {
                classId: { type: "string" },
                oldSlot: { type: "string" },
                newSlot: { type: "string" },
                reason: { type: "string" },
                telegramEligible: { type: "boolean" },
              },
              required: ["classId", "oldSlot", "newSlot", "reason"],
            },
            uiSchema: {},
          },
          {
            key: "lab_swap",
            name: "Lab Slot Swap",
            jsonSchema: {
              type: "object",
              properties: {
                labSlot: { type: "string" },
                swapWith: { type: "string" },
                reason: { type: "string" },
                telegramEligible: { type: "boolean" },
              },
              required: ["labSlot", "swapWith", "reason"],
            },
            uiSchema: {},
          },
          {
            key: "leave_delegation",
            name: "Leave Delegation",
            jsonSchema: {
              type: "object",
              properties: {
                delegateLabel: { type: "string" },
                windowStart: { type: "string" },
                windowEnd: { type: "string" },
                notes: { type: "string" },
              },
              required: ["delegateLabel", "windowStart", "windowEnd"],
            },
            uiSchema: {},
          },
          {
            key: "faculty_grievance",
            name: "Faculty Grievance",
            jsonSchema: {
              type: "object",
              properties: {
                category: { type: "string", enum: ["faculty", "staff", "student"] },
                title: { type: "string" },
                description: { type: "string" },
                priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
              },
              required: ["category", "title", "description", "priority"],
            },
            uiSchema: {},
          },
        ],
      },
      generated_at: "2026-12-04T00:00:00Z",
    },
  },
};

// ── Marks entry (mock) ────────────────────────────────────────────────────
// Mirrors the /api/faculty/marks response contract so the marks page can be
// exercised without a database. Student ids match MOCK_ROSTER in fetchShim.

export const FACULTY_MARKS_MOCK = {
  "/api/faculty/marks": {
    success: true,
    data: {
      marks: [
        { id: "m-1", student_id: "s1", roll: "C20240001", name: "Aarav Mehta", subject_code: "DS", exam_type: "INTERNAL", academic_year: 2027, term: "MID-1", max_marks: 30, score: 27, status: "DRAFT" },
        { id: "m-2", student_id: "s2", roll: "C20240002", name: "Diya Nair", subject_code: "DS", exam_type: "INTERNAL", academic_year: 2027, term: "MID-1", max_marks: 30, score: 24, status: "DRAFT" },
        { id: "m-3", student_id: "s3", roll: "C20240003", name: "Rohan Iyer", subject_code: "DS", exam_type: "INTERNAL", academic_year: 2027, term: "MID-1", max_marks: 30, score: 18, status: "DRAFT" },
      ],
    },
  },
};

// ── Assignments (mock) ────────────────────────────────────────────────────

export const FACULTY_ASSIGNMENTS_MOCK = {
  "/api/faculty/assignments": {
    success: true,
    data: {
      assignments: [
        { id: "a-1", class_id: "c0ffee00-0000-4c5e-a111-000000000001", title: "Graph algorithms worksheet", description: "Dijkstra + Bellman-Ford practice set", due_at: "2026-12-18T18:00:00Z", max_score: "10", status: "OPEN", submissions: "27" },
        { id: "a-2", class_id: "c0ffee00-0000-4c5e-a111-000000000002", title: "Normalization exercise", description: "BCNF decomposition", due_at: "2026-12-10T18:00:00Z", max_score: "20", status: "GRADED", submissions: "31" },
      ],
      myClasses: ["c0ffee00-0000-4c5e-a111-000000000001", "c0ffee00-0000-4c5e-a111-000000000002"],
    },
  },
};

// ── Internal exam proposals (mock) ────────────────────────────────────────

export const FACULTY_INTERNAL_EXAMS_MOCK = {
  "/api/faculty/internal-exam/propose": {
    success: true,
    data: {
      proposals: [
        { id: "iep-1", class_id: "c0ffee00-0000-4c5e-a111-000000000001", class_label: "CSE-3A", subject_code: "DS", proposed_date: "2026-12-22", status: "PROPOSED", notes: "Lab 2 free after 11:00", created_at: "2026-12-04T09:00:00Z" },
        { id: "iep-2", class_id: "c0ffee00-0000-4c5e-a111-000000000002", class_label: "CSE-3B", subject_code: "DBMS", proposed_date: "2026-12-19", status: "APPROVED", notes: null, created_at: "2026-12-02T09:00:00Z" },
      ],
    },
  },
};
