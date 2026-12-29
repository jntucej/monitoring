"use client";

/**
 * /operator/location — ping the operator's current location via QR scan.
 * Consumes POST /api/operator/location via LocationQrPinger.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS, OperatorAlert } from "@/components/operator/shared/OperatorUI";
import { LocationQrPinger } from "@/components/operator/LocationQrPinger";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function LocationPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/location", {
          headers: getAuthHeaders(),
          cache: "no-store",
          method: "GET",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to ping location.");
          } else {
            setError(`Failed to load location status (HTTP ${r.status})`);
          }
          setLoading(false);
          return;
        }
        const j = await r.json();
        if (!cancelled) setLoading(!j?.success);
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Location Ping"
        subtitle="Report your current location to the gate desk via QR scan"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Location", href: "/operator/location" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Scan a location QR code to report your position to the gate desk"
        contextLabel="Location Reporting"
        statusSummary="Use the camera to scan a location QR; the result is POSTed to /api/operator/location."
        why="Location pings let the desk confirm where officers are during their shift."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load location</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <LocationQrPinger />}
      <DrillDownNav
        links={[
          { href: "/operator", label: "Desk" },
          { href: "/operator/location", label: "Location Ping" },
        ]}
      />
    </div>
  );
}
