"use client";

import { useState, useCallback } from "react";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { getAuthHeaders } from "@/lib/utils";
import { AlertCircle, MapPin, ScanLine, RefreshCw } from "lucide-react";

interface EmergencyPingResult {
  requestId: string;
  status: string;
  assignedGuardId: string | null;
  guardLocation: { latitude: number; longitude: number; distance_m: number } | null;
  createdAt: string;
}

export default function StudentEmergencyPingPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EmergencyPingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);

  const getCurrentLocation = useCallback((): Promise<{ latitude: number; longitude: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPosition({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    });
  }, []);

  const sendPing = useCallback(async () => {
    if (!position) {
      setError("Unable to get your location. Please try again.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/security/presence-ping", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: position.latitude,
          longitude: position.longitude,
          radius_m: 500,
          message: "Emergency assistance requested at nearby location.",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to send emergency ping");
      }
      setResult(data.data as EmergencyPingResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }, [position]);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Emergency Security Ping"
        subtitle="Request nearby campus security to respond to your location"
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={getCurrentLocation}
            className={operatorButtonClass("primary", "md")}
          >
            <MapPin className="size-4" aria-hidden="true" />
            Get My Location
          </button>
        }
      />

      <ContextSituationBar
        contextLabel="Emergency Security Request"
        roleLabel="Student / Staff"
        purpose="Request immediate assistance from the nearest campus security operator"
        statusSummary="Your live location is sent to the closest available guard, who is dispatched to assist you."
        why="Campus safety is the priority. When you ping for help, your location is matched to the nearest security operator who has their live location active."
        primaryAction={{ label: "Security Dashboard", href: "/operator/emergency" }}
      />

      {!position && (
        <OperatorCard title="Share Your Location" description="We need your current location to find the nearest security operator.">
          <div className="flex flex-col items-center gap-3">
            <AlertCircle className="size-12 text-action-warning" aria-hidden="true" />
            <p className="text-sm text-text-muted">
              Click &quot;Get My Location&quot; to share your GPS coordinates with campus security.
            </p>
          </div>
        </OperatorCard>
      )}

      {position && !result && (
        <OperatorCard title="Ready to Ping Security" description={`Your location: ${position.latitude.toFixed(4)}, ${position.longitude.toFixed(4)}`}>
          <div className="flex flex-col items-center gap-3">
            <button type="button" disabled={loading} onClick={sendPing} className={operatorButtonClass("danger", "md")}>
              {loading ? (
                <span className="flex items-center gap-2"><RefreshCw className="size-4 animate-spin" aria-hidden="true" /> Sending…</span>
              ) : (
                <span className="flex items-center gap-2"><ScanLine className="size-4" aria-hidden="true" /> Ping Nearest Security</span>
              )}
            </button>
            <p className="text-xs text-text-muted">
              The nearest security operator will be assigned and notified of your location.
            </p>
          </div>
        </OperatorCard>
      )}

      {result && (
        <OperatorCard title="Emergency Ping Sent" description="Your request has been sent to nearby security.">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-text-muted">Request ID</span>
              <span className="font-mono text-xs text-text-secondary">{result.requestId}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-text-muted">Status</span>
              <span
                className={`text-xs font-semibold ${
                  result.status === "assigned" ? "text-action-success" : "text-action-warning"
                }`}
              >
                {result.status === "assigned" ? "Assigned to nearby guard" : "Open — waiting for available guard"}
              </span>
            </div>
            {result.assignedGuardId && result.guardLocation && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-text-muted">Nearest guard distance</span>
                <span className="text-xs font-semibold text-action-success">
                  {result.guardLocation.distance_m}m away
                </span>
              </div>
            )}
            {!result.assignedGuardId && (
              <p className="text-xs text-text-muted">
                No guard is currently nearby with live location active. Your request stays open until one becomes available.
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={operatorButtonClass("ghost", "sm")}
            >
              Send another ping
            </button>
          </div>
        </OperatorCard>
      )}

      {error && (
        <OperatorAlert tone="danger">Ping failed: {error}</OperatorAlert>
      )}
    </div>
  );
}
