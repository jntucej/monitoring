import { RowImportAdapter } from "./RowImportAdapter";
import type { CanonicalField } from "../mapping";
import type { JsonClient } from "./http";

const STAFF_FIELDS: CanonicalField[] = [
  { key: "employee_id", label: "Employee / Staff ID", required: true, aliases: ["emp_id", "staff_id", "employee_no", "roll", "id"] },
  { key: "name", label: "Full name", required: true, aliases: ["full_name", "staff_name"] },
  { key: "email", label: "Email", required: false, aliases: ["email_id", "mail", "official_email"] },
  { key: "department", label: "Department", required: false, aliases: ["branch", "dept", "department_code"] },
  { key: "designation", label: "Designation", required: false, aliases: ["role", "position", "title"] },
  { key: "phone", label: "Phone", required: false, aliases: ["mobile", "contact", "phone_number"] },
];

/** System B — Staff. CSV/JSON → /api/admin/imports/staff/{validate,commit}. */
export class StaffImportAdapter extends RowImportAdapter {
  readonly source = "staff" as const;
  constructor(http?: JsonClient) {
    super(
      { kind: "staff", canonicalFields: STAFF_FIELDS, idField: "employee_id", nameField: "name" },
      http,
    );
  }
}