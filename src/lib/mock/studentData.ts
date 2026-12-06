// Student-role mock fixtures (STU-04).
//
// Deterministic, closed corpus for the dev-only fetch shim. Shapes mirror
// the live API responses so the student UI renders real-looking data without
// a backend. No PII; names/roll numbers are synthetic.
//
// These are consumed via MOCK_DATA in src/lib/mock/data.ts. They are dev-only
// and NEVER reach production (mock mode hard-gates on NODE_ENV).

export const STUDENT_MOCK = {
  // GET /api/profile — the personal profile panel reads this. Without an
  // explicit mock it falls to the catch-all (empty envelope) and the panel's
  // profile.name was undefined → "Cannot read ... 'split'" crash. Now the
  // mock returns a full profile so the panel renders real data.
  "/api/profile": {
    success: true,
    data: {
      id: "u-student",
      name: "Student One",
      email: "student@gate.local",
      phone: "+91 90000 00000",
      role: "student",
      status: "ACTIVE",
      uniqueId: "27112faa",
      photoUrl: null,
      departmentId: "cse",
      studentDetails: { roll: "C20240001", year: 3, section: "A", hostel_block: "BH-12", room_number: "12" },
      employeeDetails: null,
    },
  },

  // ── BFF aggregator: the dashboard's single source of truth ──────────────
  "/api/hub/student": {
    success: true,
    data: {
      persona: "hosteller",
      profile: { roll: "C20240001", hostelBlock: "BH-12", year: 3, section: "A" },
      attendance: { present: 78, total: 84 },
      recentPasses: [
        {
          ticket: "OUT-2026-0451",
          reason: "Outing – family function",
          status: "ACTIVE",
          expected_return_at: "2026-12-05T20:00:00Z",
        },
      ],
      assignments: [
        { title: "DBMS assignment 3", due_at: "2026-12-06T23:59:00Z", status: "PENDING" },
        { title: "CSE lab report", due_at: "2026-12-09T23:59:00Z", status: "PENDING" },
        { title: "Maths quiz 2", due_at: "2026-12-03T12:00:00Z", status: "SUBMITTED" },
      ],
      activeLockdowns: [
        {
          scope_type: "campus",
          direction: "entry",
          public_message: "Campus closed for annual sports day 09:00–17:00",
          expires_at: "2026-12-05T17:00:00Z",
        },
      ],
      partialErrors: [],
    },
  },

  // ── Catalog: institutional policy-as-data (thresholds, form schemas) ───
  "/api/config/catalog": {
    success: true,
    data: {
      departments: [{ code: "CSE", name: "Computer Science & Engineering" }],
      hostelBlocks: [{ code: "BH-12", name: "Boys Hostel 12" }],
      yearSections: [{ year: 3, section: "A" }],
      gates: [{ code: "gate-01", name: "Main Gate" }],
      passTypes: [{ code: "OUTING", name: "Outing Pass", description: "Out-of-hostel leave" }],
      formSchemas: [
        { key: "outing_pass", name: "Outing Pass", jsonSchema: {}, uiSchema: {} },
        { key: "leave_request", name: "Leave Request", jsonSchema: {}, uiSchema: {} },
      ],
      examEligibility: {
        eligibleMinPct: 75,
        condonationMinPct: 65,
        requireFeesPaid: true,
        requireAcademicActive: true,
      },
      // Facilities policy-as-data (curfew time, mess rate, rebate floor).
      // The hosteller dashboard section reads these — zero hardcoded rates.
      facilitiesConfig: {
        messDailyRateInr: 60,
        messRebateMinConsecutiveDays: 3,
        curfewTime: "22:30",
        gateMode: "OPEN",
      },
      routingPolicies: [],
    },
  },

  // ── Single-call student state endpoint ──────────────────────────────────
  "/api/student/state": {
    success: true,
    data: {
      identity: {
        rollNo: "C20240001",
        name: "Aarav Mehta",
        program: "B.Tech CSE",
        regulationId: "JJR23",
        branch: "CSE",
        section: "A",
        semester: 6,
        isResidential: true,
        hostelBlock: "BH-12",
        facultyAdvisor: "Dr. K. Rao",
      },
      academic: {
        attendedClasses: 78,
        totalClasses: 84,
        aggregatePct: 81.2,
        hallTicketStatus: "ELIGIBLE",
        duesBalanceInr: 0,
        disciplinaryClearance: true,
        activeCondonation: false,
        condonationRemedyAvailable: false,
        hasAttendanceData: true,
      },
      gate: {
        campusStatus: "INSIDE",
        activePass: {
          id: "OUT-2026-0451",
          reason: "Outing – family function",
          from: "2026-12-04T08:00:00Z",
          to: "2026-12-05T20:00:00Z",
          status: "ACTIVE",
          qrCode: "C20240001-OUT-0451",
          approvalStep: 2,
          approvalTotal: 3,
          deadlineWatchDueAt: "2026-12-05T20:00:00Z",
        },
        anomalyTag: null,
      },
      scope: {
        hostelResident: true,
        messMember: true,
        messTokenAvailable: true,
        isDayScholar: false,
        presence: "in_hostel",
      },
    },
  },

  // ── Legacy dashboard BFF ────────────────────────────────────────────────
  "/api/student/dashboard": {
    success: true,
    data: {
      widgets: {
        curfew: { today: { score: 100, onTime: 4, late: 0 }, thirtyDayAvg: 98 },
        guardian: { linked: true, name: "R. Mehta", relationship: "Father" },
        myQr: { available: true, lastIssuedAt: "2026-12-04T06:00:00Z" },
        todayClasses: 4,
        attendanceToday: "PRESENT",
      },
      // Live payload the dashboard page reads directly (curfew / monthly /
      // activePasses / lastScan / attendance.upcoming). Without these the
      // LivePresenceStrip + HostellerSection render "no data".
      curfew: {
        today: { score: 98, onTime: 4, late: 0, violations: 0 },
        thirtyDayAvg: 97,
        thirtyDayLate: 1,
        trend: "up",
      },
      monthly: {
        yearMonth: "2026-12",
        total: 3,
        daily: 1,
        home: 1,
        daypass: 0,
        night: 1,
        minutesOut: 480,
      },
      activePasses: [
        {
          id: "gp-1",
          reason: "Outing – family function",
          from: "2026-12-04T08:00:00Z",
          to: "2026-12-05T20:00:00Z",
          status: "APPROVED",
          qrCode: "C20240001-OUT-0451",
        },
      ],
      lastScan: {
        direction: "IN",
        gateName: "Main Gate",
        reason: "Morning entry",
        timestamp: "2026-12-04T08:12:00Z",
      },
      attendance: {
        pct: 90,
        total: 20,
        present: 18,
        absent: 2,
        unmarked: 0,
        lastMonthPct: 88,
        delta: 2,
        upcoming: [
          {
            date: "2026-12-04",
            subject: "DBMS",
            faculty: "Dr. K. Rao",
            timeIn: "09:00",
            timeOut: "10:00",
          },
        ],
      },
    },
  },

  // ── Mess token (daily + event) ─────────────────────────────────────────
  "/api/mess/my-token": {
    success: true,
    data: {
      mealTokens: [
        {
          token_code: "4821",
          meal_date: "2026-12-04",
          meal_type: "LUNCH",
          primary_item: "Rice & Sambar",
          sub_item_labels: ["Dal", "Veg"],
          expires_at: "2026-12-04T14:00:00Z",
          kind: "meal",
        },
      ],
      eventTokens: [
        {
          token_code: null,
          meal_date: "2026-12-06",
          meal_type: "SPECIAL",
          primary_item: "Festive dinner",
          sub_item_labels: [],
          expires_at: "2026-12-06T21:00:00Z",
          kind: "event",
          event_id: "ev-1",
          event_title: "Founders' Day Feast",
        },
      ],
      tokens: [],
      eligibility: null,
    },
  },
  // The live /api/mess/menu shape (messDayId + items[]) is provided near the
  // bottom of this file under the dedicated mess fixtures block. The
  // /api/mess/my-qr fixture stays here for the QR screen.
  "/api/mess/my-qr": {
    success: true,
    data: { qrToken: "C20240001-MESS", available: true, expiresAt: "2026-12-04T23:59:00Z" },
  },
  "/api/mess/preference": {
    success: true,
    data: {
      myPreference: {
        messDayId: "md-20261204",
        primaryItem: "VEG",
        willBePresent: true,
        hostelBlock: "BH-12",
        subItemIds: [],
      },
      menuItems: [
        { id: "mi-1", code: "B1", label: "Upma", isAvailable: true },
        { id: "mi-2", code: "L1", label: "Rice & Sambar", isAvailable: true },
      ],
    },
  },
  "/api/mess/reviews": {
    success: true,
    data: {
      items: [
        { id: "rv-1", review_date: "2026-12-03", meal_type: "LUNCH", satisfaction: "GOOD", comment: "Good food", created_at: "2026-12-03T13:00:00Z" },
      ],
      count: 1,
    },
  },

  "/api/student/session-overview": {
    success: true,
    data: {
      sessions: [
        {
          sessionDate: "2026-12-04",
          periodNo: 1,
          subjectCode: "CS301",
          facultyId: "fac-1",
          facultyName: "Dr. Sharma",
          hall: "LH-101",
          startTime: "09:00:00",
          endTime: "09:50:00",
          dayOfWeek: 5,
          attendanceCount: 42,
          studentPresent: true,
          studentTimeIn: "09:02:00",
          studentTimeOut: "09:48:00",
        },
        {
          sessionDate: "2026-12-04",
          periodNo: 2,
          subjectCode: "CS302",
          facultyId: "fac-2",
          facultyName: "Prof. Verma",
          hall: "LH-102",
          startTime: "10:00:00",
          endTime: "10:50:00",
          dayOfWeek: 5,
          attendanceCount: 38,
          studentPresent: false,
          studentTimeIn: null,
          studentTimeOut: null,
        },
      ],
      summary: { total: 2, present: 1, absent: 1, upcoming: 0 },
    },
  },
  // ── Mess bill + meal opt-out ────────────────────────────────────────────
  "/api/student/mess-bill": {
    success: true,
    data: {
      month: "2026-12",
      mealRateInr: 60,
      totalServed: 12,
      totalAmount: 720,
      cutoffTime: "8:00 AM local time on meal date",
      // Line-item breakdown so the bill record shows WHAT is billed, not just
      // an opaque total. Each item links the mess record to the day it was
      // served (a record node the student can drill into).
      lineItems: [
        { mealDate: "2026-12-01", mealType: "LUNCH", item: "Rice & Sambar", billedInr: 60, rebated: false },
        { mealDate: "2026-12-01", mealType: "DINNER", item: "Chapati", billedInr: 60, rebated: false },
        { mealDate: "2026-12-02", mealType: "LUNCH", item: "Rice & Sambar", billedInr: 60, rebated: false },
        { mealDate: "2026-12-02", mealType: "DINNER", item: "Kheer (special)", billedInr: 90, rebated: false },
        { mealDate: "2026-12-03", mealType: "LUNCH", item: "Rice & Sambar", billedInr: 60, rebated: false },
        { mealDate: "2026-12-03", mealType: "DINNER", item: "Chapati", billedInr: 60, rebated: true, rebateReason: "Opt-out (exam duty)" },
        { mealDate: "2026-12-04", mealType: "LUNCH", item: "Upma", billedInr: 60, rebated: false },
        { mealDate: "2026-12-04", mealType: "DINNER", item: "Chapati", billedInr: 60, rebated: false },
      ],
      rebates: [
        { mealDate: "2026-12-03", mealType: "DINNER", amountInr: 60, reason: "Opt-out (exam duty)" },
      ],
      runningBalanceInr: 660,
    },
  },

  // GET /api/student/meal-opt-out — list the student's opt-out records. The
  // mess-bill page POSTs opt-outs; this lets the record graph link "bill →
  // my opt-outs" so a rebate line item can be traced to the opt-out that caused
  // it (and vice versa).
  "/api/student/meal-opt-out": {
    success: true,
    data: {
      optOuts: [
        {
          id: "opt-1",
          mealDate: "2026-12-03",
          mealType: "DINNER",
          reason: "Opt-out (exam duty)",
          status: "APPLIED",
          rebateAmountInr: 60,
          createdAt: "2026-12-02T15:30:00Z",
        },
      ],
    },
  },

  // /api/student/subject-detail?code=… — per-subject drill-down. The live
  // route reads ?code; the shim strips the query, so this entry serves any
  // subject code the student is bound to. facultyId is non-null so the
  // "View faculty profile →" link resolves to the mocked faculty-profile
  // below and the /student/faculty/[id] route we add.
  "/api/student/subject-detail": {
    success: true,
    data: {
      code: "DBMS",
      name: "Database Management Systems",
      faculty: "Dr. K. Rao",
      facultyId: "f-2",
      totalSessions: 24,
      present: 22,
      absent: 2,
      attendancePct: 92,
      sessions: [
        { sessionDate: "2026-12-04", periodNo: 1, topic: "Normalization", facultyName: "Dr. K. Rao", hall: "B-101", startTime: "09:00:00", endTime: "10:00:00", attendanceCount: 40, studentPresent: true },
        { sessionDate: "2026-12-03", periodNo: 1, topic: "ER Diagrams", facultyName: "Dr. K. Rao", hall: "B-101", startTime: "09:00:00", endTime: "10:00:00", attendanceCount: 38, studentPresent: true },
        { sessionDate: "2026-12-01", periodNo: 1, topic: "SQL Joins", facultyName: "Dr. K. Rao", hall: "B-101", startTime: "09:00:00", endTime: "10:00:00", attendanceCount: 36, studentPresent: false },
      ],
    },
  },

  "/api/student/faculty-profile": {
    success: true,
    data: {
      facultyId: "f-2",
      name: "Dr. K. Rao",
      designation: "Associate Professor",
      department: "CSE",
      email: "k.rao@gate.local",
      subjects: [
        { code: "CSE", name: "Computer Science & Engineering", sessionsThisTerm: 26 },
        { code: "DBMS", name: "Database Management Systems", sessionsThisTerm: 24 },
      ],
      myAttendance: { totalSessions: 26, present: 24, absent: 2, pct: 92 },
      lastSeen: "2026-12-04T09:42:00Z",
      officeHours: "Mon/Wed 14:00–16:00, Office CSE-204",
      actions: [
        { key: "raise-question", label: "Raise a question", to: "/student/class-requests" },
        { key: "view-subject", label: "View CSE sessions", to: "/student/subject/CSE" },
        { key: "back", label: "Back to subject", to: "/student/subject/DBMS" },
      ],
    },
  },

  "/api/student/session-distribution": {
    success: true,
    data: {
      sessions: [
        {
          sessionDate: "2026-12-04",
          periodNo: 1,
          subjectCode: "CS301",
          facultyName: "Dr. Sharma",
          hall: "LH-101",
          startTime: "09:00:00",
          endTime: "09:50:00",
          totalAttended: 42,
          totalAbsent: 8,
          totalEnrolled: 50,
          students: [
            { name: "Akarsh K.", rollNo: "C20240001", present: true, timeIn: "09:02:00", timeOut: "09:48:00" },
            { name: "Bhavya S.", rollNo: "C20240002", present: true, timeIn: "09:00:00", timeOut: "09:45:00" },
            { name: "Chetan R.", rollNo: "C20240003", present: false, timeIn: null, timeOut: null },
          ],
        },
      ],
      summary: { totalSessions: 1, totalPresent: 42, totalAbsent: 8, totalStudents: 50 },
    },
  },

  // ── Academic ────────────────────────────────────────────────────────────
  "/api/student/marks": {
    success: true,
    data: {
      userId: "u-student",
      gradeCard: [
        { subject: "DBMS", examType: "MID", academicYear: 2026, term: "I", maxMarks: 50, score: 41, publishedAt: "2026-11-20T00:00:00Z" },
        { subject: "CSE", examType: "MID", academicYear: 2026, term: "I", maxMarks: 50, score: 45, publishedAt: "2026-11-20T00:00:00Z" },
      ],
      summary: { overallPct: 84, publishedCount: 2, totalScore: 86, totalMax: 100 },
      subjects: [
        { code: "CSE", averagePct: 90, assessments: 1, trend: "flat" },
        { code: "DBMS", averagePct: 82, assessments: 1, trend: "flat" },
      ],
      byExamType: [{ examType: "MID", averagePct: 84, count: 2 }],
    },
  },
  "/api/student/next-exam": {
    success: true,
    data: { date: "2026-12-12", label: "End-semester examinations", subject: null },
  },
  "/api/student/assignments": {
    success: true,
    data: {
      items: [
        { id: "a-1", title: "DBMS assignment 3", dueAt: "2026-12-06T23:59:00Z", myStatus: "PENDING", myMarks: null, maxMarks: 20 },
        { id: "a-2", title: "CSE lab report", dueAt: "2026-12-09T23:59:00Z", myStatus: "PENDING", myMarks: null, maxMarks: 10 },
      ],
      count: 2,
      assignments: [
        { id: "a-1", title: "DBMS assignment 3", dueAt: "2026-12-06T23:59:00Z", myStatus: "PENDING", myMarks: null, maxMarks: 20 },
        { id: "a-2", title: "CSE lab report", dueAt: "2026-12-09T23:59:00Z", myStatus: "PENDING", myMarks: null, maxMarks: 10 },
      ],
    },
  },
  "/api/student/academic-plan": {
    success: true,
    data: { plan: { semester: 6, subjects: ["DBMS", "CSE", "Maths"], totalCredits: 24 } },
  },

  // ── Attendance ──────────────────────────────────────────────────────────
  "/api/student/attendance": {
    success: true,
    data: {
      period: "this-month",
      range: { from: "2026-12-01", to: "2026-12-04" },
      summary: { total: 20, present: 18, absent: 2, unmarked: 0, pct: 90, lastMonthPct: 88, delta: 2 },
      subjects: [
        { classId: "DBMS", present: 5, absent: 1, total: 6, pct: 83, avgTimeMinutes: 40 },
        { classId: "CSE", present: 6, absent: 0, total: 6, pct: 100, avgTimeMinutes: 45 },
      ],
      disputes: [],
      upcoming: [
        { date: "2026-12-05", subject: "DBMS", faculty: "Dr. K. Rao", timeIn: "09:00", timeOut: "10:00" },
      ],
    },
  },
  // The /student/attendance page fetches /attendance/overview, which MUST carry
  // `daily` — the page reads data.daily.length. Without it the page crashes
  // on an undefined property.
  "/api/student/attendance/overview": {
    success: true,
    data: {
      period: "This month",
      range: { from: "2026-12-01", to: "2026-12-04" },
      summary: { present: 18, absent: 2, unmarked: 0, total: 20, pct: 90 },
      prev: { present: 16, absent: 4, total: 20, pct: 80 },
      delta: 10,
      daily: [
        { date: "2026-12-01", status: "PRESENT" },
        { date: "2026-12-02", status: "PRESENT" },
        { date: "2026-12-03", status: "ABSENT" },
        { date: "2026-12-04", status: "PRESENT" },
      ],
      nextClasses: [
        { periodNo: 1, start: "09:00", end: "10:00", hall: "B-101", faculty: "Dr. K. Rao", subject: "DBMS" },
        { periodNo: 2, start: "10:15", end: "11:15", hall: "B-101", faculty: "Dr. S. Iyer", subject: "CSE" },
        { periodNo: 3, start: "11:30", end: "12:30", hall: "Lab-2", faculty: "Dr. S. Iyer", subject: "CSE Lab" },
        { periodNo: 4, start: "14:00", end: "15:00", hall: "B-101", faculty: "Dr. M. Sharma", subject: "Maths" },
        { periodNo: 5, start: "15:15", end: "16:15", hall: "B-101", faculty: "Dr. K. Rao", subject: "DBMS" },
      ],
      flexibleToday: [],
    },
  },
  "/api/student/attendance/threshold": {
    success: true,
    data: {
      present: 78,
      total: 84,
      pct: 93,
      targetPct: 75,
      classesNeededToReach75: 0,
      status: "safe",
      verdict: {
        status: "ELIGIBLE",
        aggregatePct: 93,
        effectiveAttended: 78,
        conductedPeriods: 84,
        hallTicketLocked: false,
        forfeitCieMarks: false,
        safeBunksOrNeeded: 0,
        condonationRemedyAvailable: false,
        activeCondonation: false,
        eligibleMinPct: 75,
      },
      eligibleMinPct: 75,
      condonationMinPct: 65,
    },
  },
  "/api/student/attendance-calendar": {
    success: true,
    data: {
      month: "2026-12",
      days: [
        { date: "2026-12-01", status: "PRESENT", time_in: "08:55", time_out: "17:30", isHoliday: false, holidayReason: null },
        { date: "2026-12-02", status: "PRESENT", time_in: "09:02", time_out: "17:35", isHoliday: false, holidayReason: null },
        { date: "2026-12-03", status: "HOLIDAY", time_in: null, time_out: null, isHoliday: true, holidayReason: "Founders Day" },
        { date: "2026-12-04", status: "PRESENT", time_in: "08:48", time_out: null, isHoliday: false, holidayReason: null },
      ],
      summary: { present: 3, absent: 0, holidays: 1, unmarked: 26, total: 30 },
    },
  },

  // ── Fees & aid ──────────────────────────────────────────────────────────
  "/api/student/fees": {
    success: true,
    data: {
      userId: "u-student",
      totalDue: 15000,
      totalAid: 0,
      netDue: 15000,
      items: [
        { id: "fee-1", feeType: "Tuition (Sem 6)", amount: 25000, paid: 10000, dueDate: "2026-12-15", status: "PARTIAL", receiptNo: null, paidAt: null },
        { id: "fee-2", feeType: "Hostel", amount: 8000, paid: 8000, dueDate: "2026-12-01", status: "PAID", receiptNo: "RCP-8821", paidAt: "2026-12-01T09:00:00Z" },
      ],
      aid: [],
    },
  },
  "/api/student/scholarships": {
    success: true,
    data: { userId: "u-student", scholarships: [] },
  },

  // ── Library / guardian / insights ───────────────────────────────────────
  "/api/student/library": {
    success: true,
    data: { userId: "u-student", totalOutstandingFines: 0, issues: [] },
  },
  "/api/student/guardian": {
    success: true,
    data: { guardians: [{ name: "R. Mehta", relationship: "Father", phone: "+91-9000000000", linked: true }] },
  },
  "/api/student/insights": {
    success: true,
    data: {
      generatedAt: "2026-12-04T09:00:00Z",
      identity: { name: "Aarav Mehta", rollNo: "C20240001", branch: "CSE", section: "A", semester: 6, regulation: "JJR23", hostelBlock: "BH-12", isResidential: true },
      academic: { attendancePct: 93, attendedClasses: 78, totalClasses: 84, duesBalanceInr: 15000, disciplinaryClearance: true },
      attendance: {
        overall: { present: 78, absent: 6, total: 84, pct: 93 },
        daily: [
          { date: "2026-11-28", status: "present" },
          { date: "2026-11-29", status: "present" },
          { date: "2026-11-30", status: "absent" },
          { date: "2026-12-01", status: "present" },
          { date: "2026-12-02", status: "present" },
          { date: "2026-12-03", status: "present" },
          { date: "2026-12-04", status: "present" },
        ],
        monthly: [
          { month: "2026-07", total: 40, present: 38, pct: 95 },
          { month: "2026-08", total: 40, present: 36, pct: 90 },
          { month: "2026-09", total: 40, present: 35, pct: 88 },
          { month: "2026-10", total: 40, present: 37, pct: 93 },
          { month: "2026-11", total: 40, present: 38, pct: 95 },
          { month: "2026-12", total: 12, present: 11, pct: 92 },
        ],
        weekday: [
          { dow: 1, label: "Mon", total: 20, present: 19, pct: 95 },
          { dow: 2, label: "Tue", total: 20, present: 18, pct: 90 },
          { dow: 3, label: "Wed", total: 20, present: 19, pct: 95 },
          { dow: 4, label: "Thu", total: 20, present: 18, pct: 90 },
          { dow: 5, label: "Fri", total: 20, present: 17, pct: 85 },
        ],
        streaks: { current: 5, best: 12 },
        todayStatus: "present",
        timetable: {
          periods: [
            { period_no: 1, start: "09:00", end: "10:00", hall: "B-101", faculty: "Dr. K. Rao", subject: "DBMS" },
            { period_no: 2, start: "10:15", end: "11:15", hall: "B-101", faculty: "Dr. S. Iyer", subject: "CSE" },
          ],
          flexibleToday: [],
        },
      },
      marks: {
        overallPct: 84,
        publishedCount: 2,
        subjects: [
          { code: "CSE", averagePct: 90, assessments: 1, latestPublishedAt: "2026-11-20T00:00:00Z" },
          { code: "DBMS", averagePct: 82, assessments: 1, latestPublishedAt: "2026-11-20T00:00:00Z" },
        ],
        byExamType: [{ examType: "MID", averagePct: 84, count: 2 }],
        terms: [{ term: "I", academicYear: 2026, overallPct: 84 }],
        bestSubject: { code: "CSE", averagePct: 90 },
        weakestSubject: { code: "DBMS", averagePct: 82 },
      },
      deadlines: [
        {
          id: "dl-1",
          kind: "assignment",
          title: "DBMS assignment 3",
          detail: "Submit via the LMS portal",
          dueAt: "2026-12-06T23:59:00Z",
          daysLeft: 2,
          status: "Pending",
          priority: "high",
          href: "/student/assignments",
        },
        {
          id: "dl-2",
          kind: "fee",
          title: "Tuition (Sem 6) balance",
          detail: "₹15,000 outstanding",
          dueAt: "2026-12-15T23:59:00Z",
          daysLeft: 11,
          status: "Due",
          priority: "medium",
          href: "/student/fees",
        },
      ],
      fees: {
        totalBilled: 33000,
        totalPaid: 18000,
        totalDue: 15000,
        byType: [
          { feeType: "Tuition (Sem 6)", amount: 25000, paid: 10000, due: 15000 },
          { feeType: "Hostel", amount: 8000, paid: 8000, due: 0 },
        ],
      },
      exams: {
        next: { date: "2026-12-12", label: "End-semester examinations", subject: null },
        upcoming: [{ date: "2026-12-12", label: "End-semester examinations", subject: null }],
      },
      achievements: { count: 1, latest: [{ code: "attendance-90", title: "90% attendance", tier: "bronze", earnedAt: "2026-11-30T00:00:00Z" }] },
      library: { active: 1, overdue: 0, items: [{ id: "bk-1", title: "Database Systems (Silberschatz)", dueAt: "2026-12-20", status: "ACTIVE" }] },
    },
  },

  // ── Attendance remedies (condonation + dispute) ─────────────────────────
  "/api/student/attendance/condonation": {
    success: true,
    data: {
      condonation: {
        id: "cond-1",
        status: "PENDING_HOD",
        aggregatePct: 72,
        requestedFor: "2026-12-01",
        submittedAt: "2026-12-04T09:00:00Z",
      },
    },
  },
  "/api/student/attendance/dispute": {
    success: true,
    data: { disputes: [] },
  },

  // ── Guardian link + parent visits ───────────────────────────────────────
  "/api/student/guardian-link": {
    success: true,
    data: { links: [{ id: "gl-1", email: "rmehta@example.com", status: "ACTIVE", linkedAt: "2026-09-01T00:00:00Z" }] },
  },
  "/api/student/parent-visits": {
    success: true,
    data: { visits: [{ id: "pv-1", visitor: "R. Mehta", purpose: "Quarterly check-in", scheduledAt: "2026-12-20T14:00:00Z", status: "PENDING" }] },
  },

  // ── Emergency alert (POST ack shape; GET returns last alert) ───────────
  "/api/student/emergency-alert": {
    success: true,
    data: { lastAlert: null, activeAlert: null },
  },

  // ── Facility feedback ────────────────────────────────────────────────────
  "/api/student/facility-feedback": {
    success: true,
    data: { feedback: [] },
  },

  // ── Quota / identity / commute / outpass-defaults (read-only GET shapes;
  //     the shared profile sections call these — without fixtures the quota
  //     gauge and the identity/commute/outpass forms read undefined) ──────
  "/api/student/quota": {
    success: true,
    data: [
      { key: "outing_passes_per_month", limit: 4, used: 1 },
      { key: "leave_days_per_month", limit: 2, used: 0 },
    ],
  },
  "/api/student/identity": {
    success: true,
    data: { name: "Aarav Mehta", email: "aarav.mehta@gate.local", phone: "+91-9000000001" },
  },
  "/api/student/commute": {
    success: true,
    data: { mode: "bus", address: "Jagtial, Telangana" },
  },
  "/api/student/outpass-defaults": {
    success: true,
    data: { defaultHours: 4, defaultReturnTime: "20:00", requiresWardenApproval: true },
  },

  // ── Class / coordinator / requests ─────────────────────────────────────
  "/api/class-requests": { success: true, data: { items: [], count: 0 } },
  "/api/class-coordinators": { success: true, data: { items: [] } },
  "/api/class-messages": { success: true, data: { items: [], count: 0 } },
  "/api/permissions": { success: true, data: { items: [] } },
  "/api/students/me/class": { success: true, data: { classId: "cse-3a", name: "CSE 3-A" } },
  "/api/campus/recap": { success: true, data: { recap: "No notable events today." } },
  "/api/anti-ragging/report": { success: true, data: { reported: true, caseId: "AR-2026-001" } },
  "/api/student/curfew-acknowledge": { success: true, data: { acknowledgedAt: "2026-12-04T06:00:00Z" } },
  "/api/student/registration": { success: true, data: { registered: true, semester: 6 } },

  // ── Live class sessions (today-class page) ───────────────────────────────
  // /api/class-sessions/live?scope=self — the today-class page reads
  // data.sessions (array of LiveSession). Without this the page shows the
  // "no data" state even when the student has classes today.
  "/api/class-sessions/live": {
    success: true,
    data: {
      now: "2026-12-04T10:30:00Z",
      scope: { role: "student", studentClassCount: 1 },
      counts: { total: 5, live: 1, upcoming: 3, missed: 1, substituted: 0 },
      sessions: [
        {
          sessionId: "mock-p1",
          classId: "cls-1",
          className: "CSE 3-A",
          subjectCode: "DBMS",
          periodNo: 1,
          facultyId: "f-1",
          facultyName: "Dr. K. Rao",
          departmentId: "cse",
          hall: "B-101",
          startAt: "2026-12-04T09:00:00Z",
          endAt: "2026-12-04T10:00:00Z",
          state: "ENDED",
          confirmation: "CONFIRMED",
          facultyOnCampus: true,
        },
        {
          sessionId: "mock-p2",
          classId: "cls-1",
          className: "CSE 3-A",
          subjectCode: "CSE",
          periodNo: 2,
          facultyId: "f-2",
          facultyName: "Dr. S. Iyer",
          departmentId: "cse",
          hall: "Lab-2",
          startAt: "2026-12-04T10:15:00Z",
          endAt: "2026-12-04T11:15:00Z",
          state: "LIVE",
          confirmation: "CONFIRMED",
          facultyOnCampus: true,
        },
        {
          sessionId: "mock-p3",
          classId: "cls-1",
          className: "CSE 3-A",
          subjectCode: "Maths",
          periodNo: 3,
          facultyId: "f-3",
          facultyName: "Dr. M. Sharma",
          departmentId: "maths",
          hall: "B-101",
          startAt: "2026-12-04T14:00:00Z",
          endAt: "2026-12-04T15:00:00Z",
          state: "UPCOMING",
          confirmation: "PENDING",
          facultyOnCampus: null,
        },
        {
          sessionId: "mock-p4",
          classId: "cls-1",
          className: "CSE 3-A",
          subjectCode: "CSE",
          periodNo: 4,
          facultyId: null,
          facultyName: null,
          departmentId: "cse",
          hall: "B-101",
          startAt: "2026-12-04T15:15:00Z",
          endAt: "2026-12-04T16:15:00Z",
          state: "MISSED",
          confirmation: "NO_SHOW",
          facultyOnCampus: false,
        },
      ],
    },
  },
  // ── Mess mock fixtures (menu, special-events, interest-polls, my-token) ──
  // The /student/mess/special page reads all four. Without these the page
  // shows "no data" even when the student has an active menu day + tokens.
  "/api/mess/menu": {
    success: true,
    data: {
      mealDate: "2026-12-04",
      windowOpens: "2026-12-04T07:00:00Z",
      windowCloses: "2026-12-04T21:30:00Z",
      messDayId: "md-20261204",
      items: [
        { id: "mi-1", code: "B1", label: "Upma", isAvailable: true },
        { id: "mi-2", code: "L1", label: "Rice & Sambar", isAvailable: true },
        { id: "mi-3", code: "L2", label: "Chapati", isAvailable: true },
        { id: "mi-4", code: "D1", label: "Kheer (special)", isAvailable: false },
      ],
    },
  },
  "/api/mess/special-events": {
    success: true,
    data: {
      events: [
        {
          id: "ev-1",
          title: "Founders' Day Feast",
          eventDate: "2026-12-06",
          mealType: "DINNER",
          announcementAt: "2026-12-04T09:00:00Z",
          interestDeadline: "2026-12-05T18:00:00Z",
          servingStartAt: "2026-12-06T19:00:00Z",
          servingEndAt: "2026-12-06T21:30:00Z",
          notes: "Festive dinner for the whole hostel.",
          status: "OPEN",
          hostelOnly: true,
          items: [
            { id: "si-1", code: "S1", label: "Paneer Tikka", category: "VEG", isPrimary: true, sortOrder: 1 },
            { id: "si-2", code: "S2", label: "Gulab Jamun", category: "SWEET", isPrimary: false, sortOrder: 2 },
            { id: "si-3", code: "S3", label: "Masala Buns", category: "OTHER", isPrimary: false, sortOrder: 3 },
          ],
          myItemIds: ["si-1"],
          counts: { "si-1": 42, "si-2": 61, "si-3": 18 },
          canGetToken: false,
          createdAt: "2026-12-04T09:00:00Z",
          updatedAt: "2026-12-04T09:00:00Z",
        },
      ],
    },
  },
  // GET /api/mess/special-events/:id/token — the per-event token. MyEventToken
  // sets `data` from tBody.data and then reads data.token.expiresAt, so this
  // MUST return a TokenData-shaped object (created + token), not the empty
  // catch-all envelope — otherwise the event page crashes on data.token.
  "/api/mess/special-events/ev-1/token": {
    success: true,
    data: {
      created: true,
       token: {
        jti: "jti-ev-1-u-student",
        qrToken: "MOCK-EV1-QR-4821",
        manualCode: "K7BQ2X",
        itemIds: ["si-1"],
        itemLabels: ["Paneer Tikka"],
        expiresAt: "2026-12-06T21:30:00Z",
        // Rotating per-minute code (in prod this is HMAC(jti, minute, secret),
        // recomputed server-side each fetch). The mock returns a stable value
        // so the UI's rotating display + QR + counter-verify path is exercised.
        rotatingCode: "K7BQ2X",
        codePeriodS: 60,
        codeSecIntoPeriod: 0,
      },
    },
  },

  // ── In-charge: token claims for a special event (audit + revoke) ─────────
  // GET /api/mess/special-events/:id/token/audit → every issued token for the
  // event + the MESS_TOKEN audit trail. Powers the in-charge "Token Claims"
  // panel (who claimed, who used, who's locked, and the full audit log).
  "/api/mess/special-events/ev-1/token/audit": {
    success: true,
    data: {
      tokens: [
        {
          id: "tok-ev1-1", user_id: "u-student", name: "Student One", unique_id: "27112faa",
          jti: "jti-ev-1-u-student", item_labels: ["Paneer Tikka"],
          issued_at: "2026-12-04T09:12:00Z", expires_at: "2026-12-06T21:30:00Z",
          used_at: null, used_method: null, revoked_at: null,
          failed_attempts: 0, locked_until: null,
        },
        {
          id: "tok-ev1-2", user_id: "u-student-2", name: "Priya Nair", unique_id: "27112fb2",
          jti: "jti-ev-1-u-student-2", item_labels: ["Gulab Jamun", "Masala Buns"],
          issued_at: "2026-12-04T09:40:00Z", expires_at: "2026-12-06T21:30:00Z",
          used_at: "2026-12-05T19:05:00Z", used_method: "qr_scan", revoked_at: null,
          failed_attempts: 0, locked_until: null,
        },
        {
          id: "tok-ev1-3", user_id: "u-student-3", name: "Rahul Verma", unique_id: "27112fc9",
          jti: "jti-ev-1-u-student-3", item_labels: ["Paneer Tikka"],
          issued_at: "2026-12-04T10:02:00Z", expires_at: "2026-12-06T21:30:00Z",
          used_at: null, used_method: null, revoked_at: null,
          failed_attempts: 5, locked_until: "2026-12-05T02:00:00Z",
        },
      ],
      audit: [
        { action: "MESS_TOKEN_ISSUED", user_name: "Student One", details: { roll: "27112faa" }, timestamp: "2026-12-04T09:12:00Z" },
        { action: "MESS_TOKEN_ISSUED", user_name: "Priya Nair", details: { roll: "27112fb2" }, timestamp: "2026-12-04T09:40:00Z" },
        { action: "MESS_TOKEN_ISSUED", user_name: "Rahul Verma", details: { roll: "27112fc9" }, timestamp: "2026-12-04T10:02:00Z" },
        { action: "MESS_TOKEN_VERIFIED", user_name: "Priya Nair", details: { method: "qr_scan", counter: "Gate-2" }, timestamp: "2026-12-05T19:05:00Z" },
        { action: "MESS_TOKEN_FAILED", user_name: "Rahul Verma", details: { reason: "code mismatch" }, timestamp: "2026-12-05T01:58:00Z" },
      ],
    },
  },

  // POST /api/mess/special-events/:id/token/revoke — the in-charge revokes a
  // student's active token by roll. The mock returns a success ack; the panel
  // then re-fetches the audit so the token shows as revoked.
  "/api/mess/special-events/ev-1/token/revoke": {
    success: true,
    data: { revoked: true },
  },

  // POST /api/mess/special-events/:id/token/verify — the counter verifies a
  // token (QR / static manual / rotating code) and optionally serves it. The
  // mock returns a valid "verified" result for ev-1 so all three verify modes
  // (QR, MANUAL, ROT) resolve in mock mode.
  "/api/mess/special-events/ev-1/token/verify": {
    success: true,
    data: {
      result: {
        ok: true,
        tokenId: "tok-ev1-1",
        userId: "u-student",
        name: "Student One",
        uniqueId: "27112faa",
        itemIds: ["si-1"],
        itemLabels: ["Paneer Tikka"],
        method: "MANUAL",
        expiresAt: "2026-12-06T21:30:00Z",
      },
    },
  },

  "/api/mess/interest-polls": {
    success: true,
    data: {
      polls: [
        {
          id: "poll-1",
          proposed_item: "Mango Lassi for breakfast",
          meal_type: "breakfast",
          closes_at: "2026-12-05T18:00:00Z",
          status: "open",
        },
      ],
    },
  },

  "/api/student/timetable": {
    success: true,
    data: {
      week: "2026-12-04",
      holidays: [
        { id: "hol-1", target_type: "campus", target_id: "all", exception_date: "2026-12-03", reason: "Founders Day" },
      ],
      days: [
        { dayOfWeek: 1, label: "Mon", isHoliday: false, holidayReason: null, periods: [
            { classId: "c1", className: "CSE-A", periodNo: 1, start: "09:00", end: "10:00", hall: "B-201", faculty: "Dr. Rao", subject: "DSA", status: "CONFIRMED" },
            { classId: "c1", className: "CSE-A", periodNo: 2, start: "10:00", end: "11:00", hall: "B-201", faculty: "Dr. Rao", subject: "DSA", status: "SCHEDULED" },
        ] },
        { dayOfWeek: 2, label: "Tue", isHoliday: false, holidayReason: null, periods: [
            { classId: "c1", className: "CSE-A", periodNo: 3, start: "09:00", end: "10:00", hall: "B-202", faculty: "Dr. Sharma", subject: "DBMS", status: "CONFIRMED" },
        ] },
        { dayOfWeek: 3, label: "Wed", isHoliday: false, holidayReason: null, periods: [] },
        { dayOfWeek: 4, label: "Thu", isHoliday: true, holidayReason: "Founders Day", periods: [
            { classId: "c1", className: "CSE-A", periodNo: 4, start: "11:00", end: "12:00", hall: "B-203", faculty: "Dr. Kumar", subject: "OS", status: "SCHEDULED" },
        ] },
        { dayOfWeek: 5, label: "Fri", isHoliday: false, holidayReason: null, periods: [] },
        { dayOfWeek: 6, label: "Sat", isHoliday: false, holidayReason: null, periods: [] },
        { dayOfWeek: 0, label: "Sun", isHoliday: false, holidayReason: null, periods: [] },
      ],
    },
  },
};
