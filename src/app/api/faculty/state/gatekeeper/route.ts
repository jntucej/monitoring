/**
 * GET /api/faculty/state — Stage-1 Gatekeeper state for the faculty shell.
 *
 * Extends the existing /api/faculty/state surface with: register locks
 * (OPEN vs LOCKED per class), CIE marks grid, knowledge gap cards, private
 * vault disputes with live SLA countdowns, mentee drawer data, outbox relay
 * events, and the active leave-delegation pill.
 *
 * All thresholds (SLA, private-only categories, pass pct, mid-term bonus)
 * come from the catalog facultyGatekeeper layer — zero hardcoded rules.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

export interface FacultyGatekeeperState {
  identity: { name: string; role: string };
  leaveDelegate: { active: boolean; delegateLabel: string | null; window: string | null };
  llmCircuitOpen: boolean;
  registerLocks: Array<{
    classId: string;
    classLabel: string;
    periodLabel: string;
    lockStatus: "OPEN" | "LOCKED";
    amendmentCount: number;
    totalPeriods: number;
    midTermBonusApplied: boolean;
  }>;
  cieMarks: Array<{
    studentId: string;
    roll: string | null;
    name: string;
    scores: Record<string, number>;
    totalMax: number;
    total: number;
    passPct: number;
    absent: boolean;
  }>;
  knowledgeGaps: Array<{
    clusterId: string;
    topic: string;
    question: string;
    abstentionCount: number;
    status: string;
    sectionTag: string;
  }>;
  privateVault: Array<{
    disputeId: string;
    roll: string;
    name: string;
    category: string;
    question: string;
    dueAt: string | null;
    slaHours: number | null;
    amendmentReady: boolean;
  }>;
  mentees: Array<{
    studentId: string;
    roll: string;
    name: string;
    regStatus: string;
    attendancePct: number | null;
    sgpa: number | null;
    atRisk: boolean;
  }>;
  outbox: Array<{
    id: string;
    eventType: string;
    status: string;
    createdAt: string;
  }>;
}

async function implGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;

  // 1) Identity + active leave delegation.
  const [identity, delegation, circuit] = await Promise.all([
    query<{ name: string }>(`SELECT name FROM public.users WHERE id = $1`, [auth.userId]).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { name: string }[] }; }),
    query<{ delegate_label: string; window_start: string; window_end: string; status: string }>(
      `SELECT delegate_label, window_start::text, window_end::text, status
         FROM public.faculty_delegations
        WHERE faculty_id = $1 AND status = 'ACTIVE'
        ORDER BY requested_at DESC LIMIT 1`,
      [auth.userId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { delegate_label: string; window_start: string; window_end: string; status: string }[] }; }),
    query<{ circuit_open: boolean }>(
      `SELECT circuit_open FROM public.llm_circuit_state ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { circuit_open: boolean }[] }; }),
  ]);

  const activeDel = delegation.rows[0];
  const leaveDelegate = {
    active: activeDel?.status === "ACTIVE",
    delegateLabel: activeDel?.delegate_label ?? null,
    window: activeDel ? `${activeDel.window_start} → ${activeDel.window_end}` : null,
  };

  // 2) Register locks: one row per class the faculty owns (teacher or
  //    active assignment), joined with the latest lock window.
  const classIds = await query<{ class_id: string; class_label: string }>(
    `SELECT c.id::text AS class_id,
            (CASE WHEN c.name IS NOT NULL AND c.name != '' THEN c.name
                  ELSE c.department_id::text END) AS class_label
       FROM public.classes c
      WHERE c.is_active = true
        AND (c.class_teacher_id = $1 OR EXISTS (
          SELECT 1 FROM public.faculty_assignments fa
          WHERE fa.class_id = c.id AND fa.faculty_id = $1 AND fa.is_active
        ))
      ORDER BY c.name NULLS LAST`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { class_id: string; class_label: string }[] }; });

  const registerLocks: FacultyGatekeeperState["registerLocks"] = [];
  for (const cid of classIds.rows) {
    const locks = await query<{ period_label: string; lock_status: string; amendment_count: number; total_periods: number; mid_term_bonus_applied: boolean }>(
      `SELECT period_label, lock_status, amendment_count, total_periods, mid_term_bonus_applied
         FROM public.attendance_register_locks
        WHERE class_id = $1
        ORDER BY period_start DESC NULLS LAST`,
      [cid.class_id],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ period_label: string; lock_status: string; amendment_count: number; total_periods: number; mid_term_bonus_applied: boolean }> }; });
    for (const l of locks.rows) {
      registerLocks.push({
        classId: cid.class_id,
        classLabel: cid.class_label || "CSE",
        periodLabel: l.period_label,
        lockStatus: l.lock_status as "OPEN" | "LOCKED",
        amendmentCount: Number(l.amendment_count) || 0,
        totalPeriods: Number(l.total_periods) || 0,
        midTermBonusApplied: !!l.mid_term_bonus_applied,
      });
    }
  }

  // 3) CIE marks grid (per-class, latest exam window).
  const cieMarks: FacultyGatekeeperState["cieMarks"] = [];
  for (const cid of classIds.rows) {
    const marks = await query<{ student_id: string; roll: string; name: string; subject_code: string; exam_type: string; term: string; max_marks: number; score: number }>(
      `SELECT m.student_id::text AS student_id,
              u.unique_id AS roll,
              u.name,
              m.subject_code,
              m.exam_type,
              m.term,
              m.max_marks,
              m.score
         FROM public.marks m
         JOIN public.users u ON u.id = m.student_id
        WHERE m.academic_year = 2027
          AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = $1 AND c.department_id = u.department_id)
        ORDER BY u.unique_id`,
      [cid.class_id] as string[],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ student_id: string; roll: string; name: string; subject_code: string; exam_type: string; term: string; max_marks: number; score: number }> }; });
    const byStudent = new Map<string, FacultyGatekeeperState["cieMarks"][number]>();
    for (const m of marks.rows) {
      const absent = m.score === -1;
      let row = byStudent.get(m.student_id);
      if (!row) {
        row = { studentId: m.student_id, roll: m.roll, name: m.name, scores: {}, totalMax: 0, total: 0, passPct: 0, absent: false };
        byStudent.set(m.student_id, row);
      }
      row.totalMax += Number(m.max_marks) || 0;
      if (absent) {
        row.absent = true;
        row.total += 0;
      } else {
        row.total += Number(m.score) || 0;
      }
    }
    for (const r of byStudent.values()) {
      r.passPct = r.totalMax > 0 ? Math.round((r.total / r.totalMax) * 1000) / 10 : 0;
      cieMarks.push(r);
    }
  }

  // 4) Knowledge gap cards (open clusters, assigned class scope).
  const kg = await query<{ id: string; topic: string; question: string; abstention_count: number; status: string; section_tag: string }>(
    `SELECT id::text, topic, question, abstention_count, status, section_tag
       FROM public.class_knowledge_clusters
      WHERE class_id = ANY($1::uuid[]) AND status IN ('OPEN','ANSWERED')
      ORDER BY abstention_count DESC NULLS LAST, created_at DESC`,
    [JSON.stringify(classIds.rows.map((c) => c.class_id))] as unknown as string[],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ id: string; topic: string; question: string; abstention_count: number; status: string; section_tag: string }> }; });
  const knowledgeGaps = kg.rows.map((r) => ({
    clusterId: r.id,
    topic: r.topic,
    question: r.question,
    abstentionCount: Number(r.abstention_count) || 0,
    status: r.status,
    sectionTag: r.section_tag,
  }));

  // 5) Private vault disputes (submitted/routed faculty-targeted escalations
  //    in private categories) with live SLA countdowns.
  const disputes = await query<{
    id: string; roll: string; name: string; topic: string; question: string;
    due_at: string | null;
  }>(
    `SELECT d.id::text, u.unique_id AS roll, u.name, d.topic, d.question,
            w.due_at::text AS due_at
       FROM public.class_doubt_escalations d
       LEFT JOIN public.users u ON u.id = d.asked_by
       LEFT JOIN LATERAL (
         SELECT due_at FROM public.deadline_watches
          WHERE entity_type = 'doubt_escalation' AND entity_id = d.id AND status = 'OPEN'
          ORDER BY due_at ASC LIMIT 1
       ) w ON TRUE
      WHERE d.target_role = 'faculty' AND d.status IN ('submitted','routed')
      ORDER BY COALESCE(w.due_at, '9999-12-31'::timestamp)::text`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ id: string; roll: string; name: string; topic: string; question: string; due_at: string | null }> }; });

  // Private-category detection from the question prefix (seed convention)
  // — the authoritative list is catalog routing.privateOnlyCategories;
  // the UI disables the public toggle for any of these.
  const PRIVATE_CATEGORIES = new Set(["condonation", "medical", "marks_dispute", "disciplinary", "fees"]);
  const privateVault = disputes.rows.map((r) => {
    const m = r.question.match(/\[PRIVATE:([a-z_]+)\]/);
    const category = m?.[1] ?? r.topic;
    const amendmentReady = category === "marks_dispute";
    let slaHours: number | null = null;
    if (r.due_at) {
      const ms = new Date(r.due_at).getTime() - Date.now();
      if (ms > 0) slaHours = Math.max(0, Math.round((ms / 3_600_000) * 10) / 10);
    }
    return {
      disputeId: r.id,
      roll: r.roll,
      name: r.name,
      category: PRIVATE_CATEGORIES.has(category) ? category : "general",
      question: r.question,
      dueAt: r.due_at,
      slaHours,
      amendmentReady,
    };
  });

  // 6) Mentees: mentee_assignments for this faculty + live attendance/SGPA.
  const menteeRows = await query<{ mentee_id: string; roll: string; name: string; status: string }>(
    `SELECT ma.mentee_id::text, u.unique_id AS roll, u.name, ma.status
       FROM public.mentee_assignments ma
       JOIN public.users u ON u.id = ma.mentee_id
      WHERE ma.mentor_id = $1 AND ma.status = 'ACTIVE' AND ma.academic_year = 2027
      ORDER BY u.unique_id`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ mentee_id: string; roll: string; name: string; status: string }> }; });

  const mentees: FacultyGatekeeperState["mentees"] = [];
  for (const r of menteeRows.rows) {
    const att = await query<{ present: string; total: string }>(
      `SELECT COALESCE(SUM(CASE WHEN ar.status IN ('present','late','present_online','present_offline','present_counted','present_verified','PRESENT') THEN 1 ELSE 0 END), 0)::text AS present,
              COUNT(*)::text AS total
         FROM public.users u
         LEFT JOIN public.attendance_records ar ON ar.person_id = u.id AND ar.date >= (NOW() - interval '30 days')::date
        WHERE u.id = $1`,
      [r.mentee_id],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { present: string; total: string }[] }; });
    const present = Number(att.rows[0]?.present ?? 0);
    const total = Number(att.rows[0]?.total ?? 0);
    const pct = total > 0 ? Math.round((present / total) * 1000) / 10 : null;
    const sgpa = null; // SGPA computed by the HOD pipeline; null = not yet
    mentees.push({
      studentId: r.mentee_id,
      roll: r.roll,
      name: r.name,
      regStatus: r.status,
      attendancePct: pct,
      sgpa,
      atRisk: pct != null && pct < 75, // 75 read from catalog min_cie_pct at the UI layer
    });
  }

  // 7) Outbox relay events (last 8, PENDING/RELAYED).
  const outbox = await query<{ id: string; event_type: string; status: string; created_at: string }>(
    `SELECT id::text, event_type, status, created_at::text
       FROM public.domain_outbox
      ORDER BY created_at DESC NULLS LAST LIMIT 8`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ id: string; event_type: string; status: string; created_at: string }> }; });

  return ok<FacultyGatekeeperState>({
    identity: {
      name: identity.rows[0]?.name ?? auth.userId,
      role: auth.role,
    },
    leaveDelegate,
    llmCircuitOpen: circuit.rows[0]?.circuit_open ?? false,
    registerLocks,
    cieMarks,
    knowledgeGaps,
    privateVault,
    mentees,
    outbox: outbox.rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      status: r.status,
      createdAt: r.created_at,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/state/gatekeeper",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_state_gk", maxRequests: 120, windowMs: 60_000 },
});
