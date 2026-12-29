"use client";

/**
 * /student/pass-profile — gate-pass persona state (day scholar vs hosteller).
 * Consumes GET /api/student/pass-profile.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

interface PassProfilePayload {
  persona: "day_scholar" | "hosteller";
  roll: string | null;
  name: string | null;
  guardian: {
    address: string | null;
    city: string | null;
    pincode: string | null;
    mobile: string | null;
    email: string | null;
    fatherName: string | null;
  } | null;
  warden: { name: string | null; role: string | null } | null;
  activeTickets: Array<{
    ticketNumber: string;
    type: string;
    from: string;
    to: string;
    stage: string;
    status: string;
    wardenConfirmedAt: string | null;
  }>;
  gateHistory: Array<{
    direction: string;
    reason: string | null;
    at: string;
    gate: string | null;
    operator: string | null;
    curfewViolation: boolean;
  }>;
}

export default function PassProfilePage() {
  const [data, setData] = useState<PassProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/pass-profile", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load pass profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Pass Profile</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Gate-pass persona state: day-scholar in/out history or hosteller ticket with warden confirmation"
        contextLabel="Gate Pass Profile"
        statusSummary="Day scholars see gate entry/exit history; hostellers see active tickets with from/to/address and warden confirmation state."
        why="This is what gate scanners and wardens reference when you pass through campus gates."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{ label: "Passes", href: "/student/passes" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WidgetBoundary name="pass-profile-identity">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Identity
              </h3>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Roll</dt>
                  <dd className="text-text-secondary">{data.roll ?? "—"}</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Name</dt>
                  <dd className="text-text-secondary">{data.name ?? "—"}</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Persona</dt>
                  <dd className={`text-text-secondary capitalize`}>
                    {data.persona}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Warden</dt>
                  <dd className="text-text-secondary">
                    {data.warden?.name ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between pb-1">
                  <dt className="text-text-muted">Warden Role</dt>
                  <dd className="text-text-secondary">
                    {data.warden?.role ?? "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="pass-profile-guardian">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Guardian (Auto-fill Source)
              </h3>
              <dl className="space-y-1 text-sm">
                {data.guardian ? (
                  <>
                    <div className="flex justify-between border-b border-border/50 pb-1">
                      <dt className="text-text-muted">Name</dt>
                      <dd className="text-text-secondary">
                        {data.guardian.fatherName ?? "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1">
                      <dt className="text-text-muted">Address</dt>
                      <dd className="text-text-secondary">
                        {data.guardian.address ?? "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1">
                      <dt className="text-text-muted">City / Pincode</dt>
                      <dd className="text-text-secondary">
                        {`${data.guardian.city ?? "—"} ${data.guardian.pincode ?? ""}`.trim()}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1">
                      <dt className="text-text-muted">Mobile</dt>
                      <dd className="text-text-secondary">
                        {data.guardian.mobile ?? "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between pb-1">
                      <dt className="text-text-muted">Email</dt>
                      <dd className="text-text-secondary">
                        {data.guardian.email ?? "—"}
                      </dd>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-text-muted">
                    No guardian on file.
                  </p>
                )}
              </dl>
            </div>
          </WidgetBoundary>

          {data.activeTickets.length > 0 && (
            <WidgetBoundary name="pass-profile-active-tickets">
              <div className="surface-card p-4 lg:col-span-2">
                <h3 className="text-sm font-semibold text-text-primary mb-2">
                  Active Tickets
                </h3>
                <div className="space-y-2">
                  {data.activeTickets.map((t) => (
                    <div
                      key={t.ticketNumber}
                      className="border-b border-border/50 pb-2 text-sm"
                    >
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-text-secondary font-medium">
                          {t.ticketNumber}
                        </span>
                        <span className="text-text-muted">{t.type}</span>
                      </div>
                      <p className="text-text-secondary truncate">
                        {t.from} → {t.to}
                      </p>
                      <p className="text-[10px] text-text-muted">
                        {t.stage} • {t.status}
                      </p>
                      {t.wardenConfirmedAt && (
                        <p className="text-[10px] text-action-success">
                          Warden confirmed{" "}
                          {new Date(t.wardenConfirmedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </WidgetBoundary>
          )}
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/passes", label: "Passes" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
