"use client";

import { Suspense, useCallback, useRef, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StaffImportDiff, type StaffFieldComparison } from "@/components/admin/StaffImportDiff";

// ── Types ───────────────────────────────────────────────────────────────
type ImportRow = {
  row: number;
  emp_code: string;
  name: string;
  email: string;
  role: string;
  staff_category: string;
  department: string;
  employment_type: string;
  status: "VALID" | "WARNING" | "ERROR";
  errors: string[];
  warnings: string[];
  notes?: string;
  /** Present only when emp_code matched an existing employee (advisory diff). */
  existing_match?: boolean;
  /** Field-level before/after vs the existing record. Empty = unchanged. */
  comparison?: StaffFieldComparison[];
};
type CommitResult = {
  batchCode: string;
  committed: number;
  skippedDuplicates: number;
  quarantined: number;
  generatedCredentials: Array<{ empCode: string; password: string; pin: string }>;
  report: Array<{
    rowNo: number;
    code: string;
    name: string;
    email: string;
    role: string;
    staffCategory: string;
    department: string;
    employmentType: string;
    status: "COMMITTED" | "SKIPPED_DUPLICATE" | "LINKED_EXISTING_USER";
    errors: string[];
    warnings: string[];
    committed: boolean;
  }>;
  note: string;
};
type FormState = {
  full_name: string;
  email: string;
  role: string;
  staff_category: string;
  designation: string;
  department: string;
  employment_type: string;
  status: string;
  emp_code: string;
  phone: string;
  joining_date: string;
  is_hod: string;
  reporting_to_role: string;
  shift_or_working_hours: string;
  allowed_campus_zones: string;
  escalation_sla_hours: string;
  desk_unit: string;
  block_or_zone: string;
  vendor_contract_ref: string;
  vendor_contract_expires_at: string;
  emergency_contact: string;
};

const STAFF_CATEGORIES = [
  "TEACHING",
  "ADMINISTRATIVE",
  "TECHNICAL",
  "HOSTEL_ESTATE_SECURITY",
  "LIBRARY",
  "OUTSOURCED",
];
const EMPLOYMENT_TYPES = ["PERMANENT", "ADHOC", "PART_TIME", "VISITING", "OUTSOURCED"];
const USER_STATUSES = ["ACTIVE", "LOCKED", "SUSPENDED", "DISABLED", "DEPROVISIONED"];

// Roles from config_roles_registry (non-student / non-guardian).
// emp_code is UCEJ-prefixed: UCEJ-1001, UCEJ-1002, … (unbounded).
const STAFF_ROLES = [
  "faculty",
  "hod",
  "staff",
  "principal",
  "vice_principal",
  "sysadmin",
  "admin",
  "operator",
  "hostel_manager",
  "mess_incharge",
  "deputy_warden",
  "warden",
  "chief_warden",
  "oie",
  "emo",
  "caretaker",
  "supervisor",
  "worker",
  "controller_examinations",
  "exam_superintendent",
  "exam_branch",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
];

const EMPTY_FORM: FormState = {
  full_name: "",
  email: "",
  role: "",
  staff_category: "",
  designation: "",
  department: "",
  employment_type: "",
  status: "ACTIVE",
  emp_code: "",
  phone: "",
  joining_date: "",
  is_hod: "",
  reporting_to_role: "",
  shift_or_working_hours: "",
  allowed_campus_zones: "",
  escalation_sla_hours: "",
  desk_unit: "",
  block_or_zone: "",
  vendor_contract_ref: "",
  vendor_contract_expires_at: "",
  emergency_contact: "",
};

const REQUIRED_KEYS: (keyof FormState)[] = ["full_name", "email", "role", "staff_category"];
const OPTIONAL_WARN_KEYS: (keyof FormState)[] = [
  "designation",
  "department",
  "employment_type",
  "status",
];

export default function StaffImportWorkbenchPage() {
  // ── Upload state ─────────────────────────────────────────────────────
  const [batchCode, setBatchCode] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [counts, setCounts] = useState({ total: 0, valid: 0, warning: 0, error: 0 });
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const [showCreds, setShowCreds] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reportTab, setReportTab] = useState<"all" | "committed" | "duplicates" | "errors">("all");

  // ── Form state ───────────────────────────────────────────────────────
  const [tab, setTab] = useState<"form" | "upload">("form");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [formWarnings, setFormWarnings] = useState<string[]>([]);

  // ── API helpers ──────────────────────────────────────────────────────
  async function validate(payload: { csv?: string; json?: unknown[]; sourceFilename?: string }) {
    setBusy(true);
    setErrMsg("");
    setCommitResult(null);
    setRows([]);
    try {
      const res = await fetch("/api/admin/imports/staff/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!body.success) {
        setErrMsg(body.error?.message ?? "Validation failed");
        return;
      }
      setBatchCode(body.data.batchCode);
      setRows(body.data.rows ?? []);
      setCounts({
        total: body.data.total,
        valid: body.data.valid,
        warning: body.data.warning,
        error: body.data.error,
      });
    } catch (e: any) {
      setErrMsg(e.message ?? "Network error");
    } finally {
      setBusy(false);
    }
  }

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result ?? "");
      if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const arr = JSON.parse(text);
          void validate({ json: Array.isArray(arr) ? arr : [arr], sourceFilename: file.name });
        } catch {
          setErrMsg("Invalid JSON file");
        }
      } else {
        void validate({ csv: text, sourceFilename: file.name });
      }
    };
    reader.readAsText(file);
  }

  const commit = useCallback(async () => {
    if (!batchCode) return;
    setBusy(true);
    setErrMsg("");
    try {
      const res = await fetch("/api/admin/imports/staff/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchCode }),
      });
      const body = await res.json();
      if (!body.success) {
        setErrMsg(body.error?.message ?? "Commit failed");
        return;
      }
      setCommitResult(body.data);
    } catch (e: any) {
      setErrMsg(e.message ?? "Network error");
    } finally {
      setBusy(false);
    }
  }, [batchCode]);

  // ── Form validation + submission ────────────────────────────────────
  function handleFormValidate() {
    setFormErrors([]);
    setFormWarnings([]);

    const errors: string[] = [];
    const warnings: string[] = [];

    // Required fields
    for (const key of REQUIRED_KEYS) {
      if (!form[key].trim()) errors.push(`Missing required field "${key}"`);
    }

    // staff_category must be in allowed list
    if (form.staff_category) {
      const cat = form.staff_category.trim().toUpperCase();
      if (!STAFF_CATEGORIES.includes(cat)) {
        errors.push(
          `staff_category "${cat}" not in [${STAFF_CATEGORIES.join(", ")}]`
        );
      }
    }

    // employment_type must be in allowed list
    if (form.employment_type) {
      const emp = form.employment_type.trim().toUpperCase();
      if (!EMPLOYMENT_TYPES.includes(emp)) {
        errors.push(
          `employment_type "${emp}" not in [${EMPLOYMENT_TYPES.join(", ")}]`
        );
      }
    }

    // OUTSOURCED requires vendor fields
    if (form.employment_type.trim().toUpperCase() === "OUTSOURCED") {
      if (!form.vendor_contract_ref.trim()) errors.push('OUTSOURCED staff require "vendor_contract_ref"');
      if (!form.vendor_contract_expires_at.trim()) errors.push('OUTSOURCED staff require "vendor_contract_expires_at"');
    }

    // Optional warnings
    for (const key of OPTIONAL_WARN_KEYS) {
      if (!form[key].trim() && key !== "status" && key !== "employment_type") {
        warnings.push(`Optional field "${key}" is empty — will default`);
      }
    }

    setFormErrors(errors);
    setFormWarnings(warnings);

    if (errors.length > 0) return;

    // Build CSV payload and submit
    const csvLines = [
      "full_name,email,role,staff_category,designation,department,employment_type,status,emp_code,phone,joining_date,is_hod,reporting_to_role,shift_or_working_hours,allowed_campus_zones,escalation_sla_hours,desk_unit,block_or_zone,vendor_contract_ref,vendor_contract_expires_at,emergency_contact",
      [
        form.full_name,
        form.email,
        form.role,
        form.staff_category,
        form.designation,
        form.department,
        form.employment_type,
        form.status || "ACTIVE",
        form.emp_code,
        form.phone,
        form.joining_date,
        form.is_hod,
        form.reporting_to_role,
        form.shift_or_working_hours,
        form.allowed_campus_zones,
        form.escalation_sla_hours,
        form.desk_unit,
        form.block_or_zone,
        form.vendor_contract_ref,
        form.vendor_contract_expires_at,
        form.emergency_contact,
      ]
        .map((v) => (v.includes(",") ? `"${v}"` : v))
        .join(","),
    ].join("\n");

    void validate({ csv: csvLines, sourceFilename: "form-entry" });
  }

  function setField(key: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // ── Export helpers ──────────────────────────────────────────────────
  function downloadCsv(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadInvalidRows() {
    const invalid = rows.filter((r) => r.status === "ERROR" || r.status === "WARNING");
    if (invalid.length === 0) return;
    const header =
      "row_no,emp_code,full_name,email,role,staff_category,department,employment_type,status,errors,warnings,notes";
    const lines = invalid.map((r) =>
      [
        r.row,
        r.emp_code,
        `"${String(r.name ?? "").replace(/"/g, '""')}"`,
        `"${String(r.email ?? "").replace(/"/g, '""')}"`,
        r.role,
        r.staff_category,
        `"${String(r.department ?? "").replace(/"/g, '""')}"`,
        r.employment_type,
        r.status,
        `"${(r.errors.join(" | ")).replace(/"/g, '""')}"`,
        `"${(r.warnings.join(" | ")).replace(/"/g, '""')}"`,
        `"${String(r.notes ?? "").replace(/"/g, '""')}"`,
      ].join(",")
    );
    const notes = invalid.map((r) => [
      "Re-upload instructions:",
      `Row ${r.row} ${r.emp_code || "(auto UCEJ)"}: fix the issues in the errors column, correct the row, and re-upload the full CSV.`,
      "",
      ...r.errors.map((e) => `  ERROR: ${e}`),
      ...r.warnings.map((w) => `  WARNING: ${w}`),
      "",
    ]).flat();
    downloadCsv(
      `staff-invalid-${batchCode ?? "draft"}.csv`,
      [header, ...lines, "", ...notes].join("\n")
    );
  }

  function downloadFullReport() {
    if (!commitResult) return;
    const header =
      "row_no,emp_code,full_name,email,role,staff_category,department,employment_type,commit_status,errors,warnings,generated_password,generated_pin";
    const credsByCode = new Map(
      commitResult.generatedCredentials.map((c) => [c.empCode, c])
    );
    const lines = commitResult.report.map((r) => {
      const cred = credsByCode.get(r.code);
      return [
        r.rowNo,
        r.code,
        r.name,
        r.email,
        r.role,
        r.staffCategory,
        r.department,
        r.employmentType,
        r.status,
        `"${(r.errors.join(" | ")).replace(/"/g, '""')}"`,
        `"${(r.warnings.join(" | ")).replace(/"/g, '""')}"`,
        cred ? `"${cred.password}"` : "",
        cred ? `"${cred.pin}"` : "",
      ].join(",");
    });
    downloadCsv(`staff-import-report-${commitResult.batchCode}.csv`, [header, ...lines].join("\n"));
  }

  function downloadCompletedJson() {
    if (!commitResult) return;
    const payload = {
      batchCode: commitResult.batchCode,
      exportedAt: new Date().toISOString(),
      summary: {
        total: commitResult.committed + commitResult.skippedDuplicates + commitResult.quarantined,
        committed: commitResult.committed,
        skippedDuplicates: commitResult.skippedDuplicates,
        quarantined: commitResult.quarantined,
      },
      rows: commitResult.report,
      generatedCredentials: commitResult.generatedCredentials,
      note: commitResult.note,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `staff-import-report-${commitResult.batchCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const errorRows = rows.filter((r) => r.status === "ERROR");
  const warnRows = rows.filter((r) => r.status === "WARNING");
  const validRows = rows.filter((r) => r.status === "VALID");

  // Report row filters
  const reportAll = commitResult?.report ?? [];
  const reportCommitted = reportAll.filter((r) => r.committed);
  const reportDuplicates = reportAll.filter((r) => r.status === "SKIPPED_DUPLICATE");
  const reportNotCommitted = reportAll.filter((r) => !r.committed);

  function filteredReport() {
    switch (reportTab) {
      case "committed": return reportCommitted;
      case "duplicates": return reportDuplicates;
      case "errors": return reportNotCommitted;
      default: return reportAll;
    }
  }

  const inputClass =
    "w-full rounded border border-border bg-bg-elevated px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-emerald-500 focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-muted";
  const selectClass = inputClass + " bg-bg-elevated";

  return (
    <AuthGuard allowedRoles={["sysadmin", "admin", "hod", "principal"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Staff Bulk Import</h1>
          <p className="text-sm text-text-muted">
            Onboard non-student employees. Use the form for single entries or upload
            CSV/JSON for bulk imports. emp_code is auto-generated when missing.
            OUTSOURCED rows require vendor contract fields.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-border">
          {(["form", "upload"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium rounded-t transition-colors ${
                tab === t
                  ? "bg-bg-elevated text-emerald-400 border-b-2 border-emerald-500"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              {t === "form" ? "Manual Form" : "File Upload"}
            </button>
          ))}
        </div>

        {/* ── Form Tab ─────────────────────────────────────────────── */}
        {tab === "form" && (
          <div className="rounded-lg border border-border bg-bg-surface p-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Employee Details</h2>
              <p className="text-xs text-text-muted">
                Fields marked * are required. Role must be from the active role
                registry. emp_code is optional — auto-generated when blank.
              </p>
            </div>

            {/* Row 1: Name, Email, Role */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  className={inputClass}
                  value={form.full_name}
                  onChange={(e) => setField("full_name", e.target.value)}
                  placeholder="e.g. Dr. Arun Kumar"
                />
              </div>
              <div>
                <label className={labelClass}>Email *</label>
                <input
                  type="email"
                  className={inputClass}
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                  placeholder="arun.kumar@example.edu"
                />
              </div>
              <div>
                <label className={labelClass}>Role *</label>
                <select
                  className={selectClass}
                  value={form.role}
                  onChange={(e) => setField("role", e.target.value)}
                >
                  <option value="">Select role…</option>
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Category, Employment, Department */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Staff Category *</label>
                <select
                  className={selectClass}
                  value={form.staff_category}
                  onChange={(e) => setField("staff_category", e.target.value)}
                >
                  <option value="">Select category…</option>
                  {STAFF_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Employment Type</label>
                <select
                  className={selectClass}
                  value={form.employment_type}
                  onChange={(e) => setField("employment_type", e.target.value)}
                >
                  <option value="">Default (PERMANENT)</option>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Department</label>
                <input
                  className={inputClass}
                  value={form.department}
                  onChange={(e) => setField("department", e.target.value)}
                  placeholder="e.g. CSE, ECE, EEE"
                />
              </div>
            </div>

            {/* Row 3: Designation, Status, Joining Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Designation</label>
                <input
                  className={inputClass}
                  value={form.designation}
                  onChange={(e) => setField("designation", e.target.value)}
                  placeholder="e.g. Assistant Professor"
                />
              </div>
              <div>
                <label className={labelClass}>Status</label>
                <select
                  className={selectClass}
                  value={form.status}
                  onChange={(e) => setField("status", e.target.value)}
                >
                  {USER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Joining Date</label>
                <input
                  type="date"
                  className={inputClass}
                  value={form.joining_date}
                  onChange={(e) => setField("joining_date", e.target.value)}
                />
              </div>
            </div>

            {/* Row 4: is_hod toggle, phone, emp_code */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>HOD?</label>
                <select
                  className={selectClass}
                  value={form.is_hod}
                  onChange={(e) => setField("is_hod", e.target.value)}
                >
                  <option value="">No</option>
                  <option value="true">Yes</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  className={inputClass}
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  placeholder="10-digit mobile"
                />
              </div>
              <div>
                <label className={labelClass}>Emp Code (optional — auto-generated if blank)</label>
                <input
                  className={inputClass}
                  value={form.emp_code}
                  onChange={(e) => setField("emp_code", e.target.value)}
                  placeholder="e.g. UCEJ-1007"
                />
              </div>
            </div>

            {/* Row 5: Reporting, Shift, Campus Zones */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Reporting To (Role)</label>
                <select
                  className={selectClass}
                  value={form.reporting_to_role}
                  onChange={(e) => setField("reporting_to_role", e.target.value)}
                >
                  <option value="">None</option>
                  {STAFF_ROLES.filter((r) => r !== form.role).map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Shift / Working Hours</label>
                <input
                  className={inputClass}
                  value={form.shift_or_working_hours}
                  onChange={(e) => setField("shift_or_working_hours", e.target.value)}
                  placeholder="e.g. 09:00-17:00"
                />
              </div>
              <div>
                <label className={labelClass}>Allowed Campus Zones</label>
                <input
                  className={inputClass}
                  value={form.allowed_campus_zones}
                  onChange={(e) => setField("allowed_campus_zones", e.target.value)}
                  placeholder="e.g. B, C, Library"
                />
              </div>
            </div>

            {/* Row 6: Escalation, Desk, Block */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>Escalation SLA (hours)</label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={form.escalation_sla_hours}
                  onChange={(e) => setField("escalation_sla_hours", e.target.value)}
                  placeholder="e.g. 4"
                />
              </div>
              <div>
                <label className={labelClass}>Desk Unit</label>
                <input
                  className={inputClass}
                  value={form.desk_unit}
                  onChange={(e) => setField("desk_unit", e.target.value)}
                  placeholder="e.g. Block A Desk 12"
                />
              </div>
              <div>
                <label className={labelClass}>Block / Zone</label>
                <input
                  className={inputClass}
                  value={form.block_or_zone}
                  onChange={(e) => setField("block_or_zone", e.target.value)}
                  placeholder="e.g. Block A Zone 1"
                />
              </div>
            </div>

            {/* Row 7: Vendor fields (shown when OUTSOURCED) */}
            {form.employment_type === "OUTSOURCED" && (
              <div className="rounded border border-amber-800 bg-amber-950/30 p-4">
                <p className="mb-3 text-xs font-medium text-amber-400">
                  Outsourced staff — vendor contract required
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Vendor Contract Ref *</label>
                    <input
                      className={inputClass}
                      value={form.vendor_contract_ref}
                      onChange={(e) => setField("vendor_contract_ref", e.target.value)}
                      placeholder="e.g. VND-SEC-2026-001"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Contract Expiry *</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={form.vendor_contract_expires_at}
                      onChange={(e) => setField("vendor_contract_expires_at", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Row 8: Emergency Contact */}
            <div>
              <label className={labelClass}>Emergency Contact</label>
              <input
                className={inputClass}
                value={form.emergency_contact}
                onChange={(e) => setField("emergency_contact", e.target.value)}
                placeholder="Name + phone"
              />
            </div>

            {/* Validation feedback */}
            {formErrors.length > 0 && (
              <div className="rounded border border-red-800 bg-red-950/30 p-3">
                <p className="mb-1 text-sm font-medium text-red-400">Errors</p>
                <ul className="list-inside list-disc text-sm text-red-300">
                  {formErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {formWarnings.length > 0 && formErrors.length === 0 && (
              <div className="rounded border border-amber-800 bg-amber-950/30 p-3">
                <p className="mb-1 text-sm font-medium text-amber-400">Warnings (will still commit)</p>
                <ul className="list-inside list-disc text-sm text-amber-300">
                  {formWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={handleFormValidate}
                disabled={busy}
                className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-text-primary disabled:opacity-50"
              >
                Validate &amp; Stage
              </button>
              <button
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setFormErrors([]);
                  setFormWarnings([]);
                }}
                className="rounded border border-border px-4 py-2 text-sm text-text-secondary"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* ── Upload Tab ─────────────────────────────────────────────── */}
        {tab === "upload" && (
          <div className="rounded-lg border border-border bg-bg-surface p-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  if (fileRef.current) fileRef.current.value = "";
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="rounded bg-bg-elevated px-4 py-2 text-sm font-medium text-text-primary disabled:opacity-50"
              >
                Upload CSV / JSON
              </button>
              <a href="/staff_import_sample.csv" className="text-sm text-text-muted underline">
                Sample CSV
              </a>
              <a href="/staff_import_sample.json" className="text-sm text-text-muted underline">
                Sample JSON
              </a>
              {batchCode && !commitResult && (
                <button
                  onClick={() => void commit()}
                  disabled={busy}
                  className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-text-primary disabled:opacity-50"
                >
                  Commit {counts.valid + counts.warning} valid/warning rows
                </button>
              )}
              {rows.some((r) => r.status === "ERROR" || r.status === "WARNING") && !commitResult && (
                <button
                  onClick={downloadInvalidRows}
                  className="rounded border border-border-strong px-3 py-2 text-sm text-text-secondary"
                  title="Download invalid/valid-with-warnings rows as CSV for fixing and re-uploading"
                >
                  Export invalid rows
                </button>
              )}
            </div>
            {errMsg && <p className="mt-2 text-sm text-red-400">{errMsg}</p>}
          </div>
        )}

        {/* ── Batch review (shared) ──────────────────────────────────── */}
        {batchCode && !commitResult && (
          <div className="rounded-lg border border-border bg-bg-surface p-4">
            <h2 className="text-lg font-semibold">
              Batch {batchCode} — {counts.total} rows (
              {counts.valid} valid · {counts.warning} warn · {counts.error} error)
            </h2>
            <div className="mt-3 space-y-1 max-h-64 overflow-auto">
              {validRows.map((r) => (
                <div key={r.row} className="text-sm text-text-secondary">
                  <div className="flex justify-between">
                    <span>
                      {r.emp_code || "(auto)"} · {r.name} · {r.role}
                    </span>
                    <span className="text-emerald-400">VALID</span>
                  </div>
                  {r.existing_match && (
                    <StaffImportDiff comparison={r.comparison ?? []} existingMatch={r.existing_match} status={r.status} />
                  )}
                </div>
              ))}
              {warnRows.map((r) => (
                <div key={r.row} className="text-sm text-text-secondary">
                  <div className="flex justify-between">
                    <span>
                      {r.emp_code || "(auto)"} · {r.name} · {r.role}
                    </span>
                    <span className="text-amber-400">
                      WARNING {r.warnings[0] ?? ""}
                    </span>
                  </div>
                  {r.existing_match && (
                    <StaffImportDiff comparison={r.comparison ?? []} existingMatch={r.existing_match} status={r.status} />
                  )}
                </div>
              ))}
              {errorRows.map((r) => (
                <div key={r.row} className="text-sm text-text-secondary">
                  <div className="flex justify-between">
                    <span>
                      {r.emp_code || "(auto)"} · {r.name} · {r.role}
                    </span>
                    <span className="text-red-400">ERROR {r.errors[0] ?? ""}</span>
                  </div>
                  {r.existing_match && (
                    <StaffImportDiff comparison={r.comparison ?? []} existingMatch={r.existing_match} status={r.status} />
                  )}
                </div>
              ))}
            </div>
            {tab === "form" && (
              <button
                onClick={() => void commit()}
                disabled={busy}
                className="mt-3 rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-text-primary disabled:opacity-50"
              >
                Commit {counts.valid + counts.warning} rows
              </button>
            )}
          </div>
        )}

        {/* ── Commit result ──────────────────────────────────────────── */}
        {commitResult && (
          <div className="rounded-lg border border-emerald-800 bg-bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-emerald-400">Import Report</h2>
              <div className="flex gap-2">
                <button
                  onClick={downloadFullReport}
                  className="rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary"
                >
                  Export CSV report
                </button>
                <button
                  onClick={downloadCompletedJson}
                  className="rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary"
                >
                  Export JSON
                </button>
              </div>
            </div>
            <p className="text-sm text-text-secondary">
              {commitResult.committed} committed · {commitResult.skippedDuplicates}{" "}
              duplicates skipped · {commitResult.quarantined} quarantined
            </p>

            {/* Report filter tabs */}
            <div className="mt-3 flex gap-1 border-b border-border">
              {([
                ["all", "All"],
                ["committed", "Committed"],
                ["duplicates", "Duplicates"],
                ["errors", "Not committed"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setReportTab(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-t ${
                    reportTab === key
                      ? "bg-bg-elevated text-emerald-400 border-b border-emerald-500"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Report table */}
            <div className="mt-3 overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-bg-surface">
                  <tr className="text-text-muted">
                    <th className="px-2 py-1.5">Row</th>
                    <th className="px-2 py-1.5">Emp Code</th>
                    <th className="px-2 py-1.5">Name</th>
                    <th className="px-2 py-1.5">Email</th>
                    <th className="px-2 py-1.5">Role</th>
                    <th className="px-2 py-1.5">Dept</th>
                    <th className="px-2 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReport().map((r) => (
                    <tr key={r.rowNo} className="border-t border-border text-text-secondary">
                      <td className="px-2 py-1.5 text-text-muted">{r.rowNo}</td>
                      <td className="px-2 py-1.5 font-mono">{r.code}</td>
                      <td className="px-2 py-1.5">{r.name}</td>
                      <td className="px-2 py-1.5">{r.email}</td>
                      <td className="px-2 py-1.5">{r.role}</td>
                      <td className="px-2 py-1.5">{r.department || "—"}</td>
                      <td className="px-2 py-1.5">
                        <span
                          className={
                            r.status === "COMMITTED" || r.status === "LINKED_EXISTING_USER"
                              ? "text-emerald-400"
                              : "text-red-400"
                          }
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredReport().length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-2 py-3 text-text-muted">
                        No rows in this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Generated credentials */}
            {commitResult.generatedCredentials.length > 0 && (
              <>
                <button
                  onClick={() => setShowCreds((s) => !s)}
                  className="mt-3 text-sm text-text-muted underline"
                >
                  {showCreds ? "Hide" : "Show"} auto-generated credentials (one-time)
                </button>
                {showCreds && (
                  <div className="mt-2 space-y-1">
                    {commitResult.generatedCredentials.map((c) => (
                      <div key={c.empCode} className="text-sm text-text-secondary">
                        <span className="font-mono">{c.empCode}</span>: password{" "}
                        <span className="font-mono text-emerald-400">{c.password}</span> · PIN{" "}
                        <span className="font-mono text-emerald-400">{c.pin}</span>
                      </div>
                    ))}
                    <p className="text-xs text-text-muted">
                      Hand these to the employee. They must change their password on
                      first login. Credentials are not re-served by any other endpoint.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
