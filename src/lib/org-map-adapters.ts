export type AreaId = 'institutional' | 'department' | 'security' | 'hostel' | 'exam';
export type HueKey = 'indigo' | 'violet' | 'emerald' | 'amber' | 'navy' | 'rose';
export type KpiTone = 'emerald' | 'amber' | 'indigo' | 'rose' | 'navy';
export type NodeStatus = 'online' | 'delegated' | 'alert' | 'leave' | 'offline';

export interface SpatialKpi {
  label: string;
  value: string;
  delta: string;
  tone: KpiTone;
  sub: string;
}

export interface SpatialCluster {
  id: string;
  label: string;
  hue: HueKey;
  count: number;
}

export interface SpatialDelegation {
  fromId: string;
  toId: string;
  label: string;
  reason?: string;
}

export interface SpatialDeepLink {
  label: string;
  route: string;
  type: string;
  switchArea?: AreaId;
}

export interface SpatialNode {
  id: string;
  /** Raw internal UUID. Omitted for roles without UUID visibility. */
  uuid?: string;
  code: string;
  name: string;
  initials: string;
  role: string;
  roleContexts?: string[];
  clusterId: string;
  parentId: string | null;
  tier: number;
  status: NodeStatus;
  statusText: string;
  scope: string;
  todaySchedule: string[];
  weekRoster: string[];
  /** Backend-provided tone for each `weekRoster` slot. */
  weekRosterTones?: Array<"neutral" | "success" | "warning">;
  deepLinks: SpatialDeepLink[];
  isAggregatedClass?: boolean;
  isZoomChild?: boolean;
  requiresSubstitute?: boolean;
  substituteAssigned?: string | null;
  switchAreaOnClick?: AreaId;
  aggregateSummary?: string;
}

export interface OrgMapAreaOption {
  id: AreaId;
  label: string;
  shortTitle: string;
  icon: string;
  rosterRoute: string;
}

export interface AreaAdapter {
  id: AreaId;
  shortTitle: string;
  title: string;
  subtitle: string;
  personaBadge: string;
  icon: string;
  coveragePct: number;
  coverageLabel: string;
  /** Mon–Sun display labels matching `SpatialNode.weekRoster` positions. */
  weekdayLabels: string[];
  /** Backend-authored privacy boundary; null when no boundary applies. */
  vpPrivacyBoundary?: { areaId: AreaId; minTier: number } | null;
  defaultSelectedId: string;
  kpis: SpatialKpi[];
  clusters: SpatialCluster[];
  delegations: SpatialDelegation[];
  nodes: SpatialNode[];
  zoomedStudents?: SpatialNode[];
}

export const HUES: Record<HueKey, { hex: string; bg: string; border: string; text: string }> = {
  indigo: { hex: '#4F46E5', bg: '#EEF2FF', border: '#C7D2FE', text: '#3730A3' },
  violet: { hex: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE', text: '#5B21B6' },
  emerald: { hex: '#059669', bg: '#ECFDF5', border: '#A7F3D0', text: '#065F46' },
  amber: { hex: '#D97706', bg: '#FFFBEB', border: '#FDE68A', text: '#92400E' },
  navy: { hex: '#0F172A', bg: '#F1F5F9', border: '#CBD5E1', text: '#0F172A' },
  rose: { hex: '#E11D48', bg: '#FFF1F2', border: '#FECDD3', text: '#9F1239' }
};
