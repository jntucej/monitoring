import { redirect } from "next/navigation";

/**
 * /sysadmin/intelligence — Intelligence Center (Document Intelligence Engine).
 *
 * Reusable sysadmin surface hosting all 14 panels: upload with explicit
 * receipt confirmation, document explorer, real processing progress,
 * OCR + evidence viewer, extracted data, module mapping, validation
 * findings, configuration preview, before/after diff, approval inbox,
 * execution confirmation (exact operation counts), verified execution
 * results, audit history, schema registry and administration.
 *
 * Auth: the route runs inside the (sysadmin) group; the BFF endpoints it
 * calls are themselves gated to requiredRole: ["sysadmin"].
 */
export default function IntelligencePage() {
  redirect("/sysadmin/intelligence-center");
}
