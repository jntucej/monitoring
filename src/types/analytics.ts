// src/types/analytics.ts
export type SurfaceKey =
  | 'all'
  | 'gate_kiosks'
  | 'student_parent'
  | 'faculty_academics'
  | 'hostel_mess'
  | 'agent_chat';

export type TimeframeKey = '24h' | 'today' | '7d' | '30d' | 'semester' | 'ay' | 'custom';

export type FunnelTabKey = 'gatePass' | 'circularNoted' | 'agentDoubt';

export interface KpiMetric {
  label: string;
  value: string;
  deltaPct: number;
  positiveIsGood?: boolean;
}

export interface PillRow {
  label: string;
  count: number;
  pct: number;
}

export interface CampusZoneStat {
  id: string;
  name: string;
  count: number;
  sharePct: number;
}

export interface SankeyStep {
  step: number;
  title: string;
  activeLabel: string;
  activeCount: number;
  dropOffLabel?: string;
  dropOffCount?: number;
}

export interface SankeyFunnelPayload {
  empty: boolean;
  steps: SankeyStep[];
}

export interface AlyzeAnalyticsPayload {
  meta: {
    cached: boolean;
    generatedAt: string;
    surface: SurfaceKey;
    timeframe: TimeframeKey;
  };
  kpis: KpiMetric[];
  hourlyBars: Array<{ hour: string; count: number; isPeak: boolean }>;
  topRoutes: PillRow[];
  campusZones: CampusZoneStat[];
  topDeptsAndBlocks: PillRow[];
  entryChannels: PillRow[];
  devices: {
    mobile: { count: number; pct: number };
    desktop: { count: number; pct: number };
    os: Array<{ name: 'Android' | 'iOS' | 'Windows' | 'macOS'; count: number; pct: number }>;
  };
  topActions: PillRow[];
  browsers: PillRow[];
  sankey: Record<FunnelTabKey, SankeyFunnelPayload>;
}

export interface LiveTrafficEvent {
  liveCampusTraffic: number;
  probesExcluded: number;
  activeKiosks: number;
  timestamp: string;
}
