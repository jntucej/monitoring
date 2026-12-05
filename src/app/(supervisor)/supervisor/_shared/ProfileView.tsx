"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { User, Mail, Phone } from "lucide-react";
import { RoleProfileSettingsPanel } from "@/components/nav/RoleProfileSettingsPanel";
import { RoleLogoutButton } from "@/components/shared/RoleLogoutButton";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiCard } from "./KpiCard";
import { IdQrCard } from "@/components/shared/IdQrCard";
import { WeekBar } from "./WeekBar";

interface ProfileData {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status?: string;
  photoUrl?: string;
  department?: string;
}

export function ProfileView() {
  const { data, loading, error, refresh } = useApiResource<{ success?: boolean; data?: ProfileData } & Partial<ProfileData>>("/api/profile", {
    ttlMs: 60_000,
  });

  const profile: ProfileData | undefined = data?.data ?? (data?.id ? (data as ProfileData) : undefined);

  return (
    <div className="space-y-4">
      <WeekBar />
      <header>
        <h1 className="text-lg font-semibold text-text-primary">Supervisor Profile</h1>
        <p className="text-xs text-text-muted">
          Account details and shift supervisor information
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <KpiCard label="Account Status" value="Active" tone="ok" />
        <KpiCard label="Authority Tier" value="Shift Supervisor" tone="ok" />
        <KpiCard label="Security" value="MFA Enabled" tone="ok" />
      </div>

      {profile?.id && (
        <div className="flex gap-3">
          <IdQrCard value={profile.id} label="Supervisor ID" />
        </div>
      )}

      {loading && !profile ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : error && !profile ? (
        <div className="surface-card bg-bg-surface p-4 flex items-center justify-between text-xs text-destructive">
          <span>Failed to load profile: {error}</span>
          <button type="button" onClick={() => void refresh()} className="underline font-semibold">
            Retry
          </button>
        </div>
      ) : profile ? (
        <div className="surface-card bg-bg-surface p-5 space-y-4">
          <div className="flex items-center gap-3">
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.name}
                className="size-14 rounded-full object-cover"
              />
            ) : (
              <div className="size-14 rounded-full bg-bg-elevated flex items-center justify-center">
                <User className="w-6 h-6 text-text-muted" />
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-text-primary">
                {profile.name}
              </h2>
              <span className="surface-card inline-flex items-center px-2 py-0.5 text-xs font-semibold uppercase bg-indigo-500/10 text-action-primary">
                {profile.role?.replace(/_/g, " ") ?? "SUPERVISOR"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="surface-card flex items-center gap-2 p-2.5 bg-bg-elevated">
              <Mail className="w-4 h-4 text-text-muted shrink-0" />
              <div>
                <div className="text-xs text-text-muted">Email</div>
                <div className="text-text-primary font-medium">
                  {profile.email}
                </div>
              </div>
            </div>
            {profile.phone && (
              <div className="surface-card flex items-center gap-2 p-2.5 bg-bg-elevated">
                <Phone className="w-4 h-4 text-text-muted shrink-0" />
                <div>
                  <div className="text-xs text-text-muted">Phone</div>
                  <div className="text-text-primary font-medium">
                    {profile.phone}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <RoleProfileSettingsPanel role={profile?.role ?? "supervisor"} />
      <div className="flex justify-end">
        <RoleLogoutButton />
      </div>
    </div>
  );
}
