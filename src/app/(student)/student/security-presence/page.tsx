"use client";

/**
 * /student/security-presence — request security presence at your location.
 * Consumes POST /api/student/security-presence.
 */
import { useCallback, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SecurityPresencePage() {
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [radius, setRadius] = useState("500");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
    guard?: { name: string; distance_m: number } | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setStatus(null);
      setError(null);
      try {
        const res = await fetch("/api/student/security-presence", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            latitude: Number(latitude),
            longitude: Number(longitude),
            radius_m: Number(radius),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setStatus({
          ok: true,
          message: json.data?.message ?? "Presence request created.",
          guard: json.data?.guard ?? null,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to request presence");
      } finally {
        setSubmitting(false);
      }
    },
    [latitude, longitude, radius],
  );

  const getLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError("Geolocation not supported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(String(pos.coords.latitude));
        setLongitude(String(pos.coords.longitude));
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }, []);

  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Security Presence</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Request security presence at your location; finds the nearest active guard within radius"
        contextLabel="Request Security Presence"
        statusSummary="Submits your coordinates and radius; the nearest active guard (updated within 5 minutes) is assigned, otherwise the request stays open."
        why="Use when you need security escort or assistance on campus."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <WidgetBoundary name="security-presence-form">
        <div className="surface-card p-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={getLocation}
                disabled={submitting}
                size="sm"
              >
                Use My Location
              </Button>
              <span className="text-[10px] text-text-muted ml-auto">
                {navigator.geolocation ? "Supported" : "Not supported"}
              </span>
            </div>
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Latitude
              </label>
              <Input
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Longitude
              </label>
              <Input
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Radius (meters)
              </label>
              <Input
                type="number"
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                disabled={submitting}
              />
            </div>
            <Button
              type="submit"
              disabled={submitting || !latitude || !longitude}
            >
              {submitting ? "Requesting…" : "Request Presence"}
            </Button>
          </form>
        </div>
      </WidgetBoundary>

      {status && (
        <div
          className={`surface-card p-4 border ${status.ok ? "border-emerald-500/25" : "border-rose-500/25"} bg-${status.ok ? "emerald" : "rose"}-500/5`}
        >
          <h3 className="text-sm font-semibold mb-1">
            {status.ok ? "Request Created" : "Request Failed"}
          </h3>
          <p className="text-xs text-text-muted">{status.message}</p>
          {status.guard && (
            <p className="text-xs text-text-secondary mt-1">
              Nearest guard: {status.guard.name} —{" "}
              {Math.round(status.guard.distance_m)} m away.
            </p>
          )}
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/sos", label: "SOS" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
