"use client";

/**
 * IdentityRouteGuard — page-level gate inside the IAM segment.
 *
 * AuthGuard in the layout answers "is this an administrator?". This answers
 * "may this administrator open *this* screen?". A restricted admin who types
 * /identity/settings gets an explanation instead of the settings form.
 *
 * It is deliberately not the security boundary: the identity API re-checks the
 * same capability server-side, so a crafted request still fails.
 */

import { usePathname } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { canOpenIdentityPage, identityPagePermission } from "@/lib/identity/iam-policy";

export function IdentityRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.role);

  if (canOpenIdentityPage(role, pathname)) return <>{children}</>;

  const permission = identityPagePermission(pathname);
  return (
    <div
      role="alert"
      className="mx-auto mt-10 max-w-xl rounded-xl border border-border bg-bg-surface p-6 text-center"
    >
      <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-action-warning" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-text-primary">Not available for your role</h1>
      <p className="mt-2 text-sm text-text-secondary">
        This screen requires the <code className="font-mono text-xs">{permission ?? "view_users"}</code>{" "}
        identity permission. Your role (<code className="font-mono text-xs">{role ?? "unknown"}</code>)
        does not include it. Ask a system administrator if you need access.
      </p>
    </div>
  );
}
