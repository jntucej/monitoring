// Re-export: identity roles lives at /identity (admin). This wrapper exposes the
// same page under /sysadmin/identity/roles so the sysadmin sidebar nav and the
// admin nav both resolve to the same component.
export { default } from "@/app/(admin)/identity/roles/page";
