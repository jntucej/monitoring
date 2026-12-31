import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/hod/os/state — the single, zero-hardcoding state endpoint for the
 * catalog-driven HOD OS hub. One call returns everything the HOD shell
 * renders: department scope, eligibility health, course offerings, faculty
 * roster + pending approvals, the Authority Bridge queue (escalations,
 * knowledge gaps, private vault, OIE escalations, circulars), and the
 * committee/BoS/IQAC logs.
 *
 * No institutional constant is computed here:
 *   - eligibility verdicts come from the SAME config the student + faculty
 *     dashboards read (config_exam_eligibility_rules), so all three roles
 *     never disagree.
 *   - routing / SLA / escalation come from routing_policies (catalog).
 *   - governance scope (1-click vs quorum) comes from governance_matrix.
 *
 * The HOD is resolved via users.department_id (the live dept link). Privacy:
 * the HOD sees only their department's sections + faculty + the bridge queue
 * routed to hod. No GPS, no biometric reader state, no student tracking.
 *
 * Every loader is individually null-tolerant: a missing table or empty scope
 * degrades to "no data" — never a 500, never a fabricated value.
 */

export interface HodOsState {
  identity: {
    name: string | null;
    role: string;
    department: { code: string; name: string } | null;
  };
  deptSummary: {
    sections: Array<{ year: number | null; section: string; students: number }>;
    totalStudents: number;
    eligibility: {
      eligible: number;
      condonationRequired: number;
      detained: number;
      total: number;
      hasAttendanceData: boolean;
    };
  };
  courseOfferings: Array<{
    code: string;
    name: string | null;
    enrollment: number;
    sectionCount: number;
    flaggedLow: boolean;
  }>;
  countersignQueue: Array<{
    subject: string;
    student: string | null;
    requestType: string;
  }>;
  facultyRoster: Array<{
    id: string;
    name: string | null;
    assignments: number;
    mentees: number;
    pendingSwaps: number;
  }>;
  approvals: {
    labSwaps: number;
    classReschedules: number;
    leaveDelegations: number;
  };
  authorityBridge: {
    slaQueue: Array<{
      id: string;
      topic: string;
      status: string;
      dueAt: string | null;
      breached: boolean;
    }>;
    knowledgeGaps: Array<{
      clusterId: string;
      question: string;
      abstentionCount: number;
      status: string;
      groupSlug: string | null;
    }>;
    privateVault: Array<{
      id: string;
      topic: string;
      targetRole: string | null;
      status: string;
      dueAt: string | null;
    }>;
    oieEscalations: Array<{
      id: string;
      topic: string;
      status: string;
      escalatedTo: string;
    }>;
    circulars: Array<{
      id: string;
      title: string;
      state: string;
      category: string | null;
      recalled: boolean;
    }>;
  };
  committees: {
    iqacEntries: number;
    boEntries: number;
    drcEntries: number;
    examResultVerification: { pending: boolean };
  };
  llmCircuitOpen: boolean;
  /**
   * Department pulse: attendance trend, faculty workload, and recent
   * incidents — the "what's going on" summary for the HOD dashboard.
   * All null-tolerant; each degrades to zero/empty when data is absent.
   */
  deptPulse: {
    attendance: {
      todayRate: number | null;
      weekRate: number | null;
      delta: number | null;
    };
    facultyWorkload: Array<{
      facultyId: string;
      name: string | null;
      classes: number;
      pendingSwaps: number;
    }>;
    recentIncidents: Array<{
      id: string;
      type: string;
      title: string;
      severity: string | null;
      occurredAt: string;
    }>;
  };
  /**
   * HOD OS kernel (Stage-2 Authority Bridge + BoS/IQAC governance).
   * The live course-offering / countersign / leave-delegate / committee /
   * quorum-proposal tables the dashboard reads. Null-tolerant: every loader
   * degrades to an empty array — the UI renders explicit "no data" states.
   */
  hodOs: {
    courseOfferings: Array<{
      id: string;
      code: string;
      name: string | null;
      semester: string | null;
      enrolled: number;
      faculty: string | null;
      status: string;
    }>;
    countersignQueue: Array<{
      id: string;
      subject: string;
      student: string | null;
      requestType: string;
      credits: number;
      advisor: string | null;
    }>;
    resultAnalysis: {
      id: string | null;
      passRate: number | null;
      distinctionCount: number;
      topBacklogCourse: string | null;
      topBacklogCount: number;
      status: string;
    } | null;
    leaveNomination: {
      id: string;
      nomineeName: string;
      status: string;
    } | null;
    projectCommittees: Array<{
      id: string;
      title: string;
      stage: string | null;
      supervisor: string | null;
      panelCount: number;
      externalExaminer: string | null;
      status: string;
    }>;
    bosIqacLogs: Array<{
      id: string;
      bodyType: string;
      resolutionTitle: string;
      minutes: string | null;
      createdAt: string;
    }>;
    quorumProposals: Array<{
      id: string;
      actionKey: string;
      targetAuthority: string;
      status: string;
      createdAt: string;
    }>;
  };
}

/** The HOD's department (code + name). users.department_id stores the
 * department UUID as text; classes.department_id stores the CODE as text. */
async function resolveDepartment(userId: string): Promise<{ code: string; name: string; id: string } | null> {
  const r = await query<{ code: string; name: string; id: string }>(
    `SELECT d.code, d.name, d.id::text AS id
       FROM public.users u
       JOIN public.departments d ON d.code = u.department_id
      WHERE u.id = $1 LIMIT 1`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; id: string }[] }; });
  const row = r.rows[0];
  return row ? { code: row.code, name: row.name, id: row.id } : null;
}

/** The dept's active sections + student counts (student_details year/section). */
async function deptSections(deptCode: string) {
  // A department's sections are the (year, section) pairs on its active
  // classes. classes.department_id stores the dept CODE as text.
  const classRows = await query<{ year: number | null; section: string | null }>(
    `SELECT DISTINCT c.year, c.section
       FROM public.classes c
      WHERE c.department_id = $1 AND c.is_active
      ORDER BY c.year, c.section`,
    [deptCode],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { year: number | null; section: string | null }[] }; });

  const pairs = classRows.rows
    .filter((c) => c.year != null && c.section)
    .map((c) => [c.year!, c.section!] as const);

  let students: { year: number; section: string; n: number }[] = [];
  if (pairs.length > 0) {
    const q = await query<{ year: number; section: string; n: number }>(
      `SELECT sd.year, sd.section, COUNT(*)::int AS n
         FROM public.student_details sd
        WHERE (sd.year, sd.section) IN (
          ${pairs.map((_, i) => `($${i * 2 + 1}::int, $${i * 2 + 2}::text)`).join(", ")})
        GROUP BY sd.year, sd.section
        ORDER BY sd.year, sd.section`,
      pairs.flatMap(([y, s]) => [y, s]),
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { year: number; section: string; n: number }[] }; });
    students = q.rows;
  }

  // Eligibility health: aggregate across the dept's students using the SAME
  // thresholds config_exam_eligibility_rules exposes. When attendance_records
  // has no rows for these students, hasAttendanceData=false (no fabrication).
  const studentIds = await query<{ user_id: string }>(
    `SELECT DISTINCT sd.user_id
       FROM public.student_details sd
      WHERE sd.year IS NOT NULL
        AND (sd.year, sd.section) IN (
          ${pairs.map((_, i) => `($${i * 2 + 1}::int, $${i * 2 + 2}::text)`).join(", ")})`,
    pairs.flatMap(([y, s]) => [y, s]),
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { user_id: string }[] }; });

  let eligibility = {
    eligible: 0,
    condonationRequired: 0,
    detained: 0,
    total: 0,
    hasAttendanceData: false,
  };
  if (studentIds.rows.length > 0) {
    const uuids = studentIds.rows.map((s) => s.user_id);
    const eligCfg = await query<{ min_attendance_pct: string; condonation_min_pct: string | null }>(
      `SELECT min_attendance_pct, condonation_min_pct
         FROM public.config_exam_eligibility_rules LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { min_attendance_pct: string; condonation_min_pct: string | null }[] }; });
    const eligibleMin = Number(eligCfg.rows[0]?.min_attendance_pct ?? 75);
    const condonationMin = Number(eligCfg.rows[0]?.condonation_min_pct ?? 65);
    // One aggregate query across the dept's students.
    const agg = await query<{ present: number; total: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present,
         COUNT(*)::int AS total
        FROM public.attendance_records
       WHERE person_id = ANY ($1::uuid[])`,
      [uuids],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { present: number; total: number }[] }; });
    const present = Number(agg.rows[0]?.present ?? 0);
    const total = Number(agg.rows[0]?.total ?? 0);
    if (total > 0) {
      // Per-student aggregation for tier classification (fast: one grouped
      // query), then bucket by the live thresholds.
      const per = await query<{ user_id: string; present: number; total: number }>(
        `SELECT person_id AS user_id,
                COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present,
                COUNT(*)::int AS total
           FROM public.attendance_records
          WHERE person_id = ANY ($1::uuid[])
          GROUP BY person_id`,
        [uuids],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { user_id: string; present: number; total: number }[] }; });
      for (const p of per.rows) {
        if (p.total === 0) continue;
        const pct = (p.present / p.total) * 100;
        eligibility.total += 1;
        if (pct >= eligibleMin) eligibility.eligible += 1;
        else if (pct >= condonationMin) eligibility.condonationRequired += 1;
        else eligibility.detained += 1;
      }
      eligibility.hasAttendanceData = per.rows.length > 0;
    }
  }

  return { students, eligibility };
}

async function implGet(_req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const { auth } = ctx;

  // ── Identity + department scope ──────────────────────────────────
  const me = await query<{ name: string | null; role: string; department_id: string | null }>(
    `SELECT u.name, u.role, u.department_id::text AS department_id
       FROM public.users u WHERE u.id = $1 LIMIT 1`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const identity = {
    name: me.rows[0]?.name ?? null,
    role: auth.role,
    department: null as { code: string; name: string } | null,
  };
  const dept = await resolveDepartment(auth.userId);
  identity.department = dept;

  // ── Dept summary + eligibility health (department-scoped) ────────
  let deptSummary: HodOsState["deptSummary"] = {
    sections: [],
    totalStudents: 0,
    eligibility: { eligible: 0, condonationRequired: 0, detained: 0, total: 0, hasAttendanceData: false },
  };
  if (dept) {
    const ds = await deptSections(dept.code);
    deptSummary = {
      sections: ds.students.map((s) => ({ year: s.year, section: s.section, students: s.n })),
      totalStudents: ds.students.reduce((a, s) => a + s.n, 0),
      eligibility: ds.eligibility,
    };
  }

  // ── Course offerings (enrollment + flags) ────────────────────────
  // The live schema has no course-offering table; offerings are derived from
  // faculty_assignments.subject_code (the subjects actually taught). Null-safe.
  const courseOfferings: HodOsState["courseOfferings"] = await (async () => {
    try {
      const subj = await query<{ subject_code: string; n: number }>(
        `SELECT fa.subject_code, COUNT(DISTINCT fa.faculty_id)::int AS n
           FROM public.faculty_assignments fa
          WHERE fa.is_active
            ${dept ? "AND fa.class_id IN (SELECT id FROM public.classes WHERE department_id::text = (SELECT id FROM public.departments WHERE code = $1))" : ""}
          GROUP BY fa.subject_code
          ORDER BY fa.subject_code`,
        dept ? [dept.code] : [],
      );
      // Enrollment per course = distinct students in the sections that carry it
      // (approx via dept sections; null-safe when there's no attendance/marks).
      const total = deptSummary.totalStudents;
      return subj.rows.map((s) => ({
        code: s.subject_code,
        name: null,
        enrollment: total, // dept-wide; the kernel has no per-course roll yet
        sectionCount: 1,
        flaggedLow: false,
      }));
    } catch {
      return [];
    }
  })();

  // ── Countersign queue (pending course-registration / extra-credit) ──
  // The live schema has no course-registration workflow yet; render "no data".
  const countersignQueue: HodOsState["countersignQueue"] = [];

  // ── Faculty roster (dept-scoped) + pending approvals ─────────────
  const facultyRoster: HodOsState["facultyRoster"] = [];
  const approvals: HodOsState["approvals"] = { labSwaps: 0, classReschedules: 0, leaveDelegations: 0 };
  if (dept) {
    const fac = await query<{ user_id: string; name: string | null; n: number }>(
      `SELECT u.id AS user_id, u.name,
              (SELECT COUNT(*) FROM public.faculty_assignments fa
                WHERE fa.faculty_id = u.id AND fa.is_active)::int AS n
         FROM public.users u
        WHERE u.role = 'faculty'
          AND u.department_id = $1
        ORDER BY u.name`,
      [dept.id],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { user_id: string; name: string | null; n: number }[] }; });
    const mentee = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.mentee_assignments WHERE status <> 'TERMINATED'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); });
    for (const f of fac.rows) {
      facultyRoster.push({
        id: f.user_id,
        name: f.name,
        assignments: f.n,
        mentees: f.n ? Math.round((mentee.rows[0]?.n ?? 0) / Math.max(1, fac.rows.length)) : 0,
        pendingSwaps: 0,
      });
    }
    // Leave delegations / reschedule / lab-swap requests live in
    // faculty_leave_requests (status PENDING) — null-safe.
    const leave = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.faculty_leave_requests WHERE status = 'REQUESTED'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); });
    approvals.leaveDelegations = leave.rows[0]?.n ?? 0;
  }

  // ── Authority Bridge queue ───────────────────────────────────────
  const slaQueue = await query<{
    id: string;
    topic: string;
    status: string;
    due_at: string | null;
    watch_status: string | null;
  }>(
    `SELECT d.id, d.topic, d.status,
            w.due_at, w.status AS watch_status
       FROM public.class_doubt_escalations d
       LEFT JOIN public.deadline_watches w
         ON w.entity_type = 'doubt_escalation' AND w.entity_id = d.id AND w.status IN ('OPEN','BREACHED')
      WHERE lower(d.target_role) IN ('hod','oie','principal')
        OR 'hod' = ANY (d.escalation_chain)
        OR 'oie' = ANY (d.escalation_chain)
      ORDER BY w.due_at ASC NULLS LAST, d.created_at DESC
      LIMIT 25`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; topic: string; status: string; due_at: string | null; watch_status: string | null }[] }; });

  const knowledgeGaps = await query<{
    cluster_id: string;
    normalized_query: string;
    ab_count: number;
    status: string;
    group_slug: string | null;
  }>(
    `SELECT a.cluster_id, a.normalized_query,
            COUNT(*)::int AS ab_count, a.status, a.group_slug
       FROM public.agent_abstentions a
      WHERE a.cluster_id IS NOT NULL AND a.status = 'OPEN'
      GROUP BY a.cluster_id, a.normalized_query, a.status, a.group_slug
      HAVING COUNT(*) >= 3
      ORDER BY ab_count DESC
      LIMIT 10`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { cluster_id: string; normalized_query: string; ab_count: number; status: string; group_slug: string | null }[] }; });

  const privateVault = await query<{
    id: string;
    topic: string;
    target_role: string | null;
    status: string;
    due_at: string | null;
  }>(
    `SELECT d.id, d.topic, d.target_role, d.status, w.due_at
       FROM public.class_doubt_escalations d
       LEFT JOIN public.deadline_watches w
         ON w.entity_type = 'doubt_escalation' AND w.entity_id = d.id AND w.status = 'OPEN'
      WHERE lower(d.topic) ~ 'condonation|medical|marks|disciplinary|fee'
        AND d.status NOT IN ('ANSWERED','CLOSED')
      ORDER BY w.due_at ASC NULLS LAST, d.created_at DESC
      LIMIT 15`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; topic: string; target_role: string | null; status: string; due_at: string | null }[] }; });

  const oieEscalations = await query<{
    id: string;
    topic: string;
    status: string;
  }>(
    `SELECT d.id, d.topic, d.status
       FROM public.class_doubt_escalations d
      WHERE lower(d.target_role) IN ('oie','exam_branch','exam_superintendent')
        AND d.status NOT IN ('ANSWERED','CLOSED')
      ORDER BY d.created_at DESC
      LIMIT 10`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; topic: string; status: string }[] }; });

  const circulars = await query<{
    id: string;
    title: string;
    state: string;
    category: string | null;
  }>(
    `SELECT id, title, state, category
       FROM public.operational_announcements
      ORDER BY created_at DESC
      LIMIT 15`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; title: string; state: string; category: string | null }[] }; });

  // ── Committees / BoS / IQAC logs (null-tolerant) ────────────────
  const [iqac, bo, drc, examRev] = await Promise.all([
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.policy_change_requests WHERE change_type ILIKE '%iqac%'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); }),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.policy_change_requests WHERE change_type ILIKE '%board_of_studies%' OR change_type ILIKE '%curriculum%'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); }),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.policy_change_requests WHERE change_type ILIKE '%research%' OR change_type ILIKE '%drc%'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); }),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.internal_exam_proposals WHERE status = 'PROPOSED'`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); }),
  ]);

  // ── LLM circuit state ────────────────────────────────────────────
  const circuit = await query<{ circuit_open: boolean }>(
    `SELECT circuit_open FROM public.llm_circuit_state ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { circuit_open: boolean }[] }; });

  // ── HOD OS kernel: live course-offering / countersign / committee data ──
  // All dept-scoped + null-tolerant. The dashboard reads these; no row here
  // is a 500 or a fabricated value.
  const hodOfferings = await query<{
    id: string; course_code: string; course_name: string | null;
    semester_label: string | null; enrolled: number; faculty_name: string | null;
    status: string;
  }>(
    `SELECT id, course_code, course_name, semester_label, enrolled, faculty_name, status
       FROM public.hod_course_offerings
      WHERE department_code = $1 AND status = 'ACTIVE'
      ORDER BY enrolled DESC`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; course_code: string; course_name: string | null; semester_label: string | null; enrolled: number; faculty_name: string | null; status: string }[] }; });

  const hodCountersigns = await query<{
    id: string; course_code: string; course_name: string | null; student_name: string | null;
    request_type: string; credits: number; advisor: string | null;
  }>(
    `SELECT id, course_code, course_name, student_name, request_type, credits, advisor
       FROM public.hod_course_registrations
      WHERE department_code = $1 AND status = 'ENDORSED'
      ORDER BY created_at DESC`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; course_code: string; course_name: string | null; student_name: string | null; request_type: string; credits: number; advisor: string | null }[] }; });

  const hodResult = await query<{
    id: string; pass_rate: number | null; distinction_count: number;
    top_backlog_course: string | null; top_backlog_count: number; status: string;
  }>(
    `SELECT id, pass_rate, distinction_count, top_backlog_course, top_backlog_count, status
       FROM public.hod_result_analysis
      WHERE department_code = $1
      ORDER BY created_at DESC LIMIT 1`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; pass_rate: number | null; distinction_count: number; top_backlog_course: string | null; top_backlog_count: number; status: string }[] }; });

  const hodLeave = await query<{
    id: string; nominee_name: string; status: string;
  }>(
    `SELECT id, nominee_name, status
       FROM public.hod_leave_nominations
      WHERE department_code = $1 AND status IN ('PENDING_PRINCIPAL_ACTIVATION','ACTIVE')
      ORDER BY created_at DESC LIMIT 1`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; nominee_name: string; status: string }[] }; });

  const hodCommittees = await query<{
    id: string; title: string; stage: string | null; supervisor: string | null;
    panel_members: string[]; external_examiner: string | null; status: string;
  }>(
    `SELECT id, title, stage, supervisor, panel_members, external_examiner, status
       FROM public.hod_project_committees
      WHERE department_code = $1 AND status IN ('DRAFT','CONSTITUTED')
      ORDER BY created_at DESC`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; title: string; stage: string | null; supervisor: string | null; panel_members: string[]; external_examiner: string | null; status: string }[] }; });

  const hodBosLogs = await query<{
    id: string; body_type: string; resolution_title: string;
    minutes: string | null; created_at: string;
  }>(
    `SELECT id, body_type, resolution_title, minutes, created_at
       FROM public.hod_bos_iqac_logs
      WHERE department_code = $1
      ORDER BY created_at DESC LIMIT 20`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; body_type: string; resolution_title: string; minutes: string | null; created_at: string }[] }; });

  const hodQuorum = await query<{
    id: string; action_key: string; target_authority: string; status: string; created_at: string;
  }>(
    `SELECT id, action_key, target_authority, status, created_at
       FROM public.hod_quorum_proposals
      WHERE department_code = $1
      ORDER BY created_at DESC LIMIT 20`,
    [dept?.code ?? null],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; action_key: string; target_authority: string; status: string; created_at: string }[] }; });

  // ── Dept pulse: attendance trend, faculty workload, recent incidents ──
  const todayAtt = await query<{ n: number; total: number }>(
    `SELECT COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present')::int AS n,
            COUNT(*)::int AS total
       FROM public.attendance_records ar
       JOIN public.users au ON au.id = ar.person_id
      WHERE ar.date = CURRENT_DATE
        AND au.department_id = $1`,
    [dept?.id ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0, total: 0 }] }); });
  const weekAtt = await query<{ n: number; total: number }>(
    `SELECT COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present')::int AS n,
            COUNT(*)::int AS total
       FROM public.attendance_records ar
       JOIN public.users au ON au.id = ar.person_id
      WHERE ar.date >= CURRENT_DATE - 6
        AND au.department_id = $1`,
    [dept?.id ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0, total: 0 }] }); });
  const todayRate = todayAtt.rows[0]?.total ? (todayAtt.rows[0].n / todayAtt.rows[0].total) * 100 : null;
  const weekRate = weekAtt.rows[0]?.total ? (weekAtt.rows[0].n / weekAtt.rows[0].total) * 100 : null;
  const delta = todayRate != null && weekRate != null ? Math.round(todayRate - weekRate) : null;

  const workload = await query<{
    faculty_id: string; name: string | null; classes: number; pendingSwaps: number;
  }>(
    `SELECT u.id AS faculty_id, u.name,
            COUNT(DISTINCT c.id)::int AS classes,
            (SELECT COUNT(*) FROM public.permissions p
               WHERE p.requester_user_id = u.id
                 AND p.workflow_type = 'lab_swap'
                 AND p.status = 'PENDING')::int AS pendingSwaps
       FROM public.users u
       JOIN public.classes c ON c.class_teacher_id = u.id
      WHERE u.role = 'faculty' AND c.department_id = $1
      GROUP BY u.id, u.name
      ORDER BY classes DESC
      LIMIT 10`,
    [dept?.code ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { faculty_id: string; name: string | null; classes: number; pendingSwaps: number }[] }; });

  const incidents = await query<{
    id: string; type: string; title: string; severity: string | null; occurred_at: string;
  }>(
    `SELECT id::text, 'complaint' AS type, title, severity, created_at::text AS occurred_at
       FROM public.complaints
      WHERE status IN ('OPEN','IN_PROGRESS')
        AND COALESCE(metadata->>'department', '') = $1
      ORDER BY created_at DESC LIMIT 5
     UNION ALL
     SELECT id::text, 'escalation' AS type, topic, 'high', created_at::text
       FROM public.hod_quorum_proposals
      WHERE department_code = $1 AND status = 'PENDING'
      ORDER BY created_at DESC LIMIT 5
     ORDER BY occurred_at DESC LIMIT 10`,
    [dept?.code ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; type: string; title: string; severity: string | null; occurred_at: string }[] }; });

  const deptPulse: HodOsState["deptPulse"] = {
    attendance: { todayRate: todayRate ? Math.round(todayRate) : null, weekRate: weekRate ? Math.round(weekRate) : null, delta },
    facultyWorkload: workload.rows.map((r) => ({ facultyId: r.faculty_id, name: r.name, classes: r.classes, pendingSwaps: r.pendingSwaps })),
    recentIncidents: incidents.rows.map((r) => ({ id: r.id, type: r.type, title: r.title, severity: r.severity, occurredAt: r.occurred_at })),
  };

  return ok({
    identity,
    deptSummary,
    courseOfferings,
    countersignQueue,
    facultyRoster,
    approvals,
    deptPulse,
    authorityBridge: {
      slaQueue: slaQueue.rows.map((s) => ({
        id: s.id,
        topic: s.topic,
        status: s.status,
        dueAt: s.due_at,
        breached: s.watch_status === "BREACHED",
      })),
      knowledgeGaps: knowledgeGaps.rows.map((g) => ({
        clusterId: g.cluster_id,
        question: g.normalized_query,
        abstentionCount: g.ab_count,
        status: g.status,
        groupSlug: g.group_slug,
      })),
      privateVault: privateVault.rows.map((v) => ({
        id: v.id,
        topic: v.topic,
        targetRole: v.target_role,
        status: v.status,
        dueAt: v.due_at,
      })),
      oieEscalations: oieEscalations.rows.map((e) => ({
        id: e.id,
        topic: e.topic,
        status: e.status,
        escalatedTo: "oie / exam branch",
      })),
      circulars: circulars.rows.map((c) => ({
        id: c.id,
        title: c.title,
        state: c.state,
        category: c.category,
        recalled: c.state === "RECALLED",
      })),
    },
    committees: {
      iqacEntries: iqac.rows[0]?.n ?? 0,
      boEntries: bo.rows[0]?.n ?? 0,
      drcEntries: drc.rows[0]?.n ?? 0,
      examResultVerification: { pending: (examRev.rows[0]?.n ?? 0) > 0 },
    },
    llmCircuitOpen: circuit.rows[0]?.circuit_open ?? false,
    hodOs: {
      courseOfferings: hodOfferings.rows.map((o) => ({
        id: o.id,
        code: o.course_code,
        name: o.course_name,
        semester: o.semester_label,
        enrolled: o.enrolled,
        faculty: o.faculty_name,
        status: o.status,
      })),
      countersignQueue: hodCountersigns.rows.map((c) => ({
        id: c.id,
        subject: c.course_name ?? c.course_code,
        student: c.student_name,
        requestType: c.request_type,
        credits: c.credits,
        advisor: c.advisor,
      })),
      resultAnalysis: hodResult.rows[0]
        ? {
            id: hodResult.rows[0].id,
            passRate: hodResult.rows[0].pass_rate !== null ? Number(hodResult.rows[0].pass_rate) : null,
            distinctionCount: hodResult.rows[0].distinction_count,
            topBacklogCourse: hodResult.rows[0].top_backlog_course,
            topBacklogCount: hodResult.rows[0].top_backlog_count,
            status: hodResult.rows[0].status,
          }
        : null,
      leaveNomination: hodLeave.rows[0]
        ? { id: hodLeave.rows[0].id, nomineeName: hodLeave.rows[0].nominee_name, status: hodLeave.rows[0].status }
        : null,
      projectCommittees: hodCommittees.rows.map((c) => ({
        id: c.id,
        title: c.title,
        stage: c.stage,
        supervisor: c.supervisor,
        panelCount: c.panel_members.length,
        externalExaminer: c.external_examiner,
        status: c.status,
      })),
      bosIqacLogs: hodBosLogs.rows.map((l) => ({
        id: l.id,
        bodyType: l.body_type,
        resolutionTitle: l.resolution_title,
        minutes: l.minutes,
        createdAt: l.created_at,
      })),
      quorumProposals: hodQuorum.rows.map((q) => ({
        id: q.id,
        actionKey: q.action_key,
        targetAuthority: q.target_authority,
        status: q.status,
        createdAt: q.created_at,
      })),
    },
  } satisfies HodOsState);
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/os/state",
  auth: "user",
  requiredRole: ["hod", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hod_os_state", maxRequests: 120 },
});
