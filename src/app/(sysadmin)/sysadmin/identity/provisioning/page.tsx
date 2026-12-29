// Re-export: identity provisioning lives at /identity (admin). This wrapper exposes the
// same page under /sysadmin/identity/provisioning so the sysadmin sidebar nav and the
// admin nav both resolve to the same component.
export { default } from "@/app/(admin)/identity/provisioning/page";
