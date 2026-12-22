"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useRouter } from "next/navigation";

import { useCallback, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Button } from "@/components/ui/button";
import { RefreshCcw } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

/**
 * S3: Active sessions — reads /api/me/access-log (real endpoint) and offers
 * a sign-out-all CTA. The "Active sessions" card on /student/profile-security
 * links here, not to the decorative /security posture infographic.
 */
export default function SessionsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/me/access-log", { headers: getAuthHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setRows(j.data ?? []);
    } catch {
      setError("Could not load your active sessions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOutAll = async () => {
    setSigningOut(true);
    try {
      const res = await fetch("/api/auth/logout-all", { method: "POST", headers: getAuthHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      router.push("/login");
    } catch {
      setSigningOut(false);
      setError("Sign-out failed. Please try again or sign out from the session list.");
    }
  };

  if (loading) return <PageLoading />;
  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="text-sm text-amber-800">{error}</p>
        <button
          onClick={() => void load()}
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
        >
          <RefreshCcw className="h-3 w-3" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      <h1 className="text-lg font-semibold">Active sessions</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Audit active browser sessions, IP addresses, user agents, and terminate untrusted sessions"
        contextLabel="Active Device Sessions"
        severity={rows.length > 3 ? "warn" : "ok"}
        statusPill={`${rows.length} session${rows.length === 1 ? "" : "s"}`}
        statusSummary={
          rows.length > 0
            ? `You are signed in on ${rows.length} device${rows.length === 1 ? "" : "s"}. Sign out unfamiliar sessions.`
            : "No active device sessions detected."
        }
        why="Terminating unrecognized sessions revokes cached portal tokens on those devices and requires re-authentication."
        primaryAction={{ label: "Profile & Security", href: "/student/profile-security" }}
        secondaryAction={{ label: "Student Home", href: "/student" }}
      />
      <ul className="space-y-2">
        {rows.length === 0 ? (
          <li className="text-sm text-muted">No recorded sessions.</li>
        ) : (
          rows.map((r, i) => (
            <li key={i} className="surface-card p-3 text-sm">
              {String(r.ip_address ?? "unknown")} · {String(r.user_agent ?? "—")} ·{" "}
              {String(r.created_at ?? "—")}
            </li>
          ))
        )}
      </ul>
      <Button variant="secondary" onClick={signOutAll} disabled={signingOut}>
        {signingOut ? "Signing out…" : "Sign out all sessions"}
      </Button>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
