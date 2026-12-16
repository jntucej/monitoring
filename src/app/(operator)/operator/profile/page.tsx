"use client";

import { Suspense, useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Loader2,
  Pencil,
  Phone,
  ShieldCheck,
  UserCircle,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders, displayId } from "@/lib/utils";
import { RoleProfileSettingsPanel } from "@/components/nav/RoleProfileSettingsPanel";
import { IdQrCard } from "@/components/shared/IdQrCard";
import { RoleLogoutButton } from "@/components/shared/RoleLogoutButton";

function OperatorProfileInner() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [loading, setLoading] = useState(true);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(false);
  }, []);

  const handleSavePhone = async () => {
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      const res = await fetch(`/api/users/${user?.id}`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setUser({ ...user!, phone });
        setEditingPhone(false);
        setMsg("Phone updated.");
      } else {
        setError(json.error?.message || "Failed to update phone");
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <OperatorPageLoading />;
  }

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="My Profile"
        subtitle="Your operator account details, badge credentials, and station settings"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Review assigned gate duty details, operator badge credentials, and station preferences"
        contextLabel="Operator Profile"
        statusSummary="Check your personal profile, active station assignments, and shift contact information."
        why="Keeping duty contact info current ensures supervisor dispatches and urgent perimeter broadcasts reach you during shifts."
        primaryAction={{ label: "Change Password", href: "/operator/password" }}
        secondaryAction={{ label: "Kiosk PIN", href: "/operator/kiosk-pin" }}
      />

      {user && (
        <div className="flex justify-center sm:justify-start">
          <IdQrCard value={user?.id ?? user?.uniqueId ?? ""} label="Operator ID" />
        </div>
      )}

      {error && <OperatorAlert tone="danger">{error}</OperatorAlert>}
      {msg && <OperatorAlert tone="success">{msg}</OperatorAlert>}

      <OperatorCard title="Account details" icon={UserCircle}>
        <div className="space-y-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-action-primary/10">
              <UserCircle className="size-6 text-action-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-text-primary">
                {user?.name || "—"}
              </p>
              <p className="truncate text-xs text-text-muted">{user?.email || "—"}</p>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-border pt-4 text-sm sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Role
              </p>
              <div className="flex items-center gap-1.5">
                <ShieldCheck
                  className="size-3.5 shrink-0 text-action-primary"
                  aria-hidden="true"
                />
                <p className="capitalize text-text-primary">{user?.role || "—"}</p>
              </div>
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Assigned Gate
              </p>
              <div className="flex items-center gap-1.5">
                <Building2
                  className="size-3.5 shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                <p className="text-text-primary">
                  {user?.gateId ? `Gate ${displayId(user.gateId, "assigned")}` : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-1.5 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Phone
              </p>
              {!editingPhone && (
                <button
                  type="button"
                  onClick={() => setEditingPhone(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-action-primary hover:bg-bg-elevated"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit
                </button>
              )}
            </div>
            {editingPhone ? (
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Phone
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 XXXXX XXXXX"
                    aria-label="Phone number"
                    className="min-h-11 w-full rounded-lg border border-border bg-bg-base py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
                  />
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSavePhone()}
                    disabled={saving}
                    className={operatorButtonClass("primary", "md")}
                  >
                    {saving ? (
                      <Loader2
                        className="size-4 animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                    )}
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPhone(false);
                      setPhone(user?.phone ?? "");
                    }}
                    disabled={saving}
                    className={operatorButtonClass("secondary", "md")}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="font-mono text-sm text-text-primary">
                {user?.phone || <span className="font-sans text-text-muted">Not set</span>}
              </p>
            )}
          </div>
        </div>
      </OperatorCard>

      <RoleProfileSettingsPanel role={user?.role ?? "operator"} />

      <div className="flex justify-end">
        <RoleLogoutButton />
      </div>

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorProfilePage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorProfileInner />
    </Suspense>
  );
}
