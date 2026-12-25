import { Role } from "@/lib/types";

export const ALL_ROLES: Role[] = [
  "admin",
  "sysadmin",
  "operator",
  "supervisor",
  "principal",
  "faculty",
  "staff",
  "worker",
  "visitor",
  "student",
  "parent",
  "guardian",
  "hod",
  "vice_principal",
  "exam_branch",
  "oie",
  "hostel_manager",
  "deputy_warden",
  "caretaker",
  "exam_superintendent",
  "mess_incharge",
  "emo",
  "dean",
  "chief_warden",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
  "hostel",
];

export function getDefaultRouteForRole(role: Role | string, _gateId?: string): string {
  const routes: Record<string, string> = {
    // The operator dashboard is the home surface; the gate desk (/gate/<id>)
    // is a tool the operator opens from it, not the post-login destination.
    // Landing on the scanner removed the only dashboard the operator had and
    // contradicted (operator)/operator/page.tsx's own "one tap to YOUR gate"
    // hero. gateId is still returned by /api/auth/session and used by the
    // hero CTA href — just not as the login redirect target.
    operator: "/operator",
    admin: "/admin",
    sysadmin: "/admin", // lands on /admin/overview (Command Center), not the thin /sysadmin shell
    supervisor: "/supervisor",
    guardian: "/guardian",
    parent: "/guardian",
    student: "/student",
    warden: "/principal", // folded role — legacy warden users land on principal
    faculty: "/faculty",
    subject_faculty: "/faculty",
    staff: "/staff",
    worker: "/worker",
    visitor: "/visitor",
    caretaker: "/hostel/permissions",
    deputy_warden: "/deputy-warden",
    hostel_manager: "/hostel-manager",
    principal: "/principal/approvals",
    vice_principal: "/vice-principal",
    oie: "/oie",
    exam_branch: "/exam-branch",
    addl_controller_academic: "/exam-branch",
    addl_controller_results: "/exam-branch",
    addl_controller_automation: "/exam-branch",
    hod: "/hod",
    exam_superintendent: "/exam/superintendent",
    mess_incharge: "/mess",
    emo: "/emo",
    dean: "/admin",
    chief_warden: "/principal/approvals",
    controller_examinations: "/oie",
    hostel: "/hostel-manager",
  };
  return routes[role] || "/login";
}
