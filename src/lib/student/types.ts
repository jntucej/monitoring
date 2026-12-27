// src/lib/student/types.ts
// Shared types for the CEJOS Student Role Intelligence read-only agent.

import type { ResolvedScope } from "./scope";

/** student_details.student_type codes: H=Hostel, D=Day · M=Male, F=Female. */
export type StudentTypeCode = "HM" | "HF" | "DM" | "DF";

/** student_details.current_entry_type (chosen at the entry gate). */
export type StudentEntryType = "hosteller" | "day_scholar";

export interface StudentHostelInfo {
  block: string | null;
  roomNumber: string | null;
  buildingName: string | null;
  curfewTime: string | null;
  isResident: boolean;
}

export interface StudentMessDecision {
  eligible: boolean;
  reason: string;
  explanation: string | null;
  decidedAt: string;
}

export interface StudentMessInfo {
  isMember: boolean;
  tokenAvailable: boolean;
  latestDecision: StudentMessDecision | null;
}

export interface StudentMentorInfo {
  mentorId: string;
  mentorName: string | null;
  academicYear: number | null;
  status: string;
}

export interface StudentGuardianInfo {
  name: string;
  relation: string;
  phoneLast4: string;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  isPrimary: boolean;
}

export interface StudentWardenInfo {
  wardenId: string;
  wardenName: string | null;
}

/**
 * Read-capability flags for the student agent. Derived from the resolved
 * scope; the agent is strictly read-only (canWrite is always false).
 */
export interface StudentReadCapabilities {
  viewAcademics: boolean;
  viewHostel: boolean;
  viewMess: boolean;
  viewMessTokens: boolean;
  viewLibrary: boolean;
  viewPresence: boolean;
  viewGuardians: boolean;
  viewMentor: boolean;
  canWrite: boolean;
}

/**
 * Full read-only context for the authenticated student. Every field is
 * resolved server-side from auth.userId; student_details absence (day
 * scholars, unmapped students) degrades gracefully instead of throwing.
 */
export interface StudentAgentContext {
  studentId: string;
  name: string | null;
  roll: string | null;
  email: string | null;
  uniqueId: string | null;
  department: string | null;
  departmentName: string | null;
  year: number | null;
  section: string | null;
  batch: string | null;
  course: string | null;
  branch: string | null;
  semester: string | null;
  regulation: string | null;
  studentType: StudentTypeCode | null;
  entryType: StudentEntryType | null;
  isClassRepresentative: boolean;
  /** False for day scholars / unmapped students (no student_details row). */
  hasStudentDetails: boolean;
  scope: ResolvedScope;
  presence: ResolvedScope["presence"];
  hostel: StudentHostelInfo | null;
  mess: StudentMessInfo;
  mentor: StudentMentorInfo | null;
  guardians: StudentGuardianInfo[];
  warden: StudentWardenInfo | null;
  capabilities: StudentReadCapabilities;
  resolvedAt: string;
}