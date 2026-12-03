-- ============================================================================
-- student_demo_seed.sql
--
-- Deterministic demo data for the student role so every student surface
-- renders with real rows instead of empty states. Idempotent: safe to run
-- repeatedly. Targets the demo account by email (student@jntucej.ac.in),
-- falling back to the first role='student' user.
--
-- Not a migration: demo data should never be part of the schema history.
-- Apply with: node scripts/apply-student-seed.cjs  (or psql -f)
-- ============================================================================

DO $$
DECLARE
  sid UUID;
BEGIN
  SELECT id INTO sid FROM public.users
   WHERE lower(email) = 'student@jntucej.ac.in' AND role = 'student'
   LIMIT 1;
  IF sid IS NULL THEN
    SELECT id INTO sid FROM public.users
     WHERE role = 'student' AND deleted_at IS NULL
     ORDER BY created_at LIMIT 1;
  END IF;
  IF sid IS NULL THEN
    RAISE NOTICE 'student_demo_seed: no student user found, skipping';
    RETURN;
  END IF;

  -- 1. Student details (the profile every student API joins through).
  INSERT INTO public.student_details (
    user_id, roll, year, section, student_type, current_entry_type, gender,
    department, branch, semester, regulation, course, student_name, email
  )
  VALUES (
    sid, '25JJ5A0501', 3, 'A', 'DM', 'day_scholar', 'male',
    'CSE', 'CSE', '5', 'JJR23', 'B.TECH', 'Student', 'student@jntucej.ac.in'
  )
  ON CONFLICT (user_id) DO UPDATE SET
    roll = EXCLUDED.roll,
    year = EXCLUDED.year,
    section = EXCLUDED.section,
    student_type = EXCLUDED.student_type,
    current_entry_type = EXCLUDED.current_entry_type,
    gender = EXCLUDED.gender,
    department = EXCLUDED.department,
    branch = EXCLUDED.branch,
    semester = EXCLUDED.semester,
    regulation = EXCLUDED.regulation,
    course = EXCLUDED.course,
    student_name = EXCLUDED.student_name,
    email = EXCLUDED.email;

  -- 2. Attendance: 24 marked sessions across the current + previous month.
  IF NOT EXISTS (SELECT 1 FROM public.attendance_records WHERE person_id = sid) THEN
    INSERT INTO public.attendance_records (person_id, date, status, time_in, time_out, meta)
    SELECT sid,
           d::date,
           CASE WHEN (row_number() OVER (ORDER BY d)) % 5 = 0 THEN 'ABSENT' ELSE 'PRESENT' END,
           (d::date + time '09:00')::timestamptz,
           (d::date + time '09:50')::timestamptz,
           jsonb_build_object(
             'subject_code',
             (ARRAY['CS501','CS502','CS503','CS504'])[1 + ((row_number() OVER (ORDER BY d)) % 4)]
           )
      FROM generate_series(
             (CURRENT_DATE - INTERVAL '24 days')::date,
             CURRENT_DATE,
             INTERVAL '1 day'
           ) AS d
     WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5;
  END IF;

  -- 3. Published marks (grade card).
  IF NOT EXISTS (SELECT 1 FROM public.marks WHERE student_id = sid) THEN
    INSERT INTO public.marks
      (student_id, subject_code, exam_type, academic_year, term, max_marks, score, status, published_at)
    VALUES
      (sid, 'CS501', 'INTERNAL',   2026, 'SEM5', 30, 26, 'PUBLISHED', now()),
      (sid, 'CS502', 'INTERNAL',   2026, 'SEM5', 30, 24, 'PUBLISHED', now()),
      (sid, 'CS503', 'INTERNAL',   2026, 'SEM5', 30, 28, 'PUBLISHED', now()),
      (sid, 'CS501', 'EXTERNAL',   2026, 'SEM5', 70, 58, 'PUBLISHED', now()),
      (sid, 'CS502', 'EXTERNAL',   2026, 'SEM5', 70, 61, 'PUBLISHED', now()),
      (sid, 'CS503', 'EXTERNAL',   2026, 'SEM5', 70, 55, 'PUBLISHED', now());
  END IF;

  -- 4. Library account.
  IF NOT EXISTS (SELECT 1 FROM public.library_issues WHERE student_id = sid) THEN
    INSERT INTO public.library_books (id, title, author, isbn, copies, shelf)
    VALUES ('11111111-1111-1111-1111-111111111111',
            'Introduction to Algorithms', 'Cormen et al.', '9780262046305', 3, 'CS-A1')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.library_issues (student_id, book_id, issued_at, due_at, fine, status)
    VALUES (sid, '11111111-1111-1111-1111-111111111111',
            now() - INTERVAL '6 days', now() + INTERVAL '8 days', 0, 'ISSUED');
  END IF;

  -- 5. Scholarships + aid.
  IF NOT EXISTS (SELECT 1 FROM public.scholarships WHERE student_id = sid) THEN
    INSERT INTO public.scholarships (student_id, scheme, status, amount, academic_year, notes)
    VALUES
      (sid, 'ePASS Merit Scholarship', 'APPROVED', 12000, 2026, 'Sanctioned for AY 2026-27'),
      (sid, 'Minority Welfare Grant',   'APPLIED',   8000, 2026, 'Awaiting verification');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.scholarship_awards WHERE student_id = sid) THEN
    INSERT INTO public.scholarship_awards (student_id, scheme_name, amount, status)
    VALUES
      (sid, 'MERIT_SCHOLARSHIP_2026', 12000, 'APPROVED'),
      (sid, 'MERIT_SCHOLARSHIP_2026',  4000, 'PENDING');
  END IF;

  -- 6. Fee items.
  IF NOT EXISTS (SELECT 1 FROM public.fee_items WHERE student_id = sid) THEN
    INSERT INTO public.fee_items (student_id, fee_type, amount, paid, due_date, status)
    VALUES
      (sid, 'tuition_semester_5', 55000, 0,    CURRENT_DATE + 12, 'DUE'),
      (sid, 'exam_fees',           3500, 0,    CURRENT_DATE + 30, 'DUE'),
      (sid, 'library_fee',          500, 500,  CURRENT_DATE - 20, 'PAID');
  END IF;

  RAISE NOTICE 'student_demo_seed: seeded student %', sid;
END $$;

REFRESH MATERIALIZED VIEW CONCURRENTLY public.class_leaderboards;
