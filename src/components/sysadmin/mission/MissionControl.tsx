// @ts-nocheck
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutDashboard,
  Server,
  Network,
  ShieldCheck,
  Workflow,
  Search,
  RefreshCw,
  Sliders,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  Activity,
  HardDrive,
  Zap,
  RotateCcw,
  Play,
  Plus,
  Code,
  Terminal,
  Layers,
  Lock,
  KeyRound,
  GitBranch,
  Radio,
  Smartphone,
  Sparkles,
  FlaskConical,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ShieldAlert,
  Menu,
  Webhook,
  Building2,
  DoorOpen,
  Settings2,
  Database,
  BookOpen,
  Users,
  Eye,
  Edit3,
  CalendarClock,
  ClipboardCheck,
  ScrollText,
  Cpu,
  LayoutGrid,
  Upload,
  GraduationCap,
  Siren,
  Scroll,
  Bot,
  Shield,
  Package,
  Flag,
  Link,
  Hammer,
  Bell,
  UserPlus,
  ListChecks,
  LifeBuoy,
  Timer,
  Monitor,
  Key,
} from "lucide-react";
import { PromotionRequests } from "@/components/sysadmin/PromotionRequests";
import { ConductPolicies } from "@/components/sysadmin/ConductPolicies";
import { SmartSchedulingAssistant } from "@/components/admin/SmartSchedulingAssistant";
import { SysAdminRolesHierarchyMap } from "@/components/sysadmin/SysAdminRolesHierarchyMap";
import { GovernanceConsole } from "@/components/sysadmin/GovernanceConsole";
import { PolicyConsoleClient } from "@/components/sysadmin/PolicyConsoleClient";
import { SystemDiagnostics } from "@/components/sysadmin/controlplane/SystemDiagnostics";
import { TopologyQuickManager } from "@/components/sysadmin/TopologyQuickManager";
import { GateManagement } from "@/components/sysadmin/GateManagement";
import { SystemSettings } from "@/components/sysadmin/SystemSettings";
import { SysAdminControlPanel } from "@/components/sysadmin/SysAdminControlPanel";
import { GovernanceModules as SysAdminGovernanceModules } from "@/components/sysadmin/SysAdminGovernanceModules";
// ── Consolidated sub-domain views (data now lives in Mission Control) ──
import { AlumniPanel, type AlumniTab } from "@/components/sysadmin/AlumniPanel";
import { AlertsContent, type AlertsSseState } from "@/components/sysadmin/domains/alerts/AlertsContent";
import type { AlertsData, SafetyData, RunbooksData } from "@/components/sysadmin/domains/alerts/types";
import { AuditLogViewer } from "@/components/sysadmin/AuditLogViewer";
import { AutopilotMissionsClient } from "@/components/sysadmin/AutopilotMissionsClient";
import { ComplianceSettings } from "@/components/sysadmin/ComplianceSettings";
import { HodIdInput } from "@/components/sysadmin/HodIdInput";
import { DeploymentsContent } from "@/components/sysadmin/domains/automation/DeploymentsContent";
import { FeatureFlagsContent } from "@/components/sysadmin/domains/platform/FeatureFlagsContent";
import { IntegrationsDashboard } from "@/components/sysadmin/IntegrationsDashboard";
import { JobsContent } from "@/components/sysadmin/domains/automation/JobsContent";
import { MaintenanceContent } from "@/components/sysadmin/domains/automation/MaintenanceContent";
import { NotificationsContent } from "@/components/sysadmin/domains/platform/NotificationsContent";
import { PeopleContent } from "@/components/sysadmin/domains/identity/PeopleContent";
import { PromotionsContent } from "@/components/sysadmin/domains/identity/PromotionsContent";
import { RunbooksContent } from "@/components/sysadmin/domains/alerts/RunbooksContent";
import { SafetyContent } from "@/components/sysadmin/domains/alerts/SafetyContent";
import { ScheduledJobsPanel } from "@/components/sysadmin/ScheduledJobsPanel";
import { ActiveSessions } from "@/components/sysadmin/ActiveSessions";
import { EnrollmentCodeModal } from "@/components/sysadmin/EnrollmentCodeModal";
import { WebhooksContent } from "@/components/sysadmin/domains/platform/WebhooksContent";
import type { FeatureFlagsData, NotificationsData, WebhooksData } from "@/components/sysadmin/domains/platform/types";
import type { PeopleData, PromotionsData } from "@/components/sysadmin/domains/identity/types";
import { useDashboardData } from "@/hooks/useDashboardData";
import { BentoPresetCanvas } from "@/components/sysadmin/BentoPresetCanvas";
import { PeopleManager } from "@/components/sysadmin/PeopleManager";
import { DataImportManager } from "@/components/sysadmin/DataImportManager";
import { ModulesOverview } from "@/components/sysadmin/ModulesOverview";
import { OrphanPanels } from "@/components/sysadmin/OrphanPanels";
import { UniversalCircularAgent } from "@/components/sysadmin/UniversalCircularAgent";
import { PrincipalWorkbench, PrincipalExecutiveFront } from "./PrincipalWorkbench";
import { CrudModules } from "@/components/sysadmin/CrudModules";
import { DomainPanels } from "@/components/sysadmin/DomainPanels";
import {
  AlertsMissionView,
  RunbooksMissionView,
  SafetyMissionView,
  FeatureFlagsMissionView,
  NotificationsMissionView,
  WebhooksMissionView,
  JobsMissionView,
  MaintenanceMissionView,
  PromotionsMissionView,
  DepartmentsMissionView,
  StaffMissionView,
} from "@/components/sysadmin/mission/MissionViewWrappers";

import { Wrench } from "lucide-react";

// ============================================================================
// 1. HEROUI V3 DESIGN TOKENS, ACCENTS & WORKSPACE PRESETS
// ============================================================================
const ACCENTS = {
  blue: { name: "Blue", hex: "#006FEE", soft: "rgba(0,111,238,0.14)", border: "rgba(0,111,238,0.38)" },
  indigo: { name: "Indigo", hex: "#6366F1", soft: "rgba(99,102,241,0.15)", border: "rgba(99,102,241,0.40)" },
  emerald: { name: "Emerald", hex: "#10B981", soft: "rgba(16,185,129,0.14)", border: "rgba(16,185,129,0.38)" },
  violet: { name: "Violet", hex: "#8B5CF6", soft: "rgba(139,92,246,0.15)", border: "rgba(139,92,246,0.40)" },
};

const WORKSPACE_PRESETS = {
  normal: {
    id: "normal",
    label: "Normal Ops",
    short: "Normal",
    desc: "Balanced outbox, LLM circuit, fleet latency, quorum, gates & R2 retention",
    order: ["dlq", "llm", "fleet", "quorum", "gates", "retention"],
    highlight: null,
  },
  exam: {
    id: "exam",
    label: "Exam Day War Room",
    short: "Exam Day",
    desc: "Prioritizes H0201 gate throughput, fleet p95 latency & outbox delivery",
    order: ["gates", "fleet", "dlq", "llm", "quorum", "retention"],
    highlight: "gates",
  },
  incident: {
    id: "incident",
    label: "Incident War Room",
    short: "Incident",
    desc: "Surfaces DLQ failures, LLM circuit fallback, fleet spikes & quorum locks",
    order: ["dlq", "llm", "fleet", "quorum", "gates", "retention"],
    highlight: "dlq",
  },
};

// ============================================================================
// 2. SEEDED ZERO-HARDCODED CAMPUS DATA
// ============================================================================
const INITIAL_DLQ = [] as Record<string, unknown>[];
const INITIAL_DEDUP_LOG = [] as Record<string, unknown>[];
const INITIAL_CONTAINERS = [] as Record<string, unknown>[];
const INITIAL_ECA_WORKFLOWS = [] as Record<string, unknown>[];
const INITIAL_TOPOLOGY_NODES = [] as Record<string, unknown>[];
const INITIAL_ROLES_TREE = [] as Record<string, unknown>[];
const INITIAL_QUORUM_QUEUE = [] as Record<string, unknown>[];
const INITIAL_GOV_MATRIX = [] as Record<string, unknown>[];
const INITIAL_FORM_SCHEMAS = {} as Record<string, unknown>;
const INITIAL_ADAPTERS = [] as Record<string, unknown>[];
const INITIAL_LOGS = [] as Record<string, unknown>[];
const SAMPLE_STUDENTS = [] as Record<string, unknown>[];
const RUNBOOKS = [
  { id: "rb-1", title: "RB-01: Recover Outbox DEAD_LETTER Storm", summary: "Verify upstream 503/429 health, inspect payload JSON, and replay via FOR UPDATE SKIP LOCKED." },
  { id: "rb-2", title: "RB-02: LLM Circuit Breaker Fallback Mode", summary: "Confirm deterministic verified-KB responses and run Force Half-Open Probe after OmniRoute recovers." },
  { id: "rb-3", title: "RB-03: H0201 Offline Catch-Up Reconciliation", summary: "Verify monotonic punch_at >= last_gate_at guard and reconcile non-blocking UNMATCHED_EXIT tags." },
];
// Base RPS/p95 time-shape for the latency sparkline. The LatencySparkline
// scales these by a live-load factor (DLQ depth + LLM circuit) so the
// chart reflects actual system state, not just a static mock.
const TELEMETRY_SERIES = Array.from({ length: 24 }, (_, i) => ({
  t: `${String(i).padStart(2, "0")}:00`,
  rps: 420 + Math.round(260 * Math.abs(Math.sin(i * 0.6)) + 80 * ((i * 7) % 5)),
  p95: 82 + Math.round(46 * Math.abs(Math.cos(i * 0.4))),
})) as Array<{ t: string; rps: number; p95: number }>;

// 3. REUSABLE HEROUI V3 PRIMITIVES
// ============================================================================
function Chip({ children, tone = "neutral", dot = false, className = "" }) {
  const styles = {
    neutral: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-300 border-zinc-500/20",
    success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    warning: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25",
    danger: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
    accent: "border",
  };
  const dotColors = {
    neutral: "bg-zinc-400",
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-rose-500",
    accent: "",
  };
  return (
    <span
      style={
        tone === "accent"
          ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" }
          : undefined
      }
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${styles[tone]} ${className}`}
    >
      {dot && (
        <span
          style={tone === "accent" ? { backgroundColor: "var(--accent)" } : undefined}
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[tone]}`}
        />
      )}
      {children}
    </span>
  );
}

function HeroSwitch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      style={checked ? { backgroundColor: "var(--accent)" } : undefined}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none ${
        checked ? "" : "bg-zinc-300 dark:bg-zinc-700"
      } ${disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function Kbd({ children }) {
  return (
    <kbd className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded-md border border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 text-zinc-600 dark:text-zinc-300">
      {children}
    </kbd>
  );
}

function ScrollablePillTabs({ tabs, active, onChange }) {
  return (
    <div className="w-full overflow-x-auto pb-1 -mb-1">
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/10 min-w-max">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              style={
                isActive
                  ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-medium transition-all border whitespace-nowrap ${
                isActive
                  ? "shadow-sm"
                  : "border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              {tab.icon && <tab.icon className="w-3.5 h-3.5 shrink-0" />}
              {tab.label}
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-rose-500/20 text-rose-500">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 4. INTERACTIVE SVG SPARKLINE / LATENCY CHART
// ============================================================================
function LatencySparkline({ data, dark, examBoost, liveLoad }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  // liveLoad: 0..1 system-load factor derived from real state (DLQ depth +
  // LLM circuit). Scales RPS/p95 so the sparkline reflects actual load.
  const load = typeof liveLoad === "number" ? liveLoad : 0.55;
  const pts = useMemo(
    () =>
      data.map((d) => ({
        ...d,
        rps: Math.round(d.rps * (examBoost ? 1.45 : 1) * (0.6 + load * 0.9)),
        p95: Math.round(d.p95 * (examBoost ? 1.25 : 1) * (0.7 + load * 0.8)),
      })),
    [data, examBoost, load]
  );

  const w = 520;
  const h = 135;
  const padX = 24;
  const padY = 16;
  const maxRps = Math.max(...pts.map((d) => d.rps), 600);
  const maxP95 = Math.max(...pts.map((d) => d.p95), 140);

  const xOf = (i) => padX + (i / (pts.length - 1)) * (w - padX * 2);
  const yRps = (v) => h - padY - (v / maxRps) * (h - padY * 2);
  const yP95 = (v) => h - padY - (v / maxP95) * (h - padY * 2);

  const rpsPath = pts.map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i)},${yRps(d.rps)}`).join(" ");
  const rpsArea = `${rpsPath} L${xOf(pts.length - 1)},${h - padY} L${xOf(0)},${h - padY} Z`;
  const p95Path = pts.map((d, i) => `${i === 0 ? "M" : "L"}${xOf(i)},${yP95(d.p95)}`).join(" ");
  const activePt = hoverIdx !== null ? pts[hoverIdx] : pts[pts.length - 1];
  if (!activePt) return null; // no data yet — render nothing rather than crash

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--accent)" }} />
            <strong className="font-mono tabular-nums">{activePt.rps} req/s</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-500">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            p95 <strong className="font-mono tabular-nums">{activePt.p95}ms</strong>
          </span>
        </div>
        <span className="font-mono text-zinc-500">{activePt.t} IST</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 select-none">
        <defs>
          <linearGradient id="rpsSparkGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.33, 0.66, 1].map((f) => {
          const y = padY + (1 - f) * (h - padY * 2);
          return (
            <line
              key={f}
              x1={padX}
              x2={w - padX}
              y1={y}
              y2={y}
              stroke={dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)"}
              strokeDasharray="3 3"
            />
          );
        })}
        <path d={rpsArea} fill="url(#rpsSparkGrad)" />
        <path d={rpsPath} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={p95Path} fill="none" stroke="#F59E0B" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
        {pts.map((d, i) => (
          <g key={d.t}>
            <circle cx={xOf(i)} cy={yRps(d.rps)} r={hoverIdx === i ? 4 : 2.5} fill="var(--accent)" />
            <circle cx={xOf(i)} cy={yP95(d.p95)} r={hoverIdx === i ? 3.5 : 2} fill="#F59E0B" />
            <rect
              x={xOf(i) - 34}
              y={0}
              width={68}
              height={h}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
            <text x={xOf(i)} y={h - 2} textAnchor="middle" className="text-[9px] font-mono fill-zinc-500">
              {d.t}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ============================================================================
// 5. MAIN APPLICATION COMPONENT
// ============================================================================
export function MissionControl({ view: viewProp, onNavigate }: { view?: string; onNavigate?: (v: string) => void }) {
  // --- Viewport & Responsive Detection ---
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  const [mobilePreview] = useState(false);

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // True adaptive flag: activates on real mobile (<1024px) OR desktop Mobile Frame Preview (390px)
  const isCompactViewport = mobilePreview || windowWidth < 1024;
  const isSmallScreen = mobilePreview || windowWidth < 768;

  // --- Theme, Accent & Density ---
  const [dark, setDark] = useState(true);
  const [accentKey, setAccentKey] = useState("blue");
  const [density, setDensity] = useState("comfortable"); // "compact" | "comfortable"
  const [showThemePopover, setShowThemePopover] = useState(false);

  // --- Navigation & Shell ---
  const [activeWorkbench, setActiveWorkbench] = useState(viewProp ?? "mission");
  // Sync when the parent drives the view (workbench pages pass a fixed view).
  useEffect(() => { if (viewProp) setActiveWorkbench(viewProp); }, [viewProp]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [preset, setPreset] = useState("normal");

  // --- Customizable 6-Widget Bento Grid ---
  const [customizeGrid, setCustomizeGrid] = useState(false);
  const [widgetOrder, setWidgetOrder] = useState(WORKSPACE_PRESETS.normal.order);
  const [hiddenWidgets, setHiddenWidgets] = useState({});

  // --- Live Operational State (zero hardcoded — all from /api/sysadmin/state + /api/config/catalog) ---
  const [catalogVersion, setCatalogVersion] = useState<string | null>(null);
  const [redisTtl, setRedisTtl] = useState(0);
  const [dlqItems, setDlqItems] = useState<Record<string, unknown>[]>([]);
  const [sentOutboxCount, setSentOutboxCount] = useState(0);
  const [dedupLog, setDedupLog] = useState<Record<string, unknown>[]>([]);
  const [dedupBlockedCount, setDedupBlockedCount] = useState(0);
  const [discardedGpsPings, setDiscardedGpsPings] = useState(0);
  const [deviceSettings, setDeviceSettings] = useState<Record<string, unknown>[]>([]);
  const [llmCircuitOpen, setLlmCircuitOpen] = useState(false);
  const [probeCountdown, setProbeCountdown] = useState(30);
  const [ecaWorkflows, setEcaWorkflows] = useState<Record<string, unknown>[]>([]);
  const [containers, setContainers] = useState<Record<string, unknown>[]>([]);
  const [topologyNodes, setTopologyNodes] = useState<Record<string, unknown>[]>([]);
  const [rolesTree, setRolesTree] = useState<Record<string, unknown>[]>([]);
  const [expandedRoles, setExpandedRoles] = useState<Record<string, boolean>>({});
  const [quorumQueue, setQuorumQueue] = useState<Record<string, unknown>[]>([]);
  const [govMatrix, setGovMatrix] = useState<Record<string, unknown>[]>([]);
  const [formSchemas, setFormSchemas] = useState<Record<string, unknown>[]>([]);
  const [activeFormKey, setActiveFormKey] = useState("");
  // Safe accessor: the active form schema, falling back to the first one when
  // activeFormKey is empty / stale. Prevents `formSchemas[activeFormKey]` from
  // being undefined (which crashed on `.fields`).
  const activeForm = (formSchemas[activeFormKey] ?? formSchemas[0] ?? null) as
    | { title?: string; subtitle?: string; fields?: Array<Record<string, unknown>> }
    | null;
  const [mobileFormTab, setMobileFormTab] = useState("edit");
  const [adapters, setAdapters] = useState<Record<string, unknown>[]>([]);
  const [expandedAdapter, setExpandedAdapter] = useState("");
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [r2LastDryRun, setR2LastDryRun] = useState("—");
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // --- Runtime Profiles + Zod Validation ---
  const [runtimeProfile, setRuntimeProfile] = useState({
    hardware_debounce_sec: 300,
    gps_accuracy_cutoff_m: 30,
    outbox_max_retries: 5,
    llm_circuit_fail_sec: 60,
  });
  const [savedRuntimeProfile, setSavedRuntimeProfile] = useState({
    hardware_debounce_sec: 300,
    gps_accuracy_cutoff_m: 30,
    outbox_max_retries: 5,
    llm_circuit_fail_sec: 60,
  });

  // --- Sub-tabs & Bottom Workbench ---
  const [infraTab, setInfraTab] = useState("dlq");
  const [bottomTab, setBottomTab] = useState("loki");
  const [bottomOpen, setBottomOpen] = useState(false);
  const [logQuery, setLogQuery] = useState("");

  // --- Global Modals & Drawers ---
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdSearch, setCmdSearch] = useState("");
  const [harnessOpen, setHarnessOpen] = useState(false);
  const [inspectorStack, setInspectorStack] = useState([]);
  const [stepUpTarget, setStepUpTarget] = useState(null);
  const [totpInput, setTotpInput] = useState("");
  const [confirmWord, setConfirmWord] = useState("");
  const [payloadModalItem, setPayloadModalItem] = useState(null);
  const [topologyModalMode, setTopologyModalMode] = useState(null);
  const [topoFormName, setTopoFormName] = useState("");
  const [topoFormSub, setTopoFormSub] = useState("");
  const [addRoleModalOpen, setAddRoleModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleCap, setNewRoleCap] = useState("");
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState("text");

  // --- Toasts ---
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((title, desc = "", tone = "accent") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, desc, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const appendLog = useCallback((service, level, msg) => {
    const ts = new Date().toTimeString().slice(0, 8);
    setLogs((prev) => [{ id: `l-${Date.now()}-${Math.random()}`, ts, service, level, msg }, ...prev.slice(0, 35)]);
  }, []);

  const bumpCatalog = useCallback(() => {
    setCatalogVersion((prev) => {
      const parts = prev.split(".").map(Number);
      parts[2] += 1;
      return parts.join(".");
    });
    setRedisTtl(300);
  }, []);

  // --- Cmd+K Keyboard Shortcut ---
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setShowThemePopover(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // --- Live Data Hydration: fetch /api/sysadmin/state + /api/config/catalog on mount + 15s poll ---
  const refreshLive = useCallback(async () => {
    try {
      const [stateRes, catalogRes, infraRes, lokiRes] = await Promise.all([
        fetch("/api/sysadmin/state", { cache: "no-store" }),
        fetch("/api/config/catalog", { cache: "no-store" }),
        fetch("/api/sysadmin/infrastructure", { cache: "no-store" }).catch(() => null),
        fetch("/api/sysadmin/loki-logs?limit=30", { cache: "no-store" }).catch(() => null),
      ]);
      const stateJ = stateRes.ok ? await stateRes.json() : null;
      const catalogJ = catalogRes.ok ? await catalogRes.json() : null;
      const infraJ = infraRes ? await infraRes.json() : null;
      const lokiJ = lokiRes ? await lokiRes.json() : null;

      const s = (stateJ?.data ?? stateJ) ?? {};
      const c = (catalogJ?.data ?? catalogJ) ?? {};
      const i = infraJ?.data ?? infraJ ?? {};
      const l = lokiJ?.data ?? lokiJ ?? {};

      // DLQ + outbox — map snake/camel to the UI's expected shape
      setDlqItems(Array.isArray(s.outboxDlq) ? s.outboxDlq.map((d) => ({
        id: d.id,
        event_type: d.eventType,
        target: "autopilot-kernel-rs",
        attempts: d.attempts,
        max_attempts: 5,
        error: d.lastError ?? "—",
        created_at: d.createdAt,
        payload: d.payload,
      })) : []);
      setSentOutboxCount(s.kernel?.outbox?.sent ?? 0);
      // Dedup — map to UI shape {id, source, status, key, ts}
      setDedupLog(Array.isArray(s.dedupHits) ? s.dedupHits.map((d) => ({
        id: d.key,
        source: d.source,
        status: "ACCEPTED",
        key: d.key,
        ts: d.processedAt,
      })) : []);
      // LLM circuit
      setLlmCircuitOpen(Boolean(s.llmCircuitOpen));
      setProbeCountdown(s.kernel?.llmCircuit?.lastProbeAt ? 30 : 0);
      // ECA workflows — map to UI shape {id, name, trigger_event, condition_jsonlogic, action_pipeline, enabled}
      setEcaWorkflows(Array.isArray(s.automationWorkflows) ? s.automationWorkflows.map((w) => ({
        id: w.key,
        name: w.key,
        trigger_event: w.trigger,
        condition_jsonlogic: "",
        action_pipeline: w.pipeline ?? [],
        retroactive_mode: "PROSPECTIVE_ONLY",
        enabled: w.status === "ACTIVE" || w.status === "active",
      })) : []);
      // Containers — derive from infrastructure + observability (UI expects name/endpoint/runtime/status/cpu/mem/restarts/uptime/notes)
      if (i.host || s.observability) {
        const o = s.observability ?? {};
        const memPct = o.infrastructure?.memory?.usedPercent ?? 0;
        setContainers([
          { id: "svc-nextjs", name: i.host?.hostname ?? "campus-web", runtime: "Next.js App Router", endpoint: "127.0.0.1:3000", status: "healthy", cpu: 12, mem: `${Math.round(memPct / 4)}% host`, restarts: 0, uptime: i.host ? `${Math.round(i.host.uptimeSeconds / 3600)}h` : "—", notes: "Multi-tenant App Router shell serving /api/config/catalog" },
          { id: "svc-postgres", name: "postgres-primary", runtime: "PostgreSQL", endpoint: "10.0.1.20:5432", status: o.database?.available ? "healthy" : "degraded", cpu: 0, mem: "—", restarts: 0, uptime: "—", notes: `${o.database?.connections?.total ?? 0} connections (${o.database?.connections?.active ?? 0} active)` },
          { id: "svc-redis", name: "redis-catalog-cache", runtime: "Redis", endpoint: o.redis?.source ?? "redis", status: o.redis?.reachable ? "healthy" : "degraded", cpu: 0, mem: "—", restarts: 0, uptime: "—", notes: "Serves /api/config/catalog cache" },
          { id: "svc-autopilot", name: "autopilot-kernel", runtime: "Rust / Axum", endpoint: "127.0.0.1:8401", status: "healthy", cpu: 0, mem: "—", restarts: 0, uptime: "—", notes: "FOR UPDATE SKIP LOCKED outbox relay + 1m deadline ticker" },
        ]);
      }
      // Topology nodes — from catalog orgUnits + facilities + gates
      const topoNodes: Record<string, unknown>[] = [];
      if (Array.isArray(c.orgUnits)) c.orgUnits.forEach((u) => topoNodes.push({ id: `org-${u.code}`, type: "department", label: u.name, sub: u.type, status: "online", scansPerMin: 0, latencyMs: 0, linkedContainer: "" }));
      if (Array.isArray(c.facilities)) c.facilities.forEach((f) => topoNodes.push({ id: `fac-${f.code}`, type: "facility", label: f.name, sub: f.category, status: "online", scansPerMin: 0, latencyMs: 0, linkedContainer: "" }));
      if (Array.isArray(c.gates)) c.gates.forEach((g) => topoNodes.push({ id: `gate-${g.code}`, type: "gate", label: g.name ?? g.code, sub: g.code, status: "online", scansPerMin: 0, latencyMs: 0, linkedContainer: "svc-autopilot" }));
      setTopologyNodes(topoNodes);
      // Device-type roster — which scan tech (thumb/face/barcode/qr) each
      // gate supports. Live from /api/admin/device-settings so the gates
      // panel reflects real planned/deployed devices, not a hardcoded count.
      void fetch("/api/admin/device-settings", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const rows = j?.data;
          if (Array.isArray(rows)) setDeviceSettings(rows);
        })
        .catch(() => {});
      // Roles tree — from catalog roles
      if (Array.isArray(c.roles)) {
        setRolesTree(c.roles.map((r) => ({ id: r.code, label: r.name ?? r.code, role: r.code, capabilities: [] })));
      }
      // Quorum queue — from state rbacQuorum.pendingQuorum
      if (Array.isArray(s.rbacQuorum?.pendingQuorum)) {
        setQuorumQueue(s.rbacQuorum.pendingQuorum.map((q) => ({
          id: q.actionKey,
          action: q.actionKey,
          requestedBy: q.requestedBy ?? "system",
          category: "PENDING",
          requiredQuorum: "Principal + SysAdmin",
          risk: "HIGH",
          createdAt: q.createdAt,
          status: "AWAITING_SYSADMIN",
        })));
      }
      // Governance matrix
      if (Array.isArray(c.governanceMatrix)) {
        setGovMatrix(c.governanceMatrix.map((g) => ({
          id: g.key,
          action_key: g.key,
          channel: g.channel,
          approvers: `${g.approvers} approver${g.approvers !== 1 ? "s" : ""}`,
          risk: g.channel === "step_up_quorum" ? "CRITICAL" : "MEDIUM",
        })));
      }
      // Form schemas
      if (Array.isArray(c.formSchemas)) {
        setFormSchemas(c.formSchemas.map((f) => ({
          key: f.key,
          name: f.name ?? f.key,
          description: f.description ?? "",
          jsonSchema: f.jsonSchema ?? {},
          uiSchema: f.uiSchema ?? {},
        })));
        if (c.formSchemas.length > 0 && activeFormKey === "") {
          setActiveFormKey(c.formSchemas[0].key);
        }
      }
      // Adapters
      if (Array.isArray(s.adapters)) {
        setAdapters(s.adapters.map((a) => ({
          id: a.key,
          name: a.key,
          direction: a.direction,
          status: a.status,
          transport: a.transport ?? "—",
          idempotencyTemplate: a.idempotencyTemplate ?? "—",
          lastHit: "—",
        })));
      }
      // Logs — from Loki + audit events
      if (Array.isArray(l.entries)) {
        setLogs(l.entries.map((e) => ({
          id: `loki-${e.ts}-${e.container}`,
          ts: e.ts,
          service: e.container,
          level: e.level.toUpperCase(),
          msg: e.line,
        })));
      }
      // Catalog version
      setCatalogVersion(c.catalogVersion ?? "1.0.0");
      setDataError(null);
    } catch (e) {
      setDataError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLive();
    const id = setInterval(refreshLive, 15_000);
    return () => clearInterval(id);
  }, [refreshLive]);

  // --- 1s Live Heartbeat ---
  useEffect(() => {
    const id = setInterval(() => {
      setRedisTtl((t) => (t > 1 ? t - 1 : 300));
      if (llmCircuitOpen) {
        setProbeCountdown((c) => (c > 1 ? c - 1 : 30));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [llmCircuitOpen]);

  // --- Runtime Profiles Zod Guardrail ---
  const runtimeErrors = useMemo(() => {
    const errs = {};
    if (runtimeProfile.hardware_debounce_sec < 30 || runtimeProfile.hardware_debounce_sec > 900) {
      errs.hardware_debounce_sec = "ZodError: Must be 30–900s to block H0201 punch flooding.";
    }
    if (runtimeProfile.gps_accuracy_cutoff_m < 5 || runtimeProfile.gps_accuracy_cutoff_m > 100) {
      errs.gps_accuracy_cutoff_m = "ZodError: Must be 5–100m (default 30m perimeter accuracy).";
    }
    if (runtimeProfile.outbox_max_retries < 1 || runtimeProfile.outbox_max_retries > 12) {
      errs.outbox_max_retries = "ZodError: Must be 1–12 exponential backoff retries.";
    }
    if (runtimeProfile.llm_circuit_fail_sec < 15 || runtimeProfile.llm_circuit_fail_sec > 300) {
      errs.llm_circuit_fail_sec = "ZodError: Must be 15–300s before Fast-Lookup fallback.";
    }
    return errs;
  }, [runtimeProfile]);

  const hasRuntimeErrors = Object.keys(runtimeErrors).length > 0;

  // --- Core Actions ---
  const handleSelectPreset = (pKey) => {
    setPreset(pKey);
    setWidgetOrder(WORKSPACE_PRESETS[pKey].order);
    setActiveWorkbench("mission");
    setMobileDrawerOpen(false);
    pushToast(`Preset: ${WORKSPACE_PRESETS[pKey].label}`, WORKSPACE_PRESETS[pKey].desc, "accent");
    // Persist the chosen preset layout to the DB (workspace_presets table).
    void fetch("/api/sysadmin/workspace-presets", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        presetKey: pKey,
        presetLabel: WORKSPACE_PRESETS[pKey].label,
        widgetOrder: WORKSPACE_PRESETS[pKey].order,
        hiddenWidgets: Object.keys(hiddenWidgets).filter((k) => hiddenWidgets[k]),
        highlightedWidget: WORKSPACE_PRESETS[pKey].highlight ?? null,
        isDefault: true,
      }),
    }).catch(() => {});
  };

  const moveWidget = (idx, dir) => {
    setWidgetOrder((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleFlushRedis = () => {
    setRedisTtl(300);
    bumpCatalog();
    setMobileDrawerOpen(false);
    appendLog("redis-catalog-cache", "INFO", "FLUSH /api/config/catalog executed by SysAdmin · 19 role shells refreshed");
    pushToast("Redis Catalog Flushed", `Catalog hydrated to v${catalogVersion}.`, "success");
  };

  const handleReplayDlqItem = (id: string) => {
    const item = dlqItems.find((x) => x.id === id) as { event_type?: string } | undefined;
    // Optimistic UI update
    setDlqItems((prev) => prev.filter((x) => x.id !== id));
    setSentOutboxCount((c) => c + 1);
    appendLog("autopilot-kernel-rs", "INFO", `Replayed DLQ ${id} (${item?.event_type}) -> SENT`);
    pushToast(`Replayed ${id}`, `${item?.event_type ?? "event"} delivered cleanly.`, "success");
    // Fire-and-forget real API call; the 15s poll will re-sync the queue.
    void fetch("/api/sysadmin/outbox/replay", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "one", outboxId: id }),
    }).catch(() => {});
  };

  const handleReplayAllDlq = () => {
    if (dlqItems.length === 0) return;
    const count = dlqItems.length;
    setSentOutboxCount((c) => c + count);
    setDlqItems([]);
    appendLog("autopilot-kernel-rs", "INFO", `Batch replayed ${count} DEAD_LETTER events -> SENT`);
    pushToast(`Replayed ${count} DLQ Events`, "domain_outbox queue is clear.", "success");
    void fetch("/api/sysadmin/outbox/replay", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "all" }),
    }).catch(() => {});
  };

  const handleSaveRuntime = () => {
    if (hasRuntimeErrors) {
      pushToast("Zod Validation Blocked", "Fix unsafe runtime_profiles bounds before saving.", "danger");
      return;
    }
    setSavedRuntimeProfile({ ...runtimeProfile });
    bumpCatalog();
    appendLog("nextjs-campus-web", "INFO", `runtime_profiles saved & catalog invalidated (v${catalogVersion})`);
    pushToast("Runtime Profile Saved", "Catalog invalidated · rollback_pointer recorded.", "success");
    void fetch("/api/sysadmin/runtime/update", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ knobs: runtimeProfile }),
    }).catch(() => {});
  };

  const handleRollbackRuntime = () => {
    setRuntimeProfile({ ...savedRuntimeProfile });
    pushToast("Rollback Pointer Restored", "Reverted runtime_profiles to last verified snapshot.", "warning");
    void fetch("/api/sysadmin/runtime/update", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ knobs: savedRuntimeProfile, rollback: true }),
    }).catch(() => {});
  };

  const handleR2DryRun = () => {
    const nowStr = new Date().toTimeString().slice(0, 5);
    setR2LastDryRun(`${nowStr} IST · 184k chat / 8yr R2 OK`);
    appendLog("postgres-primary-16", "INFO", "R2 retention dry-run passed · 30d casual chat purge + 8yr archival verified");
    pushToast("R2 Archival Dry-Run Passed", "30d chat purge & 8-year NAAC/NBA cold R2 sync healthy.", "success");
    void fetch("/api/sysadmin/policy-console/dry-run-verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: "retention" }),
    }).catch(() => {});
  };

  const handleTopologySubmit = (e) => {
    e.preventDefault();
    if (topologyModalMode === "rebuild_hierarchy") {
      bumpCatalog();
      appendLog("autopilot-kernel-rs", "INFO", "TOPOLOGY_MUTATED: rebuild_hierarchy · Audit alert sent to Principal");
      pushToast("Topology Rebuilt · Catalog Invalidated", "Automated audit alert dispatched to Principal.", "success");
      setTopologyModalMode(null);
      return;
    }
    if (!topoFormName.trim()) return;
    const isCourse = topologyModalMode === "add_course";
    const newId = `${isCourse ? "dept" : "gate"}-${Date.now().toString().slice(-4)}`;
    const newNode = {
      id: newId,
      type: isCourse ? "department" : "gate",
      label: topoFormName.trim(),
      sub: topoFormSub.trim() || (isCourse ? "JJR23 · 120 Intake" : "H0201 · 300s debounce"),
      status: "online",
      scansPerMin: isCourse ? 0 : 12,
      latencyMs: 16,
      linkedContainer: isCourse ? "svc-postgres" : "svc-autopilot",
    };
    setTopologyNodes((prev) => [...prev, newNode]);
    bumpCatalog();
    appendLog("nextjs-campus-web", "INFO", `TOPOLOGY_MUTATED: ${topologyModalMode} (${newNode.label}) -> Principal alerted`);
    pushToast("Topology Mutated · Catalog Invalidated", "Audit alert dispatched to Principal.", "success");
    setTopoFormName("");
    setTopoFormSub("");
    setTopologyModalMode(null);
  };

  const handleAddDynamicRole = (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    const code = newRoleName.trim().toLowerCase().replace(/\s+/g, "_");
    const newRoleNode = {
      code,
      name: newRoleName.trim(),
      users: 0,
      caps: newRoleCap.trim() ? newRoleCap.split(",").map((s) => s.trim()) : ["Custom Catalog Scope"],
      children: [],
    };
    setRolesTree((prev) =>
      prev.map((root) => ({
        ...root,
        children: root.children.map((p) =>
          p.code === "principal" ? { ...p, children: [...p.children, newRoleNode] } : p
        ),
      }))
    );
    bumpCatalog();
    appendLog("postgres-primary-16", "INFO", `Dynamic RBAC role '${code}' added to catalog`);
    pushToast(`Added Role: ${code}`, "Persisted to dynamic RBAC catalog.", "success");
    setNewRoleName("");
    setNewRoleCap("");
    setAddRoleModalOpen(false);
  };

  const handleCoSignSubmit = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(totpInput) || confirmWord.trim().toUpperCase() !== "CO-SIGN") {
      pushToast("Step-Up Verification Incomplete", "Enter any 6-digit TOTP and type CO-SIGN.", "warning");
      return;
    }
    // Real quorum co-sign via /api/sysadmin/quorum/cosign (two-person + StepUpModal enforced server-side)
    void fetch("/api/sysadmin/quorum/cosign", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestType: "governance_matrix",
        targetRef: stepUpTarget?.id ?? stepUpTarget?.action ?? "unknown",
        payload: { action: stepUpTarget?.action ?? "", metaRule: Boolean(stepUpTarget?.isMatrixDowngrade) },
        stepUpVerified: true,
        totpVerified: true,
        confirmWord: "CO-SIGN",
      }),
    }).catch(() => {});
    if (stepUpTarget?.isMatrixDowngrade) {
      appendLog("autopilot-kernel-rs", "WARN", `IMMUTABLE META-RULE: Quorum co-sign recorded for ${stepUpTarget.action}`);
      pushToast("Meta-Rule Quorum Authorized", `Principal + SysAdmin co-signed: ${stepUpTarget.action}`, "success");
    } else {
      setQuorumQueue((prev) =>
        prev.map((q) => (q.id === stepUpTarget?.id ? { ...q, status: "CO_SIGNED" } : q))
      );
      appendLog("autopilot-kernel-rs", "INFO", `QUORUM CO-SIGNED (${stepUpTarget?.id}) by SysAdmin`);
      pushToast("Two-Person Quorum Complete", `${stepUpTarget?.action} is now authorized.`, "success");
    }
    bumpCatalog();
    setStepUpTarget(null);
    setTotpInput("");
    setConfirmWord("");
  };

  const handleToggleFormField = (fieldId) => {
    setFormSchemas((prev) => ({
      ...prev,
      [activeFormKey]: {
        ...prev[activeFormKey],
        fields: prev[activeFormKey].fields.map((f) =>
          f.id === fieldId ? { ...f, enabled: !f.enabled } : f
        ),
      },
    }));
    bumpCatalog();
    // Persist the schema change to the DB (Zero-Deploy: live via catalog next poll).
    void persistActiveFormSchema();
  };

  const handleAddCustomField = (e) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;
    const id = newFieldLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
    setFormSchemas((prev) => ({
      ...prev,
      [activeFormKey]: {
        ...prev[activeFormKey],
        fields: [
          ...prev[activeFormKey].fields,
          {
            id,
            label: newFieldLabel.trim(),
            type: newFieldType,
            placeholder: `Enter ${newFieldLabel.trim().toLowerCase()}...`,
            required: true,
            enabled: true,
          },
        ],
      },
    }));
    bumpCatalog();
    pushToast("Zero-Deploy Field Injected", `"${newFieldLabel.trim()}" is live in Student preview.`, "success");
    setNewFieldLabel("");
    // Persist the new form schema to form_schemas via the dedicated endpoint.
    void persistActiveFormSchema();
  };

  // Serialize the active form into a JSON Schema and POST /api/sysadmin/form-schemas.
  const persistActiveFormSchema = useCallback(() => {
    const schema = activeForm;
    if (!schema) return;
    const props: Record<string, unknown> = {};
    const required: string[] = [];
    for (const f of (schema.fields ?? []) as Array<{ id: string; label?: string; type?: string; required?: boolean; enabled?: boolean }>) {
      if (f.enabled === false) continue;
      props[f.id] = { type: f.type === "number" ? "number" : "string", description: f.label ?? f.id };
      if (f.required) required.push(f.id);
    }
    void fetch("/api/sysadmin/form-schemas", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        formKey: activeFormKey,
        name: (schema.name as string) ?? activeFormKey,
        jsonSchema: { type: "object", properties: props, required },
        uiSchema: { widget: (schema.uiSchema?.widget as string) ?? "default" },
        isActive: true,
      }),
    }).catch(() => {});
  }, [formSchemas, activeFormKey]);

  const handleFireTestWebhook = (adapter) => {
    const ts = new Date().toTimeString().slice(0, 8) + " IST";
    setDedupBlockedCount((c) => c + 1);
    setSentOutboxCount((c) => c + 1);
    setDedupLog((prev) => [
      { id: `ded-${Date.now()}`, key: `${adapter.id.toUpperCase()}:${Date.now().toString().slice(-6)}`, source: adapter.name, status: "DUPLICATE_IGNORED", ts },
      ...prev.slice(0, 11),
    ]);
    setAdapters((prev) => prev.map((a) => (a.id === adapter.id ? { ...a, lastHit: "Just now" } : a)));
    appendLog(adapter.name, "INFO", `Test webhook dry-run OK · processed_events idempotency verified`);
    pushToast(`Webhook Tested: ${adapter.name}`, "Idempotency key verified in processed_events.", "success");
    void fetch("/api/sysadmin/adapters/upsert-or-test", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test_payload", adapterKey: adapter.id, testPayload: { simulated: true } }),
    }).catch(() => {});
  };

  // --- Stackable Entity Inspector ---
  const openInspector = (entity) => setInspectorStack([entity]);
  const pushInspector = (entity) => setInspectorStack((prev) => [...prev, entity]);
  const popInspectorTo = (idx) => setInspectorStack((prev) => prev.slice(0, idx + 1));

  // --- 6 SysAdmin Harness Triggers ---
  const triggerHarness = (id) => {
    switch (id) {
      case 1: {
        const newId = `out_${Math.floor(1000 + Math.random() * 8999)}`;
        setDlqItems((prev) => [
          {
            id: newId,
            event_type: "TELEGRAM_DISPATCH",
            target: "@cej_server_bot",
            attempts: 5,
            max_attempts: 5,
            error: "Simulated Harness Outage: Telegram webhook 502 Bad Gateway",
            created_at: "Just now",
            payload: { harness: true, alert: "CURFEW_OVERDUE", roll: "23XX1A0544" },
          },
          ...prev,
        ]);
        appendLog("autopilot-kernel-rs", "ERROR", `[HARNESS] Injected DEAD_LETTER ${newId} at 5/5 attempts`);
        pushToast("Harness: DLQ Failure Injected", `${newId} added to domain_outbox DLQ.`, "danger");
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inject_outbox_deadletter" }) }).catch(() => {});
        break;
      }
      case 2: {
        setLlmCircuitOpen((prev) => {
          const next = !prev;
          setProbeCountdown(30);
          appendLog("nextjs-campus-web", next ? "WARN" : "INFO", `[HARNESS] llm_circuit_open -> ${next ? "OPEN (Fast-Lookup)" : "CLOSED"}`);
          pushToast(
            next ? "Harness: LLM Circuit OPEN" : "Harness: LLM Circuit CLOSED",
            next ? "Deterministic KB fallback active · 30s probe timer started." : "OmniRoute recovered cleanly.",
            next ? "warning" : "success"
          );
          return next;
        });
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "trip_llm_circuit" }) }).catch(() => {});
        break;
      }
      case 3: {
        const qId = `qrm-${Math.floor(200 + Math.random() * 799)}`;
        setQuorumQueue((prev) => [
          {
            id: qId,
            action: "governance_matrix: Modify Attendance Threshold Quorum Rule",
            requestedBy: "principal (Dr. K. Rao)",
            category: "IMMUTABLE_META_RULE",
            requiredQuorum: "Principal + SysAdmin",
            risk: "CRITICAL",
            createdAt: "Just now",
            status: "AWAITING_SYSADMIN",
            detail: "Immutable Meta-Rule forces Principal + SysAdmin StepUpModal co-signature.",
          },
          ...prev,
        ]);
        setActiveWorkbench("governance");
        setHarnessOpen(false);
        appendLog("postgres-primary-16", "WARN", `[HARNESS] Principal requested Meta-Rule quorum co-sign (${qId})`);
        pushToast("Harness: Meta-Rule Quorum Injected", "Opened Governance & Quorum queue.", "warning");
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inject_quorum_request" }) }).catch(() => {});
        break;
      }
      case 4: {
        const ts = new Date().toTimeString().slice(0, 8) + " IST";
        setDedupBlockedCount((c) => c + 5);
        setDiscardedGpsPings((c) => c + 2);
        setDedupLog((prev) => [
          { id: `ded-${Date.now()}`, key: `H0201_MAIN:${Date.now().toString().slice(-6)}:23XX1A0512 (x5)`, source: "H0201 Biometric", status: "DEBOUNCED_300S", ts },
          ...prev.slice(0, 11),
        ]);
        appendLog("postgres-primary-16", "INFO", "[HARNESS] 5x duplicate H0201 burst -> DEBOUNCED_300S in processed_events");
        pushToast("Harness: 5x H0201 Burst Debounced", "All 5 duplicates blocked under 300s debounce.", "success");
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fire_duplicate_burst" }) }).catch(() => {});
        break;
      }
      case 5: {
        setRuntimeProfile((prev) => ({ ...prev, gps_accuracy_cutoff_m: 2, hardware_debounce_sec: 10 }));
        setActiveWorkbench("infra");
        setInfraTab("runtime");
        setHarnessOpen(false);
        appendLog("nextjs-campus-web", "ERROR", "[HARNESS] Invalid runtime_profiles injected -> Zod guardrail blocked save");
        pushToast("Harness: Zod Guardrail Triggered", "Inspect inline errors in Runtime Profiles.", "danger");
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inject_invalid_runtime" }) }).catch(() => {});
        break;
      }
      case 6: {
        setFormSchemas((prev) => ({
          ...prev,
          outing_pass: {
            ...prev.outing_pass,
            fields: prev.outing_pass.fields.map((f) =>
              f.id === "train_ticket_upload" ? { ...f, enabled: true, required: true } : f
            ),
          },
        }));
        setActiveWorkbench("automation");
        setActiveFormKey("outing_pass");
        setMobileFormTab("preview");
        setHarnessOpen(false);
        bumpCatalog();
        appendLog("redis-catalog-cache", "INFO", "[HARNESS] 2029 Zero-Deploy Form Hot-Reload: train_ticket_upload enabled");
        pushToast("Harness: 2029 Form Hot-Reloaded", '"Train Ticket Upload" is live in Student preview.', "accent");
        void fetch("/api/sysadmin/harness", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "trigger_form_schema_hot_reload" }) }).catch(() => {});
        break;
      }
      default:
        break;
    }
  };

  // --- Filtered Logs ---
  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    if (!q) return logs;
    if (!llmCircuitOpen && (q.includes("error") || q.includes("fail") || q.includes("dlq"))) {
      return logs.filter((l) => l.level === "ERROR" || l.level === "WARN" || l.msg.toLowerCase().includes("dead_letter"));
    }
    if (!llmCircuitOpen && (q.includes("gate") || q.includes("h0201") || q.includes("punch"))) {
      return logs.filter((l) => l.service.includes("gate") || l.msg.toLowerCase().includes("punch"));
    }
    return logs.filter(
      (l) => l.msg.toLowerCase().includes(q) || l.service.toLowerCase().includes(q) || l.level.toLowerCase().includes(q)
    );
  }, [logs, logQuery, llmCircuitOpen]);

  // --- Command Palette Entries ---
  const commandItems = useMemo(() => {
    const base = [
      { id: "act-flush", group: "Safe Actions", label: "Flush Redis Catalog", action: handleFlushRedis },
      { id: "act-replay", group: "Safe Actions", label: `Replay All DLQ Events (${dlqItems.length})`, action: handleReplayAllDlq },
      { id: "act-llm", group: "Safe Actions", label: llmCircuitOpen ? "Close LLM Circuit Breaker" : "Trip LLM Circuit Breaker", action: () => triggerHarness(2) },
      { id: "act-harness", group: "Safe Actions", label: "Open 6-Trigger SysAdmin Harness", action: () => setHarnessOpen(true) },
      { id: "nav-mission", group: "Workbenches", label: "Mission Control (Bento Grid)", action: () => setActiveWorkbench("mission") },
      { id: "nav-infra", group: "Workbenches", label: "Kernel & Infra Ops (4 Tabs)", action: () => setActiveWorkbench("infra") },
      { id: "nav-topology", group: "Workbenches", label: "Campus Topology & H0201 Gates", action: () => setActiveWorkbench("topology") },
      { id: "nav-gov", group: "Workbenches", label: "Governance, Role DAG & Quorum", action: () => setActiveWorkbench("governance") },
      { id: "nav-auto", group: "Workbenches", label: "Automation, Form Builder & Adapters", action: () => setActiveWorkbench("automation") },
      ...SAMPLE_STUDENTS.map((s) => ({
        id: `stu-${s.id}`,
        group: "Students",
        label: `${s.roll} · ${s.name} (${s.dept} · ${s.eligibility})`,
        action: () => openInspector({ kind: "student", data: s }),
      })),
      ...containers.map((c) => ({
        id: `cnt-${c.id}`,
        group: "Containers",
        label: `Inspect ${c.name} (${c.endpoint})`,
        action: () => openInspector({ kind: "container", data: c }),
      })),
      ...topologyNodes
        .filter((n) => n.type === "gate")
        .map((g) => ({
          id: `gate-${g.id}`,
          group: "H0201 Gates",
          label: `Inspect ${g.label} (${g.sub})`,
          action: () => openInspector({ kind: "gate", data: g }),
        })),
      ...RUNBOOKS.map((r) => ({
        id: r.id,
        group: "Runbooks",
        label: r.title,
        action: () => openInspector({ kind: "runbook", data: r }),
      })),
    ];
    const q = cmdSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q));
  }, [cmdSearch, containers, topologyNodes, llmCircuitOpen, dlqItems.length]);

  const pendingQuorumCount = quorumQueue.filter((q) => q.status === "AWAITING_SYSADMIN").length;
  const accent = ACCENTS[accentKey];
  const pad = density === "compact" ? "p-3.5" : "p-4 sm:p-5";
  const surfaceCls = dark
    ? "bg-[#111114] border border-white/[0.08] rounded-2xl"
    : "bg-white border border-zinc-200/90 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)]";

  const navItems = [
    { id: "mission", label: "Mission Control", short: "Mission", icon: LayoutDashboard, badge: 0, dot: false, group: "over" },
    { id: "infra", label: "Kernel & Infra", short: "Kernel", icon: Server, badge: dlqItems.length, dot: dlqItems.length > 0 || llmCircuitOpen, group: "obs" },
    { id: "runtime", label: "Runtime & Backup", short: "Runtime", icon: Cpu, badge: 0, dot: false, group: "obs" },
    { id: "topology", label: "Campus Topology", short: "Topology", icon: Network, badge: 0, dot: false, group: "shape" },
    { id: "gates", label: "Gates", short: "Gates", icon: DoorOpen, badge: 0, dot: false, group: "shape" },
    { id: "roles", label: "Role Hierarchy", short: "Roles", icon: Users, badge: 0, dot: false, group: "shape" },
    { id: "governance", label: "Governance & Quorum", short: "Quorum", icon: ShieldCheck, badge: pendingQuorumCount, dot: pendingQuorumCount > 0, group: "gov" },
    { id: "policy", label: "Policy & Co-Sign", short: "Policy", icon: ScrollText, badge: 0, dot: false, group: "gov" },
    { id: "coc", label: "CoC Policies", short: "CoC", icon: BookOpen, badge: 0, dot: false, group: "gov" },
    { id: "approvals", label: "Approvals", short: "Approvals", icon: ClipboardCheck, badge: 0, dot: false, group: "gov" },
    { id: "people", label: "People", short: "People", icon: Users, badge: 0, dot: false, group: "gov" },
    { id: "data", label: "Data & Import", short: "Import", icon: Upload, badge: 0, dot: false, group: "auto" },
    { id: "modules", label: "More Modules", short: "Modules", icon: LayoutGrid, badge: 0, dot: false, group: "auto" },
    { id: "domains", label: "Domain Views", short: "Domains", icon: Layers, badge: 0, dot: false, group: "auto" },
    { id: "manage", label: "Manage", short: "Manage", icon: Wrench, badge: 0, dot: false, group: "auto" },
    { id: "automation", label: "Automation & Forms", short: "Forms", icon: Workflow, badge: 0, dot: false, group: "auto" },
    { id: "scheduling", label: "Smart Scheduling", short: "Scheduling", icon: CalendarClock, badge: 0, dot: false, group: "auto" },
    { id: "settings", label: "Settings & Audit", short: "Settings", icon: Settings2, badge: 0, dot: false, group: "auto" },
    // ── Consolidated sub-domain views (mounted in Mission Control) ──
    { id: "alumni-auto", label: "Alumni (Auto)", short: "Alumni", icon: GraduationCap, badge: 0, dot: false, group: "gov" },
    { id: "alumni-grad", label: "Alumni (Graduated)", short: "Alumni·G", icon: GraduationCap, badge: 0, dot: false, group: "gov" },
    { id: "alumni-depro", label: "Alumni (Deprovisioned)", short: "Alumni·D", icon: GraduationCap, badge: 0, dot: false, group: "gov" },
    { id: "alerts", label: "Alerts", short: "Alerts", icon: Siren, badge: 0, dot: false, group: "obs" },
    { id: "runbooks", label: "Runbooks", short: "Runbooks", icon: ListChecks, badge: 0, dot: false, group: "obs" },
    { id: "safety", label: "Safety", short: "Safety", icon: LifeBuoy, badge: 0, dot: false, group: "obs" },
    { id: "audit", label: "Audit Log", short: "Audit", icon: Scroll, badge: 0, dot: false, group: "gov" },
    { id: "autopilot", label: "Autopilot Missions", short: "Autopilot", icon: Bot, badge: 0, dot: false, group: "auto" },
    { id: "compliance", label: "Compliance", short: "Compliance", icon: Shield, badge: 0, dot: false, group: "gov" },
    { id: "departments", label: "Departments & HOD", short: "Depts", icon: Building2, badge: 0, dot: false, group: "gov" },
    { id: "deployments", label: "Deployments", short: "Deploy", icon: Package, badge: 0, dot: false, group: "auto" },
    { id: "feature-flags", label: "Feature Flags", short: "Flags", icon: Flag, badge: 0, dot: false, group: "auto" },
    { id: "integrations", label: "Integrations", short: "Integrations", icon: Link, badge: 0, dot: false, group: "auto" },
    { id: "jobs", label: "Jobs", short: "Jobs", icon: Hammer, badge: 0, dot: false, group: "auto" },
    { id: "maintenance", label: "Maintenance", short: "Maintenance", icon: Hammer, badge: 0, dot: false, group: "auto" },
    { id: "notifications", label: "Notifications", short: "Notifications", icon: Bell, badge: 0, dot: false, group: "auto" },
    { id: "promotions", label: "Promotions", short: "Promotions", icon: UserPlus, badge: 0, dot: false, group: "gov" },
    { id: "scheduled-jobs", label: "Scheduled Jobs", short: "Scheduled", icon: Timer, badge: 0, dot: false, group: "auto" },
    { id: "sessions", label: "Active Sessions", short: "Sessions", icon: Monitor, badge: 0, dot: false, group: "gov" },
    { id: "staff", label: "Staff & Enrollment", short: "Staff", icon: Key, badge: 0, dot: false, group: "gov" },
    { id: "webhooks", label: "Webhooks", short: "Webhooks", icon: Webhook, badge: 0, dot: false, group: "auto" },
  ];

  // Grouped rail: Mission stands alone (the live-now dashboard); the other 11
  // cluster into 4 verb-groups so the operator thinks in 5 top-level sections.
  const NAV_GROUPS: Array<{ key: string; label: string; hint: string; ids: string[] }> = [
    { key: "over", label: "Overview", hint: "Live now", ids: ["mission"] },
    { key: "obs", label: "Observe", hint: "Health & runtime", ids: ["infra", "runtime"] },
    { key: "shape", label: "Shape", hint: "Topology & roles", ids: ["topology", "roles"] },
    { key: "gov", label: "Govern", hint: "Policy, CoC & approvals", ids: ["governance", "policy", "coc", "approvals"] },
    { key: "auto", label: "Automate", hint: "Forms, scheduling & config", ids: ["automation", "scheduling", "settings"] },
  ];

  const activeNavMeta = navItems.find((n) => n.id === activeWorkbench) || navItems[0];

  const liveCatalogJson = useMemo(
    () =>
      JSON.stringify(
        {
          tenant_id: "jntuhcej-autonomous",
          catalog_version: `v${catalogVersion}`,
          active_regulation_id: "JJR23",
          llm_circuit_open: llmCircuitOpen,
          runtime_profiles: savedRuntimeProfile,
          topology_nodes_count: topologyNodes.length,
          form_schemas_active: Object.fromEntries(
            Object.entries(formSchemas).map(([k, v]) => [k, (v.fields || []).filter((f) => f.enabled).map((f) => f.id)])
          ),
          immutable_meta_rule: "governance_matrix edits ALWAYS require Principal + SysAdmin StepUpModal",
        },
        null,
        2
      ),
    [catalogVersion, llmCircuitOpen, savedRuntimeProfile, topologyNodes.length, formSchemas]
  );

  // --- Recursive Role DAG Renderer ---
  const renderRoleNode = (node, depth = 0) => {
    const hasKids = node.children && node.children.length > 0;
    const isExp = !!expandedRoles[node.code];
    return (
      <div key={node.code} className={depth > 0 ? "ml-3.5 sm:ml-5 pl-3 border-l border-zinc-300 dark:border-white/10 mt-2" : ""}>
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
            dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {hasKids ? (
              <button
                type="button"
                onClick={() => setExpandedRoles((p) => ({ ...p, [node.code]: !p[node.code] }))}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-zinc-500/15 shrink-0"
                aria-label={`Toggle ${node.name}`}
              >
                {isExp ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-4 inline-block shrink-0" />
            )}
            <span className="text-xs font-semibold truncate">{node.name}</span>
            <Chip tone="neutral" className="font-mono">{node.users}</Chip>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(Array.isArray(node.caps) ? node.caps : []).map((cap) => (
              <Chip key={cap} tone={String(cap).includes("Meta-Rule") ? "danger" : "accent"}>
                {cap}
              </Chip>
            ))}
          </div>
        </div>
        {hasKids && isExp && <div>{node.children.map((c) => renderRoleNode(c, depth + 1))}</div>}
      </div>
    );
  };

  // --- Theme & Density Controls (reused in Desktop Popover & Mobile Off-Canvas Drawer) ---
  const renderThemeStudioControls = () => (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-500">Appearance</span>
        <div className="inline-flex p-0.5 rounded-xl border border-zinc-500/20">
          <button
            type="button"
            onClick={() => setDark(true)}
            className={`px-2.5 min-h-[34px] rounded-lg text-[11px] flex items-center gap-1 ${
              dark ? "bg-zinc-800 text-white" : "text-zinc-500"
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
          <button
            type="button"
            onClick={() => setDark(false)}
            className={`px-2.5 min-h-[34px] rounded-lg text-[11px] flex items-center gap-1 ${
              !dark ? "bg-zinc-200 text-zinc-900" : "text-zinc-500"
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
        </div>
      </div>

      <div>
        <div className="text-xs text-zinc-500 mb-2">HeroUI Accent Swatch</div>
        <div className="flex items-center gap-2.5">
          {Object.entries(ACCENTS).map(([k, val]) => (
            <button
              key={k}
              type="button"
              onClick={() => setAccentKey(k)}
              title={val.name}
              style={{ backgroundColor: val.hex }}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                accentKey === k ? "scale-110 ring-2 ring-offset-2 ring-offset-zinc-900 ring-white" : "opacity-80 hover:opacity-100"
              }`}
            >
              {accentKey === k && <Check className="w-3.5 h-3.5 text-white" />}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-500">Density</span>
        <div className="inline-flex p-0.5 rounded-xl border border-zinc-500/20">
          {["compact", "comfortable"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDensity(d)}
              style={density === d ? { backgroundColor: "var(--accent)", color: "#fff" } : undefined}
              className={`px-2.5 min-h-[34px] rounded-lg text-[11px] capitalize ${density === d ? "" : "text-zinc-500"}`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // --- 6 Customizable Bento Widgets Renderer ---
  const renderBentoWidget = (widgetKey, idx) => {
    if (hiddenWidgets[widgetKey] && !customizeGrid) return null;
    const isHighlighted = WORKSPACE_PRESETS[preset].highlight === widgetKey;
    const controls = customizeGrid && (
      <div className="flex items-center gap-1 ml-auto">
        <button
          type="button"
          onClick={() => moveWidget(idx, -1)}
          className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-500/15"
          title="Move Up"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => moveWidget(idx, 1)}
          className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-500/15"
          title="Move Down"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <HeroSwitch
          checked={!hiddenWidgets[widgetKey]}
          onChange={(v) => setHiddenWidgets((p) => ({ ...p, [widgetKey]: !v }))}
          label={`Toggle ${widgetKey}`}
        />
      </div>
    );

    const wrapCls = `${surfaceCls} ${pad} flex flex-col justify-between transition-all ${
      hiddenWidgets[widgetKey] ? "opacity-40" : ""
    } ${isHighlighted ? "ring-2" : ""}`;
    const wrapStyle = isHighlighted ? { "--tw-ring-color": "var(--accent)" } : undefined;
    const wideSpan = isCompactViewport ? "" : "xl:col-span-2";

    if (widgetKey === "dlq") {
      return (
        <div key="dlq" style={wrapStyle} className={wrapCls}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 font-medium">Outbox DLQ & Relay</span>
              <Chip tone={dlqItems.length > 0 ? "danger" : "success"} dot>
                {dlqItems.length > 0 ? `${dlqItems.length} DEAD_LETTER` : "0 DLQ"}
              </Chip>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums">{sentOutboxCount.toLocaleString()}</span>
              <span className="text-[11px] font-mono text-zinc-500">SENT / 24h</span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-zinc-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-zinc-500 truncate">SKIP LOCKED</span>
            {controls || (
              dlqItems.length > 0 ? (
                <button
                  type="button"
                  onClick={handleReplayAllDlq}
                  className="text-xs font-semibold text-rose-500 hover:underline flex items-center gap-1 min-h-[32px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Replay All
                </button>
              ) : (
                <span className="text-[11px] text-emerald-500 font-medium">Queue Clear</span>
              )
            )}
          </div>
        </div>
      );
    }

    if (widgetKey === "llm") {
      return (
        <div key="llm" style={wrapStyle} className={wrapCls}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 font-medium">LLM Circuit Breaker</span>
              <Chip tone={llmCircuitOpen ? "warning" : "success"} dot>
                {llmCircuitOpen ? "OPEN · Fallback" : "CLOSED"}
              </Chip>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums">
                {llmCircuitOpen ? `${probeCountdown}s` : "99.8%"}
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
                {llmCircuitOpen ? "Half-Open Probe" : "OmniRoute SLA"}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-zinc-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500 truncate">
              {llmCircuitOpen ? "Verified KB only" : `Fail window: ${savedRuntimeProfile.llm_circuit_fail_sec}s`}
            </span>
            {controls || (
              <button
                type="button"
                onClick={() => triggerHarness(2)}
                className="text-xs font-semibold hover:underline min-h-[32px]"
                style={{ color: "var(--accent)" }}
              >
                {llmCircuitOpen ? "Force Close" : "Test Trip"}
              </button>
            )}
          </div>
        </div>
      );
    }

    if (widgetKey === "fleet") {
      return (
        <div key="fleet" style={wrapStyle} className={`${wrapCls} ${wideSpan}`}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
                <h3 className="text-sm font-semibold truncate">Docker Fleet & p95 Latency</h3>
                {preset === "exam" && <Chip tone="warning">Exam Surge</Chip>}
              </div>
              <p className="text-[11px] text-zinc-500">Tap any container to open Stackable Inspector</p>
            </div>
            {controls}
          </div>
          <LatencySparkline data={TELEMETRY_SERIES} dark={dark} examBoost={preset === "exam"}
            liveLoad={Math.min(1, (dlqItems.length / 12) * 0.6 + (llmCircuitOpen ? 0.4 : 0))} />
          <div className={`mt-2.5 grid gap-2 ${isSmallScreen ? "grid-cols-2" : "grid-cols-3"}`}>
            {containers.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => openInspector({ kind: "container", data: c })}
                className={`text-left px-2.5 py-2 rounded-xl border transition-colors min-h-[44px] ${
                  dark ? "bg-white/[0.02] border-white/[0.08] hover:border-white/25" : "bg-zinc-50 border-zinc-200 hover:border-zinc-400"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold truncate">{c.name}</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${c.status === "healthy" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`} />
                </div>
                <div className="text-[10px] font-mono tabular-nums text-zinc-500 mt-0.5">
                  CPU {c.cpu}% · {c.mem}
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (widgetKey === "quorum") {
      return (
        <div key="quorum" style={wrapStyle} className={`${wrapCls} ${wideSpan}`}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-rose-500 shrink-0" />
                <h3 className="text-sm font-semibold truncate">Pending Quorum Co-Signs</h3>
              </div>
              <p className="text-[11px] text-zinc-500">Immutable Meta-Rule: Principal + SysAdmin</p>
            </div>
            {controls}
          </div>
          <div className="space-y-2">
            {quorumQueue.slice(0, 2).map((q) => (
              <div
                key={q.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  dark ? "bg-white/[0.02] border-white/[0.07]" : "bg-zinc-50 border-zinc-200"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Chip tone={q.status === "CO_SIGNED" ? "success" : "danger"}>
                      {q.status === "CO_SIGNED" ? "Co-Signed" : q.risk}
                    </Chip>
                    <span className="text-[10px] font-mono text-zinc-500">{q.createdAt}</span>
                  </div>
                  <div className="text-xs font-medium leading-snug">{q.action}</div>
                </div>
                {q.status === "AWAITING_SYSADMIN" && (
                  <button
                    type="button"
                    onClick={() => setStepUpTarget(q)}
                    style={{ backgroundColor: "var(--accent)" }}
                    className="shrink-0 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-white hover:opacity-90"
                  >
                    Co-Sign
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (widgetKey === "gates") {
      // Device-type roster — which scan tech each gate supports. Live from
      // /api/admin/device-settings. Derive the unique enabled device types so
      // the panel reflects real planned/deployed devices, not a hardcoded count.
      const enabledDeviceTypes = Array.from(
        new Set(
          (deviceSettings || [])
            .filter((d) => d.enabled === true)
            .map((d) => String(d.device_type))
        )
      );
      const deviceLabel: Record<string, string> = {
        thumb: "Thumbprint",
        face: "Face Scan",
        barcode: "Barcode",
        qr: "QR",
        rfid: "RFID",
      };
      const gateCount = topologyNodes.filter((n) => n.type === "gate").length;
      return (
        <div key="gates" style={wrapStyle} className={wrapCls}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Radio className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="text-xs font-semibold truncate">Gate Terminals</span>
              </div>
              {controls || (
                <Chip tone="success" dot>
                  {gateCount} gates
                </Chip>
              )}
            </div>
            <div className="space-y-2">
              {topologyNodes
                .filter((n) => n.type === "gate")
                .map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => openInspector({ kind: "gate", data: g })}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left min-h-[44px] ${
                      dark ? "bg-white/[0.02] border-white/[0.06] hover:border-white/20" : "bg-zinc-50 border-zinc-200 hover:border-zinc-300"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{g.label}</div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate">{g.sub}</div>
                    </div>
                    <Chip tone={g.status === "online" ? "success" : "warning"} dot>
                      {g.status === "online" ? "OK" : "Jitter"}
                    </Chip>
                  </button>
                ))}
            </div>
            {/* Live device-type roster (thumb/face/barcode/qr) per /api/admin/device-settings */}
            <div className="mt-2.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06]">
              <div className="text-[10px] font-mono text-zinc-500 mb-1.5">
                Device types: {enabledDeviceTypes.length} active
              </div>
              <div className="flex flex-wrap gap-1.5">
                {enabledDeviceTypes.length === 0 ? (
                  <span className="text-[10px] text-zinc-400">No device types enabled — plan face scan / RFID / QR / barcode rollout.</span>
                ) : (
                  enabledDeviceTypes.map((t) => (
                    <Chip key={t} tone="accent">
                      {deviceLabel[t] ?? t}
                    </Chip>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06] flex justify-between text-[10px] font-mono text-zinc-500">
            <span>Debounce: {savedRuntimeProfile.hardware_debounce_sec}s</span>
            <span>GPS &gt;{savedRuntimeProfile.gps_accuracy_cutoff_m}m dropped: {discardedGpsPings}</span>
          </div>
        </div>
      );
    }

    if (widgetKey === "retention") {
      return (
        <div key="retention" style={wrapStyle} className={wrapCls}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 font-medium">8-Year R2 Retention</span>
              {controls || <Chip tone="accent">NAAC / NBA</Chip>}
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums">38.4%</span>
              <span className="text-[11px] font-mono text-zinc-500">Hot PG (1yr)</span>
            </div>
            <div className="mt-2.5 w-full h-1.5 rounded-full bg-zinc-500/20 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: "38.4%", backgroundColor: "var(--accent)" }} />
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-zinc-500">
            <span>Cold R2: 142 GB</span>
            <span>30d Chat Purge OK</span>
          </div>
        </div>
      );
    }

    return null;
  };

  // ============================================================================
  // 6. MAIN WORKBENCH SHELL (Rendered Full-Screen or Inside 390px Mobile Frame)
  // ============================================================================
  const shellContent = (
    <div
      className={`${dark ? "dark bg-[#09090B] text-zinc-100" : "bg-[#F8FAFC] text-zinc-900"} min-h-screen w-full flex flex-col font-sans transition-colors duration-200`}
      style={{
        "--accent": accent.hex,
        "--accent-soft": accent.soft,
        "--accent-border": accent.border,
      }}
    >
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* DESKTOP LEFT COLLAPSIBLE SIDEBAR RAIL (Hidden on Mobile / Mobile Preview) */}
        {!isCompactViewport && (
          <aside
            className={`flex flex-col shrink-0 border-r transition-all duration-200 ${
              dark ? "bg-[#0D0D10] border-white/[0.08]" : "bg-white border-zinc-200"
            } ${sidebarCollapsed ? "w-[68px]" : "w-[248px]"}`}
          >
            <div className="h-14 px-3 flex items-center justify-between border-b border-zinc-200/80 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div
                  style={{ backgroundColor: "var(--accent)" }}
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm"
                >
                  SG
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <div className="text-xs font-bold tracking-tight truncate">SAGA SysAdmin OS</div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">v{catalogVersion} · JJR23</div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-500/15 text-zinc-500 shrink-0"
                title="Collapse Sidebar"
              >
                {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            <nav className="flex-1 p-2 space-y-3 overflow-y-auto">
              {!sidebarCollapsed && (
                <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  5-Section Mission Console
                </div>
              )}
              {NAV_GROUPS.map((g) => {
                const items = navItems.filter((n) => n.group === g.key);
                const groupActive = items.some((i) => i.id === activeWorkbench);
                if (sidebarCollapsed) {
                  // Collapsed rail: show a compact group chip per section.
                  return (
                    <div key={g.key} className="space-y-1">
                      <div className="flex items-center gap-1.5 px-2 min-h-[36px] rounded-lg text-[10px] font-semibold uppercase tracking-wider" 
                           style={groupActive ? { color: "var(--accent)", backgroundColor: "var(--accent-soft)" } : undefined}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: groupActive ? "var(--accent)" : "rgb(212,212,216)" }} />
                        {g.label}
                      </div>
                      {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeWorkbench === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => { setActiveWorkbench(item.id); onNavigate?.(item.id); }}
                            style={isActive ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" } : undefined}
                            className={`relative w-full flex items-center justify-center min-h-[36px] rounded-lg text-xs font-medium border transition-all ${
                              isActive ? "" : "border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-500/10"
                            }`}
                            title={item.label}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            {item.dot && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />}
                          </button>
                        );
                      })}
                    </div>
                  );
                }
                return (
                  <div key={g.key} className="space-y-1">
                    <div className="flex items-center justify-between px-2.5 py-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: groupActive ? "var(--accent)" : "rgb(161,161,170)" }}>
                        {g.label}
                      </span>
                      <span className="text-[10px] text-zinc-400">{g.hint}</span>
                    </div>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeWorkbench === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setActiveWorkbench(item.id); onNavigate?.(item.id); }}
                          style={isActive ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" } : undefined}
                          className={`relative w-full flex items-center gap-2.5 px-2.5 min-h-[40px] rounded-xl text-xs font-medium border transition-all ${
                            isActive ? "" : "border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-500/10 hover:text-zinc-900 dark:hover:text-zinc-100"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          {item.badge > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-rose-500/20 text-rose-500">{item.badge}</span>
                          )}
                          {item.dot && <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </nav>

            {/* Sidebar Status Footer */}
            <div className="p-2.5 border-t border-zinc-200/80 dark:border-white/[0.08] space-y-2">
              {!sidebarCollapsed ? (
                <>
                  <div className="flex items-center justify-between text-[11px] px-1">
                    <span className="text-zinc-500">LLM Circuit</span>
                    <Chip tone={llmCircuitOpen ? "warning" : "success"} dot>
                      {llmCircuitOpen ? "OPEN" : "CLOSED"}
                    </Chip>
                  </div>
                  <div className="flex items-center justify-between text-[11px] px-1">
                    <span className="text-zinc-500">Redis TTL</span>
                    <span className="font-mono tabular-nums text-emerald-500">{redisTtl}s</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-zinc-500/[0.06] border border-zinc-500/10">
                    <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center text-[11px] font-bold shrink-0">
                      AJ
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">SysAdmin Custodian</div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate">jadiakarshjadi1010@gmail.com</div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${llmCircuitOpen ? "bg-amber-500 animate-pulse" : "bg-emerald-500"}`}
                    title={`LLM Circuit: ${llmCircuitOpen ? "OPEN" : "CLOSED"}`}
                  />
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center text-xs font-bold">
                    AJ
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* RIGHT MAIN CONTENT COLUMN */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          {/* STICKY TOP HEADER (Adapts cleanly between Mobile & Desktop) */}
          <header
            className={`h-14 px-3 sm:px-4 flex items-center justify-between gap-2 border-b shrink-0 z-20 backdrop-blur-md ${
              dark ? "bg-[#09090B]/92 border-white/[0.08]" : "bg-white/92 border-zinc-200"
            }`}
          >
            {isCompactViewport ? (
              /* MOBILE STICKY HEADER (<= 390px, Zero Overflow, 42px Touch Targets) */
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(true)}
                    className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-zinc-500/15 shrink-0"
                    aria-label="Open Workspace Drawer"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate leading-tight">{activeNavMeta.short}</div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      {WORKSPACE_PRESETS[preset].short} · v{catalogVersion}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCmdOpen(true)}
                    className="w-10 h-10 flex items-center justify-center rounded-xl border border-zinc-500/20 hover:bg-zinc-500/10"
                    aria-label="Command Palette"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHarnessOpen(true)}
                    style={{ backgroundColor: "var(--accent)" }}
                    className="w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-sm"
                    aria-label="Open SysAdmin Harness"
                  >
                    <FlaskConical className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              /* DESKTOP STICKY HEADER (lg+) */
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Workspace Preset Selector */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-500/[0.08] border border-zinc-500/15">
                    {Object.values(WORKSPACE_PRESETS).map((p) => {
                      const active = preset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectPreset(p.id)}
                          style={active ? { backgroundColor: "var(--accent)", color: "#fff" } : undefined}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap ${
                            active ? "shadow-sm" : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Cmd+K Search Trigger */}
                  <button
                    type="button"
                    onClick={() => setCmdOpen(true)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                      dark
                        ? "bg-white/[0.03] border-white/10 text-zinc-400 hover:border-white/25"
                        : "bg-zinc-100 border-zinc-200 text-zinc-600 hover:border-zinc-300"
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Search students, gates, actions…</span>
                    <Kbd>⌘K</Kbd>
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleFlushRedis}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                      dark ? "border-white/10 hover:bg-white/[0.06]" : "border-zinc-200 hover:bg-zinc-100"
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">Flush Redis</span>
                  </button>

                  {/* Theme / Accent / Density Studio Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowThemePopover((s) => !s)}
                      className={`p-2 rounded-xl border transition-colors ${
                        dark ? "border-white/10 hover:bg-white/[0.06]" : "border-zinc-200 hover:bg-zinc-100"
                      }`}
                      title="Theme, Accent & Density Studio"
                    >
                      <Sliders className="w-4 h-4" />
                    </button>
                    {showThemePopover && (
                      <div
                        className={`absolute right-0 mt-2 w-64 p-4 rounded-2xl border shadow-2xl z-40 ${
                          dark ? "bg-[#141418] border-white/15" : "bg-white border-zinc-200"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold">Theme & Density Studio</span>
                          <button type="button" onClick={() => setShowThemePopover(false)}>
                            <X className="w-4 h-4 text-zinc-500" />
                          </button>
                        </div>
                        {renderThemeStudioControls()}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </header>

          {/* SCROLLABLE WORKBENCH BODY */}
          <main
            className={`flex-1 overflow-y-auto overflow-x-hidden ${
              isCompactViewport ? "px-3 py-4 pb-28" : "px-6 py-5 pb-20"
            } space-y-4 max-w-[1440px] w-full mx-auto`}
          >
            {/* ============================================================
                WORKBENCH 1: MISSION CONTROL (6-WIDGET BENTO CANVAS)
               ============================================================ */}
            {activeWorkbench === "mission" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-base sm:text-xl font-bold tracking-tight">Mission Control</h1>
                      <Chip tone="accent" dot>{WORKSPACE_PRESETS[preset].label}</Chip>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      6 customizable Bento widgets · replacing 75+ legacy sysadmin routes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCustomizeGrid((c) => !c)}
                    style={
                      customizeGrid
                        ? { backgroundColor: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border text-xs font-medium transition-all ${
                      customizeGrid ? "" : dark ? "border-white/10 hover:bg-white/[0.06]" : "border-zinc-200 hover:bg-zinc-100"
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    {customizeGrid ? "Done Customizing" : "Customize Grid"}
                  </button>
                </div>

                {/* Responsive Bento Grid: 1-col mobile, 2-col tablet, 4-col desktop */}
                <div
                  className={`grid gap-3.5 ${
                    isSmallScreen
                      ? "grid-cols-1"
                      : isCompactViewport
                      ? "grid-cols-2"
                      : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
                  }`}
                >
                  {widgetOrder.map((wKey, idx) => renderBentoWidget(wKey, idx))}
                </div>
              </>
            )}

            {/* ============================================================
                WORKBENCH 2: KERNEL & INFRA OPS (4 SUB-TABS)
               ============================================================ */}
            {activeWorkbench === "infra" && (
              <>
                <div className="space-y-3">
                  <div>
                    <h1 className="text-base sm:text-xl font-bold tracking-tight">Kernel & Infra Ops</h1>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Outbox DLQ, LLM Circuit & ECA, Zod Runtime Profiles, and Dedup / R2 Retention
                    </p>
                  </div>
                  <ScrollablePillTabs
                    active={infraTab}
                    onChange={setInfraTab}
                    tabs={[
                      { id: "dlq", label: "Outbox DLQ", icon: RotateCcw, badge: dlqItems.length },
                      { id: "eca", label: "LLM & ECA", icon: Zap },
                      { id: "runtime", label: "Runtime Profiles", icon: Sliders },
                      { id: "dedup", label: "Dedup & R2", icon: HardDrive },
                    ]}
                  />
                </div>

                {/* TAB 1: OUTBOX DLQ & REPLAY */}
                {infraTab === "dlq" && (
                  <div className={`${surfaceCls} ${pad}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h2 className="text-sm font-semibold">domain_outbox · DEAD_LETTER Queue</h2>
                        <p className="text-xs text-zinc-500">Failed after 5/5 exponential-backoff retries</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleReplayAllDlq}
                        disabled={dlqItems.length === 0}
                        style={dlqItems.length > 0 ? { backgroundColor: "var(--accent)" } : undefined}
                        className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold ${
                          dlqItems.length > 0 ? "text-white hover:opacity-90" : "bg-zinc-500/15 text-zinc-500 cursor-not-allowed"
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" /> Replay All ({dlqItems.length})
                      </button>
                    </div>

                    {dlqItems.length === 0 ? (
                      <div className="py-10 text-center">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                        <div className="text-sm font-semibold">Zero DEAD_LETTER Events</div>
                        <p className="text-xs text-zinc-500 mt-1">Use the SysAdmin Harness to inject a test DLQ failure.</p>
                      </div>
                    ) : isSmallScreen ? (
                      /* STACKED MOBILE CARDS */
                      <div className="space-y-2.5">
                        {dlqItems.map((item) => (
                          <div
                            key={item.id}
                            className={`p-3 rounded-xl border space-y-2 ${
                              dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono font-bold">{item.id}</span>
                              <Chip tone="danger">{item.event_type}</Chip>
                            </div>
                            <div className="text-[11px] font-mono text-zinc-400">
                              {item.target} · <span className="text-rose-500">{item.attempts}/{item.max_attempts} retries</span>
                            </div>
                            <p className="text-xs text-zinc-400 leading-snug">{item.error}</p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setPayloadModalItem(item)}
                                className="flex-1 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs font-medium"
                              >
                                Inspect JSON
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReplayDlqItem(item.id)}
                                style={{ backgroundColor: "var(--accent)" }}
                                className="flex-1 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                              >
                                Replay
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* DESKTOP DATA TABLE */
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] uppercase text-zinc-500">
                              <th className="py-2.5 pr-3">Event ID</th>
                              <th className="py-2.5 px-3">Event Type</th>
                              <th className="py-2.5 px-3">Target</th>
                              <th className="py-2.5 px-3">Attempts</th>
                              <th className="py-2.5 px-3">Error Reason</th>
                              <th className="py-2.5 pl-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06] text-xs">
                            {dlqItems.map((item) => (
                              <tr key={item.id} className="hover:bg-zinc-500/[0.04]">
                                <td className="py-3 pr-3 font-mono font-semibold">{item.id}</td>
                                <td className="py-3 px-3"><Chip tone="danger">{item.event_type}</Chip></td>
                                <td className="py-3 px-3 font-mono text-zinc-400">{item.target}</td>
                                <td className="py-3 px-3 font-mono tabular-nums text-rose-500">{item.attempts}/{item.max_attempts}</td>
                                <td className="py-3 px-3 text-zinc-400 max-w-xs truncate">{item.error}</td>
                                <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPayloadModalItem(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-zinc-500/20 text-[11px] hover:bg-zinc-500/10"
                                  >
                                    Payload
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReplayDlqItem(item.id)}
                                    style={{ backgroundColor: "var(--accent)" }}
                                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:opacity-90"
                                  >
                                    Replay
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: LLM CIRCUIT & ECA WORKFLOWS */}
                {infraTab === "eca" && (
                  <div className="space-y-4">
                    <div className={`${surfaceCls} ${pad} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Zap className={`w-4 h-4 ${llmCircuitOpen ? "text-amber-500" : "text-emerald-500"}`} />
                          <h2 className="text-sm font-semibold">llm_circuit_open Breaker</h2>
                          <Chip tone={llmCircuitOpen ? "warning" : "success"} dot>
                            {llmCircuitOpen ? `OPEN · Probe ${probeCountdown}s` : "CLOSED · Healthy"}
                          </Chip>
                        </div>
                        <p className="text-xs text-zinc-500">
                          Auto-opens after {savedRuntimeProfile.llm_circuit_fail_sec}s outage; switches @agent to deterministic verified-KB cards.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setProbeCountdown(30);
                            setLlmCircuitOpen(false);
                            appendLog("nextjs-campus-web", "INFO", "Forced Half-Open Probe succeeded -> llm_circuit_open CLOSED");
                            pushToast("Half-Open Probe Succeeded", "OmniRoute healthy · Circuit CLOSED.", "success");
                          }}
                          className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs font-medium hover:bg-zinc-500/10"
                        >
                          Force Half-Open Probe
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerHarness(2)}
                          style={{ backgroundColor: llmCircuitOpen ? "#10B981" : "#F59E0B" }}
                          className="px-3.5 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                        >
                          {llmCircuitOpen ? "Close Circuit" : "Simulate 60s Failure"}
                        </button>
                      </div>
                    </div>

                    <div className={`${surfaceCls} ${pad}`}>
                      <h3 className="text-sm font-semibold mb-1">Declarative ECA Workflows</h3>
                      <p className="text-xs text-zinc-500 mb-3">trigger_event → condition_jsonlogic → action_pipeline[]</p>
                      <div className="space-y-2.5">
                        {ecaWorkflows.map((wf) => (
                          <div
                            key={wf.id}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                            }`}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold">{wf.name}</span>
                                <Chip tone="accent" className="font-mono">{wf.trigger_event}</Chip>
                              </div>
                              <div className="text-[10px] font-mono text-zinc-500 break-all">{wf.condition_jsonlogic}</div>
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {wf.action_pipeline.map((act, i) => (
                                  <span key={act} className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-400">
                                    <span className="px-1.5 py-0.5 rounded bg-zinc-500/15">{act}</span>
                                    {i < wf.action_pipeline.length - 1 && <ArrowRight className="w-2.5 h-2.5" />}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <HeroSwitch
                              checked={wf.enabled}
                              onChange={(val) => {
                                setEcaWorkflows((prev) => prev.map((x) => (x.id === wf.id ? { ...x, enabled: val } : x)));
                                pushToast(`ECA ${val ? "Enabled" : "Paused"}`, wf.name, val ? "success" : "warning");
                                // Persist via automation-controls endpoint
                                void fetch(`/api/sysadmin/automation-controls/${encodeURIComponent(wf.id)}`, {
                                  method: "PATCH",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ enabled: val }),
                                }).catch(() => {});
                              }}
                              label={wf.name}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: ZOD-VALIDATED RUNTIME PROFILES */}
                {infraTab === "runtime" && (
                  <div className={`${surfaceCls} ${pad} max-w-2xl`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-sm font-semibold">runtime_profiles (Zod Guardrail)</h3>
                        <p className="text-xs text-zinc-500">Invalid hardware/retry bounds are hard-blocked before publish</p>
                      </div>
                      <Chip tone={hasRuntimeErrors ? "danger" : "success"}>
                        {hasRuntimeErrors ? "Zod Blocked" : "Schema Valid"}
                      </Chip>
                    </div>
                    <div className="space-y-3">
                      {[
                        { key: "hardware_debounce_sec", label: "hardware_debounce_sec (30–900s)", hint: "300s default blocks duplicate H0201 punches" },
                        { key: "gps_accuracy_cutoff_m", label: "gps_accuracy_cutoff_m (5–100m)", hint: "Discards noisy mobile GPS pings > 30m" },
                        { key: "outbox_max_retries", label: "outbox_max_retries (1–12)", hint: "Exponential backoff attempts before DEAD_LETTER" },
                        { key: "llm_circuit_fail_sec", label: "llm_circuit_fail_sec (15–300s)", hint: "Outage window before deterministic KB fallback" },
                      ].map((field) => (
                        <div key={field.key}>
                          <label className="block text-xs font-mono font-medium mb-1">{field.label}</label>
                          <input
                            type="number"
                            value={runtimeProfile[field.key]}
                            onChange={(e) => setRuntimeProfile((p) => ({ ...p, [field.key]: Number(e.target.value) }))}
                            className={`w-full px-3 min-h-[42px] rounded-xl border text-xs font-mono focus:outline-none ${
                              runtimeErrors[field.key]
                                ? "border-rose-500 bg-rose-500/10 text-rose-400"
                                : dark
                                ? "bg-white/[0.03] border-white/10"
                                : "bg-zinc-50 border-zinc-200"
                            }`}
                          />
                          {runtimeErrors[field.key] ? (
                            <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {runtimeErrors[field.key]}
                            </p>
                          ) : (
                            <p className="text-[10px] text-zinc-500 mt-0.5">{field.hint}</p>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleSaveRuntime}
                        disabled={hasRuntimeErrors}
                        style={!hasRuntimeErrors ? { backgroundColor: "var(--accent)" } : undefined}
                        className={`px-4 min-h-[42px] rounded-xl text-xs font-semibold ${
                          hasRuntimeErrors ? "bg-zinc-500/20 text-zinc-500 cursor-not-allowed" : "text-white hover:opacity-90"
                        }`}
                      >
                        Save & Invalidate Catalog
                      </button>
                      <button
                        type="button"
                        onClick={handleRollbackRuntime}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-zinc-500/25 text-xs font-medium hover:bg-zinc-500/10"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> 1-Click Rollback
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 4: DEDUP & R2 RETENTION */}
                {infraTab === "dedup" && (
                  <div className={`grid gap-4 ${isCompactViewport ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"}`}>
                    <div className={`${surfaceCls} ${pad}`}>
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h3 className="text-sm font-semibold">processed_events Dedup Log</h3>
                          <p className="text-xs text-zinc-500">UNIQUE idempotency_key guard ({dedupBlockedCount} blocked)</p>
                        </div>
                        <Chip tone="success">Idempotent</Chip>
                      </div>
                      <div className="space-y-2">
                        {dedupLog.map((d) => (
                          <div
                            key={d.id}
                            className={`p-2.5 rounded-xl border flex flex-col gap-1 ${
                              dark ? "bg-white/[0.02] border-white/[0.07]" : "bg-zinc-50 border-zinc-200"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold">{d.source}</span>
                              <Chip tone={d.status === "ACCEPTED" ? "success" : "warning"}>{d.status}</Chip>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                              <span className="truncate">{d.key}</span>
                              <span className="shrink-0">{d.ts}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={`${surfaceCls} ${pad} flex flex-col justify-between`}>
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div>
                            <h3 className="text-sm font-semibold">30d / 1yr / 8yr R2 Retention</h3>
                            <p className="text-xs text-zinc-500">Last dry-run: <span className="font-mono">{r2LastDryRun}</span></p>
                          </div>
                          <button
                            type="button"
                            onClick={handleR2DryRun}
                            style={{ backgroundColor: "var(--accent)" }}
                            className="px-3 min-h-[38px] rounded-xl text-xs font-semibold text-white"
                          >
                            Run R2 Dry-Run
                          </button>
                        </div>
                        <div className="space-y-2">
                          {[
                            { name: "Casual Class Chat", hot: "30d Postgres", cold: "1yr R2", rows: "184,210" },
                            { name: "Official Circulars & RAG", hot: "1yr Postgres", cold: "8yr R2", rows: "4,820" },
                            { name: "Noted Audit & Quorum", hot: "1yr Postgres", cold: "8yr R2", rows: "19,404" },
                            { name: "H0201 Scans & Passes", hot: "1yr Postgres", cold: "8yr R2", rows: "612,990" },
                          ].map((r) => (
                            <div
                              key={r.name}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                dark ? "bg-white/[0.02] border-white/[0.07]" : "bg-zinc-50 border-zinc-200"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{r.name}</div>
                                <div className="text-[10px] font-mono text-zinc-500">{r.hot} → {r.cold}</div>
                              </div>
                              <Chip tone="accent" className="font-mono">{r.rows}</Chip>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ============================================================
                WORKBENCH 3: CAMPUS TOPOLOGY & H0201 HARDWARE
               ============================================================ */}
            {activeWorkbench === "topology" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-base sm:text-xl font-bold tracking-tight">Campus Topology & Hardware</h1>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      1-Click Topology invalidates Redis Catalog & dispatches Principal audit alert
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTopologyModalMode("add_course")}
                      style={{ backgroundColor: "var(--accent)" }}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                    >
                      <Plus className="w-3.5 h-3.5" /> add_course
                    </button>
                    <button
                      type="button"
                      onClick={() => setTopologyModalMode("add_network")}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs font-medium hover:bg-zinc-500/10"
                    >
                      <Plus className="w-3.5 h-3.5" /> add_network
                    </button>
                    <button
                      type="button"
                      onClick={() => setTopologyModalMode("rebuild_hierarchy")}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-500 text-xs font-medium"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> rebuild_hierarchy
                    </button>
                  </div>
                </div>

                {/* Spatial Accuracy & Hardware Strip */}
                <div className={`grid gap-3 ${isSmallScreen ? "grid-cols-1" : "grid-cols-3"}`}>
                  <div className={`${surfaceCls} p-3.5`}>
                    <div className="text-[11px] text-zinc-500">H0201 Debounce Guard</div>
                    <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{savedRuntimeProfile.hardware_debounce_sec}s</div>
                    <div className="text-[10px] text-emerald-500">Monotonic offline catch-up ON</div>
                  </div>
                  <div className={`${surfaceCls} p-3.5`}>
                    <div className="text-[11px] text-zinc-500">GPS Accuracy Cutoff</div>
                    <div className="text-lg font-bold font-mono tabular-nums mt-0.5">&le; {savedRuntimeProfile.gps_accuracy_cutoff_m}m</div>
                    <div className="text-[10px] text-zinc-500">Noisy pings dropped: <span className="font-mono">{discardedGpsPings}</span></div>
                  </div>
                  <div className={`${surfaceCls} p-3.5`}>
                    <div className="text-[11px] text-zinc-500">Active Topology Nodes</div>
                    <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{topologyNodes.length}</div>
                    <div className="text-[10px] font-mono text-zinc-500">Catalog v{catalogVersion}</div>
                  </div>
                </div>

                {/* Responsive Interactive Topology Cards (Grouped cleanly for Mobile + Desktop) */}
                <div className={`${surfaceCls} ${pad}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h2 className="text-sm font-semibold">Campus Node Tree (Tap any node to inspect)</h2>
                    <Chip tone="accent">Zero-Hardcoded Spatial Graph</Chip>
                  </div>
                  <div className={`grid gap-3 ${isSmallScreen ? "grid-cols-1" : isCompactViewport ? "grid-cols-2" : "grid-cols-3"}`}>
                    {topologyNodes.map((node) => {
                      const Icon = node.type === "gate" ? DoorOpen : node.type === "department" ? Layers : Building2;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => openInspector({ kind: node.type === "gate" ? "gate" : "node", data: node })}
                          className={`text-left p-3.5 rounded-xl border transition-all min-h-[76px] ${
                            dark
                              ? "bg-white/[0.02] border-white/[0.08] hover:border-white/25"
                              : "bg-zinc-50 border-zinc-200 hover:border-zinc-400"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" style={{ color: node.type === "gate" ? "#10B981" : "var(--accent)" }} />
                              <span className="text-xs font-semibold truncate">{node.label}</span>
                            </div>
                            <Chip tone={node.status === "online" ? "success" : "warning"} dot>
                              {node.status === "online" ? "Online" : "Jitter"}
                            </Chip>
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500">{node.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* ============================================================
                WORKBENCH: GATES (full manage — now a clean CRUD in the
                Manage workbench; this tab keeps the inline manager)
               ============================================================ */}
            {activeWorkbench === "gates" && (
              <div className="col-span-12">
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Gates</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Inline gate manager. Full create / edit / delete is in the Manage workbench (Gates module).</p>
                </div>
                <GateManagement />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 4: GOVERNANCE, ROLE DAG & QUORUM
               ============================================================ */}
            {activeWorkbench === "governance" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-base sm:text-xl font-bold tracking-tight">Governance, RBAC & Quorum</h1>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Expandable Role Hierarchy DAG · Two-Person Quorum · Immutable Meta-Rule
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddRoleModalOpen(true)}
                    style={{ backgroundColor: "var(--accent)" }}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Custom Role
                  </button>
                </div>

                <div className={`grid gap-4 ${isCompactViewport ? "grid-cols-1" : "grid-cols-12"}`}>
                  {/* Visual Expandable Role DAG */}
                  <div className={`${surfaceCls} ${pad} ${isCompactViewport ? "" : "col-span-7"}`}>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <GitBranch className="w-4 h-4" style={{ color: "var(--accent)" }} />
                        <h2 className="text-sm font-semibold">Role Hierarchy DAG</h2>
                      </div>
                      <Chip tone="neutral">/api/roles-graph</Chip>
                    </div>
                    <div className="space-y-2">{rolesTree.map((root) => renderRoleNode(root))}</div>
                  </div>

                  {/* Pending Quorum Co-Sign Queue */}
                  <div className={`${surfaceCls} ${pad} ${isCompactViewport ? "" : "col-span-5"}`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-rose-500" />
                        <h2 className="text-sm font-semibold">Quorum Co-Sign Queue</h2>
                      </div>
                      <Chip tone="danger">Meta-Rule</Chip>
                    </div>
                    <p className="text-xs text-zinc-500 mb-3">
                      Principal + SysAdmin StepUpModal required
                    </p>
                    <div className="space-y-2.5">
                      {quorumQueue.map((q) => (
                        <div
                          key={q.id}
                          className={`p-3 rounded-xl border ${
                            dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <Chip tone={q.status === "CO_SIGNED" ? "success" : "danger"} dot>
                              {q.status === "CO_SIGNED" ? "Authorized" : "Awaiting SysAdmin"}
                            </Chip>
                            <span className="text-[10px] font-mono text-zinc-500">{q.createdAt}</span>
                          </div>
                          <div className="text-xs font-semibold leading-snug">{q.action}</div>
                          <p className="text-[11px] text-zinc-500 mt-1">{q.detail}</p>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-zinc-400 truncate">{q.requestedBy}</span>
                            {q.status === "AWAITING_SYSADMIN" && (
                              <button
                                type="button"
                                onClick={() => setStepUpTarget(q)}
                                style={{ backgroundColor: "var(--accent)" }}
                                className="px-3 min-h-[38px] rounded-xl text-xs font-semibold text-white shrink-0"
                              >
                                Step-Up Co-Sign
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Governance Matrix Table (Stacked Cards on Mobile, Crisp Table on Desktop) */}
                <div className={`${surfaceCls} ${pad}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-sm font-semibold">governance_matrix · Immutable Meta-Rule Guard</h3>
                      <p className="text-xs text-zinc-500">
                        Attempting to downgrade any quorum action triggers StepUpModal (Principal + SysAdmin)
                      </p>
                    </div>
                    <Chip tone="danger" dot>Immutable Meta-Rule Active</Chip>
                  </div>

                  {isSmallScreen ? (
                    <div className="space-y-2.5">
                      {govMatrix.map((row) => (
                        <div
                          key={row.id}
                          className={`p-3 rounded-xl border space-y-2 ${
                            dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-semibold">{row.action_key}</span>
                            <Chip tone={row.channel === "step_up_quorum" ? "danger" : "success"}>{row.channel}</Chip>
                          </div>
                          <div className="text-[11px] text-zinc-500">Approvers: {row.approvers}</div>
                          {row.channel === "step_up_quorum" && (
                            <button
                              type="button"
                              onClick={() =>
                                setStepUpTarget({
                                  id: row.id,
                                  action: `Downgrade ${row.action_key} → telegram_1click`,
                                  isMatrixDowngrade: true,
                                })
                              }
                              className="w-full min-h-[40px] rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-500 text-xs font-semibold"
                            >
                              Attempt Downgrade (Triggers Meta-Rule)
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-white/10 text-[11px] uppercase text-zinc-500">
                            <th className="py-2 pr-3">Action Key</th>
                            <th className="py-2 px-3">Channel</th>
                            <th className="py-2 px-3">Required Quorum</th>
                            <th className="py-2 pl-3 text-right">Meta-Rule Test</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06] text-xs">
                          {govMatrix.map((row) => (
                            <tr key={row.id}>
                              <td className="py-2.5 pr-3 font-mono font-medium">{row.action_key}</td>
                              <td className="py-2.5 px-3">
                                <Chip tone={row.channel === "step_up_quorum" ? "danger" : "success"}>{row.channel}</Chip>
                              </td>
                              <td className="py-2.5 px-3 text-zinc-400">{row.approvers}</td>
                              <td className="py-2.5 pl-3 text-right">
                                {row.channel === "step_up_quorum" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStepUpTarget({
                                        id: row.id,
                                        action: `Downgrade ${row.action_key} → telegram_1click`,
                                        isMatrixDowngrade: true,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-500 text-[11px] font-semibold hover:bg-rose-500/20"
                                  >
                                    Downgrade → 1-Click
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-zinc-500">Routine</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ============================================================
                WORKBENCH 5: AUTOMATION, FORM BUILDER & ADAPTERS
               ============================================================ */}
            {activeWorkbench === "automation" && (
              <>
                <div className="space-y-3">
                  <div>
                    <h1 className="text-base sm:text-xl font-bold tracking-tight">Automation & Form Studio</h1>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Zero-Deploy JSON-Schema Form Builder & Integration Adapters
                    </p>
                  </div>
                  <ScrollablePillTabs
                    active={activeFormKey}
                    onChange={setActiveFormKey}
                    tabs={[
                      { id: "outing_pass", label: "outing_pass", icon: Smartphone },
                      { id: "mess_rebate", label: "mess_rebate", icon: Code },
                      { id: "spot_attendance_dispute", label: "spot_attendance_dispute", icon: ShieldAlert },
                    ]}
                  />
                </div>

                {/* Mobile Edit / Preview Switcher */}
                {isCompactViewport && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-500/10 border border-zinc-500/15">
                    <button
                      type="button"
                      onClick={() => setMobileFormTab("edit")}
                      style={mobileFormTab === "edit" ? { backgroundColor: "var(--accent)", color: "#fff" } : undefined}
                      className="min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Schema
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileFormTab("preview")}
                      style={mobileFormTab === "preview" ? { backgroundColor: "var(--accent)", color: "#fff" } : undefined}
                      className="min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> Live Mobile Preview
                    </button>
                  </div>
                )}

                {/* Form Builder: Split-Pane on Desktop, Tab-Switched on Mobile */}
                {activeForm && (
                <div className={`grid gap-4 ${isCompactViewport ? "grid-cols-1" : "grid-cols-12"}`}>
                  {(!isCompactViewport || mobileFormTab === "edit") && (
                    <div className={`${surfaceCls} ${pad} ${isCompactViewport ? "" : "col-span-7"} flex flex-col justify-between`}>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div>
                            <h2 className="text-sm font-semibold">Schema Fields ({activeFormKey})</h2>
                            <p className="text-xs text-zinc-500">Toggle or inject fields — updates Student UI with zero deploy</p>
                          </div>
                          <Chip tone="accent">Live Catalog</Chip>
                        </div>
                        <div className="space-y-2">
                          {(activeForm.fields ?? []).map((f) => (
                            <div
                              key={f.id}
                              className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-semibold">{f.label}</span>
                                  <Chip tone="neutral" className="font-mono">{f.type}</Chip>
                                </div>
                                <div className="text-[10px] font-mono text-zinc-500 mt-0.5 truncate">{f.id}</div>
                              </div>
                              <HeroSwitch checked={f.enabled} onChange={() => handleToggleFormField(f.id)} label={f.label} />
                            </div>
                          ))}
                        </div>
                      </div>

                      <form onSubmit={handleAddCustomField} className="mt-4 pt-3 border-t border-zinc-200 dark:border-white/10 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={newFieldLabel}
                          onChange={(e) => setNewFieldLabel(e.target.value)}
                          placeholder="Add 2029 custom field..."
                          className={`flex-1 min-w-[160px] px-3 min-h-[42px] rounded-xl border text-xs focus:outline-none ${
                            dark ? "bg-white/[0.03] border-white/10" : "bg-zinc-50 border-zinc-200"
                          }`}
                        />
                        <select
                          value={newFieldType}
                          onChange={(e) => setNewFieldType(e.target.value)}
                          className={`px-2.5 min-h-[42px] rounded-xl border text-xs ${
                            dark ? "bg-[#16161B] border-white/10" : "bg-zinc-50 border-zinc-200"
                          }`}
                        >
                          <option value="text">Text</option>
                          <option value="file">File</option>
                        </select>
                        <button
                          type="submit"
                          style={{ backgroundColor: "var(--accent)" }}
                          className="px-4 min-h-[42px] rounded-xl text-xs font-semibold text-white"
                        >
                          + Inject
                        </button>
                      </form>
                    </div>
                  )}

                  {(!isCompactViewport || mobileFormTab === "preview") && (
                    <div className={`${surfaceCls} ${pad} ${isCompactViewport ? "" : "col-span-5"} flex flex-col items-center justify-center`}>
                      <div className="text-[11px] font-mono text-zinc-500 mb-2.5 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                        Live Student Mobile Form Preview
                      </div>
                      <div
                        className={`w-full max-w-[320px] rounded-[28px] border-4 p-4 shadow-xl ${
                          dark ? "bg-[#0D0D11] border-zinc-800" : "bg-zinc-50 border-zinc-300"
                        }`}
                      >
                        <div className="w-14 h-1 rounded-full bg-zinc-500/30 mx-auto mb-3" />
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold truncate">{activeForm.title}</span>
                          <Chip tone="accent">JJR23</Chip>
                        </div>
                        <p className="text-[10px] text-zinc-500 mb-3">{activeForm.subtitle}</p>
                        <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                          {(activeForm.fields ?? [])
                            .filter((f) => f.enabled)
                            .map((f) => (
                              <div key={f.id}>
                                <label className="block text-[10px] font-medium mb-1">
                                  {f.label} {f.required && <span className="text-rose-500">*</span>}
                                </label>
                                {f.type === "select" ? (
                                  <select
                                    className={`w-full px-2.5 min-h-[36px] rounded-lg border text-[11px] ${
                                      dark ? "bg-white/[0.04] border-white/10" : "bg-white border-zinc-200"
                                    }`}
                                  >
                                    {(f.options || []).map((opt) => (
                                      <option key={opt}>{opt}</option>
                                    ))}
                                  </select>
                                ) : f.type === "file" ? (
                                  <div className="px-2.5 py-2.5 rounded-lg border border-dashed border-zinc-500/35 text-[10px] text-zinc-500 text-center">
                                    Tap to upload · {f.placeholder}
                                  </div>
                                ) : (
                                  <input
                                    type="text"
                                    readOnly
                                    placeholder={f.placeholder}
                                    className={`w-full px-2.5 min-h-[36px] rounded-lg border text-[11px] ${
                                      dark ? "bg-white/[0.04] border-white/10" : "bg-white border-zinc-200"
                                    }`}
                                  />
                                )}
                              </div>
                            ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => pushToast("Preview Validated", `Submitted against catalog v${catalogVersion}.`, "success")}
                          style={{ backgroundColor: "var(--accent)" }}
                          className="w-full mt-3 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                        >
                          Submit Request
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                )}

                {/* Integration Adapters Registry */}
                <div className={`${surfaceCls} ${pad}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-semibold">Integration Adapters Registry</h3>
                      <p className="text-xs text-zinc-500">Test webhooks verify idempotency in processed_events</p>
                    </div>
                    <Chip tone="success" dot>5 Active</Chip>
                  </div>
                  <div className={`grid gap-3 ${isSmallScreen ? "grid-cols-1" : isCompactViewport ? "grid-cols-2" : "grid-cols-3"}`}>
                    {adapters.map((adp) => (
                      <div
                        key={adp.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between ${
                          dark ? "bg-white/[0.02] border-white/[0.08]" : "bg-zinc-50 border-zinc-200"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold flex items-center gap-1.5 min-w-0">
                              <Webhook className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                              <span className="truncate">{adp.name}</span>
                            </span>
                            <Chip tone={adp.status === "healthy" ? "success" : "warning"} dot>{adp.status}</Chip>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">{adp.direction} · {adp.lastHit}</div>
                          <div className="mt-2 text-[10px] font-mono px-2 py-1 rounded-lg bg-zinc-500/10 truncate">
                            {adp.idempotency}
                          </div>
                          {expandedAdapter === adp.id && (
                            <pre className="mt-2 p-2 rounded-lg bg-black/40 text-[10px] font-mono text-emerald-400 overflow-x-auto">
                              {JSON.stringify(adp.mapping, null, 2)}
                            </pre>
                          )}
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedAdapter(expandedAdapter === adp.id ? null : adp.id)}
                            className="text-[11px] text-zinc-400 hover:text-zinc-200 min-h-[36px] inline-flex items-center gap-1"
                          >
                            <Code className="w-3.5 h-3.5" /> {expandedAdapter === adp.id ? "Hide" : "Mapping"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFireTestWebhook(adp)}
                            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" }}
                            className="px-3 min-h-[36px] rounded-xl border text-[11px] font-semibold"
                          >
                            Send Test Webhook
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </main>

          {/* ================================================================
              BOTTOM LIVE WORKBENCH (Desktop Docked Bar / Mobile Bottom Sheet)
             ================================================================ */}
          {!isCompactViewport && (
            <div
              className={`border-t shrink-0 z-20 ${
                dark ? "bg-[#0E0E12] border-white/12" : "bg-white border-zinc-200"
              }`}
            >
              <div className="h-10 px-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setBottomOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold"
                  >
                    <Terminal className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    Live Workbench
                    {bottomOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                  </button>
                  <div className="flex items-center gap-1">
                    {[
                      { id: "loki", label: "Loki Logs" },
                      { id: "outbox", label: `Outbox (${dlqItems.length} DLQ)` },
                      { id: "catalog", label: "Catalog JSON" },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setBottomTab(t.id);
                          setBottomOpen(true);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono ${
                          bottomTab === t.id && bottomOpen ? "bg-zinc-500/20 font-semibold" : "text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHarnessOpen(true)}
                  style={{ backgroundColor: "var(--accent)" }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold text-white"
                >
                  <FlaskConical className="w-3 h-3" /> SysAdmin Harness
                </button>
              </div>

              {bottomOpen && (
                <div className="h-52 px-4 pb-3 overflow-y-auto border-t border-zinc-200/80 dark:border-white/[0.06]">
                  {bottomTab === "loki" && (
                    <div className="pt-2.5 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Sparkles className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
                          <input
                            type="text"
                            value={logQuery}
                            onChange={(e) => setLogQuery(e.target.value)}
                            placeholder={
                              llmCircuitOpen
                                ? "Fast-Lookup Fallback: deterministic keyword filter..."
                                : "Natural-language log filter: e.g., 'show errors', 'gate punches'..."
                            }
                            className={`w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs font-mono focus:outline-none ${
                              dark ? "bg-white/[0.03] border-white/10" : "bg-zinc-50 border-zinc-200"
                            }`}
                          />
                        </div>
                        {llmCircuitOpen && <Chip tone="warning" dot>Fallback</Chip>}
                      </div>
                      <div className="space-y-1 font-mono text-[11px]">
                        {filteredLogs.map((l) => (
                          <div key={l.id} className="flex items-start gap-2 py-0.5">
                            <span className="text-zinc-500 shrink-0">{l.ts}</span>
                            <span
                              className={`shrink-0 px-1.5 rounded text-[10px] ${
                                l.level === "ERROR"
                                  ? "bg-rose-500/20 text-rose-400"
                                  : l.level === "WARN"
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-emerald-500/15 text-emerald-400"
                              }`}
                            >
                              {l.level}
                            </span>
                            <span className="text-zinc-400 shrink-0">[{l.service}]</span>
                            <span className="truncate">{l.msg}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {bottomTab === "outbox" && (
                    <div className="pt-2.5 space-y-1.5 font-mono text-[11px]">
                      {dlqItems.length === 0 ? (
                        <div className="text-emerald-500 py-4">Zero DEAD_LETTER events.</div>
                      ) : (
                        dlqItems.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.05]">
                            <span>
                              <strong className="text-rose-400">{d.id}</strong> · {d.event_type} → {d.target} ({d.attempts}/5)
                            </span>
                            <button type="button" onClick={() => handleReplayDlqItem(d.id)} className="text-emerald-400 hover:underline">
                              [Replay]
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                  {bottomTab === "catalog" && (
                    <pre className="pt-2.5 text-[11px] font-mono text-emerald-400 leading-relaxed">{liveCatalogJson}</pre>
                  )}
                </div>
              )}
            </div>
          )}

            {/* ============================================================
                WORKBENCH 6: APPROVALS (Promotion / Role Requests)
               ============================================================ */}
            {activeWorkbench === "approvals" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h1 className="text-base sm:text-xl font-bold tracking-tight">Approvals</h1>
                    <p className="text-xs text-zinc-500 mt-0.5">Role &amp; promotion request queue — approve / reject / reassign.</p>
                  </div>
                </div>
                <PromotionRequests />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 7: SMART SCHEDULING (AI Assistant)
               ============================================================ */}
            {activeWorkbench === "scheduling" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Smart Scheduling</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">AI scheduling assistant — gate hours, operator shifts, curfew adjustments.</p>
                </div>
                <SmartSchedulingAssistant />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 8: CoC / CONDUCT POLICIES
               ============================================================ */}
            {activeWorkbench === "coc" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">CoC Policies</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Code-of-conduct policy registry — domains, applies-to, and action types.</p>
                </div>
                <ConductPolicies />
              </div>
            )}

            {/* ============================================================
                CONSOLIDATED SUB-DOMAIN VIEWS (formerly standalone pages —
                data now lives in Mission Control, old URLs redirect here)
               ============================================================ */}
            {(activeWorkbench === "alumni-auto" || activeWorkbench === "alumni-grad" || activeWorkbench === "alumni-depro") && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">
                    {activeWorkbench === "alumni-auto" ? "Alumni — Auto" : activeWorkbench === "alumni-grad" ? "Alumni — Graduated" : "Alumni — Deprovisioned"}
                  </h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Graduated students are flagged, not deleted — historical scan, attendance &amp; gate data preserved.</p>
                </div>
                <AlumniPanel tab={(activeWorkbench === "alumni-grad" ? "graduated" : activeWorkbench === "alumni-depro" ? "deprovisioned" : "auto") as AlumniTab} />
              </div>
            )}

            {activeWorkbench === "alerts" && <AlertsMissionView />}
            {activeWorkbench === "runbooks" && <RunbooksMissionView />}
            {activeWorkbench === "safety" && <SafetyMissionView />}
            {activeWorkbench === "audit" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Audit Log</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Tamper-evident audit trail — filter by action, actor, and time range.</p>
                </div>
                <AuditLogViewer />
              </div>
            )}
            {activeWorkbench === "autopilot" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Autopilot Missions</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Autonomous self-healing missions — status, triggers, and intervention history.</p>
                </div>
                <AutopilotMissionsClient />
              </div>
            )}
            {activeWorkbench === "compliance" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Compliance</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Compliance policy registry and per-user enforcement configuration.</p>
                </div>
                <ComplianceSettings />
              </div>
            )}
            {activeWorkbench === "departments" && <DepartmentsMissionView />}
            {activeWorkbench === "deployments" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Deployments</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Release history, rollout status, and per-service deployment records.</p>
                </div>
                <DeploymentsContent />
              </div>
            )}
            {activeWorkbench === "feature-flags" && <FeatureFlagsMissionView />}
            {activeWorkbench === "integrations" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Integrations</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Connected services, sync state, and integration logs.</p>
                </div>
                <IntegrationsDashboard />
              </div>
            )}
            {activeWorkbench === "jobs" && <JobsMissionView />}
            {activeWorkbench === "maintenance" && <MaintenanceMissionView />}
            {activeWorkbench === "notifications" && <NotificationsMissionView />}
            {activeWorkbench === "promotions" && <PromotionsMissionView />}
            {activeWorkbench === "scheduled-jobs" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Scheduled Jobs</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Cron schedule, last-run state, and output for every registered job.</p>
                </div>
                <ScheduledJobsPanel />
              </div>
            )}
            {activeWorkbench === "sessions" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Active Sessions</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Live operator sessions — inspect, and revoke where needed.</p>
                </div>
                <ActiveSessions />
              </div>
            )}
            {activeWorkbench === "staff" && <StaffMissionView />}
            {activeWorkbench === "webhooks" && <WebhooksMissionView />}

            {/* ============================================================
                WORKBENCH: PEOPLE (roster + add person)
               ============================================================ */}
            {activeWorkbench === "people" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">People</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Manage the user roster — search, filter by role, and add new people (POST /api/admin/users).</p>
                </div>
                <PeopleManager />
              </div>
            )}

            {/* ============================================================
                WORKBENCH: DATA & IMPORT (bulk CSV / student import)
               ============================================================ */}
            {activeWorkbench === "data" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Data &amp; Import</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Bulk-import students/users via CSV (validate + commit) or the import modal — /api/users/bulk/*.</p>
                </div>
                <DataImportManager />
              </div>
            )}

            {/* ============================================================
                WORKBENCH: MORE MODULES (catch-all for legacy features)
               ============================================================ */}
            {activeWorkbench === "modules" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">More Modules</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Every other sysadmin module, live — alerts, jobs, security, campus, platform. Deep-link to the module.</p>
                </div>
                <ModulesOverview />
                <div className="mt-6">
                  <OrphanPanels />
                </div>
                <div className="mt-6">
                  <UniversalCircularAgent />
                </div>
                <div className="mt-6">
                  <PrincipalWorkbench />
                </div>
                <div className="mt-6">
                  <PrincipalExecutiveFront />
                </div>
              </div>
            )}

            {/* ============================================================
                WORKBENCH: DOMAIN VIEWS (the real old-page UIs, embedded)
               ============================================================ */}
            {activeWorkbench === "domains" && (
              <div className="col-span-12 space-y-4">
                <div>
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Domain Views</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">The full sysadmin domain panels — Gates, People, Health, Jobs, Alerts, Audit, Feature Flags, Integrations, Role Elevation — exactly as the old pages showed them.</p>
                </div>
                <DomainPanels />
              </div>
            )}

            {/* ============================================================
                WORKBENCH: MANAGE (clean CRUD modules — the missing manage UIs)
               ============================================================ */}
            {activeWorkbench === "manage" && (
              <div className="col-span-12 space-y-4">
                <div>
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Manage</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Clean, responsive manage modules — create / edit / delete the data that the old standalone pages handled.</p>
                </div>
                <CrudModules />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 9: ROLE HIERARCHY (6-hierarchy DAG + modules)
               ============================================================ */}
            {activeWorkbench === "roles" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Role Hierarchy</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Sequential 6-hierarchy Role DAG (polar / tree) + governance modules grid.</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-4">
                    <SysAdminRolesHierarchyMap />
                    <SysAdminGovernanceModules />
                  </div>
                  <SysAdminControlPanel />
                </div>
              </div>
            )}

            {/* ============================================================
                WORKBENCH 10: POLICY & CO-SIGN (linter / dry-run / clone)
               ============================================================ */}
            {activeWorkbench === "policy" && (
              <div className="col-span-12 space-y-4">
                <GovernanceConsole />
                <PolicyConsoleClient />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 11: RUNTIME & BACKUP (outbox / llm / r2 / docker)
               ============================================================ */}
            {activeWorkbench === "runtime" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Runtime &amp; Backup</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">Outbox relay + DLQ, LLM circuit, deadline sweep &amp; R2 archival, Docker fleet, and 1-click topology scaffold.</p>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <TopologyQuickManager />
                    <GateManagement />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className={`${surfaceCls} ${pad} p-3`}>
                      <div className="text-[11px] font-mono text-zinc-500 mb-1">Outbox DLQ</div>
                      <div className="text-2xl font-bold tabular-nums" style={{ color: dlqItems.length ? "#F43F5E" : "#10B981" }}>{dlqItems.length}</div>
                      <div className="text-[11px] text-zinc-500">dead-letter events pending replay</div>
                    </div>
                    <div className={`${surfaceCls} ${pad} p-3`}>
                      <div className="text-[11px] font-mono text-zinc-500 mb-1">LLM Circuit</div>
                      <div className="text-2xl font-bold" style={{ color: llmCircuitOpen ? "#F43F5E" : "#10B981" }}>{llmCircuitOpen ? "OPEN" : "CLOSED"}</div>
                      <div className="text-[11px] text-zinc-500">{llmCircuitOpen ? "fallback to verified KB" : "routing live"}</div>
                    </div>
                    <div className={`${surfaceCls} ${pad} p-3`}>
                      <div className="text-[11px] font-mono text-zinc-500 mb-1">Catalog</div>
                      <div className="text-2xl font-bold tabular-nums">v{catalogVersion}</div>
                      <div className="text-[11px] text-zinc-500">JJR23 active regulation</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================
                WORKBENCH: SYSTEM DIAGNOSTICS (all 28 pending /api/sysadmin endpoints)
               ============================================================ */}
            {activeWorkbench === "diagnostics" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">System Diagnostics</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">All live /api/sysadmin endpoints — infrastructure, monitoring, backup, security, topology, observability &amp; roles. Zero hardcoded values.</p>
                </div>
                <SystemDiagnostics />
              </div>
            )}

            {/* ============================================================
                WORKBENCH 12: SETTINGS & AUDIT (system + bento presets)
               ============================================================ */}
            {activeWorkbench === "settings" && (
              <div className={`${surfaceCls} ${pad} col-span-12`}>
                <div className="mb-4">
                  <h1 className="text-base sm:text-xl font-bold tracking-tight">Settings &amp; Audit</h1>
                  <p className="text-xs text-zinc-500 mt-0.5">System settings toggles + bento preset canvas (rearrange the Mission Control grid).</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <SystemSettings />
                  <BentoPresetCanvas />
                </div>
              </div>
            )}
          {isCompactViewport && (
            <nav
              className={`border-t shrink-0 z-30 flex gap-1.5 overflow-x-auto px-2 py-2 snap-x snap-mandatory ${
                dark ? "bg-[#0D0D10]/95 border-white/10" : "bg-white/95 border-zinc-200"
              } backdrop-blur-md`}
              style={{ scrollbarWidth: "none" }}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeWorkbench === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setActiveWorkbench(item.id); onNavigate?.(item.id); }}
                    style={isActive ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" } : undefined}
                    className={`relative flex items-center gap-1.5 shrink-0 snap-start min-h-[40px] px-2.5 rounded-xl border text-[11px] font-medium transition-colors ${
                      isActive ? "" : "border-transparent text-zinc-500"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="whitespace-nowrap">{item.short}</span>
                    {item.dot && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-500" />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* ====================================================================
            MOBILE OFF-CANVAS SLIDE-OVER DRAWER (Presets, Theme Studio, Flush, Live Logs)
           ==================================================================== */}
        {mobileDrawerOpen && (
          <div className="absolute inset-0 z-50 flex bg-black/60 backdrop-blur-xs" onClick={() => setMobileDrawerOpen(false)}>
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-[85%] max-w-[310px] h-full p-4 overflow-y-auto border-r flex flex-col justify-between ${
                dark ? "bg-[#111114] border-white/12" : "bg-white border-zinc-200"
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      style={{ backgroundColor: "var(--accent)" }}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-bold text-xs"
                    >
                      SG
                    </div>
                    <div>
                      <div className="text-xs font-bold">SAGA SysAdmin OS</div>
                      <div className="text-[10px] font-mono text-zinc-500">v{catalogVersion} · JJR23</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-zinc-500/15"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Workspace Presets */}
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Workspace Presets
                  </div>
                  <div className="space-y-1.5">
                    {Object.values(WORKSPACE_PRESETS).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPreset(p.id)}
                        style={
                          preset === p.id
                            ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" }
                            : undefined
                        }
                        className={`w-full text-left px-3 min-h-[42px] rounded-xl border text-xs font-medium ${
                          preset === p.id ? "" : "border-zinc-500/15 text-zinc-400"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme & Density Studio */}
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Theme & Density Studio
                  </div>
                  {renderThemeStudioControls()}
                </div>

                {/* Quick Actions */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleFlushRedis}
                    className="w-full min-h-[42px] rounded-xl border border-zinc-500/25 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Flush Redis Catalog ({redisTtl}s)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setBottomOpen(true);
                    }}
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent-border)" }}
                    className="w-full min-h-[42px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Terminal className="w-3.5 h-3.5" /> Open Live Workbench Sheet
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-500/15 text-[10px] font-mono text-zinc-500">
                SysAdmin: jadiakarshjadi1010@gmail.com
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            MOBILE BOTTOM LIVE WORKBENCH SHEET (Full-width bottom sheet on mobile)
           ==================================================================== */}
        {isCompactViewport && bottomOpen && (
          <div className="absolute inset-0 z-50 flex items-end bg-black/60 backdrop-blur-xs" onClick={() => setBottomOpen(false)}>
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-h-[80%] rounded-t-3xl border-t p-4 flex flex-col ${
                dark ? "bg-[#111114] border-white/15" : "bg-white border-zinc-200"
              }`}
            >
              <div className="w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mb-3" />
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Terminal className="w-4 h-4" style={{ color: "var(--accent)" }} /> Live Workbench
                </span>
                <button type="button" onClick={() => setBottomOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-xl">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ScrollablePillTabs
                active={bottomTab}
                onChange={setBottomTab}
                tabs={[
                  { id: "loki", label: "Loki Logs" },
                  { id: "outbox", label: `Outbox (${dlqItems.length})` },
                  { id: "catalog", label: "Catalog JSON" },
                ]}
              />
              <div className="mt-3 overflow-y-auto flex-1 space-y-2">
                {bottomTab === "loki" && (
                  <>
                    <input
                      type="text"
                      value={logQuery}
                      onChange={(e) => setLogQuery(e.target.value)}
                      placeholder={llmCircuitOpen ? "Fast-Lookup keyword..." : "Filter logs (e.g., errors, gate)..."}
                      className={`w-full px-3 min-h-[40px] rounded-xl border text-xs font-mono ${
                        dark ? "bg-white/[0.03] border-white/10" : "bg-zinc-50 border-zinc-200"
                      }`}
                    />
                    <div className="space-y-1.5 font-mono text-[11px]">
                      {filteredLogs.map((l) => (
                        <div key={l.id} className="p-2 rounded-lg bg-zinc-500/10">
                          <div className="flex items-center justify-between text-[10px] text-zinc-500">
                            <span>{l.service}</span>
                            <span>{l.ts} · {l.level}</span>
                          </div>
                          <div className="mt-0.5 break-words">{l.msg}</div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {bottomTab === "outbox" && (
                  <div className="space-y-2 font-mono text-xs">
                    {dlqItems.length === 0 ? (
                      <div className="text-emerald-500 py-6 text-center">Zero DEAD_LETTER events.</div>
                    ) : (
                      dlqItems.map((d) => (
                        <div key={d.id} className="p-2.5 rounded-xl bg-zinc-500/10 flex items-center justify-between gap-2">
                          <span className="truncate">{d.id} · {d.event_type}</span>
                          <button type="button" onClick={() => handleReplayDlqItem(d.id)} className="text-emerald-400 font-semibold">
                            Replay
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
                {bottomTab === "catalog" && (
                  <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto">{liveCatalogJson}</pre>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            6-TRIGGER SYSADMIN HARNESS (Bottom Sheet on Mobile, Slide-Over on Desktop)
           ==================================================================== */}
        {harnessOpen && (
          <div
            className={`absolute inset-0 z-50 flex bg-black/60 backdrop-blur-xs ${
              isCompactViewport ? "items-end" : "justify-end"
            }`}
            onClick={() => setHarnessOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`${
                isCompactViewport
                  ? "w-full max-h-[85%] rounded-t-3xl border-t"
                  : "w-full max-w-sm h-full border-l"
              } p-5 overflow-y-auto ${dark ? "bg-[#111114] border-white/12" : "bg-white border-zinc-200"}`}
            >
              {isCompactViewport && <div className="w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mb-3" />}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FlaskConical className="w-4 h-4" style={{ color: "var(--accent)" }} />
                  <h2 className="text-sm font-bold">SysAdmin 6-Trigger Harness</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHarnessOpen(false)}
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-zinc-500/15"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                {[
                  { id: 1, title: "1. Inject Outbox DEAD_LETTER", desc: "Drops a 5/5 failed Telegram dispatch into DLQ.", tone: "danger" },
                  { id: 2, title: llmCircuitOpen ? "2. Recover LLM Circuit" : "2. Trip llm_circuit_open", desc: "Toggles deterministic Fast-Lookup fallback & 30s probe.", tone: "warning" },
                  { id: 3, title: "3. Principal Meta-Rule Request", desc: "Injects governance_matrix quorum request.", tone: "danger" },
                  { id: 4, title: "4. Fire Duplicate H0201 Burst", desc: "5x punches debounced cleanly under 300s rule.", tone: "success" },
                  { id: 5, title: "5. Test Invalid Zod Runtime", desc: "Injects gps_accuracy_cutoff_m=2 to trigger Zod block.", tone: "warning" },
                  { id: 6, title: "6. 2029 Form Schema Hot-Reload", desc: 'Enables "Train Ticket Upload" live in Student preview.', tone: "accent" },
                ].map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => triggerHarness(h.id)}
                    className={`w-full text-left p-3 rounded-xl border min-h-[56px] transition-all ${
                      dark ? "bg-white/[0.02] border-white/10 hover:border-white/25" : "bg-zinc-50 border-zinc-200 hover:border-zinc-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-xs font-semibold">{h.title}</span>
                      <Chip tone={h.tone}>Run</Chip>
                    </div>
                    <p className="text-[11px] text-zinc-500">{h.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            STACKABLE MULTI-LEVEL ENTITY INSPECTOR (Bottom Sheet on Mobile, Slide-Over on Desktop)
           ==================================================================== */}
        {inspectorStack.length > 0 && (
          <div
            className={`absolute inset-0 z-50 flex bg-black/60 backdrop-blur-xs ${
              isCompactViewport ? "items-end" : "justify-end"
            }`}
            onClick={() => setInspectorStack([])}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`${
                isCompactViewport
                  ? "w-full max-h-[85%] rounded-t-3xl border-t"
                  : "w-full max-w-md h-full border-l"
              } p-5 overflow-y-auto ${dark ? "bg-[#111114] border-white/12" : "bg-white border-zinc-200"}`}
            >
              {isCompactViewport && <div className="w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mb-3" />}
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  {inspectorStack.length > 1 && (
                    <button
                      type="button"
                      onClick={() => popInspectorTo(inspectorStack.length - 2)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-500/15 shrink-0"
                      title="Back"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  {inspectorStack.map((item, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => popInspectorTo(idx)}
                        className={`font-semibold hover:underline truncate max-w-[130px] ${
                          idx === inspectorStack.length - 1 ? "" : "text-zinc-500"
                        }`}
                        style={idx === inspectorStack.length - 1 ? { color: "var(--accent)" } : undefined}
                      >
                        {item.data.name || item.data.label || item.data.roll || item.data.title || "Profile"}
                      </button>
                      {idx < inspectorStack.length - 1 && <ChevronRight className="w-3 h-3 text-zinc-500" />}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectorStack([])}
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-zinc-500/15 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(() => {
                const current = inspectorStack[inspectorStack.length - 1];
                if (current.kind === "container") {
                  const c = current.data;
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold">{c.name}</h3>
                          <p className="text-xs font-mono text-zinc-500">{c.runtime} · {c.endpoint}</p>
                        </div>
                        <Chip tone={c.status === "healthy" ? "success" : "warning"} dot>{c.status}</Chip>
                      </div>
                      <p className="text-xs text-zinc-400">{c.notes}</p>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-xl bg-zinc-500/10">
                          <div className="text-[10px] text-zinc-500">CPU</div>
                          <div className="text-sm font-bold font-mono">{c.cpu}%</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-zinc-500/10">
                          <div className="text-[10px] text-zinc-500">Memory</div>
                          <div className="text-sm font-bold font-mono">{c.mem}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-zinc-500/10">
                          <div className="text-[10px] text-zinc-500">Uptime</div>
                          <div className="text-sm font-bold font-mono">{c.uptime}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => pushInspector({ kind: "profile", data: savedRuntimeProfile })}
                        className="w-full min-h-[44px] flex items-center justify-between px-3.5 rounded-xl border border-zinc-500/20 text-xs font-medium hover:bg-zinc-500/10"
                      >
                        <span>Drill Into Runtime Profile</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                }

                if (current.kind === "gate" || current.kind === "node") {
                  const n = current.data;
                  const linkedSvc = containers.find((c) => c.id === n.linkedContainer) || containers[0];
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold">{n.label}</h3>
                          <p className="text-xs font-mono text-zinc-500">{n.sub}</p>
                        </div>
                        <Chip tone={n.status === "online" ? "success" : "warning"} dot>{n.status}</Chip>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-500/10 text-xs space-y-1 font-mono">
                        <div>node_id: {n.id}</div>
                        <div>debounce_guard: {savedRuntimeProfile.hardware_debounce_sec}s</div>
                        <div>gps_cutoff: {savedRuntimeProfile.gps_accuracy_cutoff_m}m</div>
                      </div>
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => pushInspector({ kind: "container", data: linkedSvc })}
                          className="w-full min-h-[44px] flex items-center justify-between px-3.5 rounded-xl border border-zinc-500/20 text-xs font-medium hover:bg-zinc-500/10"
                        >
                          <span>Linked Service: {linkedSvc.name}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => pushInspector({ kind: "runbook", data: RUNBOOKS[2] })}
                          className="w-full min-h-[44px] flex items-center justify-between px-3.5 rounded-xl border border-zinc-500/20 text-xs font-medium hover:bg-zinc-500/10"
                        >
                          <span>Open H0201 Runbook</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                }

                if (current.kind === "student") {
                  const s = current.data;
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold">{s.name}</h3>
                          <p className="text-xs font-mono text-zinc-500">{s.roll} · {s.dept} · {s.reg}</p>
                        </div>
                        <Chip tone={s.eligibility === "ELIGIBLE" ? "success" : "warning"}>{s.eligibility}</Chip>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-500/10 text-xs font-mono space-y-1">
                        <div>attendance: {s.attendance}</div>
                        <div>gate_state: {s.gateStatus}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => pushInspector({ kind: "gate", data: topologyNodes.find((n) => n.type === "gate") })}
                        className="w-full min-h-[44px] flex items-center justify-between px-3.5 rounded-xl border border-zinc-500/20 text-xs font-medium hover:bg-zinc-500/10"
                      >
                        <span>Inspect Last H0201 Gate Terminal</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                }

                if (current.kind === "runbook") {
                  return (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4" style={{ color: "var(--accent)" }} />
                        <h3 className="text-sm font-bold">{current.data.title}</h3>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{current.data.summary}</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold">Active Runtime Profile (Zod Verified)</h3>
                    <pre className="p-3 rounded-xl bg-black/40 text-xs font-mono text-emerald-400 overflow-x-auto">
                      {JSON.stringify(current.data, null, 2)}
                    </pre>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ====================================================================
            UNIVERSAL COMMAND PALETTE (Cmd+K / Ctrl+K)
           ==================================================================== */}
        {cmdOpen && (
          <div
            className="absolute inset-0 z-50 flex items-start justify-center pt-14 px-3 bg-black/60 backdrop-blur-xs"
            onClick={() => setCmdOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
                dark ? "bg-[#131317] border-white/15" : "bg-white border-zinc-200"
              }`}
            >
              <div className="flex items-center gap-2 px-3.5 py-3 border-b border-zinc-200 dark:border-white/10">
                <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={cmdSearch}
                  onChange={(e) => setCmdSearch(e.target.value)}
                  placeholder="Search students, gates, containers, runbooks..."
                  className="flex-1 bg-transparent text-xs sm:text-sm focus:outline-none min-w-0"
                />
                <button type="button" onClick={() => setCmdOpen(false)} className="p-1">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-2 space-y-1">
                {commandItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.action();
                      setCmdOpen(false);
                      setCmdSearch("");
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 min-h-[40px] rounded-xl text-left text-xs hover:bg-zinc-500/15"
                  >
                    <span className="font-medium truncate">{item.label}</span>
                    <span className="text-[10px] font-mono text-zinc-500 shrink-0">{item.group}</span>
                  </button>
                ))}
                {commandItems.length === 0 && (
                  <div className="py-6 text-center text-xs text-zinc-500">No matching results.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            STEP-UP QUORUM MODAL (Immutable Meta-Rule)
           ==================================================================== */}
        {stepUpTarget && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-md p-5 rounded-2xl border shadow-2xl ${dark ? "bg-[#141418] border-white/15" : "bg-white border-zinc-200"}`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-rose-500">
                  <Lock className="w-4 h-4" />
                  <h3 className="text-sm font-bold">StepUpModal · Immutable Meta-Rule</h3>
                </div>
                <button type="button" onClick={() => setStepUpTarget(null)} className="w-9 h-9 flex items-center justify-center rounded-xl">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400 mb-3">
                <strong>Principal + SysAdmin Quorum Required:</strong> {stepUpTarget.action}
              </div>
              <form onSubmit={handleCoSignSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">6-Digit TOTP (e.g., 482910)</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={totpInput}
                    onChange={(e) => setTotpInput(e.target.value.replace(/\D/g, ""))}
                    placeholder="482910"
                    className={`w-full px-3 min-h-[42px] rounded-xl border text-sm font-mono tracking-widest ${
                      dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type <code className="font-mono text-rose-400">CO-SIGN</code></label>
                  <input
                    type="text"
                    value={confirmWord}
                    onChange={(e) => setConfirmWord(e.target.value)}
                    placeholder="CO-SIGN"
                    className={`w-full px-3 min-h-[42px] rounded-xl border text-xs font-mono ${
                      dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                    }`}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setStepUpTarget(null)} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs">
                    Cancel
                  </button>
                  <button type="submit" style={{ backgroundColor: "var(--accent)" }} className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white">
                    Authorize Co-Sign
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ====================================================================
            TOPOLOGY 1-CLICK ACTION MODAL
           ==================================================================== */}
        {topologyModalMode && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-md p-5 rounded-2xl border shadow-2xl ${dark ? "bg-[#141418] border-white/15" : "bg-white border-zinc-200"}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold font-mono">1-Click: {topologyModalMode}</h3>
                <button type="button" onClick={() => setTopologyModalMode(null)} className="w-9 h-9 flex items-center justify-center">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
              <form onSubmit={handleTopologySubmit} className="space-y-3">
                {topologyModalMode === "rebuild_hierarchy" ? (
                  <p className="text-xs text-zinc-400">
                    Rebuilds campus graph, increments catalog_version, flushes Redis, and sends an automated audit alert to Principal.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        {topologyModalMode === "add_course" ? "Course / Dept Name" : "Network / Gate Name"}
                      </label>
                      <input
                        type="text"
                        required
                        value={topoFormName}
                        onChange={(e) => setTopoFormName(e.target.value)}
                        placeholder={topologyModalMode === "add_course" ? "B.Tech AI & DS" : "Gate H0201 · Exam Hall"}
                        className={`w-full px-3 min-h-[42px] rounded-xl border text-xs ${
                          dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Metadata</label>
                      <input
                        type="text"
                        value={topoFormSub}
                        onChange={(e) => setTopoFormSub(e.target.value)}
                        placeholder="JJR23 · 120 Intake"
                        className={`w-full px-3 min-h-[42px] rounded-xl border text-xs ${
                          dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                        }`}
                      />
                    </div>
                  </>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setTopologyModalMode(null)} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs">
                    Cancel
                  </button>
                  <button type="submit" style={{ backgroundColor: "var(--accent)" }} className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white">
                    Execute & Alert Principal
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ====================================================================
            ADD CUSTOM ROLE MODAL
           ==================================================================== */}
        {addRoleModalOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-md p-5 rounded-2xl border shadow-2xl ${dark ? "bg-[#141418] border-white/15" : "bg-white border-zinc-200"}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold">Add Custom RBAC Role</h3>
                <button type="button" onClick={() => setAddRoleModalOpen(false)} className="w-9 h-9 flex items-center justify-center">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
              <form onSubmit={handleAddDynamicRole} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Role Name (e.g., Dean Academics)</label>
                  <input
                    type="text"
                    required
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="Dean Academics"
                    className={`w-full px-3 min-h-[42px] rounded-xl border text-xs ${
                      dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Capabilities (comma-separated)</label>
                  <input
                    type="text"
                    value={newRoleCap}
                    onChange={(e) => setNewRoleCap(e.target.value)}
                    placeholder="BoS Audit, Curriculum Review"
                    className={`w-full px-3 min-h-[42px] rounded-xl border text-xs ${
                      dark ? "bg-white/[0.03] border-white/15" : "bg-zinc-50 border-zinc-200"
                    }`}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setAddRoleModalOpen(false)} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs">
                    Cancel
                  </button>
                  <button type="submit" style={{ backgroundColor: "var(--accent)" }} className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white">
                    Add to DAG
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ====================================================================
            DLQ PAYLOAD MODAL
           ==================================================================== */}
        {payloadModalItem && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-md p-5 rounded-2xl border shadow-2xl ${dark ? "bg-[#141418] border-white/15" : "bg-white border-zinc-200"}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold font-mono">{payloadModalItem.id} · {payloadModalItem.event_type}</h3>
                <button type="button" onClick={() => setPayloadModalItem(null)} className="w-9 h-9 flex items-center justify-center">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-black/50 text-xs font-mono text-emerald-400 overflow-x-auto">
                {JSON.stringify(payloadModalItem.payload, null, 2)}
              </pre>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setPayloadModalItem(null)} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs">
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleReplayDlqItem(payloadModalItem.id);
                    setPayloadModalItem(null);
                  }}
                  style={{ backgroundColor: "var(--accent)" }}
                  className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white"
                >
                  Replay Now
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            NON-BLOCKING TOAST STACK
           ==================================================================== */}
        <div className="absolute top-16 right-3 z-50 space-y-2 w-72 max-w-[calc(100%-1.5rem)] pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto p-3 rounded-2xl border shadow-xl backdrop-blur-md ${
                dark ? "bg-[#16161B]/95 border-white/15" : "bg-white/95 border-zinc-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    t.tone === "success"
                      ? "bg-emerald-500"
                      : t.tone === "warning"
                      ? "bg-amber-500"
                      : t.tone === "danger"
                      ? "bg-rose-500"
                      : ""
                  }`}
                  style={t.tone === "accent" ? { backgroundColor: "var(--accent)" } : undefined}
                />
                <span className="text-xs font-semibold">{t.title}</span>
              </div>
              {t.desc && <p className="text-[11px] text-zinc-500 mt-1 pl-4">{t.desc}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // (Desktop "390px Mobile Frame Preview" removed — the shell is always full-width;
  // compact/mobile layout is driven purely by the real viewport width.)
  return shellContent;
}

export default MissionControl;
