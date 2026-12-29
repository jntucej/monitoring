"use client";

/**
 * /student/emergency-alert — raise an emergency alert (SOS).
 * Consumes POST /api/student/emergency-alert.
 */
import { useCallback, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALERT_TYPES = [
  { value: "medical", label: "Medical" },
  { value: "fire", label: "Fire" },
  { value: "safety_threat", label: "Safety Threat" },
  { value: "electrical_hazard", label: "Electrical Hazard" },
  { value: "other", label: "Other" },
] as const;

export default function EmergencyAlertPage() {
  const [alertType, setAlertType] = useState("medical");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
    alertId?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setStatus(null);
      setError(null);
      try {
        const res = await fetch("/api/student/emergency-alert", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            alertType,
            location: location || undefined,
            latitude: Number(latitude) || undefined,
            longitude: Number(longitude) || undefined,
            message: message || undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success)
          throw new Error(json.error?.message ?? `HTTP ${res.status}`);
        setStatus({
          ok: true,
          message: json.data?.message ?? "Emergency alert raised.",
          alertId: json.data?.alertId,
        });
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Failed to raise emergency alert",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [alertType, location, latitude, longitude, message],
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
      <h1 className="text-xl font-bold text-text-primary">Emergency Alert</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Raise an emergency alert (medical, fire, safety threat, electrical hazard, other)"
        contextLabel="Emergency Alert"
        statusSummary="Creates an emergency_alerts row, notifies responders, and starts an audit trail. Rate-limited."
        why="Only use for genuine emergencies requiring security or medical response."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{ label: "SOS Status", href: "/student/sos" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <WidgetBoundary name="emergency-alert-form">
        <div className="surface-card p-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Alert Type
              </label>
              <Select
                value={alertType}
                onValueChange={setAlertType}
                disabled={submitting}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {ALERT_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Location Description
              </label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                disabled={submitting}
                placeholder="e.g. Hostel Block A, Room 104"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-text-muted mb-1 block">
                Message
              </label>
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
                placeholder="Additional details..."
              />
            </div>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-action-danger hover:bg-action-danger/90"
            >
              {submitting ? "Raising Alert…" : "Raise Emergency Alert"}
            </Button>
          </form>
        </div>
      </WidgetBoundary>

      {status && (
        <div className="surface-card p-4 border border-emerald-500/25 bg-emerald-500/5">
          <h3 className="text-sm font-semibold text-emerald-700 mb-1">
            Alert Raised
          </h3>
          <p className="text-xs text-text-muted">{status.message}</p>
          {status.alertId && (
            <p className="text-xs text-text-secondary mt-1">
              Alert ID: {status.alertId}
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
