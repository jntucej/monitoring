"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, AlertCircle, ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface Gate {
  id: string;
  locationCode?: string;
  name: string;
  location?: string;
  isActive?: boolean;
}

export function GatePickerScreen() {
  const router = useRouter();
  const { addToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const token = useAuthStore((s) => s.token);

  const [gates, setGates] = useState<Gate[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchGates() {
      try {
        const res = await fetch("/api/gates", {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const json = await res.json();
        if (!json.success) {
          setError("Failed to load gates");
          return;
        }
        const allGates: Gate[] = Array.isArray(json.data) ? json.data : [];
        // Filter to active gates only (API returns camelCase via getAllGatesLive)
        const active = allGates.filter((g) => g.isActive === true);
        setGates(active);
      } catch {
        setError("Could not reach the server. Check your connection.");
      } finally {
        setLoading(false);
      }
    }
    fetchGates();
  }, [token]);

  async function handleSubmit() {
    if (!selected || !user) return;
    setSubmitting(true);
    setError(null);
    try {
      // Patch the current user's gate assignment via /api/users/[id]
      const res = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ gateId: selected }),
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Failed to assign gate");
        addToast({
          variant: "error",
          message: json.error?.message || "Failed to assign gate",
        });
        return;
      }
      // Update in-memory store so downstream components see the new gate immediately
      if (user) setUser({ ...user, gateId: selected });
      addToast({
        variant: "success",
        message: `Assigned to ${gates.find((g) => g.id === selected)?.name ?? "gate"}.`,
      });
      // Re-check session so the store reflects the latest user data
      await useAuthStore.getState().checkSession();
      router.replace(`/gate/${selected}`);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      addToast({
        variant: "error",
        message: "Could not reach the server. Check your connection.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg-base px-4">
        <Loader2 className="size-7 animate-spin text-action-primary motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm font-semibold text-text-muted" role="status">
          Loading gates…
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg-base px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md space-y-5">
        {/* Header */}
        <div className="space-y-2 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-action-success/20 bg-action-success/10 text-action-success">
            <MapPin className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">Select Your Gate</h1>
          <p className="text-sm text-text-secondary">
            Choose the gate desk where you are working today. You can change it later from the
            claim page.
          </p>
        </div>

        {/* Gate list */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {gates.length === 0 ? (
          <div className="surface-card flex flex-col items-center gap-2 p-6 text-center">
            <ShieldCheck className="size-6 text-text-muted" aria-hidden="true" />
            <p className="text-sm font-semibold text-text-primary">No active gates found</p>
            <p className="text-xs text-text-muted">
              Ask your supervisor to activate a gate, then refresh this page.
            </p>
          </div>
        ) : (
          <div className="space-y-2" role="radiogroup" aria-label="Available gates">
            {gates.map((g) => {
              const isSelected = selected === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelected(g.id)}
                  className={cn(
                    "flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                    isSelected
                      ? "border-action-success bg-action-success/10"
                      : "border-border bg-bg-surface hover:border-border-strong hover:bg-bg-elevated"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                      isSelected ? "border-action-success" : "border-border-strong"
                    )}
                    aria-hidden="true"
                  >
                    {isSelected && <span className="size-2.5 rounded-full bg-action-success" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-text-primary">
                      {g.name}
                    </span>
                    {g.location && (
                      <span className="block truncate text-xs text-text-muted">{g.location}</span>
                    )}
                  </span>
                  {g.locationCode && (
                    <span className="shrink-0 rounded-md border border-border bg-bg-elevated px-2 py-1 font-mono text-xs text-text-secondary">
                      {g.locationCode}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Continue button */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting || !selected}
          className={cn(
            "flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-3",
            "text-sm font-bold text-white transition-all hover:bg-action-primary-hover active:scale-[0.99]",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
          )}
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Assigning…
            </>
          ) : (
            "Continue"
          )}
        </button>
      </div>
    </div>
  );
}
