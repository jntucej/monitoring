import type { AreaId } from "@/lib/org-map-adapters";

/**
 * Role -> primary spatial area mapping (mirrors /api/org-map's allowedAreasForRole,
 * but returns the *default* area each role lands on when opening their spatial
 * map page). Used by the per-role /<role>/spatial-map page stubs so the Spatial
 * People Map auto-scopes to that role's area.
 */
export function defaultAreaForRole(role: string | undefined | null): AreaId {
  switch (role) {
    case "principal":
    case "vice_principal":
    case "dean":
    case "admin":
    case "super_admin":
    case "sysadmin":
      return "institutional";
    case "hod":
    case "faculty":
    case "class_advisor":
    case "mentor":
      return "department";
    case "supervisor":
    case "security_lead":
    case "operator":
    case "worker":
    case "staff":
    case "security":
      return "security";
    case "hostel_manager":
    case "deputy_warden":
    case "caretaker":
    case "mess_incharge":
    case "warden":
    case "chief_warden":
      return "hostel";
    case "oie":
    case "exam_branch":
    case "exam_superintendent":
    case "chief_superintendent":
      return "exam";
    default:
      // student / guardian / parent / unknown -> read-only institutional preview
      return "institutional";
  }
}

/**
 * The full list of role -> spatial-page route stubs that render the shared
 * RoleSpatialPage. Each entry is the path segment (under the app root) of the
 * role's spatial page.
 */
export const ROLE_SPATIAL_PAGES: Array<{ role: string; segment: string; area: AreaId }> = [
  { role: "principal", segment: "principal/spatial-map", area: "institutional" },
  { role: "vice_principal", segment: "vice-principal/spatial-map", area: "institutional" },
  { role: "dean", segment: "dean/spatial-map", area: "institutional" },
  { role: "admin", segment: "admin/spatial-map", area: "institutional" },
  { role: "super_admin", segment: "super-admin/spatial-map", area: "institutional" },
  { role: "hod", segment: "hod/spatial-map", area: "department" },
  { role: "faculty", segment: "faculty/spatial-map", area: "department" },
  { role: "class_advisor", segment: "class-advisor/spatial-map", area: "department" },
  { role: "mentor", segment: "mentor/spatial-map", area: "department" },
  { role: "supervisor", segment: "supervisor/spatial-map", area: "security" },
  { role: "security_lead", segment: "security-lead/spatial-map", area: "security" },
  { role: "hostel_manager", segment: "hostel-manager/spatial-map", area: "hostel" },
  { role: "deputy_warden", segment: "deputy-warden/spatial-map", area: "hostel" },
  { role: "caretaker", segment: "caretaker/spatial-map", area: "hostel" },
  { role: "mess_incharge", segment: "mess-incharge/spatial-map", area: "hostel" },
  { role: "oie", segment: "oie/spatial-map", area: "exam" },
  { role: "exam_superintendent", segment: "exam-superintendent/spatial-map", area: "exam" },
  { role: "exam_branch", segment: "exam-branch/spatial-map", area: "exam" },
];
