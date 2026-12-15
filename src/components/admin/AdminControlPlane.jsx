"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import { getAuthHeaders } from "@/lib/utils";
import {
  LayoutDashboard,
  Sliders,
  Users,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Clock,
  GraduationCap,
  Briefcase,
  HardHat,
  UserCheck,
  FileText,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  X,
  Plus,
  Zap,
  MapPin,
  Building2,
  Terminal,
  Sparkles,
  ArrowRight,
  Activity,
  Database,
  Bell,
  Code2,
  RotateCcw,
  Check,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Cpu,
  Wifi,
  WifiOff,
  Search,
  Sun,
  Moon,
  UtensilsCrossed,
  MessageSquare,
  BarChart3,
  Settings,
  Download,
  Upload,
  Trash2,
  CalendarDays,
  BookOpen,
  Layers,
  GitBranch,
  Leaf,
  LifeBuoy,
  History,
  KeyRound,
  Megaphone,
  QrCode,
  TrendingUp,
  Server,
  Play,
  User,
  ChevronsDownUp,
  ChevronsUpDown,
  Flag,
  CheckSquare,
  Scale,
  Archive,
  Radio,
  Eye,
  Info,
  Network,
  Workflow,
  GitMerge,
  Split,
  ArrowDownRight,
  Fingerprint,
  HelpCircle,
} from "lucide-react";

// ============================================================================
// 1. APPEARANCE ACCENT TOKENS
// ============================================================================

const ACCENTS = {
  emerald: {
    id: "emerald",
    label: "Emerald",
    hex: "#10b981",
    swatch: "bg-emerald-500",
    btn: "bg-emerald-600 hover:bg-emerald-500 text-white",
    text: "text-emerald-400",
    softDark: "bg-emerald-500/12 text-emerald-400 border-emerald-500/30",
    softLight: "bg-emerald-50 text-emerald-700 border-emerald-200",
    tabDark: "border-emerald-400 text-emerald-300",
    tabLight: "border-emerald-600 text-emerald-700",
  },
  cyan: {
    id: "cyan",
    label: "Cyan",
    hex: "#06b6d4",
    swatch: "bg-cyan-500",
    btn: "bg-cyan-600 hover:bg-cyan-500 text-white",
    text: "text-cyan-400",
    softDark: "bg-cyan-500/12 text-cyan-400 border-cyan-500/30",
    softLight: "bg-cyan-50 text-cyan-700 border-cyan-200",
    tabDark: "border-cyan-400 text-cyan-300",
    tabLight: "border-cyan-600 text-cyan-700",
  },
  amber: {
    id: "amber",
    label: "Amber",
    hex: "#f59e0b",
    swatch: "bg-amber-500",
    btn: "bg-amber-600 hover:bg-amber-500 text-white",
    text: "text-amber-400",
    softDark: "bg-amber-500/12 text-amber-400 border-amber-500/30",
    softLight: "bg-amber-50 text-amber-700 border-amber-200",
    tabDark: "border-amber-400 text-amber-300",
    tabLight: "border-amber-600 text-amber-700",
  },
  rose: {
    id: "rose",
    label: "Rose",
    hex: "#f43f5e",
    swatch: "bg-rose-500",
    btn: "bg-rose-600 hover:bg-rose-500 text-white",
    text: "text-rose-400",
    softDark: "bg-rose-500/12 text-rose-400 border-rose-500/30",
    softLight: "bg-rose-50 text-rose-700 border-rose-200",
    tabDark: "border-rose-400 text-rose-300",
    tabLight: "border-rose-600 text-rose-700",
  },
  violet: {
    id: "violet",
    label: "Violet",
    hex: "#8b5cf6",
    swatch: "bg-violet-500",
    btn: "bg-violet-600 hover:bg-violet-500 text-white",
    text: "text-violet-400",
    softDark: "bg-violet-500/12 text-violet-400 border-violet-500/30",
    softLight: "bg-violet-50 text-violet-700 border-violet-200",
    tabDark: "border-violet-400 text-violet-300",
    tabLight: "border-violet-600 text-violet-700",
  },
};

// ============================================================================
// 2. ADMIN SIDEBAR MINI* INFOGRAPHIC PRIMITIVES
// ============================================================================

function MiniDotCluster({ statuses = [], title }) {
  return (
    <span className="inline-flex items-center gap-[3px]" title={title}>
      {statuses.map((s, i) => (
        <span
          key={i}
          className={`w-1.5 h-1.5 rounded-full ${
            s === "ok" ? "bg-emerald-500" : s === "warn" ? "bg-amber-500" : "bg-rose-500"
          }`}
        />
      ))}
    </span>
  );
}

function MiniCountPills({ counts = [] }) {
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[9px] tabular-nums">
      {counts.map((c, i) => (
        <span
          key={i}
          className={`px-1 rounded ${
            i === 0 && c > 0
              ? "bg-amber-500/20 text-amber-400"
              : "bg-zinc-500/15 text-zinc-400"
          }`}
        >
          {c}
        </span>
      ))}
    </span>
  );
}

function MiniStackedBar({ segments = [] }) {
  const total = segments.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <span className="inline-flex w-10 h-1.5 rounded-full overflow-hidden bg-zinc-700/40">
      {segments.map((seg, i) => (
        <span
          key={i}
          style={{ width: `${(seg.value / total) * 100}%`, backgroundColor: seg.color }}
          className="h-full"
        />
      ))}
    </span>
  );
}

function MiniSeverityChips({ counts }) {
  const chips = [
    { v: counts.critical, cls: "bg-rose-500/25 text-rose-400" },
    { v: counts.high, cls: "bg-amber-500/25 text-amber-400" },
    { v: counts.medium, cls: "bg-cyan-500/20 text-cyan-400" },
    { v: counts.low, cls: "bg-zinc-500/20 text-zinc-400" },
  ].filter((x) => x.v > 0);
  if (!chips.length) return <span className="font-mono text-[9px] text-emerald-400">0</span>;
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[9px] tabular-nums">
      {chips.map((x, i) => (
        <span key={i} className={`px-1 rounded ${x.cls}`}>
          {x.v}
        </span>
      ))}
    </span>
  );
}

function MiniSparkline({ values = [], color = "#10b981", width = 34, height = 13 }) {
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * width;
      const y = height - 2 - ((v - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={width} height={height} className="overflow-visible shrink-0">
      <polyline fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

function MiniHeatStrip({ cells = [] }) {
  return (
    <span className="inline-flex items-center gap-[1.5px]">
      {cells.slice(-7).map((c, i) => (
        <span
          key={i}
          className={`w-1 h-2.5 rounded-[1px] ${
            c >= 0.75 ? "bg-emerald-500" : c >= 0.4 ? "bg-emerald-500/50" : "bg-amber-500/60"
          }`}
        />
      ))}
    </span>
  );
}

function MiniGauge({ value = 0.86, color = "#10b981" }) {
  const r = 6;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0">
      <circle cx="8" cy="8" r={r} fill="none" stroke="rgba(113,113,122,0.3)" strokeWidth="2.2" />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - clamped)}
        strokeLinecap="round"
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

function MiniDriftPill({ version = 68 }) {
  return (
    <span className="px-1 rounded bg-zinc-500/15 text-zinc-400 font-mono text-[9px] tabular-nums">
      v{version}
    </span>
  );
}

// ============================================================================
// 3. PRESSABLE READ-ONLY / LOCKED FIELD WRAPPER (NEVER A DEAD END!)
// ============================================================================

function PressableReadOnlyField({
  label,
  value,
  sub,
  lockType = "CATALOG_READONLY", // CATALOG_READONLY | STEWARD_DRAFT | PRINCIPAL_LOCK | QUORUM_GATE | SYSADMIN_TOPOLOGY | HARDWARE_GUARD
  meta,
  onInspect,
  darkMode,
  compact = false,
}) {
  const lockStyle = {
    CATALOG_READONLY: {
      badge: "Catalog Derived",
      icon: Info,
      tone: darkMode ? "border-zinc-700/80 bg-zinc-900/70 hover:border-cyan-500/40" : "border-slate-200 bg-slate-50 hover:border-cyan-400",
      pill: darkMode ? "bg-cyan-500/12 text-cyan-300 border-cyan-500/30" : "bg-cyan-50 text-cyan-700 border-cyan-200",
    },
    STEWARD_DRAFT: {
      badge: "Steward Draft",
      icon: Sliders,
      tone: darkMode ? "border-emerald-500/25 bg-emerald-950/15 hover:border-emerald-500/50" : "border-emerald-200 bg-emerald-50/50 hover:border-emerald-400",
      pill: darkMode ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    PRINCIPAL_LOCK: {
      badge: "Principal CAC Lock",
      icon: Lock,
      tone: darkMode ? "border-amber-500/30 bg-amber-950/15 hover:border-amber-500/60" : "border-amber-200 bg-amber-50/60 hover:border-amber-400",
      pill: darkMode ? "bg-amber-500/15 text-amber-300 border-amber-500/30" : "bg-amber-50 text-amber-700 border-amber-200",
    },
    QUORUM_GATE: {
      badge: "Two-Person Quorum",
      icon: ShieldAlert,
      tone: darkMode ? "border-rose-500/35 bg-rose-950/15 hover:border-rose-500/65" : "border-rose-200 bg-rose-50/60 hover:border-rose-400",
      pill: darkMode ? "bg-rose-500/15 text-rose-300 border-rose-500/35" : "bg-rose-50 text-rose-700 border-rose-200",
    },
    SYSADMIN_TOPOLOGY: {
      badge: "SYSADMIN Exclusive",
      icon: Cpu,
      tone: darkMode ? "border-violet-500/30 bg-violet-950/15 hover:border-violet-500/60" : "border-violet-200 bg-violet-50/60 hover:border-violet-400",
      pill: darkMode ? "bg-violet-500/15 text-violet-300 border-violet-500/30" : "bg-violet-50 text-violet-700 border-violet-200",
    },
    HARDWARE_GUARD: {
      badge: "Hardware Guard",
      icon: Fingerprint,
      tone: darkMode ? "border-cyan-500/30 bg-cyan-950/15 hover:border-cyan-500/60" : "border-cyan-200 bg-cyan-50/60 hover:border-cyan-400",
      pill: darkMode ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" : "bg-cyan-50 text-cyan-700 border-cyan-200",
    },
  }[lockType] || {
    badge: "Read-Only",
    icon: Lock,
    tone: "border-zinc-800 bg-zinc-900",
    pill: "bg-zinc-800 text-zinc-300 border-zinc-700",
  };

  const Icon = lockStyle.icon;

  return (
    <button
      type="button"
      onClick={() =>
        onInspect({
          label,
          value,
          sub,
          lockType,
          lockBadge: lockStyle.badge,
          ...meta,
        })
      }
      title="Press to inspect ownership, lineage, policy scope & escalation actions"
      className={`group w-full text-left rounded-xl border transition-all cursor-pointer ${
        compact ? "p-2.5" : "p-3"
      } ${lockStyle.tone}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`text-[11px] font-medium ${darkMode ? "text-zinc-400" : "text-slate-600"}`}>
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[9px] border shrink-0 ${lockStyle.pill}`}
        >
          <Icon className="w-2.5 h-2.5" />
          {lockStyle.badge}
        </span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className="font-mono text-sm font-bold tabular-nums">{value}</span>
        <span
          className={`inline-flex items-center gap-0.5 text-[10px] font-mono opacity-65 group-hover:opacity-100 transition-opacity ${
            darkMode ? "text-emerald-400" : "text-emerald-700"
          }`}
        >
          Press details <ChevronRight className="w-3 h-3" />
        </span>
      </div>
      {sub && (
        <div className={`mt-1 text-[10px] font-mono truncate ${darkMode ? "text-zinc-500" : "text-slate-500"}`}>
          {sub}
        </div>
      )}
    </button>
  );
}

// ============================================================================
// 4. INTERACTIVE MULTI-CHART RENDERER (Area, Bar, Line, Composed)
// ============================================================================

const CHART_TYPES = [
  { id: "area", label: "Area" },
  { id: "bar", label: "Bar" },
  { id: "line", label: "Line" },
  { id: "composed", label: "Composed" },
];

function SvgChart({ type = "area", data = [], series = [], xKey = "label", darkMode, height = 195 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const W = 560;
  const H = height;
  const pad = { t: 16, r: 16, b: 28, l: 42 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const allVals = data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0));
  const maxVal = Math.max(...allVals, 10) * 1.12;
  const gridColor = darkMode ? "#27272a" : "#e2e8f0";
  const textColor = darkMode ? "#71717a" : "#64748b";

  if (!data.length) return <div className="h-40 flex items-center justify-center text-xs text-zinc-500">No telemetry</div>;

  const xStep = plotW / Math.max(1, data.length);
  const xPos = (i) => pad.l + (type === "bar" || type === "composed" ? i * xStep + xStep / 2 : (i / Math.max(1, data.length - 1)) * plotW);
  const yPos = (val) => pad.t + plotH - ((Number(val) || 0) / maxVal) * plotH;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((g, i) => {
          const y = pad.t + plotH * (1 - g);
          return (
            <g key={i}>
              <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke={gridColor} strokeDasharray="3 3" strokeWidth="1" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fill={textColor} fontSize="9" fontFamily="monospace">
                {Math.round(maxVal * g)}
              </text>
            </g>
          );
        })}
        {series.map((s, sIdx) => {
          const isBar = type === "bar" || (type === "composed" && sIdx === 0);
          if (isBar) {
            const barCount = type === "bar" ? series.length : 1;
            const bw = Math.max(6, Math.min(20, (xStep * 0.68) / barCount));
            const off = type === "bar" ? (sIdx - (series.length - 1) / 2) * (bw + 2) : 0;
            return (
              <g key={s.key}>
                {data.map((d, i) => {
                  const y = yPos(d[s.key]);
                  return (
                    <rect
                      key={i}
                      x={xPos(i) - bw / 2 + off}
                      y={y}
                      width={bw}
                      height={Math.max(1, pad.t + plotH - y)}
                      rx="3"
                      fill={s.color}
                      fillOpacity={hoverIdx === i ? 1 : 0.85}
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                    />
                  );
                })}
              </g>
            );
          }
          const linePts = data.map((d, i) => `${xPos(i).toFixed(1)},${yPos(d[s.key]).toFixed(1)}`).join(" ");
          const areaPath = `M ${xPos(0).toFixed(1)},${(pad.t + plotH).toFixed(1)} L ${linePts} L ${xPos(data.length - 1).toFixed(1)},${(pad.t + plotH).toFixed(1)} Z`;
          return (
            <g key={s.key}>
              {type === "area" && <path d={areaPath} fill={s.color} fillOpacity="0.16" />}
              <polyline fill="none" stroke={s.color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" points={linePts} />
              {data.map((d, i) => (
                <circle
                  key={i}
                  cx={xPos(i)}
                  cy={yPos(d[s.key])}
                  r={hoverIdx === i ? 4.5 : 2.5}
                  fill={s.color}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              ))}
            </g>
          );
        })}
        {data.map((d, i) =>
          data.length > 10 && i % 2 !== 0 ? null : (
            <text key={i} x={xPos(i)} y={H - 8} textAnchor="middle" fill={textColor} fontSize="9" fontFamily="monospace">
              {d[xKey]}
            </text>
          )
        )}
      </svg>
      {hoverIdx !== null && data[hoverIdx] && (
        <div
          className={`mt-1 px-2.5 py-1 rounded-md border text-[11px] font-mono inline-flex flex-wrap items-center gap-3 ${
            darkMode ? "bg-zinc-900 border-zinc-800 text-zinc-200" : "bg-slate-100 border-slate-200 text-slate-800"
          }`}
        >
          <span className="font-semibold">{data[hoverIdx][xKey]}</span>
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}: <strong className="tabular-nums">{data[hoverIdx][s.key]}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. 8 CATEGORIZED DOMAINS & COMPLETE 65/65 REPOMIX ROUTE COVERAGE MATRIX
// ============================================================================

const DOMAINS = [
  {
    id: "hub",
    label: "Command & Steward Hub",
    icon: LayoutDashboard,
    routesBadge: "/overview · /steward · /staff-counter",
    tabs: [
      { id: "overview", label: "Overview, Presence & Controls" },
      { id: "steward_workbench", label: "3-Tab Office Steward" },
      { id: "counter_queue", label: "4-Desk Counter Queue" },
    ],
  },
  {
    id: "maps",
    label: "Sequential Maps & Hierarchy",
    icon: GitMerge,
    routesBadge: "5 Exact CEJ Flows & 19-Role Tree",
    tabs: [
      { id: "map_kernel", label: "1. 5-Stage Thin-Kernel Pipeline" },
      { id: "map_attendance", label: "2. Attendance & SEE Flow" },
      { id: "map_gatepass", label: "3. 5-Step Gate Pass Chain" },
      { id: "map_hierarchy", label: "4. Governance Hierarchy" },
      { id: "map_policy", label: "5. Policy & Rollover Lifecycle" },
    ],
  },
  {
    id: "studio",
    label: "Steward Studio & Governance",
    icon: Sliders,
    routesBadge: "/academic · /automation · /policies · /kb",
    tabs: [
      { id: "drafts_lint", label: "Fee Slabs & Regulation Drafts" },
      { id: "academic_struct", label: "Academic Structure & Automation" },
      { id: "rollover_guardrails", label: "Rollover, Retention & Guardrails" },
      { id: "workflows_kb", label: "Workflows, Anti-Ragging & RAG KB" },
    ],
  },
  {
    id: "people",
    label: "Identity & People Directory",
    icon: Users,
    routesBadge: "/students · /faculty · /staff · /workers · /roles",
    tabs: [
      { id: "students", label: "Students & CSV Import" },
      { id: "faculty_staff", label: "Faculty & Counter Staff" },
      { id: "workers_reps", label: "Workers, Parents, Alumni & Reps" },
      { id: "users_roles", label: "Users, Flags, Roles & Sessions" },
    ],
  },
  {
    id: "gates",
    label: "Gates, Security & Lockdown",
    icon: Shield,
    routesBadge: "/gates · /lockdown · /passes · /occupancy",
    tabs: [
      { id: "gates_devices", label: "Gates, Devices & Schedules" },
      { id: "passes_visitors", label: "Passes, Visitors & Exceptions" },
      { id: "lockdown_twin", label: "Lockdown & Digital Twin" },
      { id: "attendance", label: "Daily & Bulk Attendance" },
    ],
  },
  {
    id: "campus",
    label: "Campus Operations & Welfare",
    icon: UtensilsCrossed,
    routesBadge: "/mess · /circulars · /sms · /cases · /green",
    tabs: [
      { id: "mess_events", label: "Mess Operations & Events" },
      { id: "comms_sms", label: "Circulars, Announcements & SMS" },
      { id: "cases_complaints", label: "Cases, Complaints & Support" },
      { id: "sustainability", label: "Green & Sustainability" },
    ],
  },
  {
    id: "analytics",
    label: "Analytics, Reports & Audit",
    icon: BarChart3,
    routesBadge: "/analytics/* · /reports · /audit-logs",
    tabs: [
      { id: "analytics_suite", label: "Multi-Chart Analytics Suite" },
      { id: "reports", label: "Scheduled & On-Demand Reports" },
      { id: "audit_trail", label: "Campus-Split Audit Trail" },
    ],
  },
  {
    id: "system",
    label: "System Health, Ops & Settings",
    icon: Server,
    routesBadge: "/health · /ops · /alerts · /settings · /profile",
    tabs: [
      { id: "health_ops", label: "Board 3 Health, Jobs & Deploys" },
      { id: "alerts_notifs", label: "Alert Rules, Runbooks & Channels" },
      { id: "inst_settings", label: "Institutional & Security Posture" },
      { id: "profile_theme", label: "Profile, Step-Up & Appearance" },
    ],
  },
];

// Complete 65-Route Coverage Audit Matrix (1-to-1 Mapping)
const ROUTE_COVERAGE_MATRIX = [
  { route: "/admin", domain: "hub", tab: "overview", desc: "Root redirect → Command & Steward Hub" },
  { route: "/admin/overview", domain: "hub", tab: "overview", desc: "Campus Presence Split, Alert Cluster & Pressable Controls" },
  { route: "/admin/dashboard", domain: "hub", tab: "overview", desc: "Dashboard Alias → Overview" },
  { route: "/admin/steward", domain: "hub", tab: "steward_workbench", desc: "3-Tab Office Steward Workbench" },
  { route: "/admin/staff-counter", domain: "hub", tab: "counter_queue", desc: "4-Desk Office Counter Queue" },
  { route: "/admin/steward#studio", domain: "studio", tab: "drafts_lint", desc: "Fee Slabs & Regulation Drafts + Linter" },
  { route: "/admin/academic", domain: "studio", tab: "academic_struct", desc: "Branches, Years, Deadlines & Promotion" },
  { route: "/admin/departments", domain: "studio", tab: "academic_struct", desc: "Departments (CSE, ECE, EEE, MECH, IT)" },
  { route: "/admin/classes", domain: "studio", tab: "academic_struct", desc: "Teaching Groups & Sections" },
  { route: "/admin/subjects", domain: "studio", tab: "academic_struct", desc: "Subject Catalog" },
  { route: "/admin/faculty-assignments", domain: "studio", tab: "academic_struct", desc: "Faculty-to-Class/Subject Matrix" },
  { route: "/admin/academic-automation", domain: "studio", tab: "academic_struct", desc: "Academic Automation Rule Builder" },
  { route: "/admin/assignment-tree", domain: "maps", tab: "map_hierarchy", desc: "Reactive Assignment Tree & Governance Hierarchy" },
  { route: "/admin/workflow-configuration", domain: "studio", tab: "workflows_kb", desc: "Workflow Configuration & SLAs" },
  { route: "/admin/permission-policies", domain: "studio", tab: "workflows_kb", desc: "Permission Workflow Policies" },
  { route: "/admin/anti-ragging-config", domain: "studio", tab: "workflows_kb", desc: "Statutory Anti-Ragging Config" },
  { route: "/admin/kb", domain: "studio", tab: "workflows_kb", desc: "RAG Knowledge Base Document Ingestor" },
  { route: "/admin/students", domain: "people", tab: "students", desc: "Faceted Student Directory (yyJJVVBBNN)" },
  { route: "/admin/students/[id]", domain: "people", tab: "students", desc: "Student Drill-Down (Entity Inspector)" },
  { route: "/admin/students/import", domain: "people", tab: "students", desc: "Two-Phase CSV Bulk Student Import" },
  { route: "/admin/faculty", domain: "people", tab: "faculty_staff", desc: "Live Faculty Tracking & Hours" },
  { route: "/admin/faculty/[id]", domain: "people", tab: "faculty_staff", desc: "Faculty 30-Day Heatmap & Assignments" },
  { route: "/admin/staff", domain: "people", tab: "faculty_staff", desc: "Counter Clerks & Staff Roster" },
  { route: "/admin/staff/[id]", domain: "people", tab: "faculty_staff", desc: "Staff Detail & Movement Log" },
  { route: "/admin/workers", domain: "people", tab: "workers_reps", desc: "Contractor & Block Shift Tracker" },
  { route: "/admin/parents", domain: "people", tab: "workers_reps", desc: "Guardian / Parent Roster" },
  { route: "/admin/alumni", domain: "people", tab: "workers_reps", desc: "Deprovisioned Alumni Archive" },
  { route: "/admin/student-representatives", domain: "people", tab: "workers_reps", desc: "CR/GR Representative Appointments" },
  { route: "/admin/users", domain: "people", tab: "users_roles", desc: "Users, Conduct Flags & Enrollment Codes" },
  { route: "/admin/roles", domain: "maps", tab: "map_hierarchy", desc: "19-Role Hierarchy Graph & Promotions" },
  { route: "/admin/hierarchy", domain: "maps", tab: "map_hierarchy", desc: "Scoped Institutional Hierarchy" },
  { route: "/admin/sessions", domain: "people", tab: "users_roles", desc: "Active Sessions & Force-Revoke" },
  { route: "/admin/gates", domain: "gates", tab: "gates_devices", desc: "Gate Mode & H0201 Device Tracker" },
  { route: "/admin/gates/[id]", domain: "gates", tab: "gates_devices", desc: "Per-Gate Metrics & Operator Attribution" },
  { route: "/admin/gate-device-configuration", domain: "gates", tab: "gates_devices", desc: "Geofence & Verification Modes" },
  { route: "/admin/gates/schedule", domain: "gates", tab: "gates_devices", desc: "Gate Schedules & 9:00 PM GH Curfew" },
  { route: "/admin/passes", domain: "gates", tab: "passes_visitors", desc: "Gate Passes Register & 5-Step Chain" },
  { route: "/admin/visitors", domain: "gates", tab: "passes_visitors", desc: "Live Visitor Check-In/Out Board" },
  { route: "/admin/exceptions", domain: "gates", tab: "passes_visitors", desc: "Flagged/Manual/Denied Scan Exceptions" },
  { route: "/admin/lockdown", domain: "gates", tab: "lockdown_twin", desc: "Rule-Based Lockdown & Principal Co-Sign" },
  { route: "/admin/occupancy", domain: "gates", tab: "lockdown_twin", desc: "Campus Digital Twin & Presence Heatmap" },
  { route: "/admin/attendance", domain: "gates", tab: "attendance", desc: "Daily Gate Attendance Logs" },
  { route: "/admin/attendance/bulk-import", domain: "gates", tab: "attendance", desc: "Bulk Attendance CSV Import" },
  { route: "/admin/mess", domain: "campus", tab: "mess_events", desc: "Mess Operations Hub" },
  { route: "/admin/mess/today", domain: "campus", tab: "mess_events", desc: "Today Headcount & mess-finalize Lock" },
  { route: "/admin/mess/days", domain: "campus", tab: "mess_events", desc: "Meal Days Schedule" },
  { route: "/admin/mess/items", domain: "campus", tab: "mess_events", desc: "Menu Items Catalog" },
  { route: "/admin/mess/analytics", domain: "campus", tab: "mess_events", desc: "3+ Day Mess Rebate Exclusions Trend" },
  { route: "/admin/events", domain: "campus", tab: "mess_events", desc: "Campus Events & Registrations" },
  { route: "/admin/circulars", domain: "campus", tab: "comms_sms", desc: "Official Circular Pipeline" },
  { route: "/admin/announcements", domain: "campus", tab: "comms_sms", desc: "Operational Announcements Manager" },
  { route: "/admin/sms/compose", domain: "campus", tab: "comms_sms", desc: "DLT SMS Composer & Segments" },
  { route: "/admin/sms/queue", domain: "campus", tab: "comms_sms", desc: "SMS Queue & Retry Monitor" },
  { route: "/admin/cases", domain: "campus", tab: "cases_complaints", desc: "Institutional Case Register" },
  { route: "/admin/complaints/categories", domain: "campus", tab: "cases_complaints", desc: "Statutory Complaint Taxonomy" },
  { route: "/admin/complaints/chains", domain: "campus", tab: "cases_complaints", desc: "Escalation Chains & ICC Bypass" },
  { route: "/admin/support", domain: "campus", tab: "cases_complaints", desc: "Helpdesk Support Tickets" },
  { route: "/admin/sustainability", domain: "campus", tab: "sustainability", desc: "Campus Green, LED & Solar Metrics" },
  { route: "/admin/analytics", domain: "analytics", tab: "analytics_suite", desc: "Multi-Chart Analytics Suite" },
  { route: "/admin/analytics/traffic", domain: "analytics", tab: "analytics_suite", desc: "Gate Traffic & Peak Hours" },
  { route: "/admin/analytics/occupancy", domain: "analytics", tab: "analytics_suite", desc: "Occupancy Forecast Analytics" },
  { route: "/admin/analytics/users", domain: "analytics", tab: "analytics_suite", desc: "User Engagement & Inactive Roster" },
  { route: "/admin/analytics/predictive", domain: "analytics", tab: "analytics_suite", desc: "Predictive AI & Z-Score Anomalies" },
  { route: "/admin/analytics/sustainability", domain: "analytics", tab: "analytics_suite", desc: "Sustainability Trend Analytics" },
  { route: "/admin/analytics/advanced", domain: "analytics", tab: "analytics_suite", desc: "Advanced Funnels & Sankey" },
  { route: "/admin/reports", domain: "analytics", tab: "reports", desc: "Scheduled & On-Demand Reports" },
  { route: "/admin/audit-logs", domain: "analytics", tab: "audit_trail", desc: "Campus-Split Immutable Audit Trail" },
  { route: "/admin/health", domain: "system", tab: "health_ops", desc: "DB, Redis, Caddy & Gateways Health" },
  { route: "/admin/ops", domain: "system", tab: "health_ops", desc: "14d Jobs Matrix, Deploys & Disk" },
  { route: "/admin/alerts", domain: "system", tab: "alerts_notifs", desc: "Alert Rules & Runbooks" },
  { route: "/admin/notification-settings", domain: "system", tab: "alerts_notifs", desc: "Notification Channels & Queue Depth" },
  { route: "/admin/institutional-configuration", domain: "system", tab: "inst_settings", desc: "College Info, Pass Types & Exit Reasons" },
  { route: "/admin/settings", domain: "system", tab: "inst_settings", desc: "System Settings & UEBA / IP Allowlist" },
  { route: "/admin/profile", domain: "system", tab: "profile_theme", desc: "Admin Profile, Step-Up & Appearance" },
];

// ============================================================================
// 6. LIVE CATALOG & REALISTIC JNTUHCEJ SEED STATE
// ============================================================================

const LIVE_CATALOG_PAYLOAD = {
  version: "v2026.11.4",
  syncSource: "Redis + Postgres config_catalog",
  institution: {
    code: "JJ",
    name: "JNTUH University College of Engineering Jagtial (Autonomous)",
    regulation: "JJR23",
    curfewGirlsHostel: "21:00 IST",
  },
  thresholds: {
    minAttendancePct: 75,
    medicalCondonationFloorPct: 65,
    active_condonation_fee_inr: 1000,
    maxSlaTimeoutHours: 720,
    biometricDebounceSec: 300,
    gpsAccuracyCutoffM: 30,
  },
  retentionPolicies: [
    { category: "casual_chat", hotWindow: "30d", coldTier: "1yr Cloudflare R2" },
    { category: "official_academic_artifacts", hotWindow: "1yr", coldTier: "8yr Cloudflare R2 (JNTUH Max Window + NAAC/NBA)" },
  ],
  roleBoundaries: {
    ADMIN: ["draft_regulations", "lint_policies", "activate_delegates", "issue_or_recall_circulars", "reconcile_challans"],
    STAFF: ["verify_challan", "clear_no_dues", "approve_bonafide_tc", "log_admission_doc", "archive_course_reg"],
    OPERATOR: ["gate_scan_in_out", "manual_override_with_reason", "lockdown_desk_monitor"],
  },
};

const makeInitialState = () => ({
  gateMode: "OPEN",
  llmCircuitOpen: false,
  stewardTab: "delegates", // delegates | circulars | challans
  delegates: [
    { id: "DEL-101", officer: "Dr. R. Venkatesh", role: "HOD · CSE", nominee: "Dr. S. Padma", reason: "NAAC Peer Team Duty", status: "PENDING", slaRisk: "HIGH", expires: "2026-12-03" },
    { id: "DEL-102", officer: "Prof. K. Narsimha", role: "DEPUTY_WARDEN · BH-2", nominee: "Mr. M. Srinivas", reason: "Medical Leave", status: "PENDING", slaRisk: "MEDIUM", expires: "2026-12-05" },
    { id: "DEL-103", officer: "Dr. P. Lalitha", role: "HOD · ECE", nominee: "Dr. V. Kiran", reason: "IEEE Conference", status: "ACTIVE", slaRisk: "LOW", expires: "2026-12-02" },
  ],
  routingPolicies: [
    { id: "rp-1", label: "Academic Doubt & Detention", chain: "FACULTY → HOD → OIE → PRINCIPAL", slaHours: 24 },
    { id: "rp-2", label: "Girls Hostel 9:00 PM Curfew", chain: "OPERATOR → DEPUTY_WARDEN → CHIEF_WARDEN", slaHours: 2 },
    { id: "rp-3", label: "Bonafide / TC Counter SLA", chain: "STAFF → ADMIN → PRINCIPAL", slaHours: 48 },
    { id: "rp-4", label: "SBI Collect / UPI UTR Audit", chain: "ACCOUNTS_STAFF → ADMIN → OIE", slaHours: 12 },
  ],
  circulars: [
    { id: "CIR-2026-089", title: "[JJR23 · Official] IV-I Sem End Exam Registration & Condonation Fee Slabs", stage: "PUBLISHED", audience: "ALL_STUDENTS · HOD · OIE", ragChunks: 14, issuedAt: "Today 09:15 IST", corrigendum: null },
    { id: "CIR-2026-084", title: "[JJR23 · Official] Hostel 3+ Day Mess Rebate Cutoffs & 9:00 PM GH Curfew", stage: "PUBLISHED", audience: "HOSTELLERS · WARDENS", ragChunks: 9, issuedAt: "Nov 28 16:40 IST", corrigendum: null },
    { id: "CIR-2026-091", title: "[JJR23 · Draft] Lab Equipment & Audit Retention Policy", stage: "PRINCIPAL_SIGNOFF", audience: "HOD · STAFF", ragChunks: 0, issuedAt: "Awaiting Quorum", corrigendum: null },
    { id: "CIR-2026-077", title: "[JJR23 · Official] ePASS Biometric Counter Timings", stage: "RECALLED", audience: "ALL_STUDENTS · STAFF", ragChunks: 6, issuedAt: "Nov 22 11:00 IST", corrigendum: "CIR-2026-081" },
  ],
  challans: [
    { id: "CH-101", roll: "23JJ1A0501", student: "Aarav Reddy", head: "Exam + Medical Condonation", amount: 1850, utr: "UTR99201482", status: "UNPAID" },
    { id: "CH-102", roll: "22JJ1A0419", student: "Sneha Kulkarni", head: "Hostel Mess Nov-2026", amount: 3120, utr: "UTR88412009", status: "RECONCILED" },
    { id: "CH-103", roll: "24JJ1A0512", student: "Pranavi Rao", head: "Tuition Semester V", amount: 17500, utr: "UTR77319002", status: "RECONCILED" },
    { id: "CH-104", roll: "23JJ1A0318", student: "Karthikeya N.", head: "Supplementary Exam Fee", amount: 1200, utr: "UTR66109244", status: "OVERDUE" },
  ],
  dedupHits: [
    { key: "ACCOUNTS:UTR88412009", source: "sbi_collect", result: "VERIFIED_DUES_CLEARED", at: "11:42 IST" },
    { key: "H0201:G01:23JJ1A0501", source: "biometric_300s", result: "DEBOUNCED_300S", at: "10:15 IST" },
  ],
  drafts: [
    {
      id: "DRF-JJR27",
      title: "JJR23 → JJR27 Academic Regulation Clone",
      domain: "academic_regulations",
      version: "v2027.0-draft",
      status: "DRAFT",
      summary: "Clones JJR23 75% attendance / 65% medical condonation rules & adds NEP ABC credit hooks.",
      deltas: [
        { roll: "23JJ1A0501", name: "Aarav Reddy", before: "CONDONATION (73.4%)", after: "ELIGIBLE (75.2% w/ NSS)" },
        { roll: "22JJ1A0314", name: "Akhil Goud", before: "DETAINED (61.0%)", after: "DETAINED (61.0%)" },
        { roll: "24JJ1A0512", name: "Pranavi Rao", before: "ELIGIBLE (88.1%)", after: "ELIGIBLE (88.1%)" },
      ],
    },
    {
      id: "DRF-FEE-26",
      title: "Condonation Fee Slab (active_condonation_fee_inr)",
      domain: "fee_slabs",
      version: "v2026.12-draft",
      status: "DRAFT",
      summary: "Updates active_condonation_fee_inr from ₹1,000 → ₹1,200 for 65%–74.9% medical condonation.",
      deltas: [
        { roll: "Cohort: 65–74.9%", name: "38 Students", before: "₹1,000 slab", after: "₹1,200 slab (+₹200)" },
      ],
    },
  ],
  linterOverlapInjected: false,
  counterTickets: [
    { id: "CNT-901", desk: "Accounts", student: "Aarav Reddy", roll: "23JJ1A0501", action: "VERIFY_CHALLAN", subject: "SBI Collect Exam + Condonation Challan", utr: "UTR99201482", status: "PENDING", sla: "3h 15m left", breached: false },
    { id: "CNT-902", desk: "Admissions", student: "Harshita Varma", roll: "26JJ1A0591", action: "LOG_ADMISSION_DOC", subject: "Spot Admission Document & Roll Allocation", utr: "—", status: "PENDING", sla: "1h 10m left", breached: false },
    { id: "CNT-903", desk: "Academic Section", student: "Pranav Sai", roll: "22JJ1A0411", action: "APPROVE_BONAFIDE_TC", subject: "Bonafide Certificate for Education Loan", utr: "—", status: "SLA_WARNING", sla: "BREACHED (-22m)", breached: true },
    { id: "CNT-904", desk: "Library", student: "Meghana Rao", roll: "22JJ1A1204", action: "CLEAR_NO_DUES", subject: "Library No-Dues Clearance for Hall Ticket", utr: "—", status: "PENDING", sla: "5h 40m left", breached: false },
    { id: "CNT-905", desk: "Academic Section", student: "Rohan V.", roll: "23JJ1A1209", action: "ARCHIVE_COURSE_REG", subject: "Archive HOD-Countersigned JJR23 Course Reg", utr: "—", status: "VERIFIED", sla: "Closed", breached: false },
  ],
  receiptsLedger: [
    { id: "RCP-4401", desk: "Accounts", roll: "22JJ1A0419", action: "VERIFY_CHALLAN", ref: "UTR88412009", stampedAt: "11:42 IST", event: "DUES_CLEARED" },
    { id: "RCP-4400", desk: "Academic Section", roll: "23JJ1A1209", action: "ARCHIVE_COURSE_REG", ref: "REG-JJR23-5A", stampedAt: "10:18 IST", event: "COUNTER_RESOLVED" },
  ],
  lockdowns: [
    { id: "LKD-201", scope: "hostel_block", target: "GH-1 (Girls Hostel)", direction: "EXIT_ONLY", status: "ACTIVE", expires: "18:00 IST", evacuation: false, message: "Waterline repair near Girls Hostel Gate turnstile.", inside: 268, outside: 42 },
  ],
  alerts: [
    { id: "ALT-1", severity: "CRITICAL", title: "Girls Hostel 9:00 PM Curfew Watch Breach", message: "22JJ1A0488 missed 21:00 IST curfew IN punch at GH-G2.", gate: "G-02", time: "14m ago", resolved: false },
    { id: "ALT-2", severity: "HIGH", title: "Service Gate H0201 Heartbeat Silent >15m", message: "G-03 biometric reader silent; fallback QR pass mode active.", gate: "G-03", time: "18m ago", resolved: false },
    { id: "ALT-3", severity: "MEDIUM", title: "Repeat Blocked Scan During Lockdown", message: "Roll 23JJ1A0501 attempted EXIT twice at G-02.", gate: "G-02", time: "42m ago", resolved: false },
    { id: "ALT-4", severity: "LOW", title: "Redis Cache Eviction Spike", message: "Transient spike during timetable sync; auto-stabilized.", gate: null, time: "2h ago", resolved: true },
  ],
});

const INITIAL_STUDENTS = [
  { id: "ST-1", roll: "23JJ1A0501", name: "Aarav Reddy", email: "23jj1a0501@jntuhcej.ac.in", phone: "9848011223", dept: "CSE", year: 3, section: "A", status: "ACTIVE", isHosteller: true, hostelBlock: "BH-1", room: "214", gender: "Male", onCampus: false, flag: "warning", guardian: "Rajeshwar Reddy" },
  { id: "ST-2", roll: "22JJ1A0419", name: "Sneha Kulkarni", email: "22jj1a0419@jntuhcej.ac.in", phone: "9849144510", dept: "ECE", year: 4, section: "A", status: "ACTIVE", isHosteller: true, hostelBlock: "GH-1", room: "108", gender: "Female", onCampus: true, flag: "clear", guardian: "Anitha Kulkarni" },
  { id: "ST-3", roll: "24JJ1A0512", name: "Pranavi Rao", email: "24jj1a0512@jntuhcej.ac.in", phone: "9701233445", dept: "CSE", year: 2, section: "A", status: "ACTIVE", isHosteller: true, hostelBlock: "GH-2", room: "304", gender: "Female", onCampus: true, flag: "clear", guardian: "Suresh Rao" },
  { id: "ST-4", roll: "23JJ1A1209", name: "Rohan Varma", email: "23jj1a1209@jntuhcej.ac.in", phone: "9989055612", dept: "IT", year: 3, section: "A", status: "ACTIVE", isHosteller: true, hostelBlock: "BH-2", room: "305", gender: "Male", onCampus: true, flag: "watch", guardian: "Srinivas Varma" },
  { id: "ST-5", roll: "22JJ1A0314", name: "Akhil Goud", email: "22jj1a0314@jntuhcej.ac.in", phone: "9000122334", dept: "MECH", year: 4, section: "A", status: "SUSPENDED", isHosteller: true, hostelBlock: "BH-1", room: "112", gender: "Male", onCampus: false, flag: "suspicious", guardian: "Narsaiah Goud" },
  { id: "ST-6", roll: "25JJ5A0208", name: "Kiranmai Devi", email: "25jj5a0208@jntuhcej.ac.in", phone: "9123456780", dept: "EEE", year: 3, section: "B", status: "ACTIVE", isHosteller: false, hostelBlock: null, room: null, gender: "Female", onCampus: true, flag: "clear", guardian: "Venkataiah" },
];

const INITIAL_FACULTY = [
  { id: "FAC-1", name: "Dr. R. Venkatesh", dept: "CSE", designation: "Prof. & HOD", status: "INSIDE", hours: 168, lastMonth: 162, late: 0, disputes: 1, nextClass: "CS501 · 14:30", heatmap: [1,1,1,1,1,0,0,1,1,1,1,1,0,0,1,1,1,2,1,0,0,1,1,1,1,1,0,0,1,1] },
  { id: "FAC-2", name: "Dr. P. Lalitha", dept: "ECE", designation: "Prof. & HOD", status: "INSIDE", hours: 156, lastMonth: 160, late: 1, disputes: 0, nextClass: "EC402 · 15:15", heatmap: [1,1,2,1,1,0,0,1,1,1,1,1,0,0,1,0,1,1,1,0,0,1,1,1,1,1,0,0,1,1] },
  { id: "FAC-3", name: "Prof. S. Padma", dept: "CSE", designation: "Assoc. Prof.", status: "OUTSIDE", hours: 149, lastMonth: 144, late: 3, disputes: 2, nextClass: "CS504 Lab · 16:00", heatmap: [1,2,1,1,1,0,0,1,1,2,1,1,0,0,1,1,1,1,1,0,0,2,1,1,1,1,0,0,2,1] },
  { id: "FAC-4", name: "Dr. M. Chandrasekhar", dept: "EEE", designation: "Professor", status: "ABSENT", hours: 132, lastMonth: 155, late: 1, disputes: 0, nextClass: "Medical Leave", heatmap: [1,1,1,1,1,0,0,1,1,1,1,0,0,0,1,1,1,1,0,0,0,1,1,1,1,0,0,0,0,0] },
];

const INITIAL_GATES = [
  { id: "G-01", code: "MAIN-G1", name: "Main Campus Gate", location: "NH-563 Entrance", type: "MAIN", isActive: true, isOnline: true, operator: "K. Prasad (Attributed)", scans: 1420, entries: 842, exits: 578, uptime: 99.8, peakHour: "09:00–10:00", radius: 45 },
  { id: "G-02", code: "GH-G2", name: "Girls Hostel Gate (9:00 PM Curfew)", location: "West Wing", type: "HOSTEL", isActive: true, isOnline: true, operator: "S. Madhavi (Attributed)", scans: 618, entries: 340, exits: 278, uptime: 99.4, peakHour: "20:30–21:00", radius: 30 },
  { id: "G-03", code: "SVC-G3", name: "Estate Service Gate", location: "North Utility Road", type: "SERVICE", isActive: true, isOnline: false, operator: "Silent >15m (QR Fallback)", scans: 184, entries: 112, exits: 72, uptime: 94.2, peakHour: "07:30–08:30", radius: 35 },
  { id: "G-04", code: "BH-G4", name: "Boys Hostel Gate", location: "East Wing", type: "HOSTEL", isActive: true, isOnline: true, operator: "V. Kumar (Attributed)", scans: 892, entries: 504, exits: 388, uptime: 99.9, peakHour: "17:00–18:00", radius: 30 },
];

const DIGITAL_TWIN_ZONES = [
  { id: "Z-ACAD", name: "Main Academic Block", type: "ACADEMIC", x: 20, y: 20, w: 148, h: 72, capacity: 700, occupancy: 546, predicted1h: 490, breakdown: { students: 482, faculty: 48, staff: 12, visitors: 4 } },
  { id: "Z-CSIT", name: "CSE / IT / ECE Wing", type: "ACADEMIC", x: 188, y: 20, w: 148, h: 72, capacity: 560, occupancy: 488, predicted1h: 455, breakdown: { students: 440, faculty: 36, staff: 10, visitors: 2 } },
  { id: "Z-LIB", name: "Central Library", type: "FACILITY", x: 356, y: 20, w: 124, h: 72, capacity: 250, occupancy: 142, predicted1h: 175, breakdown: { students: 132, faculty: 6, staff: 4, visitors: 0 } },
  { id: "Z-GH", name: "Girls Hostels (~540 beds)", type: "HOSTEL", x: 20, y: 118, w: 148, h: 72, capacity: 540, occupancy: 412, predicted1h: 495, breakdown: { students: 404, faculty: 0, staff: 8, visitors: 0 } },
  { id: "Z-BH", name: "Boys Hostels (~660 beds)", type: "HOSTEL", x: 188, y: 118, w: 148, h: 72, capacity: 660, occupancy: 486, predicted1h: 580, breakdown: { students: 476, faculty: 0, staff: 10, visitors: 0 } },
  { id: "Z-MESS", name: "Dining & Mess Hall", type: "MESS", x: 356, y: 118, w: 124, h: 72, capacity: 400, occupancy: 348, predicted1h: 110, breakdown: { students: 320, faculty: 4, staff: 24, visitors: 0 } },
];

const TRAFFIC_SERIES = [
  { label: "Nov 24", entries: 1180, exits: 1140, occupancy: 1890 },
  { label: "Nov 25", entries: 1310, exits: 1265, occupancy: 1935 },
  { label: "Nov 26", entries: 1420, exits: 1380, occupancy: 1975 },
  { label: "Nov 27", entries: 1390, exits: 1350, occupancy: 2015 },
  { label: "Nov 28", entries: 1510, exits: 1460, occupancy: 2065 },
  { label: "Nov 29", entries: 980, exits: 1090, occupancy: 1955 },
  { label: "Nov 30", entries: 1495, exits: 1240, occupancy: 2088 },
];

// ============================================================================
// 7. EXACT 5 SEQUENTIAL MAPS DATA (FROM REPOMIX & CEJ SOURCES)
// ============================================================================

const KERNEL_PIPELINE_STAGES = [
  {
    step: "1",
    id: "ingress",
    title: "Ingress & Adapter Layer",
    subtitle: "integration_adapters (JSONPath / CSV / Webhook)",
    summary: "Maps raw vendor payloads (H0201 biometric terminals, SBI Collect/UPI webhooks, student/admin forms, or cron ticks) into a canonical event + deterministic idempotency_key.",
    tables: ["integration_adapters"],
    steward: "SYSADMIN",
    owner: "SYSADMIN",
    guardrail: "Zod schema validation + HMAC/Bearer signature check",
  },
  {
    step: "2",
    id: "dedup",
    title: "Deduplication Gate",
    subtitle: "processed_events (ON CONFLICT DO NOTHING)",
    summary: "Executes INSERT INTO processed_events ... ON CONFLICT DO NOTHING RETURNING 1. Duplicate punches, re-synced terminals, or replayed UTR webhooks exit 200 OK silently.",
    tables: ["processed_events"],
    steward: "SYSADMIN",
    owner: "SYSADMIN",
    guardrail: "300s hardware debounce + monotonic punch_at >= last_gate_at",
  },
  {
    step: "3",
    id: "outbox",
    title: "Atomic State + Outbox Transaction",
    subtitle: "PostgreSQL ACID + domain_outbox + deadline_watches",
    summary: "Mutates domain state (attendance, fee ledger, gate state) and inserts the event into domain_outbox inside the exact same ACID transaction while opening/closing deadline_watches.",
    tables: ["domain_outbox", "deadline_watches", "audit_trail"],
    steward: "ADMIN / OIE / WARDEN",
    owner: "PRINCIPAL",
    guardrail: "Zero dual-write drift; 1-minute ticker sweeps overdue watches",
  },
  {
    step: "4",
    id: "eca",
    title: "ECA Execution Worker",
    subtitle: "FOR UPDATE SKIP LOCKED + json-logic-js",
    summary: "Drains domain_outbox concurrently, matches automation_workflows by trigger_event and scope_filter, evaluates condition_jsonlogic, and runs action_pipeline[].",
    tables: ["automation_workflows", "policy_versions"],
    steward: "ADMIN / OIE",
    owner: "PRINCIPAL",
    guardrail: "5x exponential backoff → DEAD_LETTER replayable by SYSADMIN",
  },
  {
    step: "5",
    id: "outbound",
    title: "Outbound Delivery & Audit",
    subtitle: "@cej_server_bot · SSE/UI · SMS · 8-Yr R2",
    summary: "Renders Handlebars/Mustache templates to UI (WebSocket + Redis catalog cache invalidation), Telegram @cej_server_bot, parent SMS, and 8-year NAAC/NBA audit logs.",
    tables: ["retention_policies", "knowledge_chunks"],
    steward: "ADMIN",
    owner: "PRINCIPAL",
    guardrail: "llm_circuit_open 60s auto-fallback to verified KB lookup",
  },
];

const ATTENDANCE_FLOW_NODES = [
  {
    id: "att-1",
    stage: "Step 1 · Aggregate Check",
    title: "Compare Aggregate Attendance vs. Threshold",
    value: "≥ 75% (JJR23)",
    lockType: "CATALOG_READONLY",
    summary: "Evaluates student subject/aggregate attendance against active regulation policy_versions (JJR23 = 75%).",
    steward: "OIE / ADMIN",
    owner: "PRINCIPAL (CAC Chair)",
  },
  {
    id: "att-2a",
    stage: "Branch 2A · Primary Pass",
    title: "Eligible for Semester End Exams (SEE)",
    value: "ELIGIBLE (Dues = ₹0)",
    lockType: "STEWARD_DRAFT",
    summary: "Students >= 75% with zero pending dues and clean disciplinary status automatically unlock Hall Ticket.",
    steward: "OIE",
    owner: "PRINCIPAL",
  },
  {
    id: "att-2b1",
    stage: "Branch 2B-1 · 65% to < 75%",
    title: "CAC Medical Review & Condonation Slab",
    value: "₹1,000 Slab + Medical",
    lockType: "PRINCIPAL_LOCK",
    summary: "Students between 65% and <75% enter CAC Medical Review; approved medical certificate + condonation fee payment unlocks SEE.",
    steward: "OIE / ADMIN",
    owner: "PRINCIPAL (CAC Chair)",
  },
  {
    id: "att-2b2",
    stage: "Branch 2B-2 · < 65% Aggregate",
    title: "DETAINED → Registration Cancelled",
    value: "DETAINED (Re-Admit)",
    lockType: "QUORUM_GATE",
    summary: "Below 65% results in detention and semester registration cancellation; re-admission occurs next academic year via Cohort Transfer.",
    steward: "OIE",
    owner: "PRINCIPAL + SYSADMIN Quorum",
  },
  {
    id: "att-3",
    stage: "Closed-Loop Self-Healing",
    title: "Post-Lock Amendment Auto-Unlocks Hall Ticket",
    value: "ATTENDANCE_LOCKED (AMEND)",
    lockType: "HARDWARE_GUARD",
    summary: "When Faculty approves an attendance dispute post-lock, ATTENDANCE_LOCKED re-emits and json-logic-js auto-unlocks the Hall Ticket.",
    steward: "FACULTY / HOD",
    owner: "OIE",
  },
];

const GATE_PASS_CHAIN_STEPS = [
  {
    step: 1,
    role: "STUDENT",
    title: "Student Submits Outing / Home Pass",
    status: "COMPLETED",
    detail: "Pass PAS-802 · Sneha Kulkarni (22JJ1A0419 · GH-1) · Day Outing",
    sla: "Instant",
  },
  {
    step: 2,
    role: "PARENT / GUARDIAN",
    title: "Parent / Guardian OTP Clearance",
    status: "COMPLETED",
    detail: "Verified by Anitha Kulkarni (+91 9849144510) · PARENT_CLEARANCE_LOGGED",
    sla: "15m",
  },
  {
    step: 3,
    role: "DEPUTY_WARDEN / HOSTEL_MANAGER",
    title: "Block Warden / Hostel Manager Review",
    status: "ACTIVE",
    detail: "Awaiting 1-click web or @cej_server_bot approval (GH-1)",
    sla: "30m SLA",
  },
  {
    step: 4,
    role: "CHIEF_WARDEN",
    title: "Chief Warden Final Sign-Off",
    status: "PENDING",
    detail: "Final residential sign-off before QR pass activation",
    sla: "1h SLA",
  },
  {
    step: 5,
    role: "OPERATOR (H0201 GATE)",
    title: "Biometric Gate Scan & 9:00 PM Curfew Watch",
    status: "PENDING",
    detail: "GATE_OUT opens deadline_watch until 21:00 IST Girls Hostel curfew",
    sla: "9:00 PM Curfew",
  },
];

const HIERARCHY_BRANCHES = [
  {
    branch: "Top University & Campus Leadership",
    badge: "Governance Apex",
    nodes: [
      { role: "UNIVERSITY OVERSIGHT", detail: "Vice Chancellor · Registrar · Executive Council (JNTUH)", lockType: "CATALOG_READONLY" },
      { role: "PRINCIPAL (CAC Chair)", detail: "Data Owner · Publishes Regulations, Fee Slabs & Quorum Sign-Offs", lockType: "PRINCIPAL_LOCK" },
      { role: "VICE_PRINCIPAL", detail: "Deputy Executive · Publishes facilities.config & Co-Chairs Anti-Ragging", lockType: "PRINCIPAL_LOCK" },
    ],
  },
  {
    branch: "1. Academic & Departmental Branch",
    badge: "Stage 1 → Stage 2 Bridge",
    nodes: [
      { role: "HOD (CSE / ECE / EEE / MECH / IT)", detail: "BoS Chair · Stage-2 Academic Bridge, Course Splits & Countersign", lockType: "STEWARD_DRAFT" },
      { role: "FACULTY", detail: "Stage-1 Gatekeeper · Roll Call, CIE Marks, Spot Disputes & Knowledge Gap Cards", lockType: "STEWARD_DRAFT" },
      { role: "STUDENT / CR", detail: "Hall Ticket Gate, What-If Simulator, Step-1 Pass & Authority Bridge", lockType: "CATALOG_READONLY" },
    ],
  },
  {
    branch: "2. Examinations Branch (OIE)",
    badge: "Exam & Regulation Steward",
    nodes: [
      { role: "OIE (Officer In-Charge of Exams)", detail: "Exam Data Steward · Hall Tickets, RC/RV, Regulation Cloning (→ Principal)", lockType: "STEWARD_DRAFT" },
      { role: "EXAMINATION CELL", detail: "Marks Scrutiny, Answer Scripts, Transcripts & exams.jntuhcej.ac.in Bridge", lockType: "CATALOG_READONLY" },
    ],
  },
  {
    branch: "3. Hostel, Office Steward & Custodian",
    badge: "Operations & Infrastructure",
    nodes: [
      { role: "CHIEF_WARDEN → DEPUTY_WARDEN / HOSTEL_MANAGER", detail: "Drafts facilities.config (9:00 PM Curfew, 3d Mess Rebate) & Step 3–4 Pass", lockType: "STEWARD_DRAFT" },
      { role: "ADMIN (Office Steward) → STAFF (4 Counters)", detail: "Activates Leave Delegates, Recalls Circulars, Reconciles Challans", lockType: "STEWARD_DRAFT" },
      { role: "OPERATOR (H0201) & CARETAKER / SUPERVISOR / WORKER", detail: "300s Debounce Gate Scans, 30m GPS Cutoff & Facility Maintenance SLAs", lockType: "HARDWARE_GUARD" },
      { role: "SYSADMIN (jadiakarshjadi1010@gmail.com)", detail: "System Custodian · Exclusive 1-Click Topology & Meta-Rule Quorum Co-Signer", lockType: "SYSADMIN_TOPOLOGY" },
    ],
  },
];

// ============================================================================
// 8. MAIN UNIFIED APPLICATION
// ============================================================================

export default function App() {
  // Live schema-driven catalog (zero-hardcoding metadata). Falls back to the
  // bundled LIVE_CATALOG_PAYLOAD only while the fetch is in flight / offline.
  const { catalog } = useCatalog();

  // Appearance & Shell
  const [darkMode, setDarkMode] = useState(true);
  const [accentId, setAccentId] = useState("emerald");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [expandedDomains, setExpandedDomains] = useState(() =>
    Object.fromEntries(DOMAINS.map((d) => [d.id, d.id === "hub" || d.id === "maps" || d.id === "studio"]))
  );

  // Active Navigation, Role Lens & Workspace Preset
  const [activeDomain, setActiveDomain] = useState("hub");
  const [activeTab, setActiveTab] = useState("overview");
  const [roleLens, setRoleLens] = useState("ADMIN");
  const [workspacePreset, setWorkspacePreset] = useState("Normal Ops");
  const [isOffline, setIsOffline] = useState(false);
  const [pollSec, setPollSec] = useState(6);

  // Global Modals & Drawers
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [routeAuditOpen, setRouteAuditOpen] = useState(false);
  const [routeAuditFilter, setRouteAuditFilter] = useState("");
  const [harnessOpen, setHarnessOpen] = useState(false);
  const [inspector, setInspector] = useState(null);
  const [fieldDetail, setFieldDetail] = useState(null); // NEW: Rich Read-Only / Locked Field Detail Inspector
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [quorumModal, setQuorumModal] = useState(null);
  const [dryRunDraft, setDryRunDraft] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Sequential Map Interactive States
  const [kernelPulseIdx, setKernelPulseIdx] = useState(-1);
  const [passChainSteps, setPassChainSteps] = useState(GATE_PASS_CHAIN_STEPS);

  // Core Mutable State
  const [core, setCore] = useState(makeInitialState);
  const [newCircularTitle, setNewCircularTitle] = useState("");
  const [deskFilter, setDeskFilter] = useState("ALL");
  const [rolloverStaged, setRolloverStaged] = useState(false);

  // Domain-Specific Interactive States
  const [branches, setBranches] = useState([
    { code: "CSE", name: "Computer Science & Engg", active: true, hod: "Dr. R. Venkatesh", students: 420, inside: 342 },
    { code: "ECE", name: "Electronics & Comm.", active: true, hod: "Dr. P. Lalitha", students: 320, inside: 256 },
    { code: "EEE", name: "Electrical & Electronics", active: true, hod: "Dr. M. Chandrasekhar", students: 220, inside: 174 },
    { code: "MECH", name: "Mechanical Engineering", active: true, hod: "Dr. K. Prasad", students: 210, inside: 162 },
    { code: "IT", name: "Information Technology", active: true, hod: "Dr. N. Ravi", students: 220, inside: 181 },
  ]);
  const [newBranch, setNewBranch] = useState({ code: "", name: "" });
  const [autoRules, setAutoRules] = useState([
    { id: "AR-1", code: "HALL_TICKET_UNLOCK", event: "ATTENDANCE_AMENDED_75", level: "L3 · Auto", active: true },
    { id: "AR-2", code: "GH_CURFEW_2100_ALERT", event: "CURFEW_OVERDUE", level: "L2 · Warden", active: true },
  ]);
  const [newRuleCode, setNewRuleCode] = useState("");
  const [kbDocs, setKbDocs] = useState([
    { id: "KB-1", title: "JJR23 B.Tech Academic Regulations (Official)", chunks: 42, roles: "STUDENT · FACULTY · HOD" },
    { id: "KB-2", title: "Hostel 3+ Day Mess Rebate & 9:00 PM GH Curfew SOP", chunks: 18, roles: "STUDENT · WARDEN" },
  ]);
  const [kbTitle, setKbTitle] = useState("");
  const [antiRagSla, setAntiRagSla] = useState(2);

  // People States
  const [students, setStudents] = useState(INITIAL_STUDENTS);
  const [stuDept, setStuDept] = useState("ALL");
  const [stuRes, setStuRes] = useState("ALL");
  const [stuQuery, setStuQuery] = useState("");
  const [csvInput, setCsvInput] = useState("roll,name,email,department,year,hostel\n26JJ1A0510,Ananya Rao,26jj1a0510@jntuhcej.ac.in,CSE,1,GH-1\n23JJ1A0501,Duplicate Roll,dup@jntuhcej.ac.in,CSE,3,BH-1\n26JJ1A1204,Vikram Aditya,26jj1a1204@jntuhcej.ac.in,IT,1,BH-2");
  const [csvValidation, setCsvValidation] = useState(null);
  const [flagTarget, setFlagTarget] = useState("23JJ1A0501");
  const [flagReason, setFlagReason] = useState("");
  const [studentReps, setStudentReps] = useState([
    { id: "REP-1", roll: "23JJ1A0501", name: "Aarav Reddy", scope: "CSE · Year 3 CR" },
    { id: "REP-2", roll: "22JJ1A0419", name: "Sneha Kulkarni", scope: "GH-1 Mess Rep" },
  ]);
  const [sessions, setSessions] = useState([
    { id: "SES-901", user: "Srinivas Rao", role: "ADMIN", ip: "10.14.2.18", agent: "Chrome 131", lastActive: "Just now" },
    { id: "SES-902", user: "Lakshmi Narayana", role: "STAFF", ip: "10.14.8.44", agent: "Edge 130", lastActive: "3m ago" },
    { id: "SES-903", user: "K. Prasad", role: "OPERATOR", ip: "10.14.1.102", agent: "KioskOS · G-01", lastActive: "1m ago" },
  ]);

  // Gates & Occupancy States
  const [gates, setGates] = useState(INITIAL_GATES);
  const [lkdForm, setLkdForm] = useState({ scope: "hostel_block", target: "BH-1", direction: "EXIT_ONLY", expires: "2h", message: "" });
  const [passes, setPasses] = useState([
    { id: "PAS-801", roll: "23JJ1A0501", name: "Aarav Reddy", type: "HOME_PASS", status: "APPROVED", expires: "Dec 02 20:00" },
    { id: "PAS-802", roll: "22JJ1A0419", name: "Sneha Kulkarni", type: "DAY_OUTING", status: "PENDING", expires: "Today 20:30" },
  ]);
  const [visitors, setVisitors] = useState([
    { id: "VIS-11", name: "Mr. S. Rajender", host: "Dr. R. Venkatesh (CSE)", purpose: "External Viva Examiner", gate: "G-01", status: "CHECKED_IN" },
  ]);
  const [selectedZone, setSelectedZone] = useState(DIGITAL_TWIN_ZONES[0]);

  // Campus Ops States
  const [messFinalized, setMessFinalized] = useState(false);
  const [announcements, setAnnouncements] = useState([
    { id: "ANN-1", title: "Autonomous Exam Branch Timing Update", audience: "ALL", published: true },
    { id: "ANN-2", title: "Jagtial Spark 2026 Tech Fest Registrations", audience: "STUDENTS", published: true },
  ]);
  const [annTitle, setAnnTitle] = useState("");
  const [smsSegment, setSmsSegment] = useState("all_parents");
  const [smsQueue, setSmsQueue] = useState([
    { id: "SMS-1", phone: "+91 9848011223", template: "GH_CURFEW_2100", status: "DELIVERED", cost: "₹0.18" },
    { id: "SMS-2", phone: "+91 9849144510", template: "PASS_CONSENT_OTP", status: "FAILED", cost: "₹0.18" },
  ]);
  const [complaintCats, setComplaintCats] = useState([
    { code: "ANTI_RAGGING", label: "Anti-Ragging Statutory", owner: "PRINCIPAL", sla: "2h", iccBypass: true, active: true },
    { code: "HOSTEL_MESS", label: "Hostel & Mess Quality", owner: "CHIEF_WARDEN", sla: "24h", iccBypass: false, active: true },
    { code: "EXAM_GRIEV", label: "Exam / Marks Grievance", owner: "OIE", sla: "48h", iccBypass: false, active: true },
  ]);
  const [supportTickets, setSupportTickets] = useState([
    { id: "SUP-301", user: "Aarav Reddy", category: "Hall Ticket", priority: "HIGH", subject: "Attendance amended to 76% — verify unlock", status: "IN_PROGRESS" },
    { id: "SUP-302", user: "K. Prasad", category: "Hardware", priority: "HIGH", subject: "G-03 H0201 reader heartbeat intermittent", status: "OPEN" },
  ]);

  // Analytics, Audit & System States
  const [chartType, setChartType] = useState("area");
  const [analyticsModule, setAnalyticsModule] = useState("Traffic");
  const [reports, setReports] = useState([
    { id: "RPT-1", title: "Daily Campus Operations Digest", type: "Daily", at: "08:00 IST" },
    { id: "RPT-2", title: "Weekly Attendance & Exceptions", type: "Weekly", at: "Yesterday" },
  ]);
  const [auditScope, setAuditScope] = useState("campus");
  const [auditLogs] = useState([
    { id: "AUD-501", action: "DELEGATE_ACTIVATED", user: "Admin Steward", role: "ADMIN", scope: "campus", time: "13:52 IST", before: "PENDING", after: "ACTIVE", details: "Dr. P. Lalitha → Dr. V. Kiran" },
    { id: "AUD-502", action: "MANUAL_ENTRY_AUTHORIZED", user: "K. Prasad", role: "OPERATOR", scope: "campus", time: "12:35 IST", before: "NO_SCAN", after: "IN · G-03", details: "Wet thumbprint fallback" },
    { id: "AUD-503", action: "CIRCULAR_RECALLED", user: "Admin Steward", role: "ADMIN", scope: "campus", time: "11:10 IST", before: "PUBLISHED", after: "RECALLED", details: "CIR-2026-077 · 6 RAG chunks tombstoned" },
    { id: "AUD-504", action: "SESSION_FORCE_REVOKED", user: "SysAdmin", role: "SYSADMIN", scope: "infra", time: "09:18 IST", before: "v4", after: "v5 (Revoked)", details: "Stale kiosk JWT rotation" },
  ]);
  const [opsJobs, setOpsJobs] = useState([
    { id: "J1", name: "deadline_watches_1m", status: "success", matrix: [2,2,2,2,2,2,2,2,2,2,2,2,2,2] },
    { id: "J2", name: "domain_outbox_relay", status: "success", matrix: [2,2,2,1,2,2,2,2,2,2,2,2,2,2] },
    { id: "J3", name: "r2_8yr_cold_archival", status: "success", matrix: [2,2,2,2,2,2,2,2,2,2,2,2,2,2] },
  ]);
  const [alertRules, setAlertRules] = useState([
    { id: "RL-1", name: "GH 9:00 PM Curfew Overdue > 15m", channel: "SMS + TG", enabled: true },
    { id: "RL-2", name: "H0201 Heartbeat Silent > 10m", channel: "Ops Push", enabled: true },
  ]);
  const [collegeInfo, setCollegeInfo] = useState({
    name: "JNTUH University College of Engineering Jagtial (Autonomous)",
    shortName: "JNTUHCEJ",
    principal: "Dr. K. Vijaya Kumar Reddy",
    accreditation: "NAAC A+ · Autonomous (JJR23)",
  });

  useEffect(() => {
    fetch("/api/admin/institutional-configuration", { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((j) => {
        if (j?.success && j?.data?.collegeInfo) {
          const ci = j.data.collegeInfo;
          setCollegeInfo({
            name: ci.name ?? "JNTUH University College of Engineering Jagtial (Autonomous)",
            shortName: ci.short_name ?? ci.shortName ?? "JNTUHCEJ",
            principal: ci.principal ?? "Dr. K. Vijaya Kumar Reddy",
            accreditation: ci.accreditation ?? "NAAC A+ · Autonomous (JJR23)",
          });
        }
      })
      .catch(() => {});
  }, []);
  const [ipAllowlist, setIpAllowlist] = useState(["10.14.0.0/16 (Campus LAN)", "117.247.82.14/32 (Exam Cell Static)"]);
  const [newCidr, setNewCidr] = useState("");
  const [profileName, setProfileName] = useState("Srinivas Rao (Office Steward)");

  // ============================================================================
  // LIVE CATALOG + BACKEND WIRING
  // ============================================================================
  // Catalog-derived policy values (single source of truth). Each falls back to
  // the bundled offline constants while the /api/config/catalog fetch is in
  // flight or the console is offline — first paint is never empty.
  const cat = catalog ?? LIVE_CATALOG_PAYLOAD;
  const eligibleMinPct = cat.examEligibility?.eligibleMinPct ?? 75;
  const condonationMinPct = cat.examEligibility?.condonationMinPct ?? 65;
  const curfewTime = cat.facilitiesConfig?.curfewTime ?? "21:00";
  const gateDebounceSec = cat.facilitiesConfig?.gateDebounceSec ?? 300;
  const messDailyRateInr = cat.facilitiesConfig?.messDailyRateInr ?? 90;
  const messRebateMinDays = cat.facilitiesConfig?.messRebateMinConsecutiveDays ?? 3;
  const activeRegulation = cat.hodOsPolicy?.activeRegulation ?? cat.activeRegulations?.[0]?.code ?? "JJR23";

  // Real backend GET → setState wiring. Mock state above is the first-paint
  // placeholder; each fetch overwrites it with live Postgres-backed rows.
  useEffect(() => {
    const ctrl = new AbortController();
    const get = async (url) => {
      const res = await fetch(url, { headers: getAuthHeaders(), cache: "no-store", signal: ctrl.signal });
      const j = await res.json().catch(() => ({}));
      return j?.data ?? j;
    };
    (async () => {
      // Gates + device-verification posture.
      try {
        const d = await get("/api/admin/gates/devices/overview");
        const rows = d?.gates ?? d?.items ?? [];
        if (Array.isArray(rows) && rows.length)
          setGates(rows.map((g) => ({
            id: g.id ?? g.gate_code,
            code: g.gate_code ?? g.code,
            name: g.name,
            location: g.location,
            isOnline: !!g.is_active,
            scans: 0, entries: 0, exits: 0, peakHour: "—",
            operator: g.audience || "Campus Security",
          })));
      } catch { /* keep placeholder */ }
      // Active sessions.
      try {
        const d = await get("/api/admin/sessions");
        if (Array.isArray(d) && d.length)
          setSessions(d.map((s, i) => ({
            id: s.sessionId ?? `SES-${i}`,
            user: s.name ?? s.email ?? "Unknown",
            role: s.role ?? "—",
            ip: s.ipAddress ?? "—",
            agent: (s.userAgent || "—").slice(0, 32),
            lastActive: s.lastSeenAt ? String(s.lastSeenAt) : "just now",
          })));
      } catch { /* keep placeholder */ }
      // Announcements / circulars (GET /api/admin/announcements).
      try {
        const d = await get("/api/admin/announcements");
        const rows = d?.rows ?? (Array.isArray(d) ? d : d?.items);
        if (Array.isArray(rows) && rows.length)
          setAnnouncements(rows.map((a, i) => ({
            id: a.id ?? `ANN-${i}`,
            title: a.title ?? "Untitled",
            audience: a.audience ?? "ALL",
            status: a.status ?? (a.is_published || a.published_at ? "PUBLISHED" : "DRAFT"),
            reach: a.reach ?? 0,
          })));
      } catch { /* keep placeholder */ }
      // Lockdown rules → lockdowns panel.
      try {
        const d = await get("/api/admin/lockdown");
        if (Array.isArray(d) && d.length)
          setCore((p) => ({ ...p, lockdowns: d.map((r) => ({
            id: r.id,
            scope: r.scope_type ?? "global",
            target: Array.isArray(r.target_values) ? r.target_values.join(", ") : String(r.target_values ?? "—"),
            direction: r.direction ?? "BOTH",
            status: r.status ?? "PENDING",
            expires: r.expires_at ?? "—",
            evacuation: !!r.evacuation,
            message: r.public_message ?? "",
          })) }));
      } catch { /* keep placeholder */ }
      // Presence split → branch inside/outside counts.
      try {
        const d = await get("/api/admin/presence");
        const byBranch = d?.byBranch;
        if (Array.isArray(byBranch) && byBranch.length)
          setBranches((prev) => prev.map((b) => {
            const hit = byBranch.find((r) => (r.key || "").toUpperCase() === b.code.toUpperCase());
            return hit ? { ...b, students: Number(hit.total ?? b.students), inside: Number(hit.inside ?? b.inside) } : b;
          }));
      } catch { /* keep placeholder */ }
      // Governance overview (counts/coverage/freshness) → core summary numbers.
      try {
        const d = await get("/api/admin/overview");
        if (d && typeof d === "object" && !Array.isArray(d))
          setCore((p) => ({ ...p, overview: d, gateMode: p.gateMode || d.gateMode || "OPEN" }));
      } catch { /* keep placeholder */ }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================================
  // HELPERS, TIMERS & KEYBOARD SHORTCUTS
  // ============================================================================

  const accent = ACCENTS[accentId] || ACCENTS.emerald;

  const toast = useCallback((title, detail = "", tone = "emerald") => {
    const id = Date.now() + Math.random();
    setToasts((p) => [{ id, title, detail, tone }, ...p].slice(0, 4));
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 4200);
  }, []);

  useEffect(() => {
    if (isOffline) return;
    const iv = setInterval(() => setPollSec((s) => (s >= 29 ? 0 : s + 1)), 1000);
    return () => clearInterval(iv);
  }, [isOffline]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
        setCatalogModalOpen(false);
        setRouteAuditOpen(false);
        setQuorumModal(null);
        setDryRunDraft(null);
        setFieldDetail(null);
        setInspector(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const navigate = useCallback((domainId, tabId) => {
    setActiveDomain(domainId);
    const d = DOMAINS.find((x) => x.id === domainId);
    setActiveTab(tabId || d?.tabs[0]?.id || "overview");
    setExpandedDomains((p) => ({ ...p, [domainId]: true }));
    setMobileNavOpen(false);
  }, []);

  const exportCsv = (filename, content) => {
    try {
      const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast("CSV Exported", filename, "emerald");
    } catch {
      toast("CSV Generated", filename, "emerald");
    }
  };

  // Run 5-Stage Kernel Pulse Animation
  const runKernelPulse = () => {
    setKernelPulseIdx(0);
    toast("Kernel Event Pulse Started", "Tracing ingress → dedup → ACID outbox → ECA → delivery", "cyan");
    [1, 2, 3, 4].forEach((step) => {
      setTimeout(() => setKernelPulseIdx(step), step * 550);
    });
  };

  // Theme Tokens
  const t = useMemo(
    () =>
      darkMode
        ? {
            bg: "bg-[#09090b]",
            surface: "bg-[#111116]/90 backdrop-blur-md",
            surfaceSolid: "bg-[#111116]",
            surfaceAlt: "bg-[#18181f]",
            hover: "hover:bg-[#1e1e27]",
            border: "border-zinc-800/90",
            borderSub: "border-zinc-800/60",
            text: "text-zinc-100",
            muted: "text-zinc-400",
            dim: "text-zinc-500",
            input: "bg-[#0c0c10] border-zinc-800 text-zinc-100 placeholder:text-zinc-500",
            pill: "bg-zinc-900 border-zinc-800 text-zinc-300",
            pillActive: "bg-zinc-100 text-zinc-950 border-zinc-100",
          }
        : {
            bg: "bg-slate-50",
            surface: "bg-white/90 backdrop-blur-md",
            surfaceSolid: "bg-white",
            surfaceAlt: "bg-slate-100/80",
            hover: "hover:bg-slate-100",
            border: "border-slate-200",
            borderSub: "border-slate-200/70",
            text: "text-slate-900",
            muted: "text-slate-600",
            dim: "text-slate-500",
            input: "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400",
            pill: "bg-white border-slate-200 text-slate-700",
            pillActive: "bg-slate-900 text-white border-slate-900",
          },
    [darkMode]
  );

  const badgeCls = (tone) => {
    if (tone === "emerald" || tone === "ok") return darkMode ? "bg-emerald-500/12 text-emerald-400 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (tone === "amber" || tone === "warn") return darkMode ? "bg-amber-500/12 text-amber-400 border-amber-500/30" : "bg-amber-50 text-amber-700 border-amber-200";
    if (tone === "crimson" || tone === "danger") return darkMode ? "bg-rose-500/12 text-rose-400 border-rose-500/30" : "bg-rose-50 text-rose-700 border-rose-200";
    if (tone === "cyan" || tone === "info") return darkMode ? "bg-cyan-500/12 text-cyan-400 border-cyan-500/30" : "bg-cyan-50 text-cyan-700 border-cyan-200";
    return darkMode ? "bg-zinc-800/80 text-zinc-300 border-zinc-700" : "bg-slate-100 text-slate-700 border-slate-200";
  };

  const sevCounts = useMemo(() => {
    const open = core.alerts.filter((a) => !a.resolved);
    return {
      critical: open.filter((a) => a.severity === "CRITICAL").length,
      high: open.filter((a) => a.severity === "HIGH").length,
      medium: open.filter((a) => a.severity === "MEDIUM").length,
      low: open.filter((a) => a.severity === "LOW").length,
    };
  }, [core.alerts]);

  const activeLockdownsCount = core.lockdowns.filter((l) => l.status === "ACTIVE").length;

  // ============================================================================
  // FLOATING DEV HARNESS — 6 LIVE REVERSIBLE TEST MUTATIONS
  // ============================================================================

  const runHarnessMutation = (key) => {
    if (key === "hod_sla_breach") {
      setCore((p) => ({
        ...p,
        stewardTab: "delegates",
        delegates: [
          { id: `DEL-${Date.now()}`, officer: "Dr. M. Chandrasekhar", role: "HOD · EEE", nominee: "Dr. B. Suresh", reason: "Emergency Leave (SLA BREACHED)", status: "PENDING", slaRisk: "CRITICAL", expires: "2026-12-06" },
          ...p.delegates,
        ],
      }));
      navigate("hub", "steward_workbench");
      toast("Harness #1: HOD Nomination + SLA Breach", "Injected into Leave Delegates workbench.", "crimson");
    } else if (key === "linter_overlap") {
      setCore((p) => ({ ...p, linterOverlapInjected: !p.linterOverlapInjected }));
      navigate("studio", "drafts_lint");
      setDryRunDraft(core.drafts[0]);
      toast("Harness #2: Policy Linter Overlap Error", !core.linterOverlapInjected ? "Overlapping tstzrange injected — submission blocked." : "Overlap error cleared.", !core.linterOverlapInjected ? "crimson" : "emerald");
    } else if (key === "dup_challan") {
      setCore((p) => ({
        ...p,
        stewardTab: "challans",
        dedupHits: [{ key: "ACCOUNTS:UTR99201482", source: "sbi_collect_replay", result: "DUPLICATE_IGNORED", at: "Just now" }, ...p.dedupHits],
      }));
      navigate("hub", "steward_workbench");
      toast("Harness #3: Duplicate SBI Collect Challan", "UTR99201482 caught by processed_events idempotency.", "amber");
    } else if (key === "recall_cascade") {
      const pub = core.circulars.find((c) => c.stage === "PUBLISHED");
      if (pub) {
        setCore((p) => ({
          ...p,
          stewardTab: "circulars",
          circulars: p.circulars.map((c) => (c.id === pub.id ? { ...c, stage: "RECALLED", corrigendum: `CORR-${c.id.slice(-3)}` } : c)),
        }));
        navigate("hub", "steward_workbench");
        toast("Harness #4: Circular Recall Cascade", `${pub.id} tombstoned + RAG chunks marked SUPERSEDED.`, "crimson");
      } else {
        toast("Harness #4", "All published circulars already recalled.", "amber");
      }
    } else if (key === "topology_lock") {
      setQuorumModal({
        title: "SYSADMIN 1-Click Topology Lock Guardrail",
        action: "topology.add_course / rebuild_hierarchy",
        authority: "SYSADMIN Exclusive (/sysadmin)",
        detail: "ADMIN and STAFF are hard-blocked from executing 1-Click Topology mutations (add_course, add_network, rebuild_hierarchy) or editing governance_matrix.",
      });
      toast("Harness #5: Topology Lock Guardrail", "ADMIN hard-blocked → SYSADMIN exclusive verified.", "amber");
    } else if (key === "llm_circuit") {
      setCore((p) => ({ ...p, llmCircuitOpen: !p.llmCircuitOpen }));
      toast(
        "Harness #6: LLM Circuit-Breaker Toggled",
        !core.llmCircuitOpen ? "llm_circuit_open = TRUE → Deterministic verified-KB lookup fallback active." : "llm_circuit_open = FALSE → Healthy.",
        !core.llmCircuitOpen ? "amber" : "emerald"
      );
    }
  };

  // ============================================================================
  // SIDEBAR MINI INFOGRAPHIC SELECTOR
  // ============================================================================

  const renderDomainMini = (domainId) => {
    switch (domainId) {
      case "hub":
        return (
          <MiniCountPills
            counts={[
              core.delegates.filter((d) => d.status === "PENDING").length,
              core.counterTickets.filter((c) => c.status !== "VERIFIED").length,
            ]}
          />
        );
      case "maps":
        return <MiniDotCluster statuses={["ok", "ok", "warn", "ok", "ok"]} title="5 Sequential CEJ Maps" />;
      case "studio":
        return <MiniDriftPill version={68} />;
      case "people":
        return (
          <MiniStackedBar
            segments={[
              { value: 1486, color: "#10b981" },
              { value: 17, color: "#f59e0b" },
              { value: 380, color: "#71717a" },
            ]}
          />
        );
      case "gates":
        return <MiniDotCluster statuses={gates.map((g) => (g.isOnline ? "ok" : "error"))} title="Gates Online/Offline" />;
      case "campus":
        return <MiniGauge value={0.88} color={accent.hex} />;
      case "analytics":
        return <MiniSparkline values={[1180, 1310, 1420, 1390, 1510, 980, 1495]} color={accent.hex} />;
      case "system":
        return (
          <span className="inline-flex items-center gap-1">
            <MiniSeverityChips counts={sevCounts} />
            <MiniHeatStrip cells={[0.9, 0.85, 0.95, 0.7, 0.9, 0.88, 0.92]} />
          </span>
        );
      default:
        return null;
    }
  };

  // ============================================================================
  // ⌘K COMMAND PALETTE RESULTS
  // ============================================================================

  const cmdResults = useMemo(() => {
    const q = cmdQuery.toLowerCase().trim();
    const list = ROUTE_COVERAGE_MATRIX.map((r) => ({
      title: r.route,
      sub: r.desc,
      domain: DOMAINS.find((d) => d.id === r.domain)?.label || r.domain,
      run: () => navigate(r.domain, r.tab),
    }));
    if (!q) return list.slice(0, 12);
    return list.filter((x) => x.title.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q) || x.domain.toLowerCase().includes(q)).slice(0, 18);
  }, [cmdQuery, navigate]);

  const currentDomain = DOMAINS.find((d) => d.id === activeDomain) || DOMAINS[0];
  const currentTab = currentDomain.tabs.find((tb) => tb.id === activeTab) || currentDomain.tabs[0];

  // ============================================================================
  // SIDEBAR RENDERER
  // ============================================================================

  const renderSidebar = (isMobile = false) => {
    const collapsed = sidebarCollapsed && !isMobile;
    const allOpen = Object.values(expandedDomains).every(Boolean);
    const q = sidebarSearch.toLowerCase().trim();

    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div className={`h-14 px-3 flex items-center justify-between border-b ${t.border} shrink-0`}>
          {!collapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${darkMode ? accent.softDark : accent.softLight}`}>
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-tight truncate">JNTUHCEJ Admin</div>
                <div className={`text-[10px] font-mono truncate ${t.dim}`}>8 Workbenches · 65+ Routes</div>
              </div>
            </div>
          )}
          <div className="flex items-center gap-1">
            {!collapsed && (
              <button
                onClick={() => setExpandedDomains(Object.fromEntries(DOMAINS.map((d) => [d.id, !allOpen])))}
                className={`p-1.5 rounded-md border ${t.borderSub} ${t.hover} ${t.muted}`}
                title={allOpen ? "Collapse All" : "Expand All"}
              >
                {allOpen ? <ChevronsDownUp className="w-3.5 h-3.5" /> : <ChevronsUpDown className="w-3.5 h-3.5" />}
              </button>
            )}
            {!isMobile ? (
              <button
                onClick={() => setSidebarCollapsed((c) => !c)}
                className={`p-1.5 rounded-md border ${t.borderSub} ${t.hover} ${t.muted}`}
                title={collapsed ? "Expand Rail" : "Collapse Rail"}
              >
                {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <button onClick={() => setMobileNavOpen(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Input */}
        {!collapsed && (
          <div className="p-2.5 pb-1 shrink-0">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2 ${t.dim}`} />
              <input
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Filter 8 domains & maps…"
                className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border text-[11px] outline-none ${t.input}`}
              />
            </div>
          </div>
        )}

        {/* 8 Categorized Domains */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {DOMAINS.filter((d) => !q || d.label.toLowerCase().includes(q) || d.tabs.some((tb) => tb.label.toLowerCase().includes(q))).map((dom) => {
            const Icon = dom.icon;
            const isActive = activeDomain === dom.id;
            const isOpen = !!expandedDomains[dom.id] || !!q;
            return (
              <div key={dom.id} className="space-y-0.5">
                <button
                  onClick={() => {
                    if (collapsed) {
                      navigate(dom.id, dom.tabs[0].id);
                    } else {
                      setExpandedDomains((p) => ({ ...p, [dom.id]: !p[dom.id] }));
                      if (!isActive) navigate(dom.id, dom.tabs[0].id);
                    }
                  }}
                  title={dom.label}
                  className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors border ${
                    isActive
                      ? darkMode
                        ? "bg-zinc-800/90 text-white border-zinc-700/80"
                        : "bg-slate-900 text-white border-slate-900"
                      : `border-transparent ${t.muted} ${t.hover}`
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? accent.text : ""}`} />
                    {!collapsed && <span className="truncate">{dom.label}</span>}
                  </span>
                  {!collapsed && (
                    <span className="flex items-center gap-1.5 shrink-0">
                      {renderDomainMini(dom.id)}
                      <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? "rotate-0" : "-rotate-90"}`} />
                    </span>
                  )}
                </button>

                {!collapsed && isOpen && (
                  <div className={`ml-3.5 pl-2.5 border-l ${t.borderSub} space-y-0.5 py-0.5`}>
                    {dom.tabs
                      .filter((tb) => !q || tb.label.toLowerCase().includes(q) || dom.label.toLowerCase().includes(q))
                      .map((tb) => {
                        const tbActive = isActive && activeTab === tb.id;
                        return (
                          <button
                            key={tb.id}
                            onClick={() => navigate(dom.id, tb.id)}
                            className={`w-full text-left px-2 py-1.5 rounded-md text-[11px] flex items-center justify-between transition-colors ${
                              tbActive
                                ? darkMode
                                  ? `${accent.softDark} border font-semibold`
                                  : `${accent.softLight} border font-semibold`
                                : `${t.muted} ${t.hover}`
                            }`}
                          >
                            <span className="truncate">{tb.label}</span>
                            {tbActive && <span className={`w-1.5 h-1.5 rounded-full ${accent.swatch}`} />}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer: Accent Swatches & Profile */}
        {!collapsed && (
          <div className={`p-2.5 border-t ${t.border} space-y-2 shrink-0`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono uppercase ${t.dim}`}>Accent</span>
              <div className="flex items-center gap-1.5">
                {Object.values(ACCENTS).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setAccentId(a.id)}
                    title={a.label}
                    className={`w-3.5 h-3.5 rounded-full ${a.swatch} ${accentId === a.id ? "ring-2 ring-offset-1 ring-white/80" : "opacity-60 hover:opacity-100"}`}
                  />
                ))}
              </div>
            </div>
            <button
              onClick={() => navigate("system", "profile_theme")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] ${t.border} ${t.hover}`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <User className="w-3.5 h-3.5 shrink-0" /> {profileName.split(" ")[0]} · {roleLens}
              </span>
              <Settings className="w-3 h-3 opacity-60 shrink-0" />
            </button>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // MAIN RENDER
  // ============================================================================

  return (
    <div className={`min-h-screen flex ${t.bg} ${t.text} font-sans antialiased transition-colors duration-200`}>
      {/* DESKTOP SIDEBAR */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r ${t.border} ${t.surface} sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? "w-[68px]" : "w-[278px]"
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* MOBILE DRAWER */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <div className={`relative w-80 max-w-[88vw] ${t.surfaceSolid} border-r ${t.border} z-10 h-full`}>
            {renderSidebar(true)}
          </div>
        </div>
      )}

      {/* MAIN COLUMN */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP CONTEXT SITUATION BAR */}
        <header className={`sticky top-0 z-30 border-b ${t.border} ${t.surface}`}>
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Mobile Trigger + Breadcrumb + Live Pills */}
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button onClick={() => setMobileNavOpen(true)} className={`md:hidden p-1.5 rounded-lg border ${t.border}`} aria-label="Menu">
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 text-xs min-w-0">
                <span className={`font-medium ${t.muted} hidden sm:inline`}>{currentDomain.label}</span>
                <ChevronRight className={`w-3.5 h-3.5 ${t.dim} hidden sm:inline`} />
                <span className="font-semibold truncate">{currentTab.label}</span>
              </div>

              {/* Catalog JSON Inspector Pill */}
              <button
                onClick={() => setCatalogModalOpen(true)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border inline-flex items-center gap-1 ${badgeCls("emerald")}`}
                title="Inspect GET /api/config/catalog JSON"
              >
                <Database className="w-3 h-3" /> v2026.11.4 · Redis Synced
              </button>

              {/* LLM Circuit Status Pill */}
              <button
                onClick={() =>
                  setFieldDetail({
                    label: "LLM Circuit-Breaker & Autopilot Status",
                    value: core.llmCircuitOpen ? "OPEN (Deterministic KB Lookup)" : "CLOSED (Local Ollama Healthy)",
                    lockType: "HARDWARE_GUARD",
                    lockBadge: "Autopilot Guard",
                    steward: "SYSADMIN",
                    owner: "SYSADMIN",
                    custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                    policyVersion: "runtime_profiles v2026.11",
                    effectiveWindow: "Active · 60s Failure Threshold / 30s Probe",
                    scopeFilter: "tenant = JNTUHCEJ · @agent & Authority Bridge",
                    rollbackPointer: "rp-llm-default-01",
                    impactSummary: core.llmCircuitOpen
                      ? "Local Ollama probe failed >60s; @agent serving verified confirmed_knowledge templates."
                      : "Full semantic RAG + 3-abstention Knowledge Gap clustering operational.",
                    outboxEvent: core.llmCircuitOpen ? "LLM_CIRCUIT_OPENED" : "LLM_CIRCUIT_CLOSED",
                    actionLabel: "Toggle Circuit in Harness",
                    onAction: () => runHarnessMutation("llm_circuit"),
                  })
                }
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border inline-flex items-center gap-1 ${badgeCls(
                  core.llmCircuitOpen ? "amber" : "cyan"
                )}`}
              >
                <Sparkles className="w-3 h-3" /> {core.llmCircuitOpen ? "LLM: FALLBACK KB" : "LLM: CLOSED"}
              </button>

              {activeLockdownsCount > 0 && (
                <button
                  onClick={() => navigate("gates", "lockdown_twin")}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono border inline-flex items-center gap-1 animate-pulse ${badgeCls("crimson")}`}
                >
                  <ShieldAlert className="w-3 h-3" /> LOCKDOWN ({activeLockdownsCount})
                </button>
              )}
            </div>

            {/* Right: Workspace Preset + Role Lens + 65/65 Audit + ⌘K + Theme */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Workspace Preset Switcher */}
              <select
                value={workspacePreset}
                onChange={(e) => {
                  const val = e.target.value;
                  setWorkspacePreset(val);
                  if (val === "Exam Day War Room") navigate("maps", "map_attendance");
                  if (val === "Incident Triage") navigate("system", "health_ops");
                  toast("Workspace Preset Applied", val, "cyan");
                }}
                className={`hidden xl:block px-2 py-1 rounded-lg border text-[11px] font-mono ${t.input}`}
                title="Switch Workspace Preset"
              >
                <option value="Normal Ops">Preset: Normal Ops</option>
                <option value="Exam Day War Room">Preset: Exam Day War Room</option>
                <option value="Incident Triage">Preset: Incident Triage</option>
              </select>

              {/* Role Lens Switcher (ADMIN | STAFF | OPERATOR) */}
              <div className={`inline-flex items-center rounded-lg border p-0.5 text-[10px] font-mono ${t.border} ${t.surfaceAlt}`}>
                {["ADMIN", "STAFF", "OPERATOR"].map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      setRoleLens(r);
                      if (r === "STAFF") navigate("hub", "counter_queue");
                      if (r === "OPERATOR") navigate("gates", "lockdown_twin");
                      toast("Role Lens Switched", `Active console view: ${r}`, r === "ADMIN" ? "emerald" : "amber");
                    }}
                    className={`px-2 py-1 rounded transition-colors ${roleLens === r ? t.pillActive : t.muted}`}
                  >
                    {r}
                  </button>
                ))}
              </div>



              <button
                onClick={() => setCmdOpen(true)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${t.border} ${t.surfaceAlt} ${t.muted} ${t.hover}`}
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Jump…</span>
                <kbd className={`px-1 text-[10px] font-mono rounded border ${t.border}`}>⌘K</kbd>
              </button>

              <button onClick={() => setIsOffline((o) => !o)} className={`p-1.5 rounded-lg border ${t.border} ${t.hover} ${isOffline ? "text-amber-400" : t.muted}`} title="Toggle Offline Mode">
                {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => setDarkMode((d) => !d)} className={`p-1.5 rounded-lg border ${t.border} ${t.hover} ${t.muted}`} title="Toggle Light / Dark">
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Domain Sub-View Pills */}
          <div className={`px-4 border-t ${t.borderSub} flex items-center justify-between gap-2 overflow-x-auto`}>
            <div className="flex items-center gap-1">
              {currentDomain.tabs.map((tb) => {
                const active = activeTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    onClick={() => setActiveTab(tb.id)}
                    className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      active ? (darkMode ? accent.tabDark : accent.tabLight) : `border-transparent ${t.muted} hover:text-current`
                    }`}
                  >
                    {tb.label}
                  </button>
                );
              })}
            </div>
            <span className={`hidden xl:inline font-mono text-[10px] ${t.dim}`}>
              {currentDomain.routesBadge} · Poll {isOffline ? "Paused" : `${pollSec}s/30s`}
            </span>
          </div>
        </header>

        {/* ================================================================ */}
        {/* UNIFIED WORKSPACE CANVAS (ALL 8 WORKBENCHES & 65+ ROUTES)        */}
        {/* ================================================================ */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto space-y-5 pb-24">
          {/* ============================================================== */}
          {/* WORKBENCH 1: COMMAND & STEWARD HUB                             */}
          {/* ============================================================== */}
          {activeDomain === "hub" && activeTab === "overview" && (
            <>
              {/* Conditional Per-Severity Alert Cluster */}
              {core.alerts.some((a) => !a.resolved) && (
                <div className="p-3.5 rounded-xl border border-rose-500/35 bg-rose-500/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap text-xs">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="font-semibold text-rose-300">Active Alert Cluster:</span>
                    {[
                      { k: "CRITICAL", v: sevCounts.critical, tone: "crimson" },
                      { k: "HIGH", v: sevCounts.high, tone: "amber" },
                      { k: "MEDIUM", v: sevCounts.medium, tone: "cyan" },
                      { k: "LOW", v: sevCounts.low, tone: "neutral" },
                    ].map((s) => (
                      <button
                        key={s.k}
                        onClick={() => navigate("system", "alerts_notifs")}
                        className={`px-2 py-0.5 rounded font-mono text-[11px] border ${badgeCls(s.tone)}`}
                      >
                        {s.k}: {s.v}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      const first = core.alerts.find((a) => !a.resolved);
                      if (first) {
                        setCore((p) => ({ ...p, alerts: p.alerts.map((x) => (x.id === first.id ? { ...x, resolved: true } : x)) }));
                        toast("Alert Resolved & Audited", `${first.title} closed (ALERT_RESOLVED).`, "emerald");
                      }
                    }}
                    className="px-3 py-1 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    One-Click Resolve Top Alert
                  </button>
                </div>
              )}

              {/* Live Campus Headcount Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {[
                  { label: "Students Inside", val: "1,115", sub: "of 1,390 active", icon: GraduationCap, go: () => navigate("people", "students") },
                  { label: "Hostel Occupancy", val: "898 / 1,200", sub: "Boys + Girls Hostels", icon: Building2, go: () => navigate("gates", "lockdown_twin") },
                  { label: "Faculty Inside", val: "76 / 94", sub: "91.5% present", icon: UserCheck, go: () => navigate("people", "faculty_staff") },
                  { label: "Counter Queue", val: core.counterTickets.filter((x) => x.status !== "VERIFIED").length, sub: "4-Desk Office", icon: Briefcase, go: () => navigate("hub", "counter_queue") },
                  { label: "Leave Delegates", val: core.delegates.filter((d) => d.status === "PENDING").length, sub: "Pending activation", icon: ShieldCheck, go: () => navigate("hub", "steward_workbench") },
                  { label: "Today IN / OUT", val: "1,495 / 1,240", sub: "2,735 gate scans", icon: Activity, go: () => navigate("analytics", "analytics_suite") },
                ].map((c, i) => {
                  const Icon = c.icon;
                  return (
                    <button key={i} onClick={c.go} className={`p-3.5 rounded-xl border ${t.border} ${t.surface} ${t.hover} text-left transition-colors`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] ${t.muted} truncate`}>{c.label}</span>
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${accent.text}`} />
                      </div>
                      <div className="mt-1.5 text-lg font-bold font-mono tabular-nums">{c.val}</div>
                      <div className={`text-[10px] ${t.dim} truncate`}>{c.sub}</div>
                    </button>
                  );
                })}
              </div>

              {/* PRESSABLE READ-ONLY / GOVERNANCE-LOCKED CATALOG CONTROLS STRIP */}
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Catalog-Derived &amp; Governance-Locked Controls (Press Any Field for Full Ownership, Scope &amp; Escalation Details)
                    </h2>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">Interactive FieldDetailDrawer Enabled</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <PressableReadOnlyField
                    darkMode={darkMode}
                    label="Active Regulation & Attendance"
                    value={`${activeRegulation} · ${eligibleMinPct}% / ${condonationMinPct}% Med`}
                    sub="Steward: OIE/ADMIN · Owner: PRINCIPAL"
                    lockType="PRINCIPAL_LOCK"
                    onInspect={setFieldDetail}
                    meta={{
                      steward: "OIE / ADMIN (Office Steward)",
                      owner: "PRINCIPAL (CAC Chair)",
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "policy_versions · JJR23-2026.4",
                      effectiveWindow: "2023-08-01 → Open (Prospective)",
                      scopeFilter: "program = B.Tech · regulation = JJR23",
                      rollbackPointer: "rb-jjr23-v3",
                      impactSummary: "1,390 active students evaluated via json-logic-js; 38 in 65–74.9% CAC Medical Condonation band.",
                      outboxEvent: "ATTENDANCE_LOCKED (AMENDMENT auto-unlocks Hall Tickets)",
                      actionLabel: "Open Regulation Drafts & Policy Linter",
                      onAction: () => navigate("studio", "drafts_lint"),
                    }}
                  />
                  <PressableReadOnlyField
                    darkMode={darkMode}
                    label="Condonation Fee Slab"
                    value="₹1,000 (active_condonation_fee_inr)"
                    sub="Draft v2026.12 (₹1,200) ready for Dry-Run"
                    lockType="STEWARD_DRAFT"
                    onInspect={setFieldDetail}
                    meta={{
                      steward: "ADMIN / OIE (Exam Branch)",
                      owner: "PRINCIPAL (Two-Person Quorum)",
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "policy_versions · FEE-2026.11",
                      effectiveWindow: "2026-07-01 → Active",
                      scopeFilter: `cohort = ${condonationMinPct}% <= attendance < ${eligibleMinPct}%`,
                      rollbackPointer: "rb-fee-2026-10",
                      impactSummary: "Linked to CIR-2026-089; SBI Collect UTR payments auto-clear Hall Ticket Dues Gate.",
                      outboxEvent: "PAYMENT_VERIFIED (deduped by utr_number)",
                      actionLabel: "Inspect Draft & Run Policy Linter",
                      onAction: () => {
                        navigate("studio", "drafts_lint");
                        setDryRunDraft(core.drafts[1]);
                      },
                    }}
                  />
                  <PressableReadOnlyField
                    darkMode={darkMode}
                    label="Girls Hostel Curfew & Hardware"
                    value={`${curfewTime} IST · ${gateDebounceSec}s / 30m GPS`}
                    sub="H0201 Ground Truth · Monotonic Guard"
                    lockType="HARDWARE_GUARD"
                    onInspect={setFieldDetail}
                    meta={{
                      steward: "CHIEF_WARDEN / SYSADMIN",
                      owner: "VICE_PRINCIPAL / PRINCIPAL",
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "facilities.config + spatial_policies v4",
                      effectiveWindow: "Active · 1-min deadline_watches sweep",
                      scopeFilter: "hostel = GH-1, GH-2 (~540 beds) · Gate G-02",
                      rollbackPointer: "rb-spatial-v3",
                      impactSummary: "GATE_OUT opens deadline_watch due at 21:00 IST; 300s duplicate debounce; >30m GPS rejected.",
                      outboxEvent: "CURFEW_OVERDUE / UNMATCHED_EXIT",
                      actionLabel: "Open Gate & Lockdown Telemetry",
                      onAction: () => navigate("gates", "lockdown_twin"),
                    }}
                  />
                  <PressableReadOnlyField
                    darkMode={darkMode}
                    label="1-Click Topology & Meta-Rule"
                    value="LOCKED (SYSADMIN / Quorum)"
                    sub="add_course · governance_matrix"
                    lockType="QUORUM_GATE"
                    onInspect={setFieldDetail}
                    meta={{
                      steward: "PRINCIPAL or SYSADMIN",
                      owner: "PRINCIPAL + SYSADMIN Quorum",
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "governance_matrix v1 (Immutable Meta-Rule)",
                      effectiveWindow: "Permanent Constitutional Guard",
                      scopeFilter: "tenant = JNTUHCEJ · All 19 Roles",
                      rollbackPointer: "Non-bypassable StepUpModal",
                      impactSummary: "1-Click Topology is SYSADMIN-exclusive (auto-alerts Principal); governance_matrix edits require Principal + SysAdmin quorum.",
                      outboxEvent: "TOPOLOGY_MUTATED / QUORUM_COSIGNED",
                      actionLabel: "Inspect Quorum Gate & Guardrail",
                      onAction: () => runHarnessMutation("topology_lock"),
                    }}
                  />
                </div>
              </div>

              {/* Inline 5-Step Hostel Gate Pass Chain Stepper */}
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      5-Step Hostel Gate Pass Chain &amp; 9:00 PM Curfew Watch (PAS-802 · Sneha Kulkarni)
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate("maps", "map_gatepass")}
                      className={`text-xs ${accent.text} hover:underline`}
                    >
                      Open Full Sequential Map →
                    </button>
                    <button
                      onClick={() => {
                        const nextIdx = passChainSteps.findIndex((s) => s.status === "ACTIVE");
                        if (nextIdx >= 0) {
                          setPassChainSteps((prev) =>
                            prev.map((s, idx) =>
                              idx === nextIdx
                                ? { ...s, status: "COMPLETED" }
                                : idx === nextIdx + 1
                                ? { ...s, status: "ACTIVE" }
                                : s
                            )
                          );
                          toast("Pass Chain Step Advanced", `Step ${nextIdx + 1} signed off & logged to domain_outbox.`, "emerald");
                        } else {
                          setPassChainSteps(GATE_PASS_CHAIN_STEPS);
                          toast("Pass Chain Reset", "Reset PAS-802 to Step 3 for demo.", "cyan");
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${accent.btn}`}
                    >
                      Advance Active Step
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {passChainSteps.map((st) => (
                    <button
                      key={st.step}
                      onClick={() =>
                        setFieldDetail({
                          label: `Step ${st.step}: ${st.title}`,
                          value: st.status,
                          lockType: st.status === "COMPLETED" ? "CATALOG_READONLY" : "STEWARD_DRAFT",
                          lockBadge: `Step ${st.step} of 5`,
                          steward: st.role,
                          owner: "CHIEF_WARDEN",
                          custodian: "SYSADMIN",
                          policyVersion: "facilities.config · pass_chain_v2",
                          effectiveWindow: `SLA: ${st.sla}`,
                          scopeFilter: "Pass ID: PAS-802 · GH-1",
                          rollbackPointer: "Revocable by Warden/Principal",
                          impactSummary: st.detail,
                          outboxEvent: st.step === 5 ? "GATE_OUT → deadline_watch (21:00 IST)" : "PASS_STEP_APPROVED",
                        })
                      }
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        st.status === "COMPLETED"
                          ? darkMode
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : "border-emerald-200 bg-emerald-50"
                          : st.status === "ACTIVE"
                          ? darkMode
                            ? "border-amber-500/45 bg-amber-500/12"
                            : "border-amber-300 bg-amber-50"
                          : `${t.borderSub} ${t.surfaceAlt}`
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold">STEP {st.step}</span>
                        <span className={st.status === "COMPLETED" ? "text-emerald-400" : st.status === "ACTIVE" ? "text-amber-400" : t.dim}>
                          {st.status}
                        </span>
                      </div>
                      <div className="text-xs font-semibold mt-1 line-clamp-1">{st.title}</div>
                      <div className={`text-[10px] font-mono mt-0.5 ${t.dim} truncate`}>{st.role} · {st.sla}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Inside vs Outside Presence Split (Branches + ~1,200 Hostel Beds) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Live Inside vs Outside · By Branch (CSE/ECE/EEE/MECH/IT)</h2>
                    <span className="font-mono text-[10px] text-emerald-400">campus_occupancy</span>
                  </div>
                  <div className="space-y-2.5">
                    {branches.map((b) => {
                      const pct = Math.round((b.inside / b.students) * 100);
                      return (
                        <div key={b.code} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono tabular-nums">
                            <span className="font-semibold">{b.code} <span className={`font-sans font-normal text-[11px] ${t.dim}`}>({b.name})</span></span>
                            <span className={t.muted}><span className="text-emerald-400">{b.inside} IN</span> · {b.students - b.inside} OUT ({pct}%)</span>
                          </div>
                          <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? "bg-zinc-800" : "bg-slate-200"}`}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: accent.hex }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Hostel Presence Split (~1,200 Beds · 9:00 PM GH Curfew)</h2>
                    <span className="font-mono text-[10px] text-cyan-400">898 IN / 302 OUT</span>
                  </div>
                  <div className="space-y-2.5">
                    {[
                      { block: "BH-1 (Boys Hostel 1 · 340 beds)", inside: 256, total: 340 },
                      { block: "BH-2 (Boys Hostel 2 · 320 beds)", inside: 230, total: 320 },
                      { block: "GH-1 (Girls Hostel 1 · 280 beds)", inside: 214, total: 280 },
                      { block: "GH-2 (Girls Hostel 2 · 260 beds)", inside: 198, total: 260 },
                    ].map((hb) => {
                      const pct = Math.round((hb.inside / hb.total) * 100);
                      return (
                        <div key={hb.block} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono tabular-nums">
                            <span>{hb.block}</span>
                            <span className={t.muted}><span className="text-cyan-400">{hb.inside} IN</span> · {hb.total - hb.inside} OUT ({pct}%)</span>
                          </div>
                          <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? "bg-zinc-800" : "bg-slate-200"}`}>
                            <div className="h-full rounded-full bg-cyan-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 3-TAB OFFICE STEWARD WORKBENCH */}
          {activeDomain === "hub" && activeTab === "steward_workbench" && (
            <div className="space-y-4">
              <div className={`inline-flex p-1 rounded-xl border ${t.border} ${t.surfaceAlt} flex-wrap gap-1`}>
                {[
                  { id: "delegates", label: `1. Leave Delegates & timeout_hours (${core.delegates.filter((d) => d.status === "PENDING").length})` },
                  { id: "circulars", label: `2. Office Circulars & Recall Cascade (${core.circulars.length})` },
                  { id: "challans", label: `3. Accounts & SBI Collect / UPI Reconciliation (${core.challans.length})` },
                ].map((tb) => (
                  <button
                    key={tb.id}
                    onClick={() => setCore((p) => ({ ...p, stewardTab: tb.id }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${core.stewardTab === tb.id ? t.pillActive : t.muted}`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {core.stewardTab === "delegates" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className={`lg:col-span-2 p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Nominated HOD / Warden Leave Delegates</h3>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("emerald")}`}>DELEGATE_ACTIVATED → domain_outbox</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className={`border-b ${t.border} ${t.dim}`}>
                            <th className="py-2">Officer / Role</th>
                            <th className="py-2">Nominee</th>
                            <th className="py-2">Status</th>
                            <th className="py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${t.borderSub}`}>
                          {core.delegates.map((d) => (
                            <tr key={d.id} className={t.hover}>
                              <td className="py-2.5">
                                <div className="font-medium">{d.officer}</div>
                                <div className={`text-[10px] font-mono ${t.dim}`}>{d.role} · {d.reason} · Exp {d.expires}</div>
                              </td>
                              <td className="py-2.5">{d.nominee}</td>
                              <td className="py-2.5">
                                <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(d.status === "ACTIVE" ? "emerald" : d.slaRisk === "CRITICAL" ? "crimson" : "amber")}`}>
                                  {d.slaRisk === "CRITICAL" && d.status === "PENDING" ? "SLA BREACHED" : d.status}
                                </span>
                              </td>
                              <td className="py-2.5 text-right">
                                {d.status === "PENDING" ? (
                                  <button
                                    onClick={() => {
                                      setCore((p) => ({
                                        ...p,
                                        delegates: p.delegates.map((x) => (x.id === d.id ? { ...x, status: "ACTIVE", slaRisk: "LOW" } : x)),
                                      }));
                                      toast("Delegate Activated", `DELEGATE_ACTIVATED emitted for ${d.nominee} (${d.role}).`, "emerald");
                                    }}
                                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${accent.btn}`}
                                  >
                                    Activate Delegate
                                  </button>
                                ) : (
                                  <span className="font-mono text-[11px] text-emerald-400">Active ✓</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                    <h3 className="text-sm font-semibold">Authority Bridge &amp; sla_timeout_hours</h3>
                    <p className={`text-[11px] ${t.dim}`}>Max 720h (30 days). Controls escalation chains.</p>
                    {core.routingPolicies.map((rp) => (
                      <div key={rp.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex items-center justify-between gap-2`}>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{rp.label}</div>
                          <div className={`text-[10px] font-mono ${t.dim} truncate`}>{rp.chain}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={720}
                            value={rp.slaHours}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(720, Number(e.target.value) || 1));
                              setCore((p) => ({ ...p, routingPolicies: p.routingPolicies.map((r) => (r.id === rp.id ? { ...r, slaHours: val } : r)) }));
                            }}
                            className={`w-14 px-2 py-1 rounded border text-xs font-mono text-right ${t.input}`}
                          />
                          <button onClick={() => toast("SLA Timeout Saved", `${rp.label}: ${rp.slaHours}h`, "emerald")} className={`p-1 rounded border ${t.border} text-emerald-400`}>
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {core.stewardTab === "circulars" && (
                <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Office Circulars &amp; Full Recall Cascade</h3>
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("cyan")}`}>tombstone_at + SUPERSEDED on RAG knowledge_chunks</span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCircularTitle.trim()) return;
                      const id = `CIR-2026-0${92 + core.circulars.length}`;
                      setCore((p) => ({
                        ...p,
                        circulars: [{ id, title: `[JJR23 · Official] ${newCircularTitle.trim()}`, stage: "PUBLISHED", audience: "ALL_STUDENTS · HOD", ragChunks: 12, issuedAt: "Just now", corrigendum: null }, ...p.circulars],
                      }));
                      setNewCircularTitle("");
                      toast("Official Circular Issued", `${id} published & embedded into RAG knowledge_chunks.`, "emerald");
                    }}
                    className="flex gap-2"
                  >
                    <input value={newCircularTitle} onChange={(e) => setNewCircularTitle(e.target.value)} placeholder="Issue new [JJR23 · Official] circular title…" className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${t.input}`} />
                    <button type="submit" className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${accent.btn}`}>Issue Circular</button>
                  </form>
                  {core.circulars.map((c) => (
                    <div key={c.id} className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex flex-wrap items-center justify-between gap-2 text-xs`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-emerald-400">{c.id}</span>
                          <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(c.stage === "PUBLISHED" ? "emerald" : c.stage === "RECALLED" ? "crimson" : "amber")}`}>
                            {c.stage === "RECALLED" ? "RECALLED · SUPERSEDED" : c.stage}
                          </span>
                          <span className={`font-mono text-[10px] ${t.dim}`}>RAG Chunks: {c.ragChunks}</span>
                        </div>
                        <div className={`font-medium mt-1 ${c.stage === "RECALLED" ? "line-through opacity-60" : ""}`}>{c.title}</div>
                      </div>
                      {c.stage === "PUBLISHED" && (
                        <button
                          onClick={() =>
                            setConfirmDialog({
                              title: `Trigger Recall Cascade for ${c.id}?`,
                              body: "Sets tombstone_at, stamps SUPERSEDED on RAG knowledge_chunks, cancels pending drafts, and emits to domain_outbox.",
                              confirmText: "Execute Recall Cascade",
                              variant: "destructive",
                              onConfirm: () => {
                                setCore((p) => ({
                                  ...p,
                                  circulars: p.circulars.map((x) => (x.id === c.id ? { ...x, stage: "RECALLED", corrigendum: `CORR-${c.id.slice(-3)}` } : x)),
                                }));
                                toast("Recall Cascade Executed", `${c.id} tombstoned & marked SUPERSEDED.`, "crimson");
                              },
                            })
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-rose-400 text-[11px]"
                        >
                          Trigger Recall Cascade
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {core.stewardTab === "challans" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className={`lg:col-span-2 p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                    <h3 className="text-sm font-semibold">fee_payment_references (SBI Collect &amp; UPI Challan Ledger)</h3>
                    {core.challans.map((ch) => (
                      <div key={ch.id} className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex items-center justify-between text-xs`}>
                        <div>
                          <div className="font-semibold">{ch.student} <span className="font-mono text-[10px] text-zinc-500">({ch.roll})</span></div>
                          <div className={`text-[11px] font-mono ${t.dim}`}>{ch.head} · {ch.utr}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold">₹{ch.amount}</div>
                          <span className={`px-2 py-0.5 rounded font-mono text-[9px] border ${badgeCls(ch.status === "RECONCILED" ? "emerald" : ch.status === "OVERDUE" ? "crimson" : "amber")}`}>{ch.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                    <h3 className="text-sm font-semibold">processed_events UTR Deduplication</h3>
                    {core.dedupHits.map((d, i) => (
                      <div key={i} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} font-mono text-[11px] space-y-0.5`}>
                        <div className="font-bold truncate">{d.key}</div>
                        <div className="flex justify-between">
                          <span className={t.dim}>{d.source}</span>
                          <span className={d.result.includes("DUPLICATE") ? "text-amber-400" : "text-emerald-400"}>{d.result}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4-DESK OFFICE COUNTER QUEUE */}
          {activeDomain === "hub" && activeTab === "counter_queue" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {["ALL", "Admissions", "Accounts", "Academic Section", "Library"].map((d) => (
                    <button key={d} onClick={() => setDeskFilter(d)} className={`px-3 py-1 rounded-lg text-xs font-medium border ${deskFilter === d ? t.pillActive : t.pill}`}>
                      {d}
                    </button>
                  ))}
                </div>
                <span className={`px-2.5 py-1 rounded font-mono text-[10px] border ${badgeCls("amber")}`}>STAFF Execution Boundary · Zero Policy Editing</span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className={`lg:col-span-2 p-4 rounded-xl border ${t.border} ${t.surface} overflow-x-auto`}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b ${t.border} ${t.dim}`}>
                        <th className="py-2">Desk / Ticket</th>
                        <th className="py-2">Student &amp; Subject</th>
                        <th className="py-2">Counter Verb</th>
                        <th className="py-2">SLA</th>
                        <th className="py-2 text-right">Execute</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${t.borderSub}`}>
                      {core.counterTickets
                        .filter((tk) => deskFilter === "ALL" || tk.desk === deskFilter)
                        .map((tk) => (
                          <tr key={tk.id} className={t.hover}>
                            <td className="py-2.5 font-mono"><div className="font-semibold">{tk.id}</div><div className={`text-[10px] ${t.dim}`}>{tk.desk}</div></td>
                            <td className="py-2.5"><div className="font-medium">{tk.student} ({tk.roll})</div><div className={`text-[11px] ${t.muted}`}>{tk.subject}</div></td>
                            <td className="py-2.5 font-mono text-[10px] text-cyan-400">{tk.action}</td>
                            <td className="py-2.5"><span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(tk.status === "VERIFIED" ? "emerald" : tk.breached ? "crimson" : "amber")}`}>{tk.sla}</span></td>
                            <td className="py-2.5 text-right">
                              {tk.status !== "VERIFIED" ? (
                                <button
                                  onClick={() => {
                                    setCore((p) => ({
                                      ...p,
                                      counterTickets: p.counterTickets.map((x) => (x.id === tk.id ? { ...x, status: "VERIFIED", sla: "Closed", breached: false } : x)),
                                      receiptsLedger: [{ id: `RCP-${4402 + p.receiptsLedger.length}`, desk: tk.desk, roll: tk.roll, action: tk.action, ref: tk.utr !== "—" ? tk.utr : tk.id, stampedAt: "Just now", event: tk.action === "VERIFY_CHALLAN" ? "DUES_CLEARED" : "COUNTER_RESOLVED" }, ...p.receiptsLedger],
                                    }));
                                    toast("Counter Action Verified", `${tk.action} stamped → outbox emitted.`, "emerald");
                                  }}
                                  className={`px-2.5 py-1 rounded text-[11px] font-medium ${accent.btn}`}
                                >
                                  Verify
                                </button>
                              ) : (
                                <span className="font-mono text-[11px] text-emerald-400">Stamped ✓</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                  <h3 className="text-sm font-semibold">Stamped Receipts &amp; Outbox Ledger</h3>
                  {core.receiptsLedger.map((r) => (
                    <div key={r.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs space-y-0.5`}>
                      <div className="flex justify-between font-mono font-semibold">
                        <span className="text-emerald-400">{r.id}</span>
                        <span>{r.stampedAt}</span>
                      </div>
                      <div>{r.roll} · {r.action} ({r.ref})</div>
                      <div className={`text-[10px] font-mono ${t.dim}`}>Event: {r.event}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 2: EXACT 5 SEQUENTIAL MAPS & HIERARCHY               */}
          {/* ============================================================== */}
          {activeDomain === "maps" && activeTab === "map_kernel" && (
            <div className={`p-5 rounded-xl border ${t.border} ${t.surface} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Map 1 · 5-Stage Thin-Kernel Execution Pipeline (ACID Outbox + ECA Worker)</h2>
                  <p className={`text-xs ${t.muted}`}>Click any stage node to inspect tables, deduplication keys, and Steward/Owner/Custodian rules.</p>
                </div>
                <button onClick={runKernelPulse} className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${accent.btn}`}>
                  <Play className="w-3.5 h-3.5" /> Run Live Event Pulse
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
                {KERNEL_PIPELINE_STAGES.map((st, idx) => {
                  const pulsed = kernelPulseIdx === idx;
                  const passed = kernelPulseIdx > idx;
                  return (
                    <button
                      key={st.id}
                      onClick={() =>
                        setFieldDetail({
                          label: `Stage ${st.step}: ${st.title}`,
                          value: st.subtitle,
                          lockType: "HARDWARE_GUARD",
                          lockBadge: `Kernel Stage ${st.step}/5`,
                          steward: st.steward,
                          owner: st.owner,
                          custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                          policyVersion: "Thin Permanent Kernel v2026",
                          effectiveWindow: "Continuous ACID + 1-min Sweep",
                          scopeFilter: `Tables: ${st.tables.join(", ")}`,
                          rollbackPointer: "DLQ 5x Backoff Replay",
                          impactSummary: st.summary,
                          outboxEvent: st.guardrail,
                        })
                      }
                      className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between space-y-2.5 ${
                        pulsed
                          ? "border-cyan-400 bg-cyan-500/15 ring-2 ring-cyan-400/40"
                          : passed
                          ? "border-emerald-500/45 bg-emerald-500/10"
                          : `${t.borderSub} ${t.surfaceAlt} ${t.hover}`
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-emerald-400 font-bold">STAGE {st.step}</span>
                          {pulsed && <span className="text-cyan-300 animate-pulse">RUNNING…</span>}
                          {passed && <span className="text-emerald-400">DONE ✓</span>}
                        </div>
                        <div className="text-xs font-bold mt-2">{st.title}</div>
                        <div className={`text-[10px] font-mono mt-0.5 ${t.dim}`}>{st.subtitle}</div>
                        <p className={`text-[11px] mt-2 leading-relaxed ${t.muted}`}>{st.summary}</p>
                      </div>
                      <div className="pt-2 border-t border-zinc-800/60 flex items-center justify-between font-mono text-[10px] text-emerald-400">
                        <span>{st.tables[0]}</span>
                        <span>Inspect →</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeDomain === "maps" && activeTab === "map_attendance" && (
            <div className={`p-5 rounded-xl border ${t.border} ${t.surface} space-y-4`}>
              <div>
                <h2 className="text-base font-bold">Map 2 · Attendance Evaluation &amp; Hall Ticket Eligibility Sequential Flow (JJR23)</h2>
                <p className={`text-xs ${t.muted}`}>Exact branching logic from your CEJ sources — press any node to inspect thresholds, fee slabs, and auto-healing triggers.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ATTENDANCE_FLOW_NODES.map((node) => (
                  <PressableReadOnlyField
                    key={node.id}
                    darkMode={darkMode}
                    label={node.stage}
                    value={`${node.title} (${node.value})`}
                    sub={node.summary}
                    lockType={node.lockType}
                    onInspect={setFieldDetail}
                    meta={{
                      steward: node.steward,
                      owner: node.owner,
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "JJR23 · json-logic-js Eligibility Engine",
                      effectiveWindow: "Active Semester · Fortnightly Lock",
                      scopeFilter: "All B.Tech Regular & Lateral Entry Cohorts",
                      rollbackPointer: "rb-att-jjr23",
                      impactSummary: node.summary,
                      outboxEvent: "ATTENDANCE_LOCKED / HALL_TICKET_UNLOCKED",
                      actionLabel: "Open Regulation & Condonation Drafts",
                      onAction: () => navigate("studio", "drafts_lint"),
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {activeDomain === "maps" && activeTab === "map_gatepass" && (
            <div className={`p-5 rounded-xl border ${t.border} ${t.surface} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Map 3 · 5-Step Hostel Gate Pass Authorization Chain &amp; 9:00 PM Curfew Watch</h2>
                  <p className={`text-xs ${t.muted}`}>Sequential chain from Student request through Parent OTP clearance, Warden sign-off, and H0201 biometric verification.</p>
                </div>
                <button
                  onClick={() => {
                    const nextIdx = passChainSteps.findIndex((s) => s.status === "ACTIVE");
                    if (nextIdx >= 0) {
                      setPassChainSteps((prev) =>
                        prev.map((s, idx) =>
                          idx === nextIdx ? { ...s, status: "COMPLETED" } : idx === nextIdx + 1 ? { ...s, status: "ACTIVE" } : s
                        )
                      );
                      toast("Pass Chain Step Signed Off", `Step ${nextIdx + 1} completed.`, "emerald");
                    } else {
                      setPassChainSteps(GATE_PASS_CHAIN_STEPS);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${accent.btn}`}
                >
                  Simulate Next Step Approval
                </button>
              </div>
              <div className="space-y-2.5">
                {passChainSteps.map((st) => (
                  <div
                    key={st.step}
                    onClick={() =>
                      setFieldDetail({
                        label: `Step ${st.step} · ${st.title}`,
                        value: `${st.role} (${st.status})`,
                        lockType: st.status === "COMPLETED" ? "CATALOG_READONLY" : "STEWARD_DRAFT",
                        lockBadge: `Step ${st.step} of 5`,
                        steward: st.role,
                        owner: "CHIEF_WARDEN",
                        custodian: "SYSADMIN",
                        policyVersion: "facilities.config · pass_workflow",
                        effectiveWindow: `SLA Window: ${st.sla}`,
                        scopeFilter: "Residential Hostels (BH-1, BH-2, GH-1, GH-2)",
                        rollbackPointer: "Revocable before GATE_OUT",
                        impactSummary: st.detail,
                        outboxEvent: "PASS_STEP_APPROVED / CURFEW_WATCH_OPENED",
                      })
                    }
                    className={`p-3.5 rounded-xl border cursor-pointer flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      st.status === "COMPLETED"
                        ? darkMode
                          ? "border-emerald-500/35 bg-emerald-500/10"
                          : "border-emerald-200 bg-emerald-50"
                        : st.status === "ACTIVE"
                        ? darkMode
                          ? "border-amber-500/45 bg-amber-500/12"
                          : "border-amber-300 bg-amber-50"
                        : `${t.borderSub} ${t.surfaceAlt} ${t.hover}`
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-700 font-mono text-xs font-bold flex items-center justify-center text-emerald-400">
                        {st.step}
                      </div>
                      <div>
                        <div className="text-xs font-bold">{st.title} <span className="font-mono text-[10px] text-cyan-400">({st.role})</span></div>
                        <div className={`text-[11px] ${t.muted}`}>{st.detail}</div>
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded font-mono text-[10px] border ${badgeCls(st.status === "COMPLETED" ? "emerald" : st.status === "ACTIVE" ? "amber" : "neutral")}`}>
                      {st.status} · {st.sla}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "maps" && activeTab === "map_hierarchy" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold">Map 4 · Administrative &amp; 19-Role Institutional Governance Hierarchy</h2>
                <p className={`text-xs ${t.muted}`}>Press any governance tier node to inspect its exact Steward → Owner → Custodian authority boundary.</p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {HIERARCHY_BRANCHES.map((br) => (
                  <div key={br.branch} className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">{br.branch}</h3>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("neutral")}`}>{br.badge}</span>
                    </div>
                    <div className="space-y-2">
                      {br.nodes.map((nd) => (
                        <PressableReadOnlyField
                          key={nd.role}
                          darkMode={darkMode}
                          compact
                          label={br.badge}
                          value={nd.role}
                          sub={nd.detail}
                          lockType={nd.lockType}
                          onInspect={setFieldDetail}
                          meta={{
                            steward: nd.role,
                            owner: "PRINCIPAL (CAC Chair)",
                            custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                            policyVersion: "catalog.rbac_capabilities · 19 Roles",
                            effectiveWindow: "Active Institutional Tree",
                            scopeFilter: br.branch,
                            rollbackPointer: "Two-Person Quorum on governance_matrix",
                            impactSummary: nd.detail,
                            outboxEvent: "ROLE_ACTION_AUDITED",
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "maps" && activeTab === "map_policy" && (
            <div className={`p-5 rounded-xl border ${t.border} ${t.surface} space-y-4`}>
              <div>
                <h2 className="text-base font-bold">Map 5 · Policy &amp; Annual Rollover Lifecycle State Graph</h2>
                <p className={`text-xs ${t.muted}`}>Every regulation, fee slab, facility rule, and semester rollover traverses this exact 5-step state machine.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {[
                  { st: "1. DRAFT", title: "Steward Draft / Clone", desc: "ADMIN / OIE / CHIEF_WARDEN clones JJR23→JJR27 or edits fee/curfew draft.", lockType: "STEWARD_DRAFT" },
                  { st: "2. POLICY LINTER", title: "Overlap & Gap Check", desc: "Blocks overlapping tstzrange, uncovered cohorts, or dangling roles.", lockType: "HARDWARE_GUARD" },
                  { st: "3. DRY_RUN_VERIFIED", title: "json-logic-js Simulation", desc: "Computes exact student/record deltas before sign-off.", lockType: "STEWARD_DRAFT" },
                  { st: "4. QUORUM SIGN-OFF", title: "StepUpModal Co-Sign", desc: "PRINCIPAL (and SYSADMIN for governance_matrix) signs off.", lockType: "QUORUM_GATE" },
                  { st: "5. ACTIVE + R2", title: "Live + 8-Yr Retention", desc: "Invalidates Redis catalog, keeps rollback_pointer & 8-yr R2 cold archive.", lockType: "PRINCIPAL_LOCK" },
                ].map((s) => (
                  <PressableReadOnlyField
                    key={s.st}
                    darkMode={darkMode}
                    label={s.st}
                    value={s.title}
                    sub={s.desc}
                    lockType={s.lockType}
                    onInspect={setFieldDetail}
                    meta={{
                      steward: "ADMIN / OIE / CHIEF_WARDEN",
                      owner: "PRINCIPAL (CAC Chair)",
                      custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                      policyVersion: "policy_versions State Machine",
                      effectiveWindow: "effective_from → effective_to",
                      scopeFilter: "All Versioned Policy Domains",
                      rollbackPointer: "1-Click rollback_pointer",
                      impactSummary: s.desc,
                      outboxEvent: "POLICY_PUBLISHED / POLICY_ROLLED_BACK",
                      actionLabel: "Open Policy Linter & Dry-Run Drawer",
                      onAction: () => {
                        navigate("studio", "drafts_lint");
                        setDryRunDraft(core.drafts[0]);
                      },
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 3: STEWARD STUDIO & GOVERNANCE                       */}
          {/* ============================================================== */}
          {activeDomain === "studio" && activeTab === "drafts_lint" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {core.drafts.map((d) => (
                  <div key={d.id} className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-emerald-400">{d.id} · {d.version}</span>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(d.status === "DRY_RUN_VERIFIED" ? "emerald" : "amber")}`}>{d.status}</span>
                    </div>
                    <h3 className="text-sm font-semibold">{d.title}</h3>
                    <p className={`text-xs ${t.muted}`}>{d.summary}</p>
                    <button onClick={() => setDryRunDraft(d)} className={`w-full py-2 rounded-lg text-xs font-medium ${accent.btn}`}>
                      Lint &amp; Submit to Principal (Pre-Activation Policy Linter + Dry-Run) →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "studio" && activeTab === "academic_struct" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Branches, Classes &amp; Subject Catalog</h3>
                  <button onClick={() => toast("Promotion Runner Executed", "Evaluated 1,390 students under JJR23 credit & attendance rules.", "cyan")} className={`px-2.5 py-1 rounded text-xs ${accent.btn}`}>Run Promotion</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {branches.map((b) => (
                    <span key={b.code} className={`px-2.5 py-1 rounded-lg border font-mono text-xs ${badgeCls("emerald")}`}>
                      {b.code} ({b.students} stu · HOD: {b.hod.split(" ").slice(-1)[0]})
                    </span>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newBranch.code.trim() || !newBranch.name.trim()) return;
                    setBranches((p) => [...p, { code: newBranch.code.toUpperCase(), name: newBranch.name, active: true, hod: "TBD", students: 60, inside: 48 }]);
                    setNewBranch({ code: "", name: "" });
                    toast("Branch Added", "Registered in academic structure.", "emerald");
                  }}
                  className="flex gap-2"
                >
                  <input value={newBranch.code} onChange={(e) => setNewBranch((p) => ({ ...p, code: e.target.value }))} placeholder="Code (AI&DS)" className={`w-28 px-2.5 py-1.5 rounded-lg border text-xs font-mono ${t.input}`} />
                  <input value={newBranch.name} onChange={(e) => setNewBranch((p) => ({ ...p, name: e.target.value }))} placeholder="Full Branch Name" className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`} />
                  <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>Add</button>
                </form>
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Academic Automation Rule Builder</h3>
                {autoRules.map((r) => (
                  <div key={r.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex items-center justify-between text-xs`}>
                    <div>
                      <div className="font-mono font-semibold text-emerald-400">{r.code}</div>
                      <div className={`text-[10px] font-mono ${t.dim}`}>Trigger: {r.event} · {r.level}</div>
                    </div>
                    <button onClick={() => setAutoRules((p) => p.map((x) => (x.id === r.id ? { ...x, active: !x.active } : x)))} className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(r.active ? "emerald" : "neutral")}`}>
                      {r.active ? "ENABLED" : "PAUSED"}
                    </button>
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRuleCode.trim()) return;
                    setAutoRules((p) => [...p, { id: `AR-${Date.now()}`, code: newRuleCode.toUpperCase(), event: "DEADLINE_BREACH", level: "L2 · Approval", active: true }]);
                    setNewRuleCode("");
                    toast("Automation Rule Created", "Persisted to academic_automation.", "emerald");
                  }}
                  className="flex gap-2"
                >
                  <input value={newRuleCode} onChange={(e) => setNewRuleCode(e.target.value)} placeholder="NEW_AUTOMATION_RULE_CODE…" className={`flex-1 px-2.5 py-1.5 rounded-lg border font-mono text-xs ${t.input}`} />
                  <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>Add Rule</button>
                </form>
              </div>
            </div>
          )}

          {activeDomain === "studio" && activeTab === "rollover_guardrails" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Annual Rollover Staging &amp; Cloudflare R2 Retention Policies</h3>
                <PressableReadOnlyField
                  darkMode={darkMode}
                  label="Two-Tier Cloudflare R2 Persistence (retention_policies)"
                  value="Casual: 30d→1yr R2 | Official: 1yr→8yr R2"
                  sub="Aligned to 8-Year JNTUH Max Degree Window + NAAC/NBA"
                  lockType="PRINCIPAL_LOCK"
                  onInspect={setFieldDetail}
                  meta={{
                    steward: "ADMIN / OIE",
                    owner: "PRINCIPAL (CAC Chair)",
                    custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                    policyVersion: "retention_policies · v2026.1",
                    effectiveWindow: "Permanent Compliance Schedule",
                    scopeFilter: "All Chat Groups, Circulars, Audit Trails & Gate Logs",
                    rollbackPointer: "Encrypted R2 Snapshot Restore",
                    impactSummary: "Casual chat purges 30d after results (1yr encrypted R2); official artifacts remain 1yr hot Postgres + 8yr cold R2.",
                    outboxEvent: "RETENTION_ARCHIVAL_COMPLETED",
                  }}
                />
                <button
                  onClick={() => {
                    setRolloverStaged(true);
                    toast("Annual Rollover Staged", "lifecycle_playbooks + subject_equivalency_maps routed to Principal QuorumGate.", "emerald");
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium ${accent.btn}`}
                >
                  {rolloverStaged ? "Staged in Principal Quorum Queue ✓" : "Stage Sem N → N+1 Annual Rollover"}
                </button>
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Guardrail Lock Matrix (Press Any Lock to Inspect Authority)</h3>
                <PressableReadOnlyField
                  darkMode={darkMode}
                  compact
                  label="Publish Regulation / Fee Slab / Lift Lockdown"
                  value="PRINCIPAL (Two-Person Quorum)"
                  sub="ADMIN drafts & lints; Principal signs via StepUpModal"
                  lockType="PRINCIPAL_LOCK"
                  onInspect={setFieldDetail}
                  meta={{
                    steward: "ADMIN / OIE",
                    owner: "PRINCIPAL",
                    custodian: "SYSADMIN",
                    policyVersion: "governance_matrix v1",
                    effectiveWindow: "Active",
                    scopeFilter: "Academic & Emergency Controls",
                    rollbackPointer: "rb-gov-01",
                    impactSummary: "Separates Steward drafting from Owner publication.",
                    outboxEvent: "QUORUM_REQUIRED",
                  }}
                />
                <PressableReadOnlyField
                  darkMode={darkMode}
                  compact
                  label="1-Click Topology (add_course, add_network, rebuild_hierarchy)"
                  value="SYSADMIN Exclusive (/sysadmin)"
                  sub="Auto-emits TOPOLOGY_MUTATED audit alert to Principal"
                  lockType="SYSADMIN_TOPOLOGY"
                  onInspect={setFieldDetail}
                  meta={{
                    steward: "SYSADMIN",
                    owner: "SYSADMIN (Auto-Alerts PRINCIPAL)",
                    custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                    policyVersion: "governance_matrix v1",
                    effectiveWindow: "Active",
                    scopeFilter: "Campus Topology & Network",
                    rollbackPointer: "Topology Snapshot",
                    impactSummary: "Hard-blocked for ADMIN/STAFF; exclusive to SysAdmin Custodian.",
                    outboxEvent: "TOPOLOGY_MUTATED",
                    actionLabel: "Test Topology Lock in Quorum Modal",
                    onAction: () => runHarnessMutation("topology_lock"),
                  }}
                />
                <PressableReadOnlyField
                  darkMode={darkMode}
                  compact
                  label="Immutable Meta-Rule (Edit governance_matrix)"
                  value="PRINCIPAL + SYSADMIN Co-Sign Mandatory"
                  sub="Cannot downgrade step_up_quorum to telegram_1click solo"
                  lockType="QUORUM_GATE"
                  onInspect={setFieldDetail}
                  meta={{
                    steward: "PRINCIPAL or SYSADMIN",
                    owner: "PRINCIPAL + SYSADMIN (Dual Quorum)",
                    custodian: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                    policyVersion: "Immutable Constitutional Meta-Rule",
                    effectiveWindow: "Permanent",
                    scopeFilter: "governance_matrix table",
                    rollbackPointer: "Non-bypassable",
                    impactSummary: "Prevents any single role from silently disabling security or quorum controls.",
                    outboxEvent: "META_RULE_COSIGN_REQUESTED",
                  }}
                />
              </div>
            </div>
          )}

          {activeDomain === "studio" && activeTab === "workflows_kb" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">RAG Knowledge Base Document Ingestor (/api/admin/kb/documents)</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!kbTitle.trim()) return;
                    setKbDocs((p) => [{ id: `KB-${Date.now()}`, title: kbTitle.trim(), chunks: 16, roles: "ALL_CAMPUS_ROLES" }, ...p]);
                    setKbTitle("");
                    toast("KB Document Embedded", "Chunked & indexed into pgvector knowledge_chunks.", "emerald");
                  }}
                  className="flex gap-2"
                >
                  <input value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder="Ingest policy / SOP title into RAG KB…" className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${t.input}`} />
                  <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>Ingest</button>
                </form>
                {kbDocs.map((doc) => (
                  <div key={doc.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs`}>
                    <div><div className="font-medium">{doc.title}</div><div className={`text-[10px] font-mono ${t.dim}`}>Scope: {doc.roles}</div></div>
                    <span className="font-mono text-emerald-400">{doc.chunks} chunks</span>
                  </div>
                ))}
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Statutory Anti-Ragging &amp; Permission Policies</h3>
                <div className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex items-center justify-between text-xs`}>
                  <div>
                    <div className="font-semibold">UGC Anti-Ragging Helpline 1800-180-5522 Auto-Dispatch</div>
                    <div className={`text-[10px] ${t.dim}`}>Bypasses intermediate queues directly to Principal + Squad</div>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono">
                    <input type="number" value={antiRagSla} onChange={(e) => setAntiRagSla(Number(e.target.value) || 1)} className={`w-12 px-2 py-1 rounded border text-xs ${t.input}`} />
                    <span>h SLA</span>
                  </div>
                </div>
                <PressableReadOnlyField
                  darkMode={darkMode}
                  compact
                  label="Permission Workflow Chains"
                  value="DAY_OUTING · HOME_PASS · MEDICAL · OD_EVENT · BONAFIDE_TC"
                  sub="Driven by catalog.form_schemas + routing_policies"
                  lockType="CATALOG_READONLY"
                  onInspect={setFieldDetail}
                  meta={{
                    steward: "ADMIN / CHIEF_WARDEN",
                    owner: "PRINCIPAL / VICE_PRINCIPAL",
                    custodian: "SYSADMIN",
                    policyVersion: "form_schemas v2026.11",
                    effectiveWindow: "Active",
                    scopeFilter: "All Student & Staff Pass Requests",
                    rollbackPointer: "Schema Version History",
                    impactSummary: "Zero-deploy JSON Schema forms rendered dynamically on mobile and web.",
                    outboxEvent: "FORM_SUBMITTED",
                  }}
                />
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 4: IDENTITY & PEOPLE DIRECTORY                       */}
          {/* ============================================================== */}
          {activeDomain === "people" && activeTab === "students" && (
            <div className="space-y-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <div className="flex flex-wrap items-center gap-2">
                  <input value={stuQuery} onChange={(e) => setStuQuery(e.target.value)} placeholder="Search roll (yyJJVVBBNN) or name…" className={`px-3 py-1.5 rounded-lg border text-xs w-52 ${t.input}`} />
                  <select value={stuDept} onChange={(e) => setStuDept(e.target.value)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`}>
                    <option value="ALL">All Branches</option>
                    {branches.map((b) => <option key={b.code} value={b.code}>{b.code}</option>)}
                  </select>
                  <select value={stuRes} onChange={(e) => setStuRes(e.target.value)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`}>
                    <option value="ALL">Hostellers + Day Scholars</option>
                    <option value="H">Hostellers</option>
                    <option value="D">Day Scholars</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b ${t.border} ${t.dim}`}>
                        <th className="py-2">Student &amp; Roll</th>
                        <th className="py-2">Branch / Year</th>
                        <th className="py-2">Residency</th>
                        <th className="py-2">Presence</th>
                        <th className="py-2 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${t.borderSub}`}>
                      {students
                        .filter((s) => (stuDept === "ALL" || s.dept === stuDept) && (stuRes === "ALL" || (stuRes === "H" ? s.isHosteller : !s.isHosteller)) && (!stuQuery || s.name.toLowerCase().includes(stuQuery.toLowerCase()) || s.roll.toLowerCase().includes(stuQuery.toLowerCase())))
                        .map((s) => (
                          <tr
                            key={s.id}
                            onClick={() =>
                              setInspector({
                                kind: "Student (/admin/students/[id])",
                                title: s.name,
                                subtitle: `${s.roll} · ${s.dept} Year ${s.year}-${s.section}`,
                                kv: { RollParser: `Batch 20${s.roll.slice(0, 2)} · College JJ · ${s.dept}`, Email: s.email, Residency: s.isHosteller ? `${s.hostelBlock} #${s.room}` : "Day Scholar", Guardian: s.guardian, ConductFlag: s.flag.toUpperCase() },
                                timeline: [
                                  { label: "Live Occupancy", time: "Now", detail: s.onCampus ? "INSIDE Campus" : "OUTSIDE Campus", tone: s.onCampus ? "ok" : "neutral" },
                                  { label: "Gate Scan", time: "Today 08:54 IST", detail: "MAIN-G1 H0201 Biometric Verified", tone: "ok" },
                                ],
                              })
                            }
                            className={`cursor-pointer ${t.hover}`}
                          >
                            <td className="py-2.5"><div className="font-medium">{s.name}</div><div className="font-mono text-[10px] text-zinc-500">{s.roll}</div></td>
                            <td className="py-2.5 font-mono">{s.dept} · Y{s.year}-{s.section}</td>
                            <td className="py-2.5">{s.isHosteller ? `${s.hostelBlock} #${s.room}` : "Day Scholar"}</td>
                            <td className="py-2.5"><span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(s.onCampus ? "emerald" : "neutral")}`}>{s.onCampus ? "INSIDE" : "OUTSIDE"}</span></td>
                            <td className="py-2.5 text-right"><ChevronRight className="w-4 h-4 inline opacity-50" /></td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bulk CSV Validate -> Preview -> Commit */}
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Two-Phase CSV Bulk Student Import (Validate → Preview → Commit)</h3>
                <textarea rows={3} value={csvInput} onChange={(e) => { setCsvInput(e.target.value); setCsvValidation(null); }} className={`w-full p-2.5 rounded-lg border font-mono text-xs ${t.input}`} />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const lines = csvInput.trim().split("\n").slice(1);
                      const existing = new Set(students.map((s) => s.roll));
                      const valid = [];
                      const skipped = [];
                      lines.forEach((ln, i) => {
                        const [roll, name, email, dept, yr, hostel] = ln.split(",").map((x) => (x || "").trim());
                        if (existing.has(roll)) skipped.push(`Row ${i + 2}: ${roll} already exists (roll immutable — skipped)`);
                        else if (roll && name) valid.push({ roll, name, email, dept: dept || "CSE", year: Number(yr) || 1, hostel });
                      });
                      setCsvValidation({ valid, skipped });
                      toast("Dry-Run Validated", `${valid.length} valid · ${skipped.length} skipped.`, "cyan");
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs ${t.border} ${t.hover}`}
                  >
                    1. Validate CSV
                  </button>
                  {csvValidation && (
                    <button
                      onClick={() => {
                        const added = csvValidation.valid.map((v, i) => ({
                          id: `ST-IMP-${Date.now()}-${i}`, roll: v.roll, name: v.name, email: v.email, phone: "9000000000", dept: v.dept, year: v.year, section: "A", status: "ACTIVE", isHosteller: !!v.hostel, hostelBlock: v.hostel || null, room: "101", gender: "Female", onCampus: false, flag: "clear", guardian: "Pending",
                        }));
                        setStudents((p) => [...added, ...p]);
                        setCsvValidation(null);
                        toast("Committed", `${added.length} students provisioned with one-shot enrollment codes.`, "emerald");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${accent.btn}`}
                    >
                      2. Commit {csvValidation.valid.length} Valid Rows
                    </button>
                  )}
                </div>
                {csvValidation && (
                  <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} font-mono text-xs space-y-1`}>
                    <div className="text-emerald-400">✓ Valid: {csvValidation.valid.length}</div>
                    {csvValidation.skipped.map((sk, i) => <div key={i} className="text-amber-400">⚠ {sk}</div>)}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeDomain === "people" && activeTab === "faculty_staff" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3 overflow-x-auto`}>
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-semibold">Faculty (30-Day Heatmap &amp; Assignments) &amp; Counter Staff Roster</h3>
                <button onClick={() => exportCsv("faculty-hours.csv", "Name,Dept,Hours\n" + INITIAL_FACULTY.map((f) => `${f.name},${f.dept},${f.hours}`).join("\n"))} className={`px-2.5 py-1 rounded-lg border text-xs ${t.border} ${t.hover}`}>Export CSV</button>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b ${t.border} ${t.dim}`}>
                    <th className="py-2">Faculty Member</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Monthly Hours</th>
                    <th className="py-2">Next Class</th>
                    <th className="py-2 text-right">30-Day Heatmap</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${t.borderSub}`}>
                  {INITIAL_FACULTY.map((f) => (
                    <tr
                      key={f.id}
                      onClick={() =>
                        setInspector({
                          kind: "Faculty (/admin/faculty/[id])",
                          title: f.name,
                          subtitle: `${f.dept} · ${f.designation}`,
                          kv: { Status: f.status, MonthlyHours: `${f.hours}h (Last mo: ${f.lastMonth}h)`, LateCount: f.late, NextClass: f.nextClass },
                          heatmap30: f.heatmap,
                          timeline: [{ label: "Today Gate IN", time: "08:52 IST", detail: "MAIN-G1 Biometric", tone: "ok" }],
                        })
                      }
                      className={`cursor-pointer ${t.hover}`}
                    >
                      <td className="py-2.5"><div className="font-medium">{f.name}</div><div className={`text-[10px] ${t.dim}`}>{f.dept} · {f.designation}</div></td>
                      <td className="py-2.5"><span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(f.status === "INSIDE" ? "emerald" : f.status === "ABSENT" ? "crimson" : "amber")}`}>{f.status}</span></td>
                      <td className="py-2.5 font-mono">{f.hours}h</td>
                      <td className="py-2.5 font-mono text-[11px]">{f.nextClass}</td>
                      <td className="py-2.5 text-right font-mono text-emerald-400">Open 30d Heatmap →</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeDomain === "people" && activeTab === "workers_reps" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Workers &amp; Block Shift Tracker</h3>
                {[
                  { code: "EMP-1084", name: "Ramesh Goud (Electrical)", block: "BH-1 · 184h (+12 OT)", status: "ON_SHIFT" },
                  { code: "EMP-1091", name: "Lakshmi Bai (Housekeeping)", block: "Academic · 176h (+6 OT)", status: "ON_SHIFT" },
                  { code: "EMP-1102", name: "Suresh Naik (Plumbing)", block: "GH-1 · 162h (+4 OT)", status: "ON_SHIFT" },
                ].map((w) => (
                  <div key={w.code} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div><div className="font-medium">{w.name}</div><div className={`text-[10px] font-mono ${t.dim}`}>{w.code} · {w.block}</div></div>
                    <span className={`px-2 py-0.5 rounded font-mono text-[9px] border ${badgeCls("emerald")}`}>{w.status}</span>
                  </div>
                ))}
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Parents &amp; Deprovisioned Alumni</h3>
                {students.slice(0, 2).map((s) => (
                  <div key={s.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between`}>
                    <span><strong>{s.guardian}</strong> (Parent of {s.roll})</span>
                    <span className="font-mono text-[10px] text-emerald-400">OTP Linked</span>
                  </div>
                ))}
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between`}>
                  <span><strong>Divya Tejaswini</strong> (20JJ1A0512 · CSE)</span>
                  <span className={`px-1.5 py-0.5 rounded font-mono text-[9px] border ${badgeCls("neutral")}`}>DEPROVISIONED</span>
                </div>
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Student Representatives (CR / GR)</h3>
                {studentReps.map((r) => (
                  <div key={r.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div><div className="font-medium">{r.name} ({r.roll})</div><div className={`text-[10px] ${t.dim}`}>{r.scope}</div></div>
                    <button onClick={() => setStudentReps((p) => p.filter((x) => x.id !== r.id))} className="text-rose-400 text-[11px]">Revoke</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "people" && activeTab === "users_roles" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Conduct FlagManager &amp; Mobile Enrollment Codes</h3>
                <div className="flex gap-2">
                  <select value={flagTarget} onChange={(e) => setFlagTarget(e.target.value)} className={`px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`}>
                    {students.map((s) => <option key={s.roll} value={s.roll}>{s.name} ({s.roll})</option>)}
                  </select>
                  <input value={flagReason} onChange={(e) => setFlagReason(e.target.value)} placeholder="Audit reason…" className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`} />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {["clear", "watch", "warning", "suspicious"].map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => {
                        setStudents((p) => p.map((s) => (s.roll === flagTarget ? { ...s, flag: lvl } : s)));
                        toast("Conduct Flag Updated", `${flagTarget} → ${lvl.toUpperCase()}`, lvl === "clear" ? "emerald" : "amber");
                      }}
                      className={`px-2.5 py-1 rounded font-mono text-[10px] uppercase border ${badgeCls(lvl === "clear" ? "emerald" : "amber")}`}
                    >
                      Set {lvl}
                    </button>
                  ))}
                  <button
                    onClick={() => toast("Mobile Enrollment Code Issued", `8-char unambiguous code generated (15m TTL) for ${flagTarget}.`, "cyan")}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${accent.btn}`}
                  >
                    + Issue 15m Enrollment Code
                  </button>
                </div>
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Live Active Sessions &amp; Force-Revoke</h3>
                  <button onClick={() => toast("Step-Up Required", "Fleet-wide revoke-all requires second sysadmin co-sign.", "amber")} className="text-[11px] font-mono text-rose-400">Step-Up Revoke-All</button>
                </div>
                {sessions.map((ses) => (
                  <div key={ses.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs`}>
                    <div><div className="font-medium">{ses.user} <span className="font-mono text-[10px] text-emerald-400">({ses.role})</span></div><div className={`text-[10px] font-mono ${t.dim}`}>{ses.ip} · {ses.agent} · {ses.lastActive}</div></div>
                    <button onClick={() => { setSessions((p) => p.filter((x) => x.id !== ses.id)); toast("Session Force-Revoked", `Bumped session_version for ${ses.user}.`, "amber"); }} className="text-rose-400 text-[11px]">Revoke</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 5: GATES, SECURITY & LOCKDOWN                        */}
          {/* ============================================================== */}
          {activeDomain === "gates" && activeTab === "gates_devices" && (
            <div className="space-y-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <div className="text-xs font-semibold">Campus Gate Operations Mode &amp; 9:00 PM Girls Hostel Curfew</div>
                  <div className={`text-[11px] ${t.dim}`}>H0201 biometric + QR/Face verification · 300s duplicate scan debounce</div>
                </div>
                <div className="flex gap-1.5">
                  {["OPEN", "CURFEW", "MAINTENANCE"].map((m) => (
                    <button
                      key={m}
                      onClick={() => { setCore((p) => ({ ...p, gateMode: m })); fetch("/api/admin/lockdown", { method: "POST", headers: { "Content-Type": "application/json", ...getAuthHeaders() }, body: JSON.stringify({ scope_type: "campus", target_values: ["ALL_GATES"], direction: m === "CURFEW" ? "EXIT_ONLY" : "BOTH", status: "ACTIVE", public_message: `Gate mode set to ${m}`, evacuation: false }) }).catch(() => {}); toast("Gate Mode Updated", `Campus gates set to ${m}.`, m === "OPEN" ? "emerald" : "amber"); }}
                      className={`px-3 py-1.5 rounded-lg font-mono text-xs border ${core.gateMode === m ? badgeCls(m === "OPEN" ? "emerald" : m === "CURFEW" ? "amber" : "crimson") : t.pill}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {gates.map((g) => (
                  <div key={g.id} className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold">{g.name}</div>
                        <div className={`text-[11px] font-mono ${t.dim}`}>{g.code} · {g.location} · Geofence {g.radius}m</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(g.isOnline ? "emerald" : "crimson")}`}>{g.isOnline ? "ONLINE" : "OFFLINE"}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
                      <div className={`p-2 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>Scans</div><div className="font-bold">{g.scans}</div></div>
                      <div className={`p-2 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>IN / OUT</div><div className="font-bold text-emerald-400">{g.entries}/{g.exits}</div></div>
                      <div className={`p-2 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>Peak</div><div className="font-bold">{g.peakHour}</div></div>
                    </div>
                    <div className={`text-[11px] ${t.muted}`}>{g.operator}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "gates" && activeTab === "passes_visitors" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Gate Passes Queue</h3>
                {passes.map((ps) => (
                  <div key={ps.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div><div className="font-medium">{ps.name} ({ps.roll})</div><div className={`text-[10px] font-mono ${t.dim}`}>{ps.type} · Exp {ps.expires}</div></div>
                    <button onClick={() => { setPasses((p) => p.filter((x) => x.id !== ps.id)); toast("Pass Revoked", ps.id, "amber"); }} className="text-rose-400 text-[11px]">Revoke</button>
                  </div>
                ))}
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Live Visitor Check-In / Out</h3>
                {visitors.map((v) => (
                  <div key={v.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div><div className="font-medium">{v.name}</div><div className={`text-[10px] ${t.dim}`}>Host: {v.host}</div></div>
                    <span className={`px-2 py-0.5 rounded font-mono text-[9px] border ${badgeCls("emerald")}`}>{v.status}</span>
                  </div>
                ))}
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Flagged / Manual / Denied Scan Exceptions</h3>
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs`}>
                  <div className="font-medium">Aarav Reddy (23JJ1A0501) <span className={`ml-1 px-1.5 py-0.5 rounded font-mono text-[9px] border ${badgeCls("amber")}`}>MANUAL</span></div>
                  <div className={`text-[10px] ${t.dim}`}>G-01 · Tailgated behind bus; operator manual override</div>
                </div>
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs`}>
                  <div className="font-medium">Sneha Kulkarni (22JJ1A0419) <span className={`ml-1 px-1.5 py-0.5 rounded font-mono text-[9px] border ${badgeCls("crimson")}`}>DENIED</span></div>
                  <div className={`text-[10px] ${t.dim}`}>G-02 · Missing Parent Step-2 Consent</div>
                </div>
              </div>
            </div>
          )}

          {activeDomain === "gates" && activeTab === "lockdown_twin" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className={`lg:col-span-2 p-4 rounded-xl border ${t.border} ${t.surface} space-y-2`}>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-sm font-semibold">
                      {roleLens === "STAFF" ? "Campus Static Wayfinding Map (STAFF Lens)" : "Live Campus Digital Twin & Spatial Telemetry"}
                    </h3>
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(roleLens === "STAFF" ? "amber" : "emerald")}`}>
                      {roleLens === "STAFF" ? "Static Desk Map (Zero Live Tracking)" : "Live Occupancy + 1h Forecast"}
                    </span>
                  </div>
                  <svg viewBox="0 0 500 206" className="w-full h-auto">
                    <rect width="500" height="206" rx="10" fill={darkMode ? "#0b0b0f" : "#f1f5f9"} />
                    <path d="M 10 104 L 490 104 M 178 12 L 178 194 M 346 12 L 346 194" stroke={darkMode ? "#27272a" : "#cbd5e1"} strokeWidth="5" />
                    {DIGITAL_TWIN_ZONES.map((z) => {
                      const pct = Math.round((z.occupancy / z.capacity) * 100);
                      const col = roleLens === "STAFF" ? "#06b6d4" : pct >= 85 ? "#f43f5e" : pct >= 65 ? "#f59e0b" : "#10b981";
                      const sel = selectedZone.id === z.id;
                      return (
                        <g key={z.id} onClick={() => setSelectedZone(z)} className="cursor-pointer">
                          <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="8" fill={col} fillOpacity={sel ? 0.3 : 0.15} stroke={col} strokeWidth={sel ? 2.4 : 1.2} />
                          <text x={z.x + z.w / 2} y={z.y + 28} textAnchor="middle" fill={darkMode ? "#f4f4f5" : "#0f172a"} fontSize="10" fontWeight="700">{z.name}</text>
                          <text x={z.x + z.w / 2} y={z.y + 46} textAnchor="middle" fill={col} fontSize="10.5" fontFamily="monospace" fontWeight="700">
                            {roleLens === "STAFF" ? `Cap: ${z.capacity} seats` : `${z.occupancy}/${z.capacity} (${pct}%)`}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Rule-Based Lockdown Command */}
                <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                  <h3 className="text-sm font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-rose-400" /> Rule-Based Lockdown Engine</h3>
                  {core.lockdowns.map((lk) => (
                    <div key={lk.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs space-y-1.5`}>
                      <div className="flex justify-between font-mono font-bold">
                        <span>{lk.id} · {lk.target}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] border ${badgeCls(lk.status === "ACTIVE" ? "crimson" : "amber")}`}>{lk.status}</span>
                      </div>
                      <p className={t.muted}>{lk.message}</p>
                      <div className="flex justify-between items-center pt-1 font-mono text-[10px]">
                        <span>{lk.inside} IN / {lk.outside} OUT</span>
                        <button
                          onClick={() =>
                            setFieldDetail({
                              label: `Lockdown Lift Authority (${lk.id})`,
                              value: "Locked · Principal / Delegated VP / SysAdmin Break-Glass",
                              lockType: "QUORUM_GATE",
                              lockBadge: "Two-Person Sign-Off",
                              steward: "ADMIN / SUPERVISOR (Initiate Only)",
                              owner: "PRINCIPAL (Exclusive Lift Authority)",
                              custodian: "SYSADMIN (Break-Glass Audit)",
                              policyVersion: "lockdown_rules v2",
                              effectiveWindow: `Expires: ${lk.expires}`,
                              scopeFilter: `${lk.scope}: ${lk.target} (${lk.direction})`,
                              rollbackPointer: "Principal StepUpModal Lift",
                              impactSummary: "Admin & Supervisor can initiate scoped holds, but lifting an active lockdown is strictly Principal-only with mandatory lift_reason.",
                              outboxEvent: "LOCKDOWN_BLOCKED / LOCKDOWN_LIFTED",
                            })
                          }
                          className="px-2 py-0.5 rounded border border-rose-500/35 bg-rose-500/10 text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" /> Lift Principal-Only (Details)
                        </button>
                      </div>
                    </div>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const isCampus = lkdForm.scope === "campus";
                      setCore((p) => ({
                        ...p,
                        lockdowns: [
                          { id: `LKD-${202 + p.lockdowns.length}`, scope: lkdForm.scope, target: isCampus ? "ALL_GATES" : lkdForm.target, direction: lkdForm.direction, status: isCampus ? "PENDING_PRINCIPAL" : "ACTIVE", expires: isCampus ? "Two-Person Co-Sign" : lkdForm.expires, evacuation: false, message: lkdForm.message || "Admin initiated hold.", inside: 256, outside: 44 },
                          ...p.lockdowns,
                        ],
                      }));
                      setLkdForm((f) => ({ ...f, message: "" }));
                      toast(isCampus ? "Parked for Principal Co-Sign" : "Scoped Hold Active", "LOCKDOWN_BLOCKED telemetry armed.", isCampus ? "amber" : "crimson");
                    }}
                    className="space-y-2 pt-1"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <select value={lkdForm.scope} onChange={(e) => setLkdForm((p) => ({ ...p, scope: e.target.value }))} className={`px-2 py-1 rounded border text-xs ${t.input}`}>
                        <option value="hostel_block">hostel_block</option>
                        <option value="campus">campus (Co-Sign)</option>
                        <option value="gate">gate</option>
                      </select>
                      <input value={lkdForm.target} onChange={(e) => setLkdForm((p) => ({ ...p, target: e.target.value }))} placeholder="Target" className={`px-2 py-1 rounded border text-xs ${t.input}`} />
                    </div>
                    <input value={lkdForm.message} onChange={(e) => setLkdForm((p) => ({ ...p, message: e.target.value }))} placeholder="Desk restriction message…" className={`w-full px-2.5 py-1 rounded border text-xs ${t.input}`} />
                    <button type="submit" className="w-full py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white">
                      Initiate Lockdown Rule
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {activeDomain === "gates" && activeTab === "attendance" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
              <div className="flex justify-between items-center flex-wrap gap-2">
                <h3 className="text-sm font-semibold">Daily Gate Attendance &amp; Bulk CSV Import</h3>
                <button onClick={() => toast("Bulk Attendance Imported", "48 records imported (existing roll+date never overwritten).", "emerald")} className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>+ Bulk Attendance CSV</button>
              </div>
              <table className="w-full text-left text-xs">
                <thead><tr className={`border-b ${t.border} ${t.dim}`}><th className="py-2">Student</th><th className="py-2">First IN</th><th className="py-2">Last OUT</th><th className="py-2 text-right">Status</th></tr></thead>
                <tbody className={`divide-y ${t.borderSub}`}>
                  {[
                    { r: "23JJ1A0501", n: "Aarav Reddy", inT: "08:54 IST", outT: "13:48 IST", st: "present" },
                    { r: "22JJ1A0419", n: "Sneha Kulkarni", inT: "09:24 IST", outT: "—", st: "late" },
                    { r: "24JJ1A0512", n: "Pranavi Rao", inT: "08:42 IST", outT: "—", st: "present" },
                    { r: "22JJ1A0314", n: "Akhil Goud", inT: "—", outT: "—", st: "absent" },
                  ].map((row) => (
                    <tr key={row.r} className={t.hover}>
                      <td className="py-2">{row.n} <span className="font-mono text-[10px] text-zinc-500">({row.r})</span></td>
                      <td className="py-2 font-mono">{row.inT}</td>
                      <td className="py-2 font-mono">{row.outT}</td>
                      <td className="py-2 text-right"><span className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase border ${badgeCls(row.st === "present" ? "emerald" : row.st === "late" ? "amber" : "crimson")}`}>{row.st}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 6: CAMPUS OPERATIONS & WELFARE                       */}
          {/* ============================================================== */}
          {activeDomain === "campus" && activeTab === "mess_events" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Mess Operations &amp; 3+ Day Rebate Exclusions</h3>
                  <button onClick={() => { setMessFinalized(true); toast("Mess Day Finalized", "Tokens locked + MESS_FINAL_COUNT audited.", "emerald"); }} className={`px-3 py-1 rounded-lg text-xs ${accent.btn}`}>
                    {messFinalized ? "Tokens Locked ✓" : "Finalize Headcount (mess-finalize)"}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
                  <div className={`p-2.5 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>Breakfast</div><div className="font-bold">842</div></div>
                  <div className={`p-2.5 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>Lunch</div><div className="font-bold text-emerald-400">918</div></div>
                  <div className={`p-2.5 rounded-lg ${t.surfaceAlt}`}><div className={`text-[10px] ${t.dim}`}>3+ Day Rebates</div><div className="font-bold text-amber-400">64 excl.</div></div>
                </div>
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Campus Events &amp; Registrations</h3>
                <div className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                  <div><div className="font-semibold">Jagtial Spark 2026 National Hackathon</div><div className={`text-[10px] ${t.dim}`}>Auditorium · Dec 12</div></div>
                  <span className="font-mono text-emerald-400">284 / 300</span>
                </div>
                <div className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                  <div><div className="font-semibold">IEEE Embedded Systems Workshop</div><div className={`text-[10px] ${t.dim}`}>ECE Seminar Hall · Dec 06</div></div>
                  <span className="font-mono text-cyan-400">112 / 120</span>
                </div>
              </div>
            </div>
          )}

          {activeDomain === "campus" && activeTab === "comms_sms" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Operational Announcements Manager</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!annTitle.trim()) return;
                    setAnnouncements((p) => [{ id: `ANN-${Date.now()}`, title: annTitle.trim(), audience: "ALL", published: true }, ...p]);
                    setAnnTitle("");
                    // Wire to real endpoint (fire-and-forget; UI already optimistic).
                    fetch("/api/admin/announcements", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
                      body: JSON.stringify({ title: annTitle.trim(), audience: "all", publishNow: true }),
                    }).catch(() => {});
                    toast("Announcement Published", "Live on student & faculty portals.", "emerald");
                  }}
                  className="flex gap-2"
                >
                  <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="New announcement title…" className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`} />
                  <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>Publish</button>
                </form>
                {announcements.map((a) => (
                  <div key={a.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs`}>
                    <span>{a.title} <span className={`font-mono text-[10px] ${t.dim}`}>({a.audience})</span></span>
                    <span className={`px-2 py-0.5 rounded font-mono text-[9px] border ${badgeCls("emerald")}`}>LIVE</span>
                  </div>
                ))}
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">DLT SMS Composer &amp; Queue Monitor</h3>
                <div className="flex gap-2">
                  <select value={smsSegment} onChange={(e) => setSmsSegment(e.target.value)} className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${t.input}`}>
                    <option value="all_parents">all_parents (1,390)</option>
                    <option value="hostellers">hostellers (898)</option>
                    <option value="day_scholars">day_scholars (492)</option>
                  </select>
                  <button
                    onClick={() => {
                      setSmsQueue((p) => [{ id: `SMS-${Date.now()}`, phone: `Segment: ${smsSegment}`, template: "JJR23_NOTICE", status: "QUEUED", cost: "₹0.18/sms" }, ...p]);
                      fetch("/api/admin/sms/compose", { method: "POST", headers: { "Content-Type": "application/json", ...getAuthHeaders() }, body: JSON.stringify({ segment: smsSegment, templateCode: "JJR23_NOTICE" }) }).catch(() => {});
                      toast("DLT SMS Enqueued", `Dispatched to ${smsSegment}.`, "emerald");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}
                  >
                    Enqueue SMS
                  </button>
                </div>
                {smsQueue.map((s) => (
                  <div key={s.id} className={`p-2 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs font-mono`}>
                    <span>{s.phone} · {s.template}</span>
                    {s.status === "FAILED" ? (
                      <button onClick={() => setSmsQueue((p) => p.map((x) => (x.id === s.id ? { ...x, status: "DELIVERED" } : x)))} className="text-rose-400 underline">Retry</button>
                    ) : (
                      <span className="text-emerald-400">{s.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "campus" && activeTab === "cases_complaints" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Institutional Cases &amp; Statutory Complaint Chains (ICC Bypass)</h3>
                {complaintCats.map((c) => (
                  <div key={c.code} className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div>
                      <div className="font-semibold">{c.label} <span className="font-mono text-[10px] text-emerald-400">({c.sla} SLA)</span></div>
                      <div className={`text-[10px] font-mono ${t.dim}`}>Owner: {c.owner} {c.iccBypass ? "· ICC/Principal Direct Bypass" : ""}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded font-mono text-[9px] border ${badgeCls("emerald")}`}>ACTIVE</span>
                  </div>
                ))}
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Helpdesk Support Tickets</h3>
                {supportTickets.map((tk) => (
                  <div key={tk.id} className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs flex justify-between items-center`}>
                    <div><div className="font-medium">{tk.subject}</div><div className={`text-[10px] ${t.dim}`}>{tk.id} · {tk.user} ({tk.category})</div></div>
                    <button onClick={() => { setSupportTickets((p) => p.map((x) => (x.id === tk.id ? { ...x, status: "RESOLVED" } : x))); toast("Ticket Closed", tk.id, "emerald"); }} className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls(tk.status === "RESOLVED" ? "emerald" : "amber")}`}>
                      {tk.status}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "campus" && activeTab === "sustainability" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { l: "LED Lighting Coverage", v: "96.4%" },
                { l: "Solar Roof Generation", v: "412 kWh/d" },
                { l: "Paperless Circulars Saved", v: "48,200 sheets" },
                { l: "Campus Green Canopy", v: "62.8%" },
              ].map((m, i) => (
                <div key={i} className={`p-4 rounded-xl border ${t.border} ${t.surface}`}>
                  <div className={`text-[11px] ${t.dim}`}>{m.l}</div>
                  <div className="text-xl font-bold font-mono text-emerald-400 mt-1">{m.v}</div>
                </div>
              ))}
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 7: ANALYTICS, REPORTS & AUDIT                        */}
          {/* ============================================================== */}
          {activeDomain === "analytics" && activeTab === "analytics_suite" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5 flex-wrap">
                  {["Traffic", "Occupancy", "Users Engagement", "Predictive AI & Anomalies", "Sustainability", "Advanced Sankey"].map((mod) => (
                    <button key={mod} onClick={() => setAnalyticsModule(mod)} className={`px-2.5 py-1 rounded-lg text-xs border ${analyticsModule === mod ? t.pillActive : t.pill}`}>
                      {mod}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`inline-flex p-0.5 rounded-lg border ${t.border} ${t.surfaceAlt}`}>
                    {CHART_TYPES.map((ct) => (
                      <button key={ct.id} onClick={() => setChartType(ct.id)} className={`px-2 py-0.5 rounded text-[10px] font-mono ${chartType === ct.id ? t.pillActive : t.muted}`}>
                        {ct.label}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => exportCsv(`${analyticsModule.toLowerCase()}.csv`, "Date,Entries,Exits,Occupancy\n" + TRAFFIC_SERIES.map((d) => `${d.label},${d.entries},${d.exits},${d.occupancy}`).join("\n"))} className={`px-2.5 py-1 rounded-lg border text-xs ${t.border} ${t.hover}`}>CSV</button>
                </div>
              </div>
              <SvgChart
                type={chartType}
                data={TRAFFIC_SERIES}
                series={[
                  { key: "entries", label: "Gate Entries", color: accent.hex },
                  { key: "exits", label: "Gate Exits", color: "#06b6d4" },
                ]}
                darkMode={darkMode}
                height={220}
              />
            </div>
          )}

          {activeDomain === "analytics" && activeTab === "reports" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
              <div className="flex justify-between items-center flex-wrap gap-2">
                <h3 className="text-sm font-semibold">Scheduled &amp; On-Demand Snapshot Reports</h3>
                <div className="flex gap-1.5">
                  {["Daily", "Weekly", "Monthly"].map((tp) => (
                    <button
                      key={tp}
                      onClick={() => {
                        setReports((p) => [{ id: `RPT-${Date.now()}`, title: `${tp} Institutional Operations Snapshot`, type: tp, at: "Just now" }, ...p]);
                        toast(`${tp} Report Generated`, "Snapshot persisted with live KPIs.", "emerald");
                      }}
                      className={`px-3 py-1 rounded-lg text-xs ${accent.btn}`}
                    >
                      + {tp}
                    </button>
                  ))}
                </div>
              </div>
              {reports.map((r) => (
                <div key={r.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs`}>
                  <span><strong>{r.title}</strong> · <span className="font-mono text-[10px] text-zinc-500">{r.at}</span></span>
                  <button onClick={() => exportCsv(`${r.type.toLowerCase()}-report.csv`, "Metric,Value\nActiveStudents,1390\nHostelBeds,1200")} className={`px-2.5 py-1 rounded border text-[11px] ${t.border} ${t.hover}`}>Download CSV</button>
                </div>
              ))}
            </div>
          )}

          {activeDomain === "analytics" && activeTab === "audit_trail" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div className="flex gap-1.5">
                  <button onClick={() => setAuditScope("campus")} className={`px-3 py-1 rounded-lg text-xs border ${auditScope === "campus" ? t.pillActive : t.pill}`}>scope=campus (Infra-Noise Filtered)</button>
                  <button onClick={() => setAuditScope("all")} className={`px-3 py-1 rounded-lg text-xs border ${auditScope === "all" ? t.pillActive : t.pill}`}>scope=all (Full SysAdmin Trail)</button>
                </div>
                <button onClick={() => exportCsv("audit-trail.csv", "ID,Action,User,Time\n" + auditLogs.map((a) => `${a.id},${a.action},${a.user},${a.time}`).join("\n"))} className={`px-2.5 py-1 rounded-lg border text-xs ${t.border} ${t.hover}`}>Export CSV</button>
              </div>
              {auditLogs
                .filter((a) => auditScope === "all" || a.scope === "campus")
                .map((a) => (
                  <div
                    key={a.id}
                    onClick={() =>
                      setInspector({
                        kind: "Immutable Audit Diff",
                        title: a.action,
                        subtitle: `${a.user} (${a.role}) · ${a.time}`,
                        kv: { AuditID: a.id, Scope: a.scope, Details: a.details },
                        timeline: [
                          { label: "Before", time: a.time, detail: a.before, tone: "neutral" },
                          { label: "After", time: a.time, detail: a.after, tone: "ok" },
                        ],
                      })
                    }
                    className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} ${t.hover} cursor-pointer flex justify-between items-center text-xs`}
                  >
                    <div><span className="font-mono font-bold text-emerald-400">{a.action}</span> · {a.details}</div>
                    <span className="font-mono text-[11px] text-zinc-400">{a.time}</span>
                  </div>
                ))}
            </div>
          )}

          {/* ============================================================== */}
          {/* WORKBENCH 8: SYSTEM HEALTH, OPS & SETTINGS                     */}
          {/* ============================================================== */}
          {activeDomain === "system" && activeTab === "health_ops" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  { svc: "PostgreSQL", lat: "3.2ms", st: "healthy" },
                  { svc: "Redis Queue", lat: "0.8ms", st: "healthy" },
                  { svc: "Caddy TLS", lat: "1.1ms", st: "healthy" },
                  { svc: "Outbox Worker", lat: "DLQ: 0", st: "healthy" },
                  { svc: "H0201 Gateways", lat: "3/4 Online", st: "degraded" },
                ].map((s, i) => (
                  <div key={i} className={`p-3.5 rounded-xl border ${t.border} ${t.surface}`}>
                    <div className="text-xs font-semibold">{s.svc}</div>
                    <div className="text-base font-bold font-mono mt-1">{s.lat}</div>
                    <span className={`mt-1 inline-block px-1.5 py-0.5 rounded font-mono text-[9px] uppercase border ${badgeCls(s.st === "healthy" ? "emerald" : "amber")}`}>{s.st}</span>
                  </div>
                ))}
              </div>

              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-2.5`}>
                <h3 className="text-sm font-semibold">Scheduled Jobs 14-Day Matrix, CI Deployments &amp; Disk Status</h3>
                {opsJobs.map((j) => (
                  <div key={j.id} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex flex-wrap items-center justify-between gap-2 text-xs`}>
                    <span className="font-mono font-semibold">{j.name}</span>
                    <div className="flex gap-1">
                      {j.matrix.map((c, idx) => (
                        <span key={idx} className={`w-3.5 h-4 rounded-xs ${c === 2 ? "bg-emerald-500/80" : "bg-amber-500/80"}`} />
                      ))}
                    </div>
                    <button onClick={() => toast("Job Triggered", `${j.name} executed cleanly.`, "emerald")} className={`px-2.5 py-1 rounded text-[11px] ${accent.btn}`}>Run Now</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDomain === "system" && activeTab === "alerts_notifs" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
              <h3 className="text-sm font-semibold">Live Alert Rules, Runbooks &amp; Notification Channels</h3>
              {alertRules.map((r) => (
                <div key={r.id} className={`p-3 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center text-xs`}>
                  <div><div className="font-semibold">{r.name}</div><div className={`text-[10px] font-mono ${t.dim}`}>Channel: {r.channel}</div></div>
                  <button onClick={() => setAlertRules((p) => p.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)))} className={`px-2.5 py-1 rounded font-mono text-[10px] border ${badgeCls(r.enabled ? "emerald" : "neutral")}`}>
                    {r.enabled ? "ACTIVE" : "PAUSED"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeDomain === "system" && activeTab === "inst_settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">Institutional College Info &amp; Pass Types</h3>
                <input value={collegeInfo.name} onChange={(e) => setCollegeInfo((p) => ({ ...p, name: e.target.value }))} className={`w-full px-3 py-1.5 rounded-lg border text-xs ${t.input}`} />
                <input value={collegeInfo.principal} onChange={(e) => setCollegeInfo((p) => ({ ...p, principal: e.target.value }))} className={`w-full px-3 py-1.5 rounded-lg border text-xs ${t.input}`} />
                <button onClick={async () => {
                  try {
                    const res = await fetch("/api/admin/institutional-configuration", {
                      method: "PUT",
                      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
                      body: JSON.stringify(collegeInfo),
                    });
                    const j = await res.json();
                    if (res.ok && j.success) {
                      toast("Institutional Config Saved", "college_info updated in database.", "emerald");
                    } else {
                      toast("Save Failed", j.error?.message || "Server error", "rose");
                    }
                  } catch (err) {
                    toast("Save Failed", String(err), "rose");
                  }
                }} className={`px-3.5 py-1.5 rounded-lg text-xs ${accent.btn}`}>Save Institutional Info</button>
              </div>
              <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-3`}>
                <h3 className="text-sm font-semibold">UEBA Anomaly Scores &amp; IP Allowlist Posture</h3>
                <div className="flex flex-wrap gap-1.5">
                  {ipAllowlist.map((ip) => <span key={ip} className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("emerald")}`}>{ip}</span>)}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newCidr.trim()) return;
                    setIpAllowlist((p) => [...p, newCidr.trim()]);
                    setNewCidr("");
                    toast("CIDR Added", "IP allowlist updated.", "emerald");
                  }}
                  className="flex gap-2"
                >
                  <input value={newCidr} onChange={(e) => setNewCidr(e.target.value)} placeholder="Add CIDR (e.g. 10.14.9.0/24)" className={`flex-1 px-2.5 py-1.5 rounded-lg border font-mono text-xs ${t.input}`} />
                  <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${accent.btn}`}>Add</button>
                </form>
              </div>
            </div>
          )}

          {activeDomain === "system" && activeTab === "profile_theme" && (
            <div className={`p-4 rounded-xl border ${t.border} ${t.surface} space-y-4`}>
              <h3 className="text-sm font-semibold">Admin Profile, Step-Up Approval Status &amp; Theme</h3>
              <div className="flex flex-wrap gap-2">
                {Object.values(ACCENTS).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setAccentId(a.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-2 ${accentId === a.id ? t.pillActive : t.pill}`}
                  >
                    <span className={`w-3 h-3 rounded-full ${a.swatch}`} /> {a.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className={`flex-1 px-3 py-1.5 rounded-lg border text-xs ${t.input}`} />
                <button onClick={() => toast("Profile Updated", profileName, "emerald")} className={`px-4 py-1.5 rounded-lg text-xs ${accent.btn}`}>Save Profile</button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ================================================================== */}
      {/* FIELD & CONTROL DETAIL INSPECTOR DRAWER (`FieldDetailDrawer`)      */}
      {/* Opens whenever ANY read-only or governance-locked field is pressed */}
      {/* ================================================================== */}
      {fieldDetail && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setFieldDetail(null)} />
          <div className={`relative w-full max-w-lg ${t.surfaceSolid} border-l ${t.border} z-10 h-full flex flex-col p-5 space-y-4 overflow-y-auto`}>
            <div className="flex items-start justify-between border-b pb-3 border-zinc-800">
              <div className="space-y-1">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("amber")}`}>
                  <Lock className="w-3 h-3" /> {fieldDetail.lockBadge || "Read-Only / Governance Locked"}
                </span>
                <h2 className="text-base font-bold">{fieldDetail.label}</h2>
                <div className="font-mono text-xs text-emerald-400">{fieldDetail.value}</div>
              </div>
              <button onClick={() => setFieldDetail(null)} className="p-1"><X className="w-4 h-4" /></button>
            </div>

            {/* Ownership & Escalation Chain */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-zinc-400">Steward → Owner → Custodian Authority Chain</div>
              <div className="grid grid-cols-1 gap-2 text-xs">
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between`}>
                  <span className={t.dim}>Data Steward (Drafts / Stages)</span>
                  <span className="font-mono font-semibold text-emerald-400">{fieldDetail.steward}</span>
                </div>
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between`}>
                  <span className={t.dim}>Data Owner (Approves / Publishes)</span>
                  <span className="font-mono font-semibold text-amber-400">{fieldDetail.owner}</span>
                </div>
                <div className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between`}>
                  <span className={t.dim}>System Custodian</span>
                  <span className="font-mono font-semibold text-cyan-400">{fieldDetail.custodian}</span>
                </div>
              </div>
            </div>

            {/* Effective Scope & Version Lineage */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-zinc-400">Effective Scope &amp; Version Lineage</div>
              <div className={`p-3 rounded-xl border ${t.borderSub} ${t.surfaceAlt} space-y-1.5 font-mono text-[11px]`}>
                <div className="flex justify-between"><span className={t.dim}>Policy Version:</span><span>{fieldDetail.policyVersion}</span></div>
                <div className="flex justify-between"><span className={t.dim}>Effective Window:</span><span>{fieldDetail.effectiveWindow}</span></div>
                <div className="flex justify-between"><span className={t.dim}>Scope Filter:</span><span>{fieldDetail.scopeFilter}</span></div>
                <div className="flex justify-between"><span className={t.dim}>Rollback Pointer:</span><span className="text-emerald-400">{fieldDetail.rollbackPointer}</span></div>
                <div className="flex justify-between"><span className={t.dim}>Closed-Loop Event:</span><span className="text-cyan-400">{fieldDetail.outboxEvent}</span></div>
              </div>
            </div>

            {/* Live Impact & Explanation */}
            <div className={`p-3 rounded-xl border ${t.borderSub} ${t.surfaceAlt} text-xs space-y-1`}>
              <div className="font-semibold">Why This Control Is Locked &amp; Live Campus Impact</div>
              <p className={t.muted}>{fieldDetail.impactSummary}</p>
            </div>

            {/* Actionable Next Step */}
            <div className="mt-auto pt-3 border-t border-zinc-800 flex flex-wrap gap-2">
              {fieldDetail.onAction && (
                <button
                  onClick={() => {
                    const fn = fieldDetail.onAction;
                    setFieldDetail(null);
                    fn();
                  }}
                  className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold ${accent.btn}`}
                >
                  {fieldDetail.actionLabel || "Open Related Workbench"} →
                </button>
              )}
              <button
                onClick={() => {
                  toast("Escalation / Audit Request Logged", `Routed ${fieldDetail.label} inquiry to ${fieldDetail.owner}.`, "cyan");
                  setFieldDetail(null);
                }}
                className={`py-2.5 px-3 rounded-lg border text-xs font-medium ${t.border} ${t.hover}`}
              >
                Request Quorum / Escalate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* FLOATING DEV HARNESS PILL & 6-MUTATION DRAWER                      */}
      {/* ================================================================== */}
      <button
        onClick={() => setHarnessOpen(true)}
        className={`fixed bottom-4 right-4 z-40 px-3.5 py-2.5 rounded-full shadow-lg border flex items-center gap-2 text-xs font-mono font-semibold transition-transform hover:scale-105 ${
          darkMode ? "bg-zinc-900/95 border-emerald-500/40 text-emerald-300" : "bg-slate-900 border-emerald-400 text-emerald-300"
        }`}
      >
        <Terminal className="w-4 h-4 text-emerald-400" />
        Dev Harness Mode (6)
      </button>

      {harnessOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/55 backdrop-blur-xs" onClick={() => setHarnessOpen(false)} />
          <div className={`relative w-full max-w-md ${t.surfaceSolid} border-l ${t.border} z-10 h-full flex flex-col p-5 space-y-4 overflow-y-auto`}>
            <div className="flex items-center justify-between border-b pb-3 border-zinc-800">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2"><Terminal className="w-4 h-4 text-emerald-400" /> Floating Dev Harness Drawer</h2>
                <p className={`text-[11px] ${t.dim}`}>6 live reversible test mutations updating dashboard state</p>
              </div>
              <button onClick={() => setHarnessOpen(false)} className="p-1"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-2.5">
              {[
                { key: "hod_sla_breach", title: "1. Simulate HOD Leave Nomination + SLA Breach", desc: "Injects overdue EEE HOD delegation into Leave Delegates workbench.", tone: "crimson" },
                { key: "linter_overlap", title: "2. Inject Policy Linter Overlap Error", desc: "Toggles overlapping tstzrange in JJR27 draft; blocks submission.", tone: "crimson" },
                { key: "dup_challan", title: "3. Simulate Duplicate SBI Collect Challan", desc: "Replays UTR99201482; caught by processed_events idempotency.", tone: "amber" },
                { key: "recall_cascade", title: "4. Simulate Office Circular Recall Cascade", desc: "Tombstones published circular & stamps SUPERSEDED on RAG chunks.", tone: "crimson" },
                { key: "topology_lock", title: "5. Test Topology Lock Guardrail (SYSADMIN)", desc: "Attempts add_course / rebuild_hierarchy; opens QuorumGateModal.", tone: "cyan" },
                { key: "llm_circuit", title: "6. Trip llm_circuit_open Fallback", desc: "Simulates 60s LLM outage → deterministic verified-KB lookup.", tone: "amber" },
              ].map((m) => (
                <button
                  key={m.key}
                  onClick={() => runHarnessMutation(m.key)}
                  className={`w-full text-left p-3 rounded-xl border ${t.borderSub} ${t.surfaceAlt} ${t.hover} space-y-1 transition-colors`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{m.title}</span>
                    <span className={`px-1.5 py-0.5 rounded font-mono text-[9px] border ${badgeCls(m.tone)}`}>TRIGGER</span>
                  </div>
                  <p className={`text-[11px] ${t.dim}`}>{m.desc}</p>
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                setCore(makeInitialState());
                toast("Sandbox State Reset", "All harness mutations reverted to clean JNTUHCEJ baseline.", "emerald");
              }}
              className={`mt-auto w-full py-2 rounded-lg border text-xs font-mono flex items-center justify-center gap-1.5 ${t.border} ${t.hover}`}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset All Harness Mutations
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* GLOBAL STACKABLE ENTITY INSPECTOR DRAWER                           */}
      {/* ================================================================== */}
      {inspector && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/55 backdrop-blur-xs" onClick={() => setInspector(null)} />
          <div className={`relative w-full max-w-md ${t.surfaceSolid} border-l ${t.border} z-10 h-full flex flex-col p-5 space-y-4 overflow-y-auto`}>
            <div className="flex items-start justify-between border-b pb-3 border-zinc-800">
              <div>
                <div className="font-mono text-[10px] uppercase text-emerald-400">{inspector.kind}</div>
                <h2 className="text-base font-bold mt-0.5">{inspector.title}</h2>
                <p className={`text-xs ${t.dim}`}>{inspector.subtitle}</p>
              </div>
              <button onClick={() => setInspector(null)} className="p-1"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase text-zinc-400">Overview Metadata</div>
              {Object.entries(inspector.kv || {}).map(([k, v]) => (
                <div key={k} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between gap-3 text-xs`}>
                  <span className={t.dim}>{k}</span>
                  <span className="font-mono font-medium text-right">{String(v)}</span>
                </div>
              ))}
            </div>

            {inspector.heatmap30 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase text-zinc-400">30-Day Attendance Heatmap</div>
                <div className="grid grid-cols-10 gap-1">
                  {inspector.heatmap30.map((v, i) => (
                    <div
                      key={i}
                      className={`h-5 rounded-xs flex items-center justify-center font-mono text-[9px] ${
                        v === 1 ? "bg-emerald-500/30 text-emerald-300" : v === 2 ? "bg-amber-500/30 text-amber-300" : "bg-zinc-800 text-zinc-500"
                      }`}
                    >
                      {i + 1}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspector.timeline && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase text-zinc-400">Diff &amp; Event Timeline</div>
                {inspector.timeline.map((item, i) => (
                  <div key={i} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} text-xs`}>
                    <div className="flex justify-between font-semibold">
                      <span>{item.label}</span>
                      <span className="font-mono text-[10px] text-zinc-400">{item.time}</span>
                    </div>
                    <div className={`text-[11px] mt-0.5 ${t.muted}`}>{item.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* PRE-ACTIVATION POLICY LINTER + DRY-RUN DELTA DRAWER                */}
      {/* ================================================================== */}
      {dryRunDraft && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setDryRunDraft(null)} />
          <div className={`relative w-full max-w-lg ${t.surfaceSolid} border-l ${t.border} z-10 h-full flex flex-col p-5 space-y-4 overflow-y-auto`}>
            <div className="flex items-start justify-between border-b pb-3 border-zinc-800">
              <div>
                <div className="font-mono text-[10px] text-cyan-400">PRE-ACTIVATION POLICY LINTER &amp; DRY-RUN</div>
                <h2 className="text-base font-bold">{dryRunDraft.title}</h2>
              </div>
              <button onClick={() => setDryRunDraft(null)} className="p-1"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold">Automated Linter Checks</div>
              <div className={`p-2.5 rounded-lg border flex justify-between ${badgeCls(core.linterOverlapInjected ? "crimson" : "emerald")}`}>
                <span>1. Overlapping tstzrange Check</span>
                <span className="font-mono">{core.linterOverlapInjected ? "ERROR: OVERLAP DETECTED" : "PASS"}</span>
              </div>
              <div className={`p-2.5 rounded-lg border flex justify-between ${badgeCls("emerald")}`}>
                <span>2. Dangling Role Reference Check</span>
                <span className="font-mono">PASS</span>
              </div>
              <div className={`p-2.5 rounded-lg border flex justify-between ${badgeCls("emerald")}`}>
                <span>3. Lifecycle State-Graph Completeness</span>
                <span className="font-mono">PASS</span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold">json-logic-js Dry-Run Cohort Impact Preview</div>
              {dryRunDraft.deltas.map((dl, i) => (
                <div key={i} className={`p-2.5 rounded-lg border ${t.borderSub} ${t.surfaceAlt} flex justify-between items-center`}>
                  <div><div className="font-medium">{dl.name}</div><div className="font-mono text-[10px] text-zinc-500">{dl.roll}</div></div>
                  <div className="text-right font-mono text-[11px]">
                    <div className="line-through text-zinc-500">{dl.before}</div>
                    <div className="text-emerald-400 font-semibold">{dl.after}</div>
                  </div>
                </div>
              ))}
            </div>

            <button
              disabled={core.linterOverlapInjected}
              onClick={() => {
                setCore((p) => ({
                  ...p,
                  drafts: p.drafts.map((d) => (d.id === dryRunDraft.id ? { ...d, status: "DRY_RUN_VERIFIED" } : d)),
                }));
                setDryRunDraft(null);
                toast("Submitted to Principal QuorumGate", "Routed to policy_change_requests (never solo-published).", "emerald");
              }}
              className={`mt-auto w-full py-2.5 rounded-lg text-xs font-semibold ${
                core.linterOverlapInjected ? "bg-zinc-700 text-zinc-400 cursor-not-allowed" : accent.btn
              }`}
            >
              {core.linterOverlapInjected ? "Blocked by Overlapping tstzrange Error" : "Submit to Principal QuorumGate (Two-Person Sign-Off)"}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* CATALOG JSON INSPECTOR MODAL (v2026.11.4 · Redis Synced)           */}
      {/* ================================================================== */}
      {catalogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setCatalogModalOpen(false)} />
          <div className={`relative w-full max-w-2xl rounded-2xl border ${t.border} ${t.surfaceSolid} p-5 z-10 space-y-3 max-h-[85vh] flex flex-col`}>
            <div className="flex items-center justify-between">
              <div className="font-mono text-xs font-bold text-emerald-400">GET /api/config/catalog · v2026.11.4 (Redis Synced)</div>
              <button onClick={() => setCatalogModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <pre className={`p-3 rounded-xl border ${t.borderSub} ${t.surfaceAlt} font-mono text-[11px] overflow-auto flex-1`}>
              {JSON.stringify(cat, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 65/65 LEGACY ROUTES COVERAGE AUDIT MODAL                           */}
      {/* ================================================================== */}
      {routeAuditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setRouteAuditOpen(false)} />
          <div className={`relative w-full max-w-3xl rounded-2xl border ${t.border} ${t.surfaceSolid} p-5 z-10 space-y-3 max-h-[85vh] flex flex-col`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Zero Features Removed — Complete 65+ Route Coverage Audit</h3>
                <p className={`text-xs ${t.dim}`}>Click any legacy route from admin-repomix.xml to jump straight to its unified workspace</p>
              </div>
              <button onClick={() => setRouteAuditOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <input value={routeAuditFilter} onChange={(e) => setRouteAuditFilter(e.target.value)} placeholder="Filter 65+ routes (e.g. /lockdown, /mess, /ueba, /steward)…" className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono ${t.input}`} />
            <div className="overflow-y-auto divide-y divide-zinc-800/60 flex-1">
              {ROUTE_COVERAGE_MATRIX.filter((r) => !routeAuditFilter || r.route.toLowerCase().includes(routeAuditFilter.toLowerCase()) || r.desc.toLowerCase().includes(routeAuditFilter.toLowerCase())).map((r) => (
                <button
                  key={r.route}
                  onClick={() => {
                    navigate(r.domain, r.tab);
                    setRouteAuditOpen(false);
                  }}
                  className={`w-full text-left py-2 px-2 flex items-center justify-between gap-3 text-xs ${t.hover}`}
                >
                  <span className="font-mono text-emerald-400 font-semibold">{r.route}</span>
                  <span className={`truncate flex-1 ${t.muted}`}>{r.desc}</span>
                  <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${badgeCls("neutral")}`}>
                    {DOMAINS.find((d) => d.id === r.domain)?.label.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* ⌘K COMMAND PALETTE                                                 */}
      {/* ================================================================== */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 p-4">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setCmdOpen(false)} />
          <div className={`relative w-full max-w-xl rounded-2xl border ${t.border} ${t.surfaceSolid} p-4 z-10 space-y-2.5 shadow-2xl`}>
            <div className="flex items-center gap-2 border-b pb-2.5 border-zinc-800">
              <Search className="w-4 h-4 text-emerald-400" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to any of the 65+ /admin/* routes or sequential maps…"
                className="flex-1 bg-transparent text-xs outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-700">ESC</button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              {cmdResults.map((item, i) => (
                <button
                  key={i}
                  onClick={() => {
                    item.run();
                    setCmdOpen(false);
                    setCmdQuery("");
                  }}
                  className={`w-full text-left p-2 rounded-lg flex items-center justify-between gap-2 text-xs ${t.hover}`}
                >
                  <div>
                    <div className="font-mono font-semibold text-emerald-400">{item.title}</div>
                    <div className={`text-[11px] ${t.dim}`}>{item.sub}</div>
                  </div>
                  <span className={`text-[10px] font-mono ${t.dim}`}>{item.domain}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* QUORUM GATE / GUARDRAIL LOCK MODAL & CONFIRM DIALOG                */}
      {/* ================================================================== */}
      {quorumModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setQuorumModal(null)} />
          <div className={`relative w-full max-w-md rounded-2xl border border-amber-500/40 ${t.surfaceSolid} p-5 z-10 space-y-3`}>
            <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
              <Lock className="w-4 h-4" /> {quorumModal.title}
            </div>
            <div className="font-mono text-xs px-2.5 py-1.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
              Action: {quorumModal.action} · Authority: {quorumModal.authority}
            </div>
            <p className={`text-xs ${t.muted}`}>{quorumModal.detail}</p>
            <button onClick={() => setQuorumModal(null)} className={`w-full py-2 rounded-lg text-xs font-medium ${accent.btn}`}>
              Acknowledge Boundary
            </button>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setConfirmDialog(null)} />
          <div className={`relative w-full max-w-md rounded-2xl border ${t.border} ${t.surfaceSolid} p-5 z-10 space-y-3`}>
            <h3 className="text-sm font-bold">{confirmDialog.title}</h3>
            <p className={`text-xs ${t.muted}`}>{confirmDialog.body}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConfirmDialog(null)} className={`px-3 py-1.5 rounded-lg border text-xs ${t.border}`}>Cancel</button>
              <button
                onClick={() => {
                  confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white"
              >
                {confirmDialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATIONS */}
      <div className="fixed bottom-16 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
        {toasts.map((ts) => (
          <div key={ts.id} className={`p-3 rounded-xl border shadow-xl pointer-events-auto text-xs ${t.surfaceSolid} ${badgeCls(ts.tone)}`}>
            <div className="font-semibold">{ts.title}</div>
            {ts.detail && <div className="text-[11px] opacity-85 mt-0.5">{ts.detail}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}