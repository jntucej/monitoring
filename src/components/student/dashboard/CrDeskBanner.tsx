"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { UsersRound } from "lucide-react";

interface CoordRow {
  scopeId?: string;
  representativeType?: string;
}

/**
 * Compact, discoverable entry for an active class representative on the
 * student dashboard. Returns null when the caller is not a CR, so it is a no-op
 * for everyone else. Reads the /api/class-coordinators/me envelope defensively
 * (accepts either { data: { coordinators } } or a bare { coordinators }).
 */
export function CrDeskBanner() {
  const [coords, setCoords] = useState<CoordRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/class-coordinators/me", { credentials: "include" });
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: { coordinators?: CoordRow[] };
          coordinators?: CoordRow[];
        };
        const list = json?.data?.coordinators ?? json?.coordinators ?? [];
        if (alive) setCoords(Array.isArray(list) && list.length > 0 ? list : []);
      } catch {
        if (alive) setCoords([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!coords || coords.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-surface p-3">
      <div className="flex min-w-0 items-center gap-2">
        <UsersRound className="h-4 w-4 shrink-0 text-text-secondary" />
        <p className="text-xs text-text-primary">
          You&apos;re a class representative
          {coords[0]?.scopeId ? ` (${coords[0].scopeId})` : ""}.
        </p>
      </div>
      <Link
        href="/student/coordinator"
        className="shrink-0 rounded bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
      >
        Open class rep desk
      </Link>
    </div>
  );
}