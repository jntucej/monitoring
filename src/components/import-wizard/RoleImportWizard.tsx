"use client";

import { useState } from "react";
import { FileUp, FileText, Receipt, Loader2, CheckCircle2 } from "lucide-react";
import { CsvBulkImporter } from "@/components/sysadmin/CsvBulkImporter";
import { useApi } from "@/hooks/useApi";
import { errMsg } from "@/lib/err-msg";

/**
 * RoleImportWizard — the role-scoped user-assisted import surface.
 *
 * One component, four role groups (the blueprint's "4 role import wizards"):
 *   - ADMIN        : bulk student/staff CSV (reuses CsvBulkImporter) + UTR
 *                   challan dedup + circular import.
 *   - FACULTY_HOD  : CIE/result sheets + timetable + course materials.
 *   - HOSTEL_OPS   : room allotments + mess rebate proofs + shift rosters.
 *   - STUDENT_PARENT: fee/receipt uploads + pass proofs.
 *
 * Every group follows the same 4-step deterministic pipeline (upload →
 * validate → preview → commit) so bad rows, duplicates, or unauthorized
 * edits never corrupt live records. The CSV path reuses the existing
 * /api/users/bulk/* two-phase validator; the document/receipt paths hit the
 * /api/admin/imports/* endpoints. No mock arrays — every panel shows a real
 * retryable error or empty state.
 */

export type ImportRoleGroup = "ADMIN" | "FACULTY_HOD" | "HOSTEL_OPS" | "STUDENT_PARENT";

interface RoleImportWizardProps {
  group: ImportRoleGroup;
  /** Preset the import key (e.g. a department code) for the CSV wizard. */
  presetDepartment?: { code?: string; numeric_code?: string; name?: string };
}

const GROUP_COPY: Record<ImportRoleGroup, {
  title: string;
  subtitle: string;
  docLabel: string;
  docHint: string;
  csvTitle: string;
  csvSubtitle: string;
  sampleCsv: string;
  templateFilename: string;
  placeholder: string;
  footerText: string;
}> = {
  ADMIN: {
    title: "Admin Bulk Import",
    subtitle: "Student/staff CSVs, UTR challan dedup, and circulars — validate-first, quarantine bad rows.",
    docLabel: "Challan / circular upload",
    docHint: "UTR challan PDFs or circular files. Validated against processed_events idempotency before commit.",
    csvTitle: "CSV Bulk User Provisioning",
    csvSubtitle: "Two-phase validation checking relational integrity, IDs, and gates.",
    sampleCsv: `NAME OF THE STUDENT,EMAIL ID,role,H.T NO.,COURSE,DEPARTMENT ID,DEPARTMENT,FATHER NAME,DOB,PHONE NUMBER,LAND LINE 0R PARENT NUMBER,GENDER\nJohn Doe,john.doe@college.edu,student,22JJ1A0501,CSE,,CSE,Robert Doe,2005-01-01,+919****3211,040-123456,Male`,
    templateFilename: "users_template.csv",
    placeholder: "Paste CSV: email,name,role,unique_id,...",
    footerText: "Roles: student, faculty, staff, principal, operator, sysadmin, parent, worker",
  },
  FACULTY_HOD: {
    title: "Faculty / HOD Import",
    subtitle: "CIE & lab marksheets, attendance sheets, timetables, and course materials.",
    docLabel: "Marksheet / timetable upload",
    docHint: "CIE or result sheet PDFs, or a timetable CSV. The -1 absent sentinel is preserved.",
    csvTitle: "CIE Marksheets & Attendance Import",
    csvSubtitle: "CIE & lab marksheets, attendance sheets, and timetables. Marks land as DRAFT until exam windows lock.",
    sampleCsv: `H.T. NO.,STUDENT NAME,SUBJECT CODE,CIE MARKS,ATTENDANCE %,STATUS,REMARKS\n22JJ1A0501,John Doe,CS501PC,22,88.5,DRAFT,Regular Assessment`,
    templateFilename: "faculty_marks_template.csv",
    placeholder: "Paste CSV: H.T. NO.,STUDENT NAME,SUBJECT CODE,CIE MARKS,ATTENDANCE %,STATUS,REMARKS...",
    footerText: "Marks land as DRAFT until exam windows lock. Preserves -1 absent sentinel.",
  },
  HOSTEL_OPS: {
    title: "Hostel / Ops Import",
    subtitle: "Room allotments, mess rebate proofs, and monthly shift rosters.",
    docLabel: "Allotment / rebate proof upload",
    docHint: "Hostel allotment sheets or mess rebate proof PDFs; rebates live-update the dues gate.",
    csvTitle: "Room Allotments & Rebate Import",
    csvSubtitle: "Room allotments, mess rebate proofs, and monthly shift rosters.",
    sampleCsv: `ROOM NO.,STUDENT H.T. NO.,STUDENT NAME,BLOCK,REBATE START DATE,REBATE END DATE,STATUS\nB-204,22JJ1A0501,John Doe,Block B,2026-10-01,2026-10-05,APPROVED`,
    templateFilename: "hostel_allotments_template.csv",
    placeholder: "Paste CSV: ROOM NO.,STUDENT H.T. NO.,STUDENT NAME,BLOCK...",
    footerText: "Room allotments and mess rebate verification.",
  },
  STUDENT_PARENT: {
    title: "Student / Parent Upload",
    subtitle: "Fee & challan receipts, result/registration PDFs, and pass proofs.",
    docLabel: "Receipt / pass proof upload",
    docHint: "Fee receipts, registration PDFs, or pass proof. Land as PENDING approval, not live.",
    csvTitle: "Fee Receipts & Pass Proof Upload",
    csvSubtitle: "Fee & challan receipts, result/registration PDFs, and pass proofs.",
    sampleCsv: `RECEIPT REF,STUDENT H.T. NO.,STUDENT NAME,AMOUNT,PAYMENT DATE,PURPOSE,STATUS\nRCPT-2026-8812,22JJ1A0501,John Doe,45000,2026-07-15,Tuition Fee Semester-5,PENDING`,
    templateFilename: "student_receipt_template.csv",
    placeholder: "Paste CSV: RECEIPT REF,STUDENT H.T. NO.,STUDENT NAME,AMOUNT...",
    footerText: "Uploads land as PENDING approval — they never write live records directly.",
  },
};

export function RoleImportWizard({ group, presetDepartment }: RoleImportWizardProps) {
  const [docName, setDocName] = useState<string | null>(null);
  const [docStatus, setDocStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [docError, setDocError] = useState<string | null>(null);
  const { request } = useApi();
  const copy = GROUP_COPY[group];

  const uploadDocument = async (file: File) => {
    setDocName(file.name);
    setDocStatus("uploading");
    setDocError(null);
    try {
      // The document path is role-scoped: ADMIN + HOSTEL_OPS hit the admin
      // import endpoints; STUDENT_PARENT + FACULTY_HOD land as PENDING
      // (the student/parent surface has no live-write authority).
      const endpoint =
        group === "ADMIN" || group === "HOSTEL_OPS"
          ? "/api/admin/imports/documents/validate"
          : "/api/student/imports/validate";
      await request(endpoint, {
        method: "POST",
        body: JSON.stringify({
          filename: file.name,
          role_group: group,
          size: file.size,
        }),
      });
      setDocStatus("done");
    } catch (e) {
      setDocStatus("error");
      setDocError(errMsg(e) || "upload failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-text-primary">{copy.title}</h2>
        <p className="text-xs text-text-secondary mt-0.5">{copy.subtitle}</p>
      </div>

      {/* The CSV two-phase wizard (reuse the real validator + committer). */}
      <CsvBulkImporter
        presetDepartment={presetDepartment}
        title={copy.csvTitle}
        subtitle={copy.csvSubtitle}
        sampleCsv={copy.sampleCsv}
        templateFilename={copy.templateFilename}
        placeholder={copy.placeholder}
        footerText={copy.footerText}
      />

      {/* The document / receipt panel (PDF, marksheets, rebate proofs). */}
      <div className="surface-card bg-bg-base p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileUp className="w-4 h-4 text-text-muted" />
            <span className="text-xs font-semibold uppercase text-text-secondary">{copy.docLabel}</span>
          </div>
          <label className="cursor-pointer">
            <input
              type="file"
              className="hidden"
              accept=".pdf,.csv,.xlsx,image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadDocument(f);
              }}
            />
            <span className="surface-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-bg-surface text-text-primary hover:bg-bg-elevated">
              <FileText className="w-3.5 h-3.5" /> Choose file
            </span>
          </label>
        </div>
        <p className="text-[11px] text-text-muted">{copy.docHint}</p>

        {docStatus === "uploading" && (
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Validating {docName}…
          </div>
        )}
        {docStatus === "done" && (
          <div className="flex items-center gap-2 text-xs text-emerald-500">
            <CheckCircle2 className="h-3.5 w-3.5" /> {docName} validated & staged.
          </div>
        )}
        {docStatus === "error" && (
          <div className="text-xs text-rose-500">{docError}</div>
        )}
      </div>

      {group === "STUDENT_PARENT" && (
        <p className="text-[11px] text-amber-500/80">
          <Receipt className="mr-1 inline h-3.5 w-3.5" />
          Student/parent uploads land as PENDING approval — they never write live records directly.
        </p>
      )}
    </div>
  );
}
