// Re-export: identity providers lives at /identity (admin). This wrapper exposes the
// same page under /sysadmin/identity/providers so the sysadmin sidebar nav and the
// admin nav both resolve to the same component.
export { default } from "@/app/(admin)/identity/providers/page";
