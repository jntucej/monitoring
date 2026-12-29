import { RowImportAdapter } from "./RowImportAdapter";
import type { CanonicalField } from "../mapping";
import type { JsonClient } from "./http";

const STUDENT_FIELDS: CanonicalField[] = [
  { key: "ht_no", label: "Roll / HT No", required: true, aliases: ["roll", "roll_no", "roll_number", "htno"] },
  { key: "name", label: "Full name", required: true, aliases: ["full_name", "student_name"] },
  { key: "email", label: "Email", required: false, aliases: ["email_id", "mail", "official_email"] },
  { key: "department", label: "Department / Branch", required: false, aliases: ["branch", "dept", "department_code"] },
  { key: "section", label: "Section", required: false, aliases: ["section_name", "div"] },
  { key: "admission_year", label: "Admission year", required: false, aliases: ["admissionyear", "year_of_admission", "batch"] },
  { key: "program", label: "Program", required: false, aliases: ["course", "degree"] },
];

/** System C — Students. CSV/JSON → /api/admin/imports/students/{validate,commit}. */
export class StudentImportAdapter extends RowImportAdapter {
  readonly source = "students" as const;
  constructor(http?: JsonClient) {
    super(
      { kind: "students", canonicalFields: STUDENT_FIELDS, idField: "roll", nameField: "name" },
      http,
    );
  }
}