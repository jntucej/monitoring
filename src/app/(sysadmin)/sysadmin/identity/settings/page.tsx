// Re-export: identity settings lives at /identity (admin). This wrapper exposes the
// same page under /sysadmin/identity/settings so the sysadmin sidebar nav and the
// admin nav both resolve to the same component.
export { default } from "@/app/(admin)/identity/settings/page";
