"use client";
// Fetch + cache for GET /api/admin/audit/stats, keyed on the time-window preset.
// Returns { data, loading, error } so the infographics band can show skeletons.

import { useEffect, useState } from "react";
import { useApi } from "@/hooks/useApi";
import type { AuditWindow, AuditStatsData } from "@/components/sysadmin/AuditInfographics";

const WINDOW_DAYS: Record<AuditWindow, number> = { "24h": 1, "7d": 7, "30d": 30 };

export function useStatsFetch(api: ReturnType<typeof useApi>, win: AuditWindow) {
  const [data, setData] = useState<AuditStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const sp = new URLSearchParams({ days: String(WINDOW_DAYS[win]) });
        const res = await fetch(`/api/admin/audit/stats?${sp.toString()}`, {
          headers: api.getHeaders(),
          cache: "no-store",
        });
        const json = await res.json();
        if (cancelled) return;
        if (res.ok && json.success) {
          setData(json.data as AuditStatsData);
        } else {
          setError(json?.error?.message || "Failed to load audit stats");
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Network error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [win]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, loading, error };
}
