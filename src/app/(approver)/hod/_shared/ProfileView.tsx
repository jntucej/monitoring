"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { User, Mail, Phone, Camera, Loader2, Save, CheckCircle2 } from "lucide-react";
import { RoleProfileSettingsPanel } from "@/components/nav/RoleProfileSettingsPanel";
import { RoleLogoutButton } from "@/components/shared/RoleLogoutButton";
import { ChangePasswordCard } from "@/components/shared/ChangePasswordCard";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiCard } from "./KpiCard";
import { WeekBar } from "./WeekBar";

interface ProfileData {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  status?: string;
  mfaEnabled?: boolean;
  mfa_enabled?: boolean;
  photoUrl?: string | null;
  departmentId?: string | null;
  employeeDetails?: {
    employee_id?: string;
    designation?: string;
    department_id?: string;
  } | null;
}

/** Auth headers that mirror the shared authStore / cookie fallback. */
function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = useAuthStore.getState().token;
  if (token) return { Authorization: `Bearer ${token}` };
  try {
    const raw = localStorage.getItem("gate-monitor-auth") || localStorage.getItem("auth-store");
    const t = raw ? JSON.parse(raw)?.state?.token : null;
    if (t) return { Authorization: `Bearer ${t}` };
  } catch {}
  return {};
}

export function ProfileView() {
  const { data, refresh } = useApiResource<{ success: boolean; data: ProfileData }>("/api/profile", {
    ttlMs: 60_000,
  });

  const addToast = useUIStore((s) => s.success);
  const addError = useUIStore((s) => s.error);

  const profile = data?.data;
  const statusLabel = profile?.status ? profile.status.replace(/_/g, " ") : "Active";
  const roleLabel = profile?.role ? profile.role.replace(/_/g, " ").toUpperCase() : "HOD";
  const mfaActive = Boolean(profile?.mfaEnabled ?? profile?.mfa_enabled);
  // M:1 — chaired department set (home + junction); shown in the profile KPI.
  const { data: deptsData, refresh: refreshDepts } = useApiResource<{
    success: boolean;
    data?: { departments?: { code: string; name: string; isPrimary: boolean }[]; primary?: string | null };
  }>("/api/hod/departments", { ttlMs: 60_000 });
  const designation = profile?.employeeDetails?.designation ?? null;
  const deptCode = profile?.employeeDetails?.department_id ?? profile?.departmentId ?? null;

  // ── Editable state ──────────────────────────────────────────────────────
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name ?? "");
    setPhone(profile.phone ?? "");
    setPhotoUrl(profile.photoUrl ?? "");
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty =
    !!profile &&
    (name !== (profile.name ?? "") ||
      phone !== (profile.phone ?? "") ||
      photoUrl !== (profile.photoUrl ?? ""));

  const handleSave = useCallback(async () => {
    if (!profile) return;
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          photoUrl: photoUrl.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? (typeof json.error === "string" ? json.error : "Update failed"));
      }
      addToast?.("Profile updated");
      setEditing(false);
      refresh();
    } catch (e) {
      addError?.(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }, [profile, name, phone, photoUrl, addToast, addError, refresh]);

  const handlePhotoPick = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(String(reader.result));
    reader.readAsDataURL(file);
  }, []);

  const handlePhotoClear = () => setPhotoUrl("");

  return (
    <div className="space-y-4">
      <WeekBar />
      <header>
        <h1 className="text-lg font-semibold text-text-primary">HOD Profile</h1>
        <p className="text-xs text-text-muted">
          Account details, contact and credentials. Changes apply to your own account only.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard label="Account Status" value={statusLabel} tone={profile?.status === "SUSPENDED" ? "warn" : "ok"} />
        <KpiCard label="Authority Tier" value={roleLabel} tone="ok" />
        <KpiCard label="Designation" value={designation ?? "—"} tone="neutral" />
        <KpiCard
          label="Chairing"
          value={
            deptsData?.data?.departments && deptsData.data.departments.length > 0
              ? deptsData.data.departments.map((d) => d.name).join(" · ")
              : (deptCode ?? "—")
          }
          tone="neutral"
        />
      </div>

      {profile ? (
        <div className="surface-card bg-bg-surface p-5 space-y-4">
          {/* ── Identity block ── */}
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.name}
                  className="size-16 rounded-full object-cover border border-border"
                />
              ) : (
                <div className="size-16 rounded-full bg-bg-elevated flex items-center justify-center border border-border">
                  <User className="w-7 h-7 text-text-muted" />
                </div>
              )}
              {editing && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1 -right-1 size-6 rounded-full bg-action-primary text-white flex items-center justify-center shadow-md hover:opacity-90 transition-opacity"
                  aria-label="Change profile photo"
                >
                  <Camera className="size-3" />
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoPick} />
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              {editing ? (
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full text-lg font-bold text-text-primary bg-bg-elevated rounded-lg px-3 py-1.5 border border-border focus:outline-none focus:ring-2 focus:ring-action-primary/30"
                  placeholder="Full name"
                />
              ) : (
                <h2 className="text-lg font-bold text-text-primary truncate">{profile.name}</h2>
              )}
              <span className="surface-card inline-flex items-center px-2 py-0.5 text-xs font-semibold uppercase bg-indigo-500/10 text-action-primary">
                {roleLabel}
              </span>

              {/* Contact rows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <div className="surface-card flex items-center gap-2 p-2.5 bg-bg-elevated">
                  <Mail className="w-4 h-4 text-text-muted shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-text-muted">Email</div>
                    <div className="text-xs text-text-primary font-medium truncate">{profile.email}</div>
                  </div>
                </div>

                {editing ? (
                  <div className="surface-card p-2.5 bg-bg-elevated">
                    <div className="text-[10px] uppercase tracking-wide text-text-muted mb-1">Phone</div>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full text-xs text-text-primary bg-transparent focus:outline-none"
                      placeholder="Mobile / contact"
                    />
                  </div>
                ) : profile.phone ? (
                  <div className="surface-card flex items-center gap-2 p-2.5 bg-bg-elevated">
                    <Phone className="w-4 h-4 text-text-muted shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wide text-text-muted">Phone</div>
                      <a
                        href={`tel:${profile.phone}`}
                        className="text-xs text-text-primary font-medium hover:text-action-primary transition-colors"
                      >
                        {profile.phone}
                      </a>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* ── Photo URL editor ── */}
          {editing && (
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-wide text-text-muted font-semibold">
                Profile photo URL (or tap the camera to upload)
              </label>
              <div className="flex gap-2">
                <input
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://…"
                  className="flex-1 text-xs bg-bg-elevated rounded-lg px-3 py-2 border border-border focus:outline-none focus:ring-2 focus:ring-action-primary/30"
                />
                {photoUrl && (
                  <button
                    type="button"
                    onClick={handlePhotoClear}
                    className="text-xs text-text-muted hover:text-action-danger px-2 transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ── Action bar ── */}
          {editing ? (
            <div className="flex items-center gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => {
                  if (profile) {
                    setName(profile.name ?? "");
                    setPhone(profile.phone ?? "");
                    setPhotoUrl(profile.photoUrl ?? "");
                  }
                }}
                className="text-xs text-text-muted hover:text-text-primary px-3 py-1.5 transition-colors"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!dirty || saving}
                className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold bg-action-primary text-white rounded-lg px-4 py-2 disabled:opacity-40 hover:bg-action-primary/90 transition-colors"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Save changes
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <p className="text-[11px] text-text-muted flex items-center gap-1">
                <CheckCircle2 className="size-3" />
                Tap &ldquo;Edit profile&rdquo; to update your name, photo and contact details.
              </p>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-semibold text-action-primary hover:underline"
              >
                Edit profile
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      )}

      {/* ── Password section ── */}
      <section aria-label="Password" className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Password &amp; credentials</h2>
          {!mfaActive && (
            <span className="text-[10px] text-text-muted">
              Standard auth — no MFA enrolled
            </span>
          )}
        </div>
        <ChangePasswordCard />
      </section>

      <RoleProfileSettingsPanel role={profile?.role ?? "hod"} />
      <div className="flex justify-end">
        <RoleLogoutButton />
      </div>
    </div>
  );
}
