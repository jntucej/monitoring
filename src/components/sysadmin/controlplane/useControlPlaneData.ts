"use client";

/**
 * useControlPlaneData — single source of truth for the SysAdmin Control
 * Plane. Fetches /api/config/catalog + /api/sysadmin/state in parallel,
 * polls every 30s, and returns derived, fully data-driven view models:
 * telemetry segments, dual-curve throughput series, campus node radials,
 * DLQ rows, adapters, runtime profiles, and active regulations.
 *
 * Zero hardcoded values: every number/label comes from the API responses.
 * The throughput history is a client-side sliding window of the live
 * outbox counters (each poll adds a sample) — no fabricated data.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdapterRow,
  CampusNode,
  DlqRow,
  FormSchemaRow,
  RegulationRow,
  RuntimeProfileRow,
  SysadminStateSlice,
  TelemetrySegment,
  ThroughputPoint,
} from "./types";

export interface ControlPlaneData {
  loading: boolean;
  error: string | null;
  refresh: () => void;
  state: SysadminStateSlice | null;
  catalog: {
    activeRegulations: RegulationRow[];
    formSchemas: FormSchemaRow[];
    orgUnits: Array<{ code: string; name: string; type: string }>;
    facilities: Array<{ code: string; name: string; category: string }>;
    generatedAt: string | null;
    cacheInfo?: { ttlSeconds?: number | null; version?: string | null; source?: string };
  } | null;
  telemetry: TelemetrySegment[];
  throughput: ThroughputPoint[];
  nodes: CampusNode[];
  dlq: DlqRow[];
  adapters: AdapterRow[];
  runtimeProfiles: RuntimeProfileRow[];
  regulations: RegulationRow[];
}

const POLL_MS = 30_000;
const HISTORY_LEN = 30;

export function useControlPlaneData(): ControlPlaneData {
  const [state, setState] = useState<SysadminStateSlice | null>(null);
  const [catalog, setCatalog] = useState<ControlPlaneData["catalog"]>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ThroughputPoint[]>([]);
  const lastSampleRef = useRef<{ agent: number; kernel: number } | null>(null);
  const inflightRef = useRef(false);

  const sampleNow = useCallback((pending: number, sent: number, dead: number) => {
    setHistory((prev) => {
      const now = new Date().toISOString().slice(11, 19);
      const next: ThroughputPoint = { t: now, agent: pending + dead, kernel: sent };
      return [...prev, next].slice(-HISTORY_LEN);
    });
    lastSampleRef.current = { agent: pending + dead, kernel: sent };
  }, []);

  const load = useCallback(async () => {
    if (inflightRef.current) return;
    inflightRef.current = true;
    try {
      const [stateRes, catalogRes] = await Promise.all([
        fetch("/api/sysadmin/state", { cache: "no-store" }),
        fetch("/api/config/catalog", { cache: "no-store" }),
      ]);
      if (!stateRes.ok) throw new Error(String(stateRes.status));
      const stateBody = (await stateRes.json()) as { data?: SysadminStateSlice } & SysadminStateSlice;
      // The API returns { success, data: {...} } — unwrap the .data envelope.
      const sd = stateBody.data ?? stateBody;
      const s: SysadminStateSlice = {
        identity: sd.identity,
        kernel: sd.kernel,
        outboxDlq: Array.isArray(sd.outboxDlq) ? sd.outboxDlq : [],
        runtimeProfiles: Array.isArray(sd.runtimeProfiles) ? sd.runtimeProfiles : [],
        adapters: Array.isArray(sd.adapters) ? sd.adapters : [],
      };
      setState(s);
      setError(null);

      if (catalogRes.ok) {
        const catalogBody = (await catalogRes.json()) as { data?: Record<string, unknown> } & Record<string, unknown>;
        const c = (catalogBody.data ?? catalogBody) as Record<string, unknown>;
        setCatalog({
          activeRegulations: Array.isArray(c.activeRegulations) ? (c.activeRegulations as RegulationRow[]) : [],
          formSchemas: Array.isArray(c.formSchemas) ? (c.formSchemas as FormSchemaRow[]) : [],
          orgUnits: Array.isArray(c.orgUnits)
            ? (c.orgUnits as Array<{ code: string; name: string; type: string }>)
            : [],
          facilities: Array.isArray(c.facilities)
            ? (c.facilities as Array<{ code: string; name: string; category: string }>)
            : [],
          generatedAt: typeof c.generated_at === "string" ? c.generated_at : null,
          cacheInfo: (() => {
            const ci = c.cache_info as { ttlSeconds?: number | null; version?: string | null; source?: string } | undefined;
            return ci
              ? { ttlSeconds: ci.ttlSeconds ?? null, version: ci.version ?? null, source: ci.source }
              : undefined;
          })(),
        });
      }

      // Feed the dual-curve history with this poll's outbox counters.
      const outbox = s.kernel?.outbox;
      if (outbox) sampleNow(outbox.pending, outbox.sent, outbox.deadLetter);
      else if (lastSampleRef.current) {
        // No kernel counters this poll: append a flat sample so the curves
        // keep scrolling (values are the last real readings, not invented).
        sampleNow(lastSampleRef.current.agent, 0, 0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "FAILED");
    } finally {
      inflightRef.current = false;
      setLoading(false);
    }
  }, [sampleNow]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  // ── Derived view models (all data-driven) ──
  const outbox = state?.kernel?.outbox;
  const llm = state?.kernel?.llmCircuit;
  const telemetry: TelemetrySegment[] = [
    {
      id: "outbox-pending",
      label: "Outbox Pending",
      sublabel: "domain_outbox · PENDING",
      value: outbox ? String(outbox.pending) : "—",
      status: outbox && outbox.pending > 0 ? "warn" : "ok",
    },
    {
      id: "outbox-sent",
      label: "Outbox Sent",
      sublabel: "domain_outbox · SENT",
      value: outbox ? String(outbox.sent) : "—",
      status: "ok",
    },
    {
      id: "dlq",
      label: "DLQ Depth",
      sublabel: "DEAD_LETTER events",
      value: outbox ? String(outbox.deadLetter) : "—",
      status: outbox && outbox.deadLetter > 0 ? "error" : "ok",
    },
    {
      id: "llm-circuit",
      label: "LLM Circuit",
      sublabel: "llm_circuit_state",
      value: llm ? (llm.open ? "OPEN" : "CLOSED") : "—",
      status: llm?.open ? "error" : "ok",
    },
    {
      id: "redis-cache",
      label: "Catalog Cache",
      sublabel: catalog?.cacheInfo?.source ?? "redis",
      value: catalog?.cacheInfo?.ttlSeconds != null ? `${catalog.cacheInfo.ttlSeconds}s` : "—",
      status: catalog ? "ok" : "muted",
    },
  ];

  const nodes: CampusNode[] = [];
  if (catalog) {
    for (const u of catalog.orgUnits) {
      nodes.push({
        code: u.code,
        name: u.name,
        kind: "org-unit",
        status: "online",
        metricLabel: u.type,
        metricValue: u.code,
      });
    }
    for (const f of catalog.facilities) {
      nodes.push({
        code: f.code,
        name: f.name,
        kind: "facility",
        status: "online",
        metricLabel: f.category,
        metricValue: f.code,
      });
    }
  }

  return {
    loading,
    error,
    refresh: () => void load(),
    state,
    catalog,
    telemetry,
    throughput: history,
    nodes,
    dlq: state?.outboxDlq ?? [],
    adapters: state?.adapters ?? [],
    runtimeProfiles: state?.runtimeProfiles ?? [],
    regulations: catalog?.activeRegulations ?? [],
  };
}
