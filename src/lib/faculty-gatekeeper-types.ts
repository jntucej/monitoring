// src/lib/faculty-gatekeeper-types.ts
//
// Stage-1 Gatekeeper shared TypeScript contracts — the exact shapes the
// /api/faculty/state/gatekeeper endpoint returns and the catalog
// facultyGatekeeper layer serializes. No institutional constants live here;
// every threshold is a catalog value.

export interface FacultyGKIdentity {
  name: string;
  role: string;
}

export interface FacultyGKLeaveDelegate {
  active: boolean;
  delegateLabel: string | null;
  window: string | null;
}

export interface FacultyGKRegisterLock {
  classId: string;
  classLabel: string;
  periodLabel: string;
  lockStatus: "OPEN" | "LOCKED";
  amendmentCount: number;
  totalPeriods: number;
  midTermBonusApplied: boolean;
}

export interface FacultyGKCieMark {
  studentId: string;
  roll: string | null;
  name: string;
  scores: Record<string, number>;
  totalMax: number;
  total: number;
  passPct: number;
  absent: boolean;
}

export interface FacultyGKKnowledgeGap {
  clusterId: string;
  topic: string;
  question: string;
  abstentionCount: number;
  status: string;
  sectionTag: string;
}

export interface FacultyGKPrivateVault {
  disputeId: string;
  roll: string;
  name: string;
  category: string;
  question: string;
  dueAt: string | null;
  slaHours: number | null;
  amendmentReady: boolean;
}

export interface FacultyGKMentee {
  studentId: string;
  roll: string;
  name: string;
  regStatus: string;
  attendancePct: number | null;
  sgpa: number | null;
  atRisk: boolean;
}

export interface FacultyGKOutbox {
  id: string;
  eventType: string;
  status: string;
  createdAt: string;
}

export interface FacultyGatekeeperState {
  identity: FacultyGKIdentity;
  leaveDelegate: FacultyGKLeaveDelegate;
  llmCircuitOpen: boolean;
  registerLocks: FacultyGKRegisterLock[];
  cieMarks: FacultyGKCieMark[];
  knowledgeGaps: FacultyGKKnowledgeGap[];
  privateVault: FacultyGKPrivateVault[];
  mentees: FacultyGKMentee[];
  outbox: FacultyGKOutbox[];
}

export interface FacultyGKNav {
  key: string;
  label: string;
  icon: string;
  href: string;
}

export interface FacultyGKAttendancePolicy {
  minCiePct: number | null;
  midTermBonusPeriods: number | null;
  condonationPct: number | null;
  absentSentinel: number;
  passCiePct: number | null;
}

export interface FacultyGKEvalComponent {
  key: string;
  label: string;
  maxMarks: number;
}

export interface FacultyGKRouting {
  privateOnlyCategories: string[];
  slaTimeoutHours: number | null;
  abstentionClusterThreshold: number;
  escalationChain: string[];
}

export interface FacultyGKFormSchema {
  key: string;
  name: string;
  jsonSchema: Record<string, unknown>;
  uiSchema: Record<string, unknown>;
}

export interface FacultyGKCatalog {
  nav: FacultyGKNav[];
  attendancePolicy: FacultyGKAttendancePolicy;
  evaluationSchema: {
    theory: { components: FacultyGKEvalComponent[] };
    lab: { components: FacultyGKEvalComponent[] };
  };
  routing: FacultyGKRouting;
  llmCircuitOpen: boolean;
  formSchemas: FacultyGKFormSchema[];
}
