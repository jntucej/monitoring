// src/lib/user-import.ts
// Bulk user import engine — roll-number (H.T NO.) driven.
//
// The roll number is the single source of truth: it is decoded to derive
// year of study, batch, entry type and branch. Sheet columns are used for
// names/contacts; anything that can be computed from the roll is NEVER
// hardcoded (year is calculated from the Indian academic year, July start).
import { errMsg } from "@/lib/err-msg";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { Role } from "@/lib/types";
import { addAudit, linkGuardianToStudentRow, ensureGuardianLink } from "@/lib/db";
import { query } from "@/lib/postgres";
import { IMPORT_ERROR_CODES } from "@/lib/import-error-codes";
import bcrypt from "bcryptjs";
import pLimit from "p-limit";
import crypto, { randomInt } from "crypto";
import { hash } from "@/server/lib/crypto";
import {
  parseRollNumber,
  getStudentYearFromRoll,
  getBatchFromRoll,
} from "@/lib/rollNumber";
const VALID_ROLES: Role[] = [
  "operator", "admin", "sysadmin", "parent", "student",
  "principal", "faculty", "staff", "worker",
];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DepartmentRef {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  numeric_code: string | null;
}

/**
 * Load the live department registry so the importer can resolve whatever key
 * the sheet carries (departments.id UUID, code, short name, numeric code, or
 * full name) to ONE canonical value: departments.code.
 *
 * Import must use the same identifier that was configured in the Departments
 * console, otherwise students land with users.department_id = NULL and the
 * branch view shows zero members. DB drift degrades to an empty list (the
 * importer then keeps the sheet's raw value instead of hard-failing).
 */
async function loadDepartmentRefs(): Promise<DepartmentRef[]> {
  try {
    const { rows } = await query<DepartmentRef>(
      `SELECT id, code, name, short_name, numeric_code
         FROM public.departments
        ORDER BY code ASC`,
    );
    return rows;
  } catch (err) {
    console.warn("[user-import] department registry unavailable:", errMsg(err));
    return [];
  }
}

/** Resolve a sheet value against the live department registry. */
function resolveDepartmentRef(
  reference: string | undefined,
  refs: DepartmentRef[],
): DepartmentRef | null {
  const raw = (reference ?? "").trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  const rawNumber = /^\d+$/.test(raw) ? Number(raw) : null;
  return (
    refs.find((d) => {
      const numeric = (d.numeric_code ?? "").trim();
      // Numeric codes are stored zero-padded ("05"); accept the unpadded form
      // a spreadsheet cell may hold ("5").
      const numericMatch =
        numeric !== "" &&
        (numeric === raw || (rawNumber !== null && /^\d+$/.test(numeric) && Number(numeric) === rawNumber));
      return (
        d.id === raw ||
        d.code.toUpperCase() === upper ||
        (d.short_name ?? "").toUpperCase() === upper ||
        numericMatch ||
        d.name.toUpperCase() === upper
      );
    }) ?? null
  );
}

export interface ImportRow {
  name: string;
  email: string;
  role: Role;
  uniqueId?: string;
  roll?: string;
  employeeId?: string;
  phone?: string;
  department?: string;
  departmentId?: string;
  designation?: string;
  year?: number;
  section?: string;
  batch?: string;
  hostelBlock?: string;
  roomNumber?: string;
  status?: string;
  gender?: string;
  studentType?: string;
  course?: string;
  courseFromRoll?: string;
  fatherName?: string;
  dob?: string;
  landlineNumber?: string;
  identificationMarks1?: string;
  identificationMarks2?: string;
  mobile?: string;
  bloodGroup?: string;
  nationality?: string;
  religion?: string;
  caste?: string;
  subcaste?: string;
  phStatus?: string;
  fatherGuardianName?: string;
  motherName?: string;
  parentMobile?: string;
  parentEmail?: string;
  fatherOccupation?: string;
  incomePerAnnum?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  branch?: string;
  semester?: string;
  regulation?: string;
  admissionDate?: string;
  admissionCategory?: string;
  eamcetHtno?: string;
  eamcetEcetRank?: string;
  htno?: string;
  studentName?: string;
  [key: string]: any;
}

export interface ValidationError {
  row: number;
  field?: string;
  message: string;
  /**
   * Stable machine-readable code identifying the CONDITION (see
   * src/lib/import-error-codes.ts). Additive: consumers reading `.message` /
   * `.row` are unaffected. The code never encodes message wording.
   */
  code?: string;
}

export interface ValidationResult {
  valid: boolean;
  totalRows: number;
  validRows: ImportRow[];
  errors: ValidationError[];
  summary: { total: number; valid: number; invalid: number; skipped: number; };
  /** Rows whose roll already exists in the DB — skipped, never updated. */
  skippedRows: Array<{ row: number; roll: string; name?: string }>;
  /** True when at least one row targets an existing student (re-upload). */
  importedBefore: number;
}

export interface CommitResult {
  success: boolean;
  importedCount: number;
  failedCount: number;
  errors: Array<{ row: number; error: string }>;
  /**
   * Per-row web_bootstrap enrollment codes, keyed by row number. Only
   * populated for new student rows that successfully had a code issued.
   * The admin can download / print this list to hand out-of-band to each
   * student; the code is also persisted in the enrollment_codes table.
   */
  bootstrapCodes: Array<{ row: number; roll: string | null; code: string }>;
  /**
   * One-time credentials for newly-imported users: auto-generated password
   * + one-time login PIN, returned ONCE at commit time. Only present for
   * freshly-created rows. Hashes are persisted; plaintext is never
   * re-served by any later endpoint.
   */
  onboardingCredentials: Array<{
    row: number;
    roll: string | null;
    password: string;
    pin: string;
  }>;
}

/**
 * Per-row outcome of a bulk import. `skippedExisting` rows are NOT errors —
 * the roll already exists, so the row is left untouched (no update). Only
 * `invalid` rows are true validation failures (empty/missing required field).
 */
export interface RowReport {
  /** 1-based row number from the sheet. */
  row: number;
  /** The row's H.T NO. / roll number, when present. */
  roll?: string;
  name?: string;
  email?: string;
  /** imported = committed as new; skipped = already exists in DB; invalid = failed field checks. */
  status: "imported" | "skipped" | "invalid";
  /** Human-readable reason (e.g. 'roll already exists', 'Name is required'). */
  reason: string;
}

export interface BulkImportReport {
  totalRows: number;
  imported: number;
  skipped: number;
  invalid: number;
  /** One entry per input row, in sheet order — drives the downloadable report. */
  rows: RowReport[];
}

/* ------------------------------------------------------------------ */
/* Header / value helpers                                             */
/* ------------------------------------------------------------------ */

function normalizeKey(k: string): string {
  // Normalize all non-alphanumeric separators (space, ., _, /, dash) to a single
  // space. This makes "FATHER/GUARDIAN_NAME", "FATHER_GUARDIAN_NAME" and
  // "FATHER GUARDIAN NAME" all resolve to the same normalized key.
  return k.toUpperCase().replace(/[\s._/]+/g, " ").trim();
}

/** Look up a value in a record by several header aliases (case-insensitive). */
function pick(r: Record<string, string>, ...keys: string[]): string {
  for (const k of keys) {
    const v = r[k];
    if (v && v.trim()) return v.trim();
  }
  // Fall back to a normalized header match (covers "H.T NO." vs "H.T NO", "H T NO" etc.)
  const norm = new Map<string, string>();
  for (const key of Object.keys(r)) norm.set(normalizeKey(key), r[key]);
  for (const k of keys) {
    const v = norm.get(normalizeKey(k));
    if (v && v.trim()) return v.trim();
  }
  return "";
}

/** Parse DOB from the sheet: accepts YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY. */
function normalizeDate(raw: string): string | undefined {
  const v = (raw || "").trim();
  if (!v) return undefined;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2, "0");
    const mm = m[2].padStart(2, "0");
    return `${m[3]}-${mm}-${dd}`;
  }
  return undefined;
}

/** Normalize the sheet's GENDER values into the male/female the DB CHECK wants. */
function normalizeGender(raw: string): string | undefined {
  const v = (raw || "").trim().toLowerCase();
  if (!v) return undefined;
  if (v === "m" || v === "male" || v === "m.") return "male";
  if (v === "f" || v === "female" || v === "f.") return "female";
  return undefined;
}

/* ------------------------------------------------------------------ */
/* CSV parser                                                         */
/* ------------------------------------------------------------------ */

export async function parseCsv(csvText: string): Promise<Record<string, string>[]> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().replace(/^["']|["']$/g, ""));
  const records: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const values: string[] = [];
    let insideQuote = false;
    let currentVal = "";

    for (let c = 0; c < rawLine.length; c++) {
      const char = rawLine[c];
      if (char === '"' || char === "'") {
        insideQuote = !insideQuote;
      } else if (char === "," && !insideQuote) {
        values.push(currentVal.trim().replace(/^["']|["']$/g, ""));
        currentVal = "";
      } else {
        currentVal += char;
      }
    }
    values.push(currentVal.trim().replace(/^["']|["']$/g, ""));

    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] || "";
    });
    records.push(obj);
  }

  return records;
}

/* ------------------------------------------------------------------ */
/* Validate                                                           */
/* ------------------------------------------------------------------ */

export async function validateImport(csvInput: string | ImportRow[]): Promise<ValidationResult> {
  const rawRows: Record<string, string>[] =
    typeof csvInput === "string" ? await parseCsv(csvInput) : (csvInput as any);
  const errors: ValidationError[] = [];
  const validRows: ImportRow[] = [];
  const seenEmails = new Set<string>();
  const departmentRefs = await loadDepartmentRefs();

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const rowNum = i + 1;

    // The sheet's own header names (and programmatic aliases).
    const name = pick(r, "name", "NAME OF THE STUDENT", "NAME", "STUDENT_NAME", "STUDENT NAME");
    const email = pick(r, "email", "EMAIL ID", "EMAIL").toLowerCase();
    const role = (pick(r, "role") || "student").toLowerCase() as Role;
    // H.T NO. is the roll number — the primary identifier.
    // htno/htno are parsed later (below); fold them into rollRaw here so the
    // required-field check + roll decode accept the bare HTNO header too.
    const htnoHeader = pick(r, "htno", "HTNO", "HT NO", "HTNO NO", "HALL TICKET NO");
    const rollRaw = pick(r, "H.T NO.", "HT NO", "H T NO", "HALL TICKET NO", "ROLL", "roll", "uniqueId") || htnoHeader;
    const phone = pick(r, "phone", "PHONE NUMBER", "PHONE");
    const gender = normalizeGender(pick(r, "gender", "GENDER"));
    const dob = normalizeDate(pick(r, "dob", "DOB", "DATE OF BIRTH"));
    const fatherName = pick(r, "fatherName", "FATHER NAME", "FATHERNAME", "GUARDIAN NAME");
    const landlineNumber = pick(r, "LAND LINE 0R PARENT NUMBER", "LANDLINE", "LAND LINE", "PARENT NUMBER", "LANDLINE_NUMBER");
    // COURSE column in the sheet: if it holds a programme label
    // (B.Tech / M.Tech) keep it; if it holds a department name
    // (CSE / IT / ECE / …) it is NOT a programme — route it to
    // `department` instead. The DB trigger (trg_sync_student_derived)
    // owns student_details.course/branch, so the value we store here
    // is only a cross-check, never written blindly.
    const courseRaw = pick(r, "COURSE", "course", "PROGRAM", "DEGREE");
    const DEPT_LIKE = /^(CSE|IT|ECE|EEE|MECH|ME|CS|DA)$/i;
    const courseIsDept = DEPT_LIKE.test(courseRaw.trim());
    const course = courseIsDept ? "" : courseRaw;

    // New student_details columns (all optional, case-insensitive header match).
    const branch = pick(r, "branch", "BRANCH");
    const semester = pick(r, "semester", "SEMESTER");
    const regulation = pick(r, "regulation", "REGULATION");
    const htno = pick(r, "htno", "HTNO", "HT NO", "HTNO NO");
    const studentName = pick(r, "studentName", "STUDENT NAME");
    const mobile = pick(r, "mobile", "MOBILE", "MOBILE NUMBER");
    const bloodGroup = pick(r, "bloodGroup", "BLOOD GROUP", "BLOODGROUP");
    const nationality = pick(r, "nationality", "NATIONALITY");
    const religion = pick(r, "religion", "RELIGION");
    const caste = pick(r, "caste", "CASTE");
    const subcaste = pick(r, "subcaste", "SUBCASTE");
    const phStatus = pick(r, "phStatus", "PH STATUS", "PH_STATUS");
    const identificationMarks1 = pick(r, "identificationMarks1", "IDENTIFICATION MARKS 1", "IDENTIFICATION MARKS_1", "IDENTIFICATIONMARKS1");
    const identificationMarks2 = pick(r, "identificationMarks2", "IDENTIFICATION MARKS 2", "IDENTIFICATION MARKS_2", "IDENTIFICATIONMARKS2");
    const fatherGuardianName = pick(r, "fatherGuardianName", "FATHER GUARDIAN NAME", "FATHER_GUARDIAN_NAME");
    const motherName = pick(r, "motherName", "MOTHER NAME", "MOTHERNAME", "MOTHER_NAME");
    const parentMobile = pick(r, "parentMobile", "PARENT MOBILE", "PARENT_MOBILE", "PARENT MOBILE NUMBER");
    const parentEmail = pick(r, "parentEmail", "PARENT EMAIL", "PARENT_EMAIL");
    const fatherOccupation = pick(r, "fatherOccupation", "FATHER OCCUPATION", "FATHER_OCCUPATION");
    const incomePerAnnum = pick(r, "incomePerAnnum", "INCOME PER ANNUM", "INCOME PER ANNAM", "INCOME_PER_ANNUM");
    const address = pick(r, "address", "ADDRESS");
    const city = pick(r, "city", "CITY");
    const district = pick(r, "district", "DISTRICT");
    const state = pick(r, "state", "STATE");
    const pincode = pick(r, "pincode", "PINCODE", "PIN CODE");
    const eamcetHtno = pick(r, "eamcetHtno", "EAMCET HTNO", "EAMCET_HTNO");
    const eamcetEcetRank = pick(r, "eamcetEcetRank", "EAMCET ECET RANK", "EAMCET_ECET_RANK");
    const admissionDate = normalizeDate(pick(r, "admissionDate", "ADMISSION DATE", "ADMISSION_DATE"));
    const admissionCategory = pick(r, "admissionCategory", "ADMISSION CATEGORY", "ADMISSION_CATEGORY");

    // 1. Name — required (it is the human-readable identifier).
    if (!name) {
      errors.push({ row: rowNum, field: "name", code: IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD, message: "Name is required" });
      continue;
    }

    // 2. Email — required (no auto-generation; the row is reported as invalid).
    if (!email || !EMAIL_REGEX.test(email)) {
      errors.push({ row: rowNum, field: "email", code: IMPORT_ERROR_CODES.ERROR_INVALID_FORMAT, message: "Valid email is required" });
      continue;
    }

    // 3. Roll number (H.T NO.) — required for students; it drives everything else.
    const isStudent = role === "student";
    if (isStudent && !rollRaw) {
      errors.push({ row: rowNum, field: "roll", code: IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD, message: "H.T NO. (roll number) is required for students" });
      continue;
    }

    // 4. Duplicate email in file.
    if (seenEmails.has(email)) {
      errors.push({ row: rowNum, field: "email", code: IMPORT_ERROR_CODES.ERROR_DUPLICATE, message: `Duplicate email ${email} in file` });
      continue;
    }
    seenEmails.add(email);

    // 5. Role sanity.
    if (!VALID_ROLES.includes(role)) {
      errors.push({ row: rowNum, field: "role", code: IMPORT_ERROR_CODES.ERROR_VALUE_NOT_ALLOWED, message: `Invalid role: ${role}` });
      continue;
    }

    // 6. Roll decode — derive year / batch / entry / branch. Never hardcoded.
    const decoded = rollRaw ? parseRollNumber(rollRaw) : null;
    if (isStudent && !decoded) {
      errors.push({
        row: rowNum,
        field: "roll",
        code: IMPORT_ERROR_CODES.ERROR_INVALID_FORMAT,
        message: `H.T NO. "${rollRaw}" does not match the yyJJVVBBNN pattern (e.g. 24JJ1A0501)`,
      });
      continue;
    }

    const derivedYear = isStudent ? (getStudentYearFromRoll(rollRaw, undefined, course) ?? undefined) : undefined;
    const derivedBatch = isStudent ? (getBatchFromRoll(rollRaw) ?? undefined) : undefined;
    const rollCourse = decoded ? decoded.department : undefined;

    // Department key resolution — the sheet may carry departments.id (UUID),
    // the code, the short name, the numeric code, or the full name. Resolve it
    // against the live registry so the imported student is linked to the same
    // branch that was configured in the Departments console.
    const explicitDepartmentRaw =
      pick(r, "departmentId", "DEPARTMENT ID") ||
      pick(r, "department", "DEPARTMENT") ||
      (courseIsDept ? courseRaw : "");
    let departmentRef = resolveDepartmentRef(explicitDepartmentRaw, departmentRefs);
    if (explicitDepartmentRaw && departmentRefs.length > 0 && !departmentRef) {
      errors.push({
        row: rowNum,
        field: "department",
        code: IMPORT_ERROR_CODES.ERROR_REFERENCE_NOT_FOUND,
        message: `Unknown department "${explicitDepartmentRaw}". Use one of: ${departmentRefs
          .map((d) => d.code)
          .slice(0, 20)
          .join(", ")}`,
      });
      continue;
    }
    // No explicit sheet value: fall back to the branch decoded from the roll
    // (e.g. 24JJ1A0501 → CSE), still matching the live registry by code/short.
    if (!departmentRef && rollCourse) {
      departmentRef = resolveDepartmentRef(rollCourse, departmentRefs);
    }
    const canonicalDepartment = departmentRef?.code ?? (explicitDepartmentRaw || rollCourse);

    const rowObj: ImportRow = {
      name,
      email,
      role,
      // The roll number IS the user's unique_id / the system ID.
      uniqueId: rollRaw || (pick(r, "employeeId", "EMPLOYEE ID") || email.split("@")[0]),
      roll: rollRaw || undefined,
      phone,
      gender,
      dob,
      fatherName,
      landlineNumber,
      course: course || undefined,
      // Fallback course from the roll's branch code, used when the sheet's
      // COURSE cell is empty (or held a department value).
      courseFromRoll: rollCourse,
      // year / batch are CALCULATED from the roll (Indian AY, July start).
      year: derivedYear,
      batch: derivedBatch,
      section: pick(r, "section", "SECTION") || "A",
      employeeId: pick(r, "employeeId", "EMPLOYEE ID") || rollRaw || email.split("@")[0],
      department: canonicalDepartment,
      departmentId: departmentRef?.id ?? pick(r, "departmentId", "DEPARTMENT ID"),
      designation: pick(r, "designation", "DESIGNATION"),
      hostelBlock: pick(r, "hostelBlock", "HOSTEL", "assignedHostel"),
      roomNumber: pick(r, "roomNumber", "ROOM", "hostelRoom"),
      // If the sheet carries an explicit student type (HM/HF/DM/DF), honor it.
      studentType: pick(r, "studentType", "STUDENT TYPE", "STUDENT_TYPE", "TYPE") || undefined,
      status: "ACTIVE",
      // New student_details columns (all optional).
      branch: branch || undefined,
      semester: semester || undefined,
      regulation: regulation || undefined,
      htno: htno || undefined,
      studentName: studentName || undefined,
      mobile: mobile || undefined,
      bloodGroup: bloodGroup || undefined,
      nationality: nationality || undefined,
      religion: religion || undefined,
      caste: caste || undefined,
      subcaste: subcaste || undefined,
      phStatus: phStatus || undefined,
      identificationMarks1: identificationMarks1 || undefined,
      identificationMarks2: identificationMarks2 || undefined,
      fatherGuardianName: fatherGuardianName || undefined,
      motherName: motherName || undefined,
      parentMobile: parentMobile || undefined,
      parentEmail: parentEmail || undefined,
      fatherOccupation: fatherOccupation || undefined,
      incomePerAnnum: incomePerAnnum || undefined,
      address: address || undefined,
      city: city || undefined,
      district: district || undefined,
      state: state || undefined,
      pincode: pincode || undefined,
      eamcetHtno: eamcetHtno || undefined,
      eamcetEcetRank: eamcetEcetRank || undefined,
      admissionDate: admissionDate,
      admissionCategory: admissionCategory || undefined,
    };

    validRows.push(rowObj);
  }

  return {
    valid: errors.length === 0,
    totalRows: rawRows.length,
    validRows,
    errors,
    summary: {
      total: rawRows.length,
      valid: validRows.length,
      invalid: errors.length,
      skipped: 0,
    },
    skippedRows: [],
    importedBefore: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Bulk import orchestration — per-row status + downloadable report    */
/* ------------------------------------------------------------------ */

/**
 * Fetch every roll already present in the DB so we can tell the caller which
 * input rows will be skipped (roll already exists) versus committed as new.
 * The roll is the SOLE uniqueness key for the bulk importer.
 */
async function fetchExistingRolls(rolls: string[]): Promise<Set<string>> {
  const supabase = getSupabaseServiceClient();
  const norm = new Set(rolls.map((r) => String(r).toUpperCase()).filter(Boolean));
  const found = new Set<string>();
  if (norm.size === 0) return found;
  const BATCH = 500;
  const arr = Array.from(norm);
  for (let i = 0; i < arr.length; i += BATCH) {
    const chunk = arr.slice(i, i + BATCH);
    const { data } = await supabase.from("student_details").select("roll").in("roll", chunk);
    for (const row of data ?? []) {
      if (row && row.roll) found.add(String(row.roll).toUpperCase());
    }
    // Rolls are also stored as the user's unique_id.
    const { data: uq } = await supabase.from("users").select("unique_id").in("unique_id", chunk);
    for (const row of uq ?? []) {
      if (row && row.unique_id) found.add(String(row.unique_id).toUpperCase());
    }
  }
  return found;
}

export interface BulkImportOutcome {
  /** Per-row report, one entry per input row, in sheet order. */
  report: BulkImportReport;
  /** Only the rows that were actually committed (status === 'imported'). */
  committedRows: ImportRow[];
  /** Per-row web_bootstrap enrollment codes, keyed by row number. Only
   * populated for newly imported students; the code is also persisted in
   * the enrollment_codes table (code_hash only).
   */
  bootstrapCodes: Array<{ row: number; roll: string | null; code: string }>;
  /**
   * One-time credentials for newly imported students: auto-generated
   * password + one-time login PIN, returned ONCE at commit time so the
   * admin can hand them to the student (printed/exported). Hashes are
   * stored in the DB; plaintext is NOT re-served by any later endpoint.
   * Only present for rows that were newly created (status === 'imported').
   */
  onboardingCredentials: Array<{
    row: number;
    roll: string | null;
    password: string;
    pin: string;
  }>;
}

/**
 * End-to-end bulk import that classifies every row:
 *   - invalid: failed a required-field / empty check (reported, not imported)
 *   - skipped: roll already exists in the DB (left untouched — NO update)
 *   - imported: committed as a new student
 * Returns the per-row report the UI renders as a table + downloadable CSV.
 */
export async function runBulkImport(
  csvInput: string | ImportRow[],
  actorId: string,
  skipErrors: boolean = true
): Promise<BulkImportOutcome> {
  const validation = await validateImport(csvInput);

  // Which of the valid rows' rolls already exist? The roll is the only
  // uniqueness key — email / unique / employee collisions do NOT matter here.
  const candidateRolls = validation.validRows
    .map((r) => (r.roll ? String(r.roll) : r.uniqueId ? String(r.uniqueId) : ""))
    .filter(Boolean);
  const existing = await fetchExistingRolls(candidateRolls);

  // Rebuild the validRows list keeping row alignment with the input sheet so
  // we can map every row to an outcome.
  const rawRows: Record<string, string>[] =
    typeof csvInput === "string" ? await parseCsv(csvInput) : (csvInput as unknown as Record<string, string>[]);

  const reportRows: RowReport[] = [];
  const toCommit: ImportRow[] = [];
  // Map the toCommit index (0-based) back to the original sheet row number
  // so commit-level results (credentials, bootstrap codes, errors) can be
  // reported against the input row, not the toCommit position.
  const toCommitSheetRow = new Map<number, number>();

  // Re-run the same picks to know each sheet row's roll + name for the report.
  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = i + 1;
    const r = rawRows[i];
    const rollRaw = pick(r, "H.T NO.", "HT NO", "H T NO", "HALL TICKET NO", "ROLL", "roll", "uniqueId")
      || pick(r, "htno", "HTNO", "HT NO", "HTNO NO", "HALL TICKET NO");
    const name = pick(r, "name", "NAME OF THE STUDENT", "NAME", "STUDENT_NAME", "STUDENT NAME");
    const email = pick(r, "email", "EMAIL ID", "EMAIL").toLowerCase();
    reportRows.push({
      row: rowNum,
      roll: rollRaw || undefined,
      name: name || undefined,
      email: email || undefined,
      status: "invalid",
      reason: "not evaluated",
    });
  }

  // Apply the validation results (invalid rows + reasons) onto the report.
  const errByRow = new Map<number, string[]>();
  for (const e of validation.errors) {
    errByRow.set(e.row, [...(errByRow.get(e.row) ?? []), e.message]);
  }
  for (const rep of reportRows) {
    const errs = errByRow.get(rep.row);
    if (errs && errs.length > 0) {
      rep.status = "invalid";
      rep.reason = errs.join("; ");
    }
  }

  // Classify valid rows: existing roll -> skipped, else -> committed.
  for (const r of validation.validRows) {
    const roll = r.roll ? String(r.roll).toUpperCase() : r.uniqueId ? String(r.uniqueId).toUpperCase() : "";






    if (roll && existing.has(roll)) {
      const rep = reportRows.find((x) => x.roll && String(x.roll).toUpperCase() === roll);
      if (rep) { rep.status = "skipped"; rep.reason = `roll '${roll}' already exists in the database`; }
    } else {
      toCommitSheetRow.set(toCommit.length, roll ? reportRows.findIndex((x) => x.roll?.toUpperCase() === roll) + 1 : 0);
      toCommit.push(r);
      const rep = reportRows.find((x) => x.email && x.email.toLowerCase() === r.email.toLowerCase());
      if (rep) rep.status = "imported";
    }
  }

  // Commit only the genuinely-new rows.
  const commit = await commitImport(toCommit, actorId, skipErrors, toCommitSheetRow);
  const bootstrapCodes = commit.bootstrapCodes;
  const onboardingCredentials = commit.onboardingCredentials;

  // Fold commit-level failures back onto the report (a row that errored while
  // inserting becomes 'invalid' with the commit error).
  const commitErrByRow = new Map<number, string>();
  for (const ce of commit.errors) {
    if (ce.row > 0) commitErrByRow.set(ce.row, ce.error);
  }

  // Re-link commit failures to report rows by email where possible.
  for (const [idx, r] of toCommit.entries()) {
    const failRow = commitErrByRow.get(idx + 1);
    if (failRow) {
      const rep = reportRows.find((x) => x.email && x.email.toLowerCase() === String(r.email).toLowerCase());
      if (rep) { rep.status = "invalid"; rep.reason = `commit failed: ${failRow}`; }
    } else {
      const rep = reportRows.find((x) => x.email && x.email.toLowerCase() === String(r.email).toLowerCase());
      if (rep) rep.reason = "imported as new";
    }
  }

  const imported = reportRows.filter((r) => r.status === "imported").length;
  const skipped = reportRows.filter((r) => r.status === "skipped").length;
  const invalid = reportRows.filter((r) => r.status === "invalid").length;

  return {
    report: {
      totalRows: reportRows.length,
      imported,
      skipped,
      invalid,
      rows: reportRows,
    },
    committedRows: toCommit,
    bootstrapCodes,
    onboardingCredentials,
  };
}

/* ------------------------------------------------------------------ */
/* Commit                                                             */
/* ------------------------------------------------------------------ */

export async function commitImport(
  rows: ImportRow[],
  actorId: string,
  skipErrors: boolean = true,
  /** toCommit index (0-based) → original 1-based sheet row number. */
  sheetRowByIndex?: Map<number, number>
): Promise<CommitResult> {
  const supabase = getSupabaseServiceClient();

  // Defense in depth: verify no row targets an existing student by EMAIL.
  // The roll (H.T NO.) is the bulk importer's sole uniqueness key, and
  // `runBulkImport` already classifies existing rolls as 'skipped' before
  // calling commit. If an email exists here we do NOT abort the whole batch —
  // each row is individually skipped at processSingleRow time.
  const limit = pLimit(5);
  // `rows` is the toCommit subset (genuinely-new rows only). Report row
  // numbers must be the original sheet row (1-based), not the toCommit
  // index, so use the sheetRowByIndex map when provided.
  const rowLabel = (i: number) => sheetRowByIndex?.get(i) ?? i + 1;
  const tasks = rows.map((row, i) =>
    limit(async () => {
      const res = await processSingleRow(row, rowLabel(i), supabase, actorId);
      return { ...res, row: rowLabel(i) };
    })
  );
  const rowResults = await Promise.all(tasks);

  let importedCount = 0;
  let failedCount = 0;
  const errors: Array<{ row: number; error: string }> = [];
  const bootstrapCodes: Array<{ row: number; roll: string | null; code: string }> = [];
  const onboardingCredentials: Array<{ row: number; roll: string | null; password: string; pin: string }> = [];

  for (const res of rowResults) {
    if (res.error) {
      failedCount++;
      errors.push({ row: res.row, error: res.error });
    } else {
      importedCount++;
      if (res.bootstrapCode) {
        bootstrapCodes.push({ row: res.row, roll: res.roll ?? null, code: res.bootstrapCode });
      }
      // One-time credentials are returned ONLY for freshly-created rows
      // (res.onboardingCreds is set by processSingleRow on the new-user path).
      if (res.onboardingCreds) {
        onboardingCredentials.push({
          row: res.row,
          roll: res.roll ?? null,
          password: res.onboardingCreds.password,
          pin: res.onboardingCreds.pin,
        });
      }
    }
  }

  // Audit the import (BULK_USER_IMPORT is whitelisted in audit_logs_action_known)
  try {
    await addAudit({
      action: "BULK_USER_IMPORT",
      userId: actorId,
      userName: "SysAdmin",
      role: "sysadmin",
      details: { total: rows.length, importedCount, failedCount },
    });
  } catch {
    // audit must never block the import
  }

  return {
    success: errors.length === 0 || skipErrors,
    importedCount,
    failedCount,
    errors,
    bootstrapCodes,
    onboardingCredentials,
  };
}

/** Generate a one-shot 8-char enrollment code (no ambiguous chars). */
async function genEnrollmentCode(): Promise<string> {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[randomInt(alphabet.length)];
  return out;
}

async function processSingleRow(
  row: ImportRow,
  rowNum: number,
  supabase: any,
  _actorId: string
): Promise<{
  row: number;
  error: string | null;
  bootstrapCode?: string;
  roll?: string | null;
  onboardingCreds?: { password: string; pin: string };
}> {
  try {
    const salt = await bcrypt.genSalt(10);
    // Auto-generate a strong password + one-time login PIN for every
    // freshly-created user. The plaintext is returned ONCE in the commit
    // report (onboardingCredentials); only the hashes are persisted.
    const newPassword =
      crypto.randomBytes(6).toString("hex").toUpperCase() +
      "!" +
      String(randomInt(100, 999)) +
      "x" +
      String(randomInt(10, 99));
    const newPin = String(randomInt(1000, 9999 + 1));
    const pwHash = await bcrypt.hash(newPassword, salt);
    const pinHash = await bcrypt.hash(newPin, salt);
    const onboardingCreds = { password: newPassword, pin: newPin };
    const { data: existing } = await supabase
      .from("users")
      .select("id, role")
      .eq("email", row.email)
      .maybeSingle();

    let targetUserId: string;

    if (existing) {
      // The roll is the importer's sole uniqueness key; an existing email here
      // means this record is already in the DB. We SKIP this row (report it as
      // "already exists") rather than aborting the whole batch. No update is
      // ever written to an existing student.
      return {
        row: rowNum,
        error: `email '${row.email}' already exists in the database — skipped (no update)`,
      };
    } else {
      const newId = crypto.randomUUID();
      targetUserId = newId;
      const insertUser = {
        id: newId,
        name: row.name,
        email: row.email,
        role: row.role,
        // The roll number (H.T NO.) is the system's canonical ID for the student.
        unique_id: row.uniqueId || row.roll || row.email.split("@")[0],
        // Canonical branch key, resolved from the live departments registry
        // during validation. This is what the Departments console counts.
        department_id: row.department || null,
        dob: row.dob || null,
        phone: row.phone || null,
        status: row.status || "ACTIVE",
        password_hash: pwHash,
        pin_hash: pinHash,
        initial_pin_hash: pinHash,
        // The imported password is an auto-generated credential the user did not
        // choose — flag it for a mandatory rotation on first use.
        password_must_change: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        // Newly imported users have not yet received a first onboarding
        // message — leave first_onboard_message_sent NULL so the outreach
        // sweep can target them exactly once.
      };

      const { error: insErr } = await supabase.from("users").insert(insertUser);
      if (insErr) throw new Error(insErr.message);
    }

    let bootstrapCode: string | null = null;

    if (row.role === "student") {
      // B3: auto-issue a one-shot web_bootstrap enrollment code so the student
      // can onboard at /bootstrap (Option A) AND so the admin can hand out
      // out-of-band credentials at scale (Option B). The plain code is
      // returned in this row's report so it can be persisted to CSV.
      try {
        const code = (await genEnrollmentCode()).toUpperCase();
        const codeHash = await hash(code, 10);
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const insRes = await query(
          `INSERT INTO enrollment_codes (user_id, code_hash, purpose, expires_at, created_by)
           VALUES ($1, $2, 'web_bootstrap', $3, $4)`,
          [targetUserId, codeHash, expiresAt, _actorId || null],
          { currentRole: "sysadmin" }
        );
        if (insRes.rowCount !== 1) {
          console.warn(
            `[user-import] enrollment-code issuance failed for row ${rowNum} (non-fatal): rowCount=${insRes.rowCount}`
          );
        } else {
          bootstrapCode = code;
        }
      } catch (codeCatch) {
        console.warn(
          `[user-import] enrollment-code issuance threw for row ${rowNum} (non-fatal):`,
          errMsg(codeCatch) ?? codeCatch
        );
      }
    }

    // student_details upsert — runs for BOTH student and staff rows so the
    // roll, hostel_block, gender, student_type, and full profile columns are
    // populated regardless of role. (The early-return that used to skip this
    // for students left a `users` row with no matching student_details, which
    // broke the scan / permission paths that read that table.)
    if (row.role === "student" || ["faculty", "staff", "operator", "admin", "sysadmin", "worker"].includes(row.role)) {
      // The DB trigger (trg_sync_student_derived, added in
      // 20261227000002) owns student_details.course and .branch: on every
      // INSERT/UPDATE it rewrites both from the roll (or the *_override
      // escape-hatch columns). We do NOT write a guessed programme label or
      // composite display string here — the trigger will overwrite whatever
      // we store, and the roll is the single source of truth.
      //
      // We DO still write `department` from the sheet when present (it is
      // not derived, it is the only free-text field that can hold an
      // admin's explicit override of the roll-derived value).

      // Derive student_type (HM/HF/DM/DF) — a soft indicator, not a hard gate.
      // hosteller = has a hostel_block; day scholar = no hostel block.
      // Gender drives M/F; missing gender → null (left unset until hostel data
      // is backfilled). Mess eligibility falls back to hostel_block presence,
      // so a day scholar who later gets a hostel assignment still qualifies.
      const genderRaw = (row.gender || "").toLowerCase();
      const hasHostel = !!row.hostelBlock;
      let studentType: string | null = null;
      if (genderRaw === "male" || genderRaw === "m") studentType = hasHostel ? "HM" : "DM";
      else if (genderRaw === "female" || genderRaw === "f") studentType = hasHostel ? "HF" : "DF";
      // A CSV TYPE / STUDENT_TYPE column, when present, overrides the derivation.
      if (row.studentType) studentType = row.studentType;

      const studentData = {
        user_id: targetUserId,
        // Roll stored as given (the UNIQUE index is case-sensitive; keep the
        // sheet's canonical casing so /api/students/{roll} lookups match).
        roll: row.roll || row.uniqueId || row.email.split("@")[0],
        // Year is CALCULATED from the roll (Indian AY, July start) — never a
        // hardcoded default. batch = admission year, also from the roll.
        year: row.year ?? 1,
        section: row.section || "A",
        batch: row.batch || "",
        hostel_block: row.hostelBlock || null,
        room_number: row.roomNumber || null,
        gender: row.gender || null,
        // course/branch are DB-derived by trg_sync_student_derived — do not
        // store guessed values here; the trigger overwrites them on insert.
        father_name: row.fatherName || null,
        landline_number: row.landlineNumber || null,
        student_type: studentType,
        // department: only written when the sheet explicitly provides it;
        // the trigger does NOT own this column, so this is the admin's
        // explicit override of the roll-derived branch.
        department: row.department || null,
        semester: row.semester || null,
        regulation: row.regulation || null,
        admission_date: row.admissionDate || null,
        admission_category: row.admissionCategory || null,
        eamcet_htno: row.eamcetHtno || null,
        eamcet_ecet_rank: row.eamcetEcetRank || null,
        htno: row.htno || null,
        student_name: row.studentName || null,
        identification_marks_1: row.identificationMarks1 || null,
        identification_marks_2: row.identificationMarks2 || null,
        mobile: row.mobile || null,
        email: row.email || null,
        blood_group: row.bloodGroup || null,
        nationality: row.nationality || null,
        religion: row.religion || null,
        caste: row.caste || null,
        subcaste: row.subcaste || null,
        ph_status: row.phStatus || null,
        dob: row.dob || null,
        father_guardian_name: row.fatherGuardianName || null,
        mother_name: row.motherName || null,
        parent_mobile: row.parentMobile || null,
        parent_email: row.parentEmail || null,
        father_occupation: row.fatherOccupation || null,
        income_per_annum: row.incomePerAnnum || null,
        address: row.address || null,
        city: row.city || null,
        district: row.district || null,
        state: row.state || null,
        pincode: row.pincode || null,
      };
      const { error: stuErr } = await supabase.from("student_details").upsert(studentData, { onConflict: "user_id" });
      if (stuErr) throw new Error(`student_details upsert failed: ${stuErr.message}`);

      // Auto-wire the parent contact fields to a guardian user so the parent
      // dashboard (getLinkedPersons "children_of") and /api/students/me/guardian
      // read the link without a separate manual step. Dedupes on
      // parent_email / parent_mobile so one parent with N children = one row.
      if (row.role === "student") {
        const parentEmail = studentData.parent_email ?? row.parentEmail ?? null;
        const parentMobile = studentData.parent_mobile ?? row.parentMobile ?? null;
        if (parentEmail || parentMobile) {
          try {
            const { guardianId } = await linkGuardianToStudentRow(targetUserId, {
              parentEmail,
              parentMobile,
              guardianName: row.fatherGuardianName || row.fatherName || null,
            });
            // Best-effort: a link failure must NOT fail the whole row.
            if (!guardianId) {
              // nothing to key on, or insert failed — leave guardian_id null
            }
          } catch (linkErr) {
            console.warn(
              `[user-import] guardian auto-link skipped for row ${rowNum} (non-fatal):`,
              errMsg(linkErr) ?? linkErr
            );
          }
        }
      }
    }

    if (["faculty", "staff", "operator", "admin", "sysadmin", "worker"].includes(row.role)) {
      // staff_category has a CHECK constraint (teaching_faculty / office_staff /
      // support_staff / security / other / ...). Raw role names violate it, so
      // map role -> allowed value.
      const STAFF_CATEGORY_BY_ROLE: Record<string, string> = {
        faculty: "teaching_faculty",
        staff: "office_staff",
        operator: "security",
        worker: "support_staff",
        admin: "other",
        sysadmin: "other",
      };
      const employeeData = {
        user_id: targetUserId,
        employee_id: row.employeeId || row.uniqueId || row.email.split("@")[0],
        designation: row.designation || (row.role === "faculty" ? "Assistant Professor" : row.role),
        staff_category: STAFF_CATEGORY_BY_ROLE[row.role] || "other",
        department_id: row.department || null,
      };
      const { error: empErr } = await supabase.from("employee_details").upsert(employeeData, { onConflict: "user_id" });
      if (empErr) {
        // surface it in the per-row result instead of silently swallowing
        throw new Error(`employee_details upsert failed: ${empErr.message}`);
      }
    }

    // Auto-link guardian when the sheet carries parent contact and no link yet.
    if (row.role === "student" && (row.parentEmail || row.parentMobile)) {
      try {
        await ensureGuardianLink({
          studentUserId: targetUserId,
          guardianEmail: row.parentEmail || undefined,
          guardianPhone: row.parentMobile || undefined,
          actorId: _actorId,
        });
      } catch (e) {
        // Non-fatal — the row still imports; link is retried on re-upload.
        console.warn(`[user-import] guardian link failed for row ${rowNum} (non-fatal):`, e);
      }
    }

    return {
      row: rowNum,
      error: null,
      bootstrapCode: bootstrapCode ?? undefined,
      roll: row.roll || row.uniqueId || null,
      onboardingCreds,
    };
  } catch (err) {
    return { row: rowNum, error: errMsg(err) || "Failed to process row" };
  }
}
