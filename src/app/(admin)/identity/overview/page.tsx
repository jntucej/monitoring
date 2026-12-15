import { redirect } from "next/navigation";

/**
 * Addendum route: /identity/overview → the dashboard at /identity.
 * The full overview dashboard lives at /identity; this alias keeps the
 * documented URL navigable.
 */
export default function IdentityOverviewRedirect() {
  redirect("/identity");
}
