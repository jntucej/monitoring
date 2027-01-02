// src/lib/student/academic-status.ts
// Student academic status: every period for the student's sections, plus
// per-subject syllabus completion derived from published units and the
// teaching materials linked to them.
//
// Completion is null (not 0%) when a subject has no published syllabus units:
// an empty syllabus is not zero progress.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  loadPublishedSlots,
  loadUserNames,
  resolveStudentFeedSections,
} from "@/lib/timetable-feed";
import { TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";

export interface AcademicUnitDto {
  unitNo: number;
  title: string;
  materials: number;
  completed: boolean;
  /** Resources uploaded by faculty and linked to this unit. */
  resources: MaterialDto[];
}

export interface MaterialDto {
  id: string;
  title: string;
  kind: string;
  createdAt: string;
  facultyName: string | null;
  unitId: string | null;
}

export interface AcademicSubjectDto {
  key: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  units: AcademicUnitDto[];
  totalUnits: number;
  completedUnits: number;
  completionPct: number | null;
  materialsCount: number;
  materialsUnassigned: number;
  latestMaterial: MaterialDto | null;
  nextTopic: string | null;
}

export interface AcademicPeriodDto {
  date: string;
  weekday: number;
  periodNo: number;
  start: string;
  end: string;
  room: string | null;
  faculty: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
}

export interface StudentAcademicStatus {
  generatedAt: string;
  student: {
    name: string | null;
    roll: string | null;
    year: number | null;
    section: string | null;
    department: string | null;
  };
  periods: AcademicPeriodDto[];
  subjects: AcademicSubjectDto[];
  nextPeriod: AcademicPeriodDto | null;
  syllabusPublished: boolean;
  notice: string | null;
}

const WINDOW_DAYS = 14;

function istNow(): { date: string; time: string } {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return {
    date: now.toISOString().slice(0, 10),
    time: now.toISOString().slice(11, 16),
  };
}

function addDaysIST(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayIST(date: string): number {
  // 1=Mon .. 7=Sun, matching class_periods.day_of_week.
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

function subjectKey(classId: string, subjectCode: string): string {
  return `${classId}::${subjectCode}`;
}

function latestMaterial(materials: MaterialDto[]): MaterialDto | null {
  if (materials.length === 0) return null;
  return materials
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function computeSubjectSummary(input: {
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  units: Array<{ id: string; unitNo: number; title: string }>;
  materials: MaterialDto[];
}): AcademicSubjectDto {
  const materialsByUnit = new Map<string, MaterialDto[]>();
  for (const m of input.materials) {
    if (!m.unitId) continue;
    const list = materialsByUnit.get(m.unitId) ?? [];
    list.push(m);
    materialsByUnit.set(m.unitId, list);
  }

  const units = input.units
    .slice()
    .sort((a, b) => a.unitNo - b.unitNo)
    .map((u) => {
      const count = materialsByUnit.get(u.id)?.length ?? 0;
      const unitResources = materialsByUnit.get(u.id) ?? [];
      return {
        unitNo: u.unitNo,
        title: u.title,
        materials: count,
        completed: count > 0,
        resources: unitResources,
      };
    });

  const completedUnits = units.filter((u) => u.completed).length;
  const totalUnits = units.length;
  const incomplete = units.find((u) => !u.completed);
  const latest = latestMaterial(input.materials);

  return {
    key: subjectKey(input.classId, input.subjectCode),
    classId: input.classId,
    className: input.className,
    subjectCode: input.subjectCode,
    subjectName: input.subjectName,
    units,
    totalUnits,
    completedUnits,
    completionPct:
      totalUnits === 0 ? null : Math.round((completedUnits / totalUnits) * 100),
    materialsCount: input.materials.length,
    materialsUnassigned: input.materials.filter((m) => !m.unitId).length,
    latestMaterial: latest,
    nextTopic: incomplete?.title ?? latest?.title ?? null,
  };
}

interface StudentProfileRow {
  full_name: string | null;
  roll: string | null;
  year: number | null;
  section: string | null;
  department: string | null;
}

async function loadStudentProfile(
  userId: string,
): Promise<StudentAcademicStatus["student"]> {
  const { rows } = await query<StudentProfileRow>(
    `SELECT u.full_name, sd.roll, sd.year, sd.section, sd.department
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.id = $1::uuid`,
    [userId],
  ).catch(() => ({ rows: [] as StudentProfileRow[] }));

  const row = rows[0];
  return {
    name: row?.full_name ?? null,
    roll: row?.roll ?? null,
    year: row?.year ?? null,
    section: row?.section ?? null,
    department: row?.department ?? null,
  };
}

interface UnitRow {
  id: string;
  class_id: string;
  subject_code: string;
  unit_no: number;
  title: string;
}

interface MaterialRow {
  id: string;
  class_id: string;
  subject_code: string | null;
  title: string;
  kind: string;
  created_at: string;
  unit_id: string | null;
  faculty_name: string | null;
}

function toMaterialDto(row: MaterialRow): MaterialDto {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    createdAt: row.created_at,
    facultyName: row.faculty_name,
    unitId: row.unit_id,
  };
}

export async function getStudentAcademicStatusData(
  auth: AuthContext,
): Promise<StudentAcademicStatus> {
  const generatedAt = new Date().toISOString();
  const student = await loadStudentProfile(auth.userId);

  const sectionIds = await resolveStudentFeedSections(
    TIMETABLE_TENANT_ID,
    auth.userId,
  ).catch(() => [] as string[]);
  const slots =
    sectionIds.length > 0
      ? await loadPublishedSlots({ sectionIds }).catch(() => null)
      : null;

  if (!slots || slots.length === 0) {
    return {
      generatedAt,
      student,
      periods: [],
      subjects: [],
      nextPeriod: null,
      syllabusPublished: false,
      notice:
        slots === null ? "timetable_unavailable" : "no_published_timetable",
    };
  }

  const classIds = Array.from(
    new Set(slots.map((s) => s.classId).filter((c): c is string => Boolean(c))),
  );
  const facultyIds = Array.from(
    new Set(
      slots.map((s) => s.facultyId).filter((f): f is string => Boolean(f)),
    ),
  );
  const facultyNames = await loadUserNames(facultyIds).catch(
    () => new Map<string, string>(),
  );

  const classRows = classIds.length
    ? await query<{ id: string; name: string | null }>(
        `SELECT id::text AS id, name FROM public.classes WHERE id = ANY($1::uuid[])`,
        [classIds],
      ).catch(() => ({ rows: [] as { id: string; name: string | null }[] }))
    : { rows: [] as { id: string; name: string | null }[] };
  const classNames = new Map(
    classRows.rows.map((c) => [c.id, c.name ?? "Class"]),
  );

  const [unitsResult, materialsResult] = await Promise.all([
    classIds.length
      ? query<UnitRow>(
          `SELECT id::text, class_id, subject_code, unit_no, title
             FROM public.syllabus_units
            WHERE class_id = ANY($1::uuid[])
            ORDER BY class_id, subject_code, unit_no`,
          [classIds],
        ).catch(() => ({ rows: [] as UnitRow[] }))
      : Promise.resolve({ rows: [] as UnitRow[] }),
    classIds.length
      ? query<MaterialRow>(
          `SELECT m.id::text, m.class_id, m.subject_code, m.title, m.kind,
                  m.created_at::text, m.unit_id::text, u.name AS faculty_name
             FROM public.study_materials m
             LEFT JOIN public.users u ON u.id = m.faculty_id
            WHERE m.class_id = ANY($1::uuid[])`,
          [classIds],
        ).catch(() => ({ rows: [] as MaterialRow[] }))
      : Promise.resolve({ rows: [] as MaterialRow[] }),
  ]);

  const subjects = new Map<string, AcademicSubjectDto>();
  for (const slot of slots) {
    if (!slot.classId) continue;
    const key = subjectKey(slot.classId, slot.subjectCode);
    if (!subjects.has(key)) {
      subjects.set(key, {
        key,
        classId: slot.classId,
        className: classNames.get(slot.classId) ?? slot.className ?? "Class",
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName || slot.subjectCode,
        units: [],
        totalUnits: 0,
        completedUnits: 0,
        completionPct: null,
        materialsCount: 0,
        materialsUnassigned: 0,
        latestMaterial: null,
        nextTopic: null,
      });
    }
  }

  const unitsByKey = new Map<
    string,
    Array<{ id: string; unitNo: number; title: string }>
  >();
  for (const row of unitsResult.rows) {
    const key = subjectKey(row.class_id, row.subject_code);
    const list = unitsByKey.get(key) ?? [];
    list.push({ id: row.id, unitNo: row.unit_no, title: row.title });
    unitsByKey.set(key, list);
  }

  const materialsByKey = new Map<string, MaterialDto[]>();
  for (const row of materialsResult.rows) {
    if (!row.subject_code) continue;
    const key = subjectKey(row.class_id, row.subject_code);
    const list = materialsByKey.get(key) ?? [];
    list.push(toMaterialDto(row));
    materialsByKey.set(key, list);
  }

  const subjectsOut = Array.from(subjects.values()).map((subject) =>
    computeSubjectSummary({
      classId: subject.classId,
      className: subject.className,
      subjectCode: subject.subjectCode,
      subjectName: subject.subjectName,
      units: unitsByKey.get(subject.key) ?? [],
      materials: materialsByKey.get(subject.key) ?? [],
    }),
  );

  const today = istNow();
  const dates = Array.from({ length: WINDOW_DAYS }, (_, i) =>
    addDaysIST(today.date, i),
  );
  const periods: AcademicPeriodDto[] = [];
  const seen = new Set<string>();

  for (const slot of slots) {
    if (!slot.classId) continue;
    for (const date of dates) {
      if (weekdayIST(date) !== slot.weekdayIso) continue;
      const key = `${date}::${slot.classId}::${slot.periodNo}::${slot.subjectCode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      periods.push({
        date,
        weekday: slot.weekdayIso,
        periodNo: slot.periodNo,
        start: slot.start,
        end: slot.end,
        room: slot.room,
        faculty: slot.facultyId
          ? (facultyNames.get(slot.facultyId) ?? "TBA")
          : "TBA",
        classId: slot.classId,
        className: classNames.get(slot.classId) ?? slot.className ?? "Class",
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName || slot.subjectCode,
      });
    }
  }

  periods.sort(
    (a, b) => a.date.localeCompare(b.date) || a.periodNo - b.periodNo,
  );

  const upcoming = periods.filter(
    (p) =>
      p.date > today.date || (p.date === today.date && p.start >= today.time),
  );
  const nextPeriod = upcoming[0] ?? periods[0] ?? null;

  return {
    generatedAt,
    student,
    periods,
    subjects: subjectsOut.sort(
      (a, b) =>
        a.className.localeCompare(b.className) ||
        a.subjectCode.localeCompare(b.subjectCode),
    ),
    nextPeriod,
    syllabusPublished: subjectsOut.some((s) => s.totalUnits > 0),
    notice: null,
  };
}
