"use client";

import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { MapPin, ShieldCheck, Building2, DoorOpen, AlertTriangle } from "lucide-react";

interface Gate { id: string; name?: string; is_active?: boolean; location?: string | null }

interface GatesResponse { success?: boolean; data?: Gate[] }

/**
 * Renders interactive wayfinding only when real location/gate data exists.
 * Otherwise renders a clear "location tracking unavailable" notice plus
 * functional management modules that link to existing detail pages/filters.
 */
export function OversightWayfindingGuard() {
  const { data, loading } = useApiResource<GatesResponse>("/api/gates", { ttlMs: 30000 });
  const gates = Array.isArray(data?.data) ? data!.data! : [];
  const hasLocationData = gates.some((g) => Boolean(g.location));

  if (loading) return null;

  if (!hasLocationData) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4" /> Location tracking unavailable
          </div>
          <p className="mt-1 text-xs">
            No real gate/location data is available. Interactive wayfinding is disabled until location data exists.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/principal/operations/gates" className="rounded-xl border border-border bg-card p-4 hover:bg-bg-elevated">
            <div className="flex items-center gap-2 text-sm font-semibold"><DoorOpen className="size-4" /> Gate oversight</div>
            <p className="mt-1 text-xs text-text-muted">Manage gates and access points.</p>
          </Link>
          <Link href="/principal/operations/incidents" className="rounded-xl border border-border bg-card p-4 hover:bg-bg-elevated">
            <div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4" /> Access exceptions</div>
            <p className="mt-1 text-xs text-text-muted">Review incidents and exceptions.</p>
          </Link>
          <Link href="/principal/operations/hostel" className="rounded-xl border border-border bg-card p-4 hover:bg-bg-elevated">
            <div className="flex items-center gap-2 text-sm font-semibold"><Building2 className="size-4" /> Hostel/block oversight</div>
            <p className="mt-1 text-xs text-text-muted">Inspect hostel blocks and occupancy.</p>
          </Link>
          <Link href="/principal/people/movements" className="rounded-xl border border-border bg-card p-4 hover:bg-bg-elevated">
            <div className="flex items-center gap-2 text-sm font-semibold"><MapPin className="size-4" /> Movements</div>
            <p className="mt-1 text-xs text-text-muted">Filter recent movements.</p>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="size-4" /> Interactive wayfinding available
      </div>
      <p className="mt-1 text-xs text-text-muted">
        {gates.filter((g) => g.location).length} gates with location data. Use operations pages for detail.
      </p>
    </div>
  );
}
