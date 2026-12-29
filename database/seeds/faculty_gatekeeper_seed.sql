-- Deterministic faculty Stage-1 gatekeeper seed (idempotent).
-- Anchor day: Friday 2026-11-27 (class_periods day_of_week 5 exists).
-- 1) Register locks: CSE-A theory (LOCKED, previous fortnight) + CSE-B lab (OPEN, current)
INSERT INTO public.attendance_register_locks (class_id, faculty_id, period_label, period_start, period_end, total_periods, mid_term_bonus_applied, lock_status, locked_at, locked_by)
VALUES
  ('c0ffee00-0000-4c5e-a111-000000000001', 'd3521b71-84b2-4a61-b155-a670684602e6',
   'Nov 01 - Nov 15 Fortnight (Locked)', DATE '2026-11-01', DATE '2026-11-15', 20, false, 'LOCKED', NOW() - interval '2 hours', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001', 'd3521b71-84b2-4a61-b155-a670684602e6',
   'Nov 16 - Nov 30 Fortnight (Open for Lock)', DATE '2026-11-16', DATE '2026-11-30', 20, false, 'OPEN', NULL, NULL)
ON CONFLICT DO NOTHING;

-- 2) Attendance records for the 5 CSE 3A students on anchor day (deterministic
--    percentages: 36/20, 33/20, 30/20, 29/20, 27/20 -> 72%, 66%, 60%, 58%, 54%;
--    the amendment demo student is the 29/20 one).
INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, meta, time_in, time_out, direction)
SELECT u.id, :anchor, 'PRESENT',
       'fgk-rollcall-' || u.id::text,
       jsonb_build_object('attendance_amendments_seed', true,
                          'attended_periods', CASE u.unique_id
                            WHEN '24JJ1A0501' THEN 36
                            WHEN '24JJ1A0502' THEN 33
                            WHEN '24JJ1A0503' THEN 30
                            WHEN '24JJ1A0504' THEN 29
                            WHEN '24JJ1A0505' THEN 27 END,
                          'total_periods', 20),
       ((:anchor)::timestamp + '09:00:00'::interval), ((:anchor)::timestamp + '09:45:00'::interval), 'ENTRY'
FROM public.users u
WHERE u.unique_id IN ('24JJ1A0501','24JJ1A0502','24JJ1A0503','24JJ1A0504','24JJ1A0505')
  AND NOT EXISTS (
    SELECT 1 FROM public.attendance_records ar
    WHERE ar.dedupe_key = 'fgk-rollcall-' || u.id::text
  );

-- 3) Marks: DRAFT CIE marks for the same cohort, per exam_type.
INSERT INTO public.marks (student_id, class_id, subject_code, exam_type, academic_year, term, max_marks, score, status, entered_by)
SELECT u.id, 'c0ffee00-0000-4c5e-a111-000000000001', 'MA1', 'INTERNAL', 2027, 'MID-1', 30,
       CASE u.unique_id
         WHEN '24JJ1A0501' THEN 26 WHEN '24JJ1A0502' THEN 24 WHEN '24JJ1A0503' THEN 19
         WHEN '24JJ1A0504' THEN 22 WHEN '24JJ1A0505' THEN 11 END,
       'DRAFT', 'd3521b71-84b2-4a61-b155-a670684602e6'
FROM public.users u
WHERE u.unique_id IN ('24JJ1A0501','24JJ1A0502','24JJ1A0503','24JJ1A0504','24JJ1A0505')
  AND NOT EXISTS (
    SELECT 1 FROM public.marks m
    WHERE m.student_id = u.id AND m.class_id = 'c0ffee00-0000-4c5e-a111-000000000001'
      AND m.exam_type = 'INTERNAL' AND m.term = 'MID-1' AND m.academic_year = 2027
  );

-- 4) Knowledge gap cards (2 clustered @agent abstentions, threshold from
--    routing_policies.academic.doubt_bridge_academic_exam: SLA 24h).
INSERT INTO public.class_knowledge_clusters (class_id, subject_code, section_tag, topic, question, sample_questions, abstention_count, status)
SELECT
  'c0ffee00-0000-4c5e-a111-000000000001'::uuid, 'MA1', 'JJR23 - CSE-A - Official',
  'MID-1 viva & lab record scheduling',
  'Does the CS505PC lab internal viva happen before or after Mid-2?',
  '["Is the CS505PC lab internal exam before Mid-2 or after Mid-2?", "Do we need spiral-bound lab records signed before the viva?"]'::jsonb,
  5, 'OPEN'
WHERE NOT EXISTS (
  SELECT 1 FROM public.class_knowledge_clusters
  WHERE subject_code = 'MA1' AND topic = 'MID-1 viva & lab record submission date'
)
UNION ALL
SELECT
  'c0ffee00-0000-4c5e-a111-000000000001'::uuid, 'MA1', 'JJR23 - CSE-A - Official',
  'Mid-1 +2 period attendance credit rule for medical absentees',
  'Do students who wrote Mid-1 automatically get +2 attendance periods?',
  '["Do students who wrote Mid-1 get +2 attendance periods automatically?", "How is the +2 period credit applied in CS501PC?"]'::jsonb,
  4, 'OPEN'
WHERE NOT EXISTS (
  SELECT 1 FROM public.class_knowledge_clusters
  WHERE subject_code = 'MA1' AND topic = 'Mid-1 +2 period attendance credit rule for medical absentees'
);

-- 5) Private vault disputes: one marks_dispute (amendment-ready) + one
--    condonation. Category carried in the question prefix (live schema has
--    no meta column on class_doubt_escalations); group_id = class group row.
INSERT INTO public.class_doubt_escalations (group_id, source_message_id, asked_by, routed_by, topic, question, target_role, escalation_chain, status, subject_code)
SELECT
  g.id, NULL::uuid, u.id, 'd3521b71-84b2-4a61-b155-a670684602e6',
  'exam',
   u.unique_id || ' ' || u.name || ' - [PRIVATE:marks_dispute] Oct 15/16 MA1 attendance missing after H0201 sync',
  'faculty', ARRAY['faculty','hod','oie']::text[], 'submitted', 'MA1'
FROM public.users u
CROSS JOIN LATERAL (
  SELECT id FROM public.chat_groups
  WHERE group_type = 'class' AND name LIKE 'CSE 3A'
  ORDER BY id LIMIT 1
) g
WHERE u.unique_id = '24JJ1A0504'
  AND NOT EXISTS (
    SELECT 1 FROM public.class_doubt_escalations d
    WHERE d.asked_by = u.id AND d.topic = 'exam' AND d.status = 'submitted'
      AND d.question LIKE '%PRIVATE:marks_dispute%'
  );

INSERT INTO public.class_doubt_escalations (group_id, source_message_id, asked_by, routed_by, topic, question, target_role, escalation_chain, status, subject_code)
SELECT
  g.id, NULL::uuid, u.id, 'd3521b71-84b2-4a61-b155-a670684602e6',
  'policy',
   u.unique_id || ' ' || u.name || ' - [PRIVATE:condonation] CAC medical condonation request',
  'faculty', ARRAY['faculty','hod','oie']::text[], 'submitted', 'MA1'
FROM public.users u
CROSS JOIN LATERAL (
  SELECT id FROM public.chat_groups
  WHERE group_type = 'class' AND name LIKE 'CSE 3A'
  ORDER BY id LIMIT 1
) g
WHERE u.unique_id = '24JJ1A0505'
  AND NOT EXISTS (
    SELECT 1 FROM public.class_doubt_escalations d
    WHERE d.asked_by = u.id AND d.topic = 'policy' AND d.status = 'submitted'
      AND d.question LIKE '%PRIVATE:condonation%'
  );

-- 6) SLA deadline watches on both disputes (24h SLA from routing_policies).
INSERT INTO public.deadline_watches (watch_type, entity_type, entity_id, due_at, status)
SELECT 'SLA_ESCALATION', 'doubt_escalation', d.id, NOW() + (6 || ' hours')::interval, 'OPEN'
FROM public.class_doubt_escalations d
WHERE d.target_role = 'faculty' AND d.topic = 'exam' AND d.status = 'submitted'
  AND d.question LIKE '%24JJ1A0504%'
  AND NOT EXISTS (
    SELECT 1 FROM public.deadline_watches w
    WHERE w.entity_type = 'doubt_escalation' AND w.entity_id = d.id AND w.status = 'OPEN'
  );

INSERT INTO public.deadline_watches (watch_type, entity_type, entity_id, due_at, status)
SELECT 'SLA_ESCALATION', 'doubt_escalation', d.id, NOW() + (15 || ' hours')::interval, 'OPEN'
FROM public.class_doubt_escalations d
WHERE d.target_role = 'faculty' AND d.topic = 'policy' AND d.status = 'submitted'
  AND d.question LIKE '%24JJ1A0505%'
  AND NOT EXISTS (
    SELECT 1 FROM public.deadline_watches w
    WHERE w.entity_type = 'doubt_escalation' AND w.entity_id = d.id AND w.status = 'OPEN'
  );

-- 7) Mentee assignments: 5 students to the CSE 3A class teacher (existing
--    candidate faculty), with reg_status carried on mentee_assignments.status.
INSERT INTO public.mentee_assignments (mentor_id, mentee_id, academic_year, status, assigned_by)
SELECT 'd3521b71-84b2-4a61-b155-a670684602e6', u.id, 2027,
       'ACTIVE',
       'd3521b71-84b2-4a61-b155-a670684602e6'
FROM public.users u
WHERE u.unique_id IN ('24JJ1A0501','24JJ1A0502','24JJ1A0503','24JJ1A0504','24JJ1A0505')
  AND NOT EXISTS (
    SELECT 1 FROM public.mentee_assignments ma
    WHERE ma.mentor_id = 'd3521b71-84b2-4a61-b155-a670684602e6'
      AND ma.mentee_id = u.id AND ma.academic_year = 2027
  );

-- 8) Domain outbox: the LOCKED register's ATTENDANCE_LOCKED relay event.
INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
VALUES
  ('ATTENDANCE_LOCKED',
   '{"scope":"CSE-A - MA1 (Nov 01-15)"}'::jsonb,
   'SENT',
   'fgk-attendance-locked-cse-a')
ON CONFLICT (idempotency_key) DO NOTHING;

-- 9) One confirmed_knowledge entry (the "42 rules taught" counter seed).
INSERT INTO public.confirmed_knowledge (question_pattern, answer_text, topic, class_id, subject_code, department_id, batch_year, regulation, persona, effective_from, confirmed_by, confirmed_by_role, source_kind, source_ref)
SELECT
  'lab internal viva scheduling',
  'The CS505PC integrated lab internal viva is conducted after the Mid-2 window; spiral-bound records must be signed before submission.',
  'academic',
  'c0ffee00-0000-4c5e-a111-000000000001', 'MA1', 'CSE', '24', 'JJR23', 'all',
  NOW() - interval '30 days',
  'd3521b71-84b2-4a61-b155-a670684602e6', 'faculty', 'faculty_confirmation', 'fgk-seed'
WHERE NOT EXISTS (
  SELECT 1 FROM public.confirmed_knowledge ck WHERE ck.source_ref = 'fgk-seed'
);

SELECT 'locks:', lock_status, COUNT(*) FROM public.attendance_register_locks GROUP BY lock_status ORDER BY 1;
SELECT 'marks:', exam_type, COUNT(*) FROM public.marks WHERE academic_year = 2027 GROUP BY exam_type;
SELECT 'kg:', status, COUNT(*) FROM public.class_knowledge_clusters GROUP BY status;
SELECT 'escalations:', topic, status, COUNT(*) FROM public.class_doubt_escalations GROUP BY topic, status ORDER BY 1;
SELECT 'watch:', watch_type, status FROM public.deadline_watches WHERE watch_type = 'SLA_ESCALATION' AND status = 'OPEN';
SELECT 'mentees:', COUNT(*) FROM public.mentee_assignments WHERE academic_year = 2027;
SELECT 'outbox:', event_type FROM public.domain_outbox WHERE idempotency_key = 'fgk-attendance-locked-cse-a';

-- 10) Faculty nav items (policy-as-data).
INSERT INTO public.faculty_nav_items (item_key, label, icon, href, sort_order)
VALUES
  ('overview',   'Overview',              'gauge',     '/faculty',            1),
  ('attendance', 'Attendance & Roll Call','clipboard', '/faculty/attendance', 2),
  ('evaluations','Academics',              'users',     '/faculty/academics',3),
  ('mentees',    'Mentees & Reg',         'users',     '/faculty/academics?tab=mentees', 4),
  ('bridge',     'Authority Bridge',      'shield',    '/faculty/academics?tab=bridge',5),
  ('schedule',   'Schedule & Map',        'calendar',  '/faculty/schedule',   6),
  ('marks',      'CIE Marks Entry',        'list',      '/faculty/marks',      7),
  ('attendance-take','Take Attendance',     'list',      '/faculty/attendance/take', 8),
  ('assignments','Assignments',            'clipboard', '/faculty/assignments',8),
  ('materials',  'Study Materials',        'book',      '/faculty/materials',  9),
  ('exams',      'Internal Exam Proposals','calendar',  '/faculty/academics?tab=internal', 10),
  ('timetable',        'Timetable',            'calendar', '/faculty/timetable',              20),
  ('teaching-history', 'Teaching History',     'list',     '/faculty/teaching-history',       21),
  ('spatial-map',      'Spatial Map',          'map',      '/faculty/spatial-map',            22),
  ('attendance-import','Attendance Import',    'list',     '/faculty/attendance/import',      23),
  ('period-review',    'Period Review',        'list',     '/faculty/attendance/period-review',24),
  ('notifications',    'Notifications',        'list',     '/faculty/notifications',          25),
  ('imports',          'Import Wizard',        'list',     '/faculty/imports/wizard',         26),
  ('profile',          'Profile',              'user',     '/faculty/profile',                27)
ON CONFLICT (item_key) DO NOTHING;

SELECT 'nav:', COUNT(*) FROM public.faculty_nav_items;

SELECT 'policy:', COUNT(*) FROM public.policy_versions WHERE policy_domain='faculty_gatekeeper' AND status='ACTIVE' AND config_payload->'attendance_policy' IS NOT NULL;
-- 12) Faculty gatekeeper policy row (the SINGLE ACTIVE version; deduped).
INSERT INTO public.policy_versions (policy_domain, version_label, status, scope_filter, config_payload)
SELECT
  'faculty_gatekeeper', '2026.11.5-JJR23-full', 'ACTIVE',
  '{"regulation":"JJR23","department":"CSE"}'::jsonb,
  '{
     "attendance_policy": {
       "min_cie_pct": 75, "pass_cie_pct": 35,
       "mid_term_bonus_periods": 2, "absent_sentinel": -1, "condonation_pct": 65
     },
     "evaluation_schema": {
       "theory": [
         {"key":"mid_avg","label":"Mid Avg","max_marks":30},
         {"key":"assignments","label":"Assignments","max_marks":10}
       ],
       "lab": [
         {"key":"day_to_day","label":"Day-to-Day","max_marks":15},
         {"key":"lab_internal","label":"Lab Internal","max_marks":10}
       ]
     },
     "routing_policies": {
       "sla_timeout_hours": 24,
       "private_only_categories": ["condonation","medical","marks_dispute","disciplinary","fees"],
       "abstention_cluster_threshold": 2,
       "escalation_chain": ["faculty","hod","oie"]
     },
     "faculty_form_schemas": ["attendance_amendment","class_reschedule","lab_swap","leave_delegation","faculty_grievance"]
   }'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM public.policy_versions
  WHERE policy_domain = 'faculty_gatekeeper' AND status = 'ACTIVE'
    AND config_payload->'attendance_policy' IS NOT NULL
);

SELECT 'policy:', COUNT(*) FROM public.policy_versions WHERE policy_domain='faculty_gatekeeper' AND status='ACTIVE' AND config_payload->'attendance_policy' IS NOT NULL;
