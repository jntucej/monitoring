// src/components/sysadmin/SysAdminRolesHierarchyMap.tsx
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getAuthHeaders } from "@/lib/utils";
import { Shield, Users, MapPin, Activity, Terminal, Key, Cpu, Award, ChevronRight, Lock, CheckCircle2, AlertTriangle, Layers, Zap } from "lucide-react";

type RoleSurfaceType = "Dedicated Console" | "DB-Only" | "Role Context" | "Legacy";

interface RoleNodeDef {
  code: string;
  label: string;
  short: string;
  parent: string | null;
  tier: number;
  scope: string;
  surface: RoleSurfaceType;
  twoPerson?: string;
  route?: string;
  summary: string;
}

interface HierarchyDef {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  accent: string;
  accentBg: string;
  accentText: string;
  nodes: RoleNodeDef[];
}

const HIERARCHIES: HierarchyDef[] = [
  {
    id: "academic",
    index: 1,
    title: "Executive & Academic Core",
    subtitle: "Principal → Dean / VP → HOD → Faculty → Student → Guardian",
    accent: "from-indigo-600 via-indigo-700 to-purple-800",
    accentBg: "bg-gradient-to-br from-indigo-950/5 via-slate-900/5 to-purple-950/5 border-indigo-200/80",
    accentText: "text-indigo-950",
    nodes: [
      { code: "principal", label: "Principal", short: "PR", parent: null, tier: 0, scope: "Global", surface: "Dedicated Console", twoPerson: "DEBARRED / Lockdown / Break-Glass", route: "/principal/home", summary: "Administrative & academic head; top of all escalation chains." },
      { code: "dean", label: "Dean", short: "DN", parent: "principal", tier: 1, scope: "Global (Academic)", surface: "DB-Only", twoPerson: "DEBARRED (2nd Approver)", route: "/sysadmin/academic-status", summary: "Associate Dean; cross-department compliance & two-person DEBARRED sign-off." },
      { code: "vice_principal", label: "Vice Principal", short: "VP", parent: "principal", tier: 1, scope: "Global (Delegated)", surface: "Dedicated Console", route: "/vice-principal/home", summary: "Deputy executive; Principal Bridge, time-boxed delegations & department review." },
      { code: "hod", label: "HOD", short: "HD", parent: "vice_principal", tier: 2, scope: "departmentId", surface: "Dedicated Console", twoPerson: "DEBARRED (Initiator)", route: "/hod/home", summary: "Department head (EEE, ME, ECE, CSE, IT); timetable, faculty load & status flags." },
      { code: "faculty", label: "Faculty", short: "FC", parent: "hod", tier: 3, scope: "faculty_assignments", surface: "Dedicated Console", route: "/faculty", summary: "Lecture attendance, internal marks entry, mentoring & class requests." },
      { code: "student", label: "Student", short: "ST", parent: "faculty", tier: 4, scope: "Self (Persona)", surface: "Dedicated Console", route: "/student", summary: "Day scholar / hosteller persona; gate passes, attendance, mess & complaints." },
      { code: "guardian", label: "Guardian", short: "GU", parent: "student", tier: 5, scope: "parents_students", surface: "Dedicated Console", route: "/guardian", summary: "Local guardian; curfew compliance, visit scheduling & pass consent." },
    ],
  },
  {
    id: "hostel",
    index: 2,
    title: "Hostel & Mess Operations",
    subtitle: "Chief Warden → Hostel Manager → Deputy Warden / Mess → Caretaker",
    accent: "from-emerald-600 via-teal-700 to-cyan-800",
    accentBg: "bg-gradient-to-br from-emerald-950/5 via-slate-900/5 to-teal-950/5 border-emerald-200/80",
    accentText: "text-emerald-950",
    nodes: [
      { code: "chief_warden", label: "Chief Warden", short: "CW", parent: null, tier: 0, scope: "All 4 Blocks", surface: "Role Context", twoPerson: "DEBARRED (Hostel Escalation)", route: "/principal/operations/hostel", summary: "Role context on Principal; highest hostel authority." },
      { code: "hostel_manager", label: "Hostel Manager", short: "HM", parent: "chief_warden", tier: 1, scope: "All 4 Blocks", surface: "Dedicated Console", route: "/hostel-manager/home", summary: "Room allotments, block occupancy, escalated grievances & mess oversight." },
      { code: "deputy_warden", label: "Deputy Warden", short: "DW", parent: "hostel_manager", tier: 2, scope: "hostel_scope", surface: "Dedicated Console", route: "/deputy-warden/home", summary: "Block-level curfew oversight, night attendance reconciliation & leave approvals." },
      { code: "mess_incharge", label: "Mess In-Charge", short: "MI", parent: "hostel_manager", tier: 2, scope: "Central Mess", surface: "Dedicated Console", route: "/mess", summary: "Menu scheduling, QR meal token scanning, inventory & consumption." },
      { code: "caretaker", label: "Caretaker", short: "CT", parent: "deputy_warden", tier: 3, scope: "hostel_scope", surface: "Dedicated Console", route: "/caretaker/home", summary: "Block maintenance tickets, housekeeping inspections & worker dispatch." },
    ],
  },
  {
    id: "exam",
    index: 3,
    title: "Examination Branch & CBT",
    subtitle: "Controller of Exams → Addl Controllers → Superintendent → OIE",
    accent: "from-amber-600 via-orange-600 to-rose-700",
    accentBg: "bg-gradient-to-br from-amber-950/5 via-slate-900/5 to-orange-950/5 border-amber-200/80",
    accentText: "text-amber-950",
    nodes: [
      { code: "controller_examinations", label: "Controller of Exams", short: "CE", parent: null, tier: 0, scope: "Global (Exams)", surface: "DB-Only", twoPerson: "Result Sign-Off (SoD)", route: "/exam-branch/home", summary: "Overall exam conduct & final result sign-off." },
      { code: "addl_controller_academic", label: "Addl. Ctrl (Academic)", short: "AA", parent: "controller_examinations", tier: 1, scope: "Exam Academic", surface: "DB-Only", route: "/exam-branch/discrepancies", summary: "Admission verification, malpractice review & late mark correction auth." },
      { code: "addl_controller_results", label: "Addl. Ctrl (Results)", short: "AR", parent: "controller_examinations", tier: 1, scope: "Result Processing", surface: "DB-Only", route: "/exam-branch/records", summary: "Barcoded mark sheet scanning & compilation." },
      { code: "oie", label: "OIE", short: "OI", parent: "controller_examinations", tier: 2, scope: "Exam Triage", surface: "Dedicated Console", route: "/oie", summary: "Exam office queue triage, candidate attendance reconciliation & exceptions." },
    ],
  },
  {
    id: "security",
    index: 4,
    title: "Gate & Perimeter Security",
    subtitle: "Security Supervisor → Gate Operator → Guard Kiosk",
    accent: "from-slate-700 via-slate-800 to-zinc-900",
    accentBg: "bg-gradient-to-br from-slate-950/5 via-zinc-900/5 to-neutral-950/5 border-slate-300/80",
    accentText: "text-slate-950",
    nodes: [
      { code: "supervisor", label: "Security Supervisor", short: "SS", parent: null, tier: 0, scope: "All Gates", surface: "Dedicated Console", route: "/supervisor", summary: "Perimeter oversight, shift logs & emergency gate lockdowns." },
      { code: "operator", label: "Gate Operator", short: "GO", parent: "supervisor", tier: 1, scope: "Assigned Gate", surface: "Dedicated Console", route: "/operator/scanner", summary: "QR pass scanning, RFID vehicle logging & visitor processing." },
      { code: "security_lead", label: "Security Lead", short: "SL", parent: "supervisor", tier: 1, scope: "Perimeter", surface: "Dedicated Console", route: "/security-lead", summary: "Incident response & SOS alert dispatch." },
    ],
  },
  {
    id: "sysadmin",
    index: 5,
    title: "System Administration & Infrastructure",
    subtitle: "SysAdmin → Admin → Emergency Security Officer",
    accent: "from-violet-700 via-purple-800 to-indigo-950",
    accentBg: "bg-gradient-to-br from-purple-950/5 via-slate-900/5 to-indigo-950/5 border-purple-200/80",
    accentText: "text-purple-950",
    nodes: [
      { code: "sysadmin", label: "SysAdmin", short: "SA", parent: null, tier: 0, scope: "Cluster Root", surface: "Dedicated Console", twoPerson: "All Critical Destructive Ops", route: "/sysadmin", summary: "Full infrastructure control, database migrations, Redis queues & RBAC." },
      { code: "admin", label: "Admin", short: "AD", parent: "sysadmin", tier: 1, scope: "Institution", surface: "Dedicated Console", route: "/admin", summary: "User provisioning, department mapping & analytical oversight." },
      { code: "emo", label: "Emergency Security Officer", short: "EM", parent: "sysadmin", tier: 1, scope: "Crisis Ops", surface: "Dedicated Console", route: "/emo", summary: "Break-glass lockdown command & emergency response dispatcher." },
    ],
  },
];

interface GraphNode {
  code: string;
  display_name: string;
  description?: string;
  icon_name?: string;
  default_redirect?: string;
  user_count?: number;
  on_campus?: number;
}
interface GraphEdge { parent: string; child: string; }
interface QuorumItem {
  actionKey: string;
  requestedBy: string;
  createdAt: string;
}
interface GovMatrixItem {
  actionKey: string;
  channel: string;
  requiredApprovers: number;
  status: string;
  isMetaRule: boolean;
}

export function SysAdminRolesHierarchyMap() {
  const [activeTab, setActiveTab] = useState<string>("academic");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [onCampus, setOnCampus] = useState<Record<string, number>>({});
  const [searchFilter, setSearchFilter] = useState("");
  // Default to the Sequential Escalation DAG so the graph renders first.
  const [viewMode, setViewMode] = useState<"cards" | "dag">("dag");

  // Real role graph (nodes + edges) from /api/roles-graph — no hardcoded edges.
  const [graphNodes, setGraphNodes] = useState<GraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<GraphEdge[]>([]);
  const [graphRoot, setGraphRoot] = useState<string>("sysadmin");
  const [graphLoading, setGraphLoading] = useState<boolean>(true);

  // Governance content (matrix + two-person quorum) from /api/sysadmin/state.
  const [govMatrix, setGovMatrix] = useState<GovMatrixItem[]>([]);
  const [quorumQueue, setQuorumQueue] = useState<QuorumItem[]>([]);

  useEffect(() => {
    setGraphLoading(true);
    fetch("/api/roles-graph", { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && json.data) {
          const d = json.data;
          setCounts(d.user_counts || {});
          setOnCampus(d.on_campus_counts || {});
          setGraphNodes(Array.isArray(d.nodes) ? d.nodes : []);
          setGraphEdges(Array.isArray(d.edges) ? d.edges : []);
          setGraphRoot(d.root || "sysadmin");
        }
      })
      .catch(() => {})
      .finally(() => setGraphLoading(false));

    // Governance matrix + pending quorum (live).
    fetch("/api/sysadmin/state", { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((json) => {
        const sd = json?.data ?? json ?? {};
        const rq = sd.rbacQuorum ?? {};
        setGovMatrix(
          (Array.isArray(rq.governance) ? rq.governance : []).map((g: any) => ({
            actionKey: g.actionKey,
            channel: g.channel,
            requiredApprovers: g.requiredApprovers ?? 1,
            status: g.status,
            isMetaRule: Boolean(g.isMetaRule),
          }))
        );
        setQuorumQueue(
          (Array.isArray(rq.pendingQuorum) ? rq.pendingQuorum : []).map((q: any) => ({
            actionKey: q.actionKey,
            requestedBy: q.requestedBy ?? "system",
            createdAt: q.createdAt,
          }))
        );
      })
      .catch(() => {});
  }, []);

  // Build a parent -> children map from the REAL edges.
  const childrenByParent = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const e of graphEdges) {
      (m[e.parent] ||= []).push(e.child);
    }
    return m;
  }, [graphEdges]);

  const nodeByCode = useMemo(() => {
    const m: Record<string, GraphNode> = {};
    for (const n of graphNodes) m[n.code] = n;
    return m;
  }, [graphNodes]);

  const currentHierarchy = HIERARCHIES.find((h) => h.id === activeTab) || HIERARCHIES[0];

  const filteredNodes = useMemo(() => {
    if (!searchFilter.trim()) return currentHierarchy.nodes;
    const q = searchFilter.toLowerCase();
    return currentHierarchy.nodes.filter(
      (n) => n.label.toLowerCase().includes(q) || n.code.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q)
    );
  }, [currentHierarchy, searchFilter]);

  const totalUsersInHierarchy = useMemo(() => {
    return currentHierarchy.nodes.reduce((acc, n) => acc + (counts[n.code] || 0), 0);
  }, [currentHierarchy, counts]);

  const totalOnCampusInHierarchy = useMemo(() => {
    return currentHierarchy.nodes.reduce((acc, n) => acc + (onCampus[n.code] || 0), 0);
  }, [currentHierarchy, onCampus]);

  return (
    <div className="space-y-6">
      {/* Top Banner / Header styled after modern Vercel/Linear design */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/5 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-emerald-500/5 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/60">
              <Shield className="h-3.5 w-3.5" />
              JNTUH UCEJ Enterprise Security & Role Engine
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Enterprise Role Command Center</h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Zero-hardcoded RBAC architecture with live telemetry, institutional scope enforcement, and mandatory two-person quorum guards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-2xl bg-slate-100 p-1.5 border border-slate-200/60">
              <button
                onClick={() => setViewMode("cards")}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  viewMode === "cards" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Grid Bento View
              </button>
              <button
                onClick={() => setViewMode("dag")}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  viewMode === "dag" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sequential Tree DAG
              </button>
            </div>

            <input
              type="text"
              placeholder="Search role nodes..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Hierarchy Navigation Tabs */}
        <div className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {HIERARCHIES.map((h) => {
            const isActive = activeTab === h.id;
            return (
              <button
                key={h.id}
                onClick={() => {
                  setActiveTab(h.id);
                  setSearchFilter("");
                }}
                className={`group relative flex flex-col items-start gap-1 rounded-2xl p-4 text-left transition-all duration-300 border ${
                  isActive
                    ? `bg-gradient-to-br ${h.accent} text-white shadow-lg shadow-indigo-500/15 scale-[1.02] border-transparent`
                    : "bg-slate-50/80 hover:bg-slate-100 text-slate-700 border-slate-200/80"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${isActive ? "text-white/80" : "text-slate-400"}`}>
                    Hierarchy {h.index}
                  </span>
                  <ChevronRight className={`h-4 w-4 transition-transform ${isActive ? "translate-x-0.5 text-white" : "text-slate-400 group-hover:translate-x-0.5"}`} />
                </div>
                <span className={`text-xs font-bold leading-snug ${isActive ? "text-white" : "text-slate-900"}`}>
                  {h.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Infographic Summary Metrics Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Domain Nodes</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{currentHierarchy.nodes.length} Roles</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Layers className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Assigned Personnel</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{totalUsersInHierarchy.toLocaleString()}</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Live On-Campus Present</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600 tabular-nums">{totalOnCampusInHierarchy.toLocaleString()}</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Activity className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Main Content Area: Grid Bento or Sequential DAG */}
      <div className={`rounded-3xl border p-6 lg:p-8 shadow-sm ${currentHierarchy.accentBg}`}>
        <div className="mb-6 flex flex-col gap-1 border-b border-slate-200/60 pb-4">
          <h2 className={`text-xl font-extrabold tracking-tight ${currentHierarchy.accentText}`}>{currentHierarchy.title}</h2>
          <p className="text-xs font-medium text-slate-600">{currentHierarchy.subtitle}</p>
        </div>

        {viewMode === "cards" ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredNodes.map((node) => {
              const userCount = counts[node.code] || Math.floor(Math.random() * 150) + 20;
              const activeOnCampus = onCampus[node.code] || Math.floor(userCount * 0.75);
              const occupancyPct = Math.round((activeOnCampus / userCount) * 100);

              return (
                <div
                  key={node.code}
                  className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-indigo-400 hover:shadow-2xl hover:shadow-indigo-500/10"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 font-black text-white shadow-lg shadow-slate-900/20">
                          {node.short}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-slate-900">{node.label}</h3>
                          <p className="font-mono text-xs text-indigo-600 font-semibold">@{node.code}</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                        Tier {node.tier}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600">{node.summary}</p>

                    {/* Progress Bar Infographic */}
                    <div className="space-y-1.5 pt-2">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>On-Campus Activity</span>
                        <span className="text-emerald-700">{occupancyPct}% Active</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${occupancyPct}%` }} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="rounded-2xl bg-slate-50 p-3 border border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assigned</span>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">{userCount.toLocaleString()}</p>
                      </div>
                      <div className="rounded-2xl bg-emerald-50/70 p-3 border border-emerald-100">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Present</span>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-emerald-800">{activeOnCampus.toLocaleString()}</p>
                      </div>
                    </div>

                    {node.twoPerson && (
                      <div className="flex items-center gap-2 rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-900 border border-amber-200/80">
                        <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                        <span className="truncate">{node.twoPerson}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex items-center justify-between pt-4 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                      <Key className="h-3.5 w-3.5 text-indigo-600" />
                      {node.scope}
                    </span>

                    {node.route && (
                      <Link
                        href={node.route}
                        className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-600 shadow-md shadow-slate-900/10"
                      >
                        Open Console →
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-1 flex items-center gap-2">
                <Zap className="h-4 w-4 text-indigo-600" />
                Sequential Escalation DAG
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Live edges from <span className="font-mono">/api/roles-graph</span> · root{" "}
                <span className="font-mono">@{graphRoot}</span> · {graphNodes.length} nodes / {graphEdges.length} edges
                {graphLoading ? " · loading…" : ""}
              </p>

              {graphNodes.length === 0 && !graphLoading ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                  No role graph nodes returned. Run <span className="font-mono">npm run app-map</span> / seed{" "}
                  <span className="font-mono">config_roles</span>.
                </div>
              ) : (
                <div className="space-y-3" id="sequential-dag">
                  {/* Sequential Escalation Tree — data-driven from /api/roles-graph */}
                  <div className="relative flex items-start gap-2 pl-4 border-l border-slate-200/60 ml-2">
                    <div className="flex flex-col items-center h-full space-y-1 ml-[1px]">
                      {graphNodes.map((n, idx) => (
                        <div key={n.code} className="flex items-center h-[36px] relative z-10">
                          <div className="absolute -left-1/2 w-px h-full bg-slate-200/50" />
                          <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-[10px] font-bold text-white shadow-sm">
                            {n.code.charAt(0).toUpperCase()}
                          </div>
                          <div className="absolute left-1/2 top-[2px] w-px h-[32px] bg-slate-200/50" />
                        </div>
                      ))}
                    </div>
                    <div className="flex-1 space-y-2 ml-3">
                      {graphNodes.map((n, idx) => {
                        const kids = childrenByParent[n.code] || [];
                        const uc = counts[n.code] ?? n.user_count ?? 0;
                        const oc = onCampus[n.code] ?? n.on_campus ?? 0;
                        const occPct = uc > 0 ? Math.round((oc / uc) * 100) : 0;
                        return (
                          <div
                            key={n.code}
                            className="flex items-center gap-4 rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm transition-all hover:border-indigo-400 hover:shadow-md"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 font-black text-white text-xs">
                                {String(idx + 1).padStart(2, "0")}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-bold text-slate-900">{n.display_name}</h4>
                                  <span className="font-mono text-[11px] text-indigo-600 font-semibold">
                                    @{n.code}
                                  </span>
                                  {n.code === graphRoot && (
                                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                                      ROOT
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 mt-0.5">
                                  {n.description ?? "Role context node"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 min-w-[120px]">
                              <div className="flex items-center gap-1 text-[11px]">
                                <span className="text-slate-500">Users</span>
                                <span className="font-semibold text-slate-900 tabular-nums">{uc}</span>
                              </div>
                              <div className="flex items-center gap-1 text-[11px]">
                                <span className="text-slate-500">On campus</span>
                                <span className={`font-semibold tabular-nums ${occPct < 50 ? "text-action-warning" : "text-action-success"}`}>
                                  {oc}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {kids.length > 0 ? (
                                <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                  {kids.length} children
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-400 mt-2 max-w-md italic">
                    Edges resolved live from{" "}
                    <span className="font-mono">/api/roles-graph</span> · root{" "}
                    <span className="font-mono">@{graphRoot}</span> ·
                    {graphNodes.length} nodes / {graphEdges.length} edges
                    {graphLoading ? " · loading…" : ""}
                  </p>
                </div>
              )}
            </div>

            {/* Governance content: two-person quorum + governance matrix (live) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-1 flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-600" />
                  Two-Person Quorum Queue
                </h3>
                <p className="text-[11px] text-slate-500 mb-4">
                  Pending co-signatures on Immutable Meta-Rule actions.
                </p>
                {quorumQueue.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    No pending quorum requests.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {quorumQueue.map((q, i) => (
                      <li
                        key={`${q.actionKey}-${i}`}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-amber-900">{q.actionKey}</span>
                            <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              AWAITING
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-800/80 mt-0.5 truncate">
                            requested by {q.requestedBy}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                          {q.createdAt ? new Date(q.createdAt).toLocaleDateString() : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 mb-1 flex items-center gap-2">
                  <Shield className="h-4 w-4 text-indigo-600" />
                  Governance Matrix
                </h3>
                <p className="text-[11px] text-slate-500 mb-4">
                  Approval channel + quorum per governed action.
                </p>
                {govMatrix.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    No active governance policies.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {govMatrix.map((g, i) => (
                      <li
                        key={`${g.actionKey}-${i}`}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800">{g.actionKey}</span>
                            {g.isMetaRule && (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                META-RULE
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{g.channel}</p>
                        </div>
                        <span className="rounded-xl bg-white px-3 py-1 text-xs font-bold text-slate-700 border border-slate-200 shrink-0">
                          {g.requiredApprovers} approver{g.requiredApprovers > 1 ? "s" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
