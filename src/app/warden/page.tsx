import { redirect } from "next/navigation";

/**
 * /warden is a legacy URL. The warden role was folded into principal
 * in migration 20261125000001. This server-side 307 replaces the old
 * client-side router.replace that flashed a blank page before the redirect.
 */
export default function WardenRedirectPage() {
  redirect("/principal");
}
