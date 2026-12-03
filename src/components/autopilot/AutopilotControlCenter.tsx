"use client";

import { useState } from "react";
import { 
  Cpu, Shield, Activity, GitBranch, Terminal, Play, 
  CheckCircle2, AlertTriangle, RefreshCw, Layers, Database, Lock, Unlock
} from "lucide-react";

interface MissionNode {
  id: string;
  objective: string;
  status: "created" | "queued" | "executing" | "waiting_approval" | "completed" | "failed";
  tenant: string;
  stepCount: number;
  riskTier: "read_only" | "low_impact" | "consequential" | "critical";
  lastAction: string;
}

export function AutopilotControlCenter() {
  const [activeTab, setActiveTab] = useState<"missions" | "policy" | "state" | "metrics">("missions");
  const [missions, setMissions] = useState<MissionNode[]>([
    {
      id: "mis_99a1b2c3",
      objective: "Verify semester attendance thresholds and generate hall-ticket eligibility report",
      status: "executing",
      tenant: "jntuhcej",
      stepCount: 4,
      riskTier: "read_only",
      lastAction: "Retrieved 1,242 student attendance records from PostgreSQL."
    },
    {
      id: "mis_88f4e2d1",
      objective: "Broadcast circular update regarding mid-term exam schedule revision",
      status: "waiting_approval",
      tenant: "jntuhcej",
      stepCount: 2,
      riskTier: "consequential",
      lastAction: "Drafted circular notification; awaiting Principal Co-signing."
    },
    {
      id: "mis_77c3a1b9",
      objective: "Audit gate biometric log and cross-check dormitory overnight presence",
      status: "completed",
      tenant: "jntuhcej",
      stepCount: 6,
      riskTier: "low_impact",
      lastAction: "Generated compliance summary report with zero anomalies."
    }
  ]);

  const [simulating, setSimulating] = useState(false);

  const triggerNewMission = () => {
    setSimulating(true);
    setTimeout(() => {
      setMissions(prev => [
        {
          id: `mis_${Math.random().toString(36).substring(2, 10)}`,
          objective: "Autonomous regulation compliance check for JJR27 CBCS curriculum update",
          status: "queued",
          tenant: "jntuhcej",
          stepCount: 1,
          riskTier: "read_only",
          lastAction: "Mission initialized; assembling Rust context buffer."
        },
        ...prev
      ]);
      setSimulating(false);
    }, 800);
  };

  return (
    <div className="space-y-6">
      {/* ── Top Control Bar & Infographic Telemetry ─────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Control Plane</span>
            <Cpu className="h-4 w-4 text-action-primary" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-text-primary">Rust / Tokio</span>
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
              Active (0.8ms tick)
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-muted">Memory usage: 42MB · Zero thrashing</p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Policy Engine</span>
            <Shield className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-text-primary">Deny-by-Default</span>
            <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-500">
              Enforced
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-muted">Quorum active for consequential actions</p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Active Reasoning Model</span>
            <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-text-primary">GGUF 1-Slot</span>
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
              16,384 tokens max
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-muted">Local CPU inference on Debian</p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">PostgreSQL Outbox</span>
            <Database className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-text-primary">Synchronized</span>
            <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-500">
              SKIP LOCKED
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-muted">Durable event ledger operational</p>
        </div>
      </div>

      {/* ── Navigation Tabs & Actions ───────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex gap-2">
          {[
            { id: "missions", label: "Autonomous Missions", icon: GitBranch },
            { id: "policy", label: "Policy & Risk Gates", icon: Shield },
            { id: "state", label: "Deterministic State Machine", icon: Layers },
            { id: "metrics", label: "Telemetry & Hardware", icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-action-primary text-white"
                    : "bg-bg-surface text-text-muted hover:bg-border/50 hover:text-text-primary"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={triggerNewMission}
          disabled={simulating}
          className="flex items-center gap-2 rounded-xl bg-action-primary px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
        >
          {simulating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Dispatch Autonomous Mission
        </button>
      </div>

      {/* ── Tab Contents ────────────────────────────────────────── */}
      {activeTab === "missions" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-text-primary">Live Mission Execution Registry</h2>
            <p className="text-xs text-text-muted">
              Missions managed by AUTOPILOT runtime under strict tenancy isolation and policy constraints.
            </p>

            <div className="mt-4 space-y-3">
              {missions.map((m) => (
                <div key={m.id} className="rounded-xl border border-border bg-bg-base p-4 transition-all hover:border-action-primary/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold text-action-primary">{m.id}</span>
                      <span className="rounded-full bg-border px-2 py-0.5 text-[10px] font-semibold text-text-muted">
                        Tenant: {m.tenant}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                        m.status === "completed" ? "bg-emerald-500/10 text-emerald-500" :
                        m.status === "executing" ? "bg-blue-500/10 text-blue-500 animate-pulse" :
                        m.status === "waiting_approval" ? "bg-amber-500/10 text-amber-500" :
                        "bg-border text-text-muted"
                      }`}>
                        {m.status}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        m.riskTier === "read_only" ? "bg-slate-500/10 text-slate-400" :
                        m.riskTier === "low_impact" ? "bg-emerald-500/10 text-emerald-400" :
                        "bg-amber-500/10 text-amber-400"
                      }`}>
                        Risk: {m.riskTier}
                      </span>
                    </div>
                    <div className="text-[11px] text-text-muted">
                      Steps executed: <strong className="text-text-primary">{m.stepCount}</strong>
                    </div>
                  </div>

                  <h3 className="mt-2 text-sm font-medium text-text-primary">{m.objective}</h3>

                  <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-text-muted">
                    <div className="flex items-center gap-2">
                      <Terminal className="h-3.5 w-3.5 text-action-primary" />
                      <span>{m.lastAction}</span>
                    </div>
                    {m.status === "waiting_approval" && (
                      <button
                        type="button"
                        onClick={() => {
                          setMissions(prev => prev.map(item => item.id === m.id ? { ...item, status: "executing", lastAction: "Approved by Principal; resuming execution." } : item));
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white shadow hover:bg-emerald-500"
                      >
                        Co-Sign & Approve Action
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "policy" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-text-primary">Policy-as-Data Gatekeeper</h2>
            <p className="mt-1 text-xs text-text-muted">
              All agent tool requests pass through deterministic Rust policy rules. Models never authorize their own capabilities.
            </p>

            <div className="mt-4 space-y-3">
              {[
                { name: "ReadOnly / LowImpact", action: "Automatic Execution", icon: Unlock, color: "text-emerald-500" },
                { name: "Consequential Actions", action: "Human Co-Signing Required", icon: Lock, color: "text-amber-500" },
                { name: "Critical Actions", action: "Explicit Elevated Quorum", icon: Shield, color: "text-rose-500" },
              ].map((p, idx) => {
                const Icon = p.icon;
                return (
                  <div key={idx} className="flex items-center justify-between rounded-xl border border-border bg-bg-base p-3">
                    <div className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${p.color}`} />
                      <span className="text-xs font-semibold text-text-primary">{p.name}</span>
                    </div>
                    <span className="rounded-lg bg-border px-2.5 py-1 text-[11px] font-medium text-text-muted">
                      {p.action}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-text-primary">Protected System Boundaries</h2>
            <p className="mt-1 text-xs text-text-muted">
              Hardware & database safeguards active on Debian host.
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg-base p-3">
                <span className="text-text-primary">Gate Monitor Database Isolation</span>
                <span className="font-semibold text-emerald-500">Protected (Untouched)</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg-base p-3">
                <span className="text-text-primary">Docker Socket Mounting</span>
                <span className="font-semibold text-emerald-500">Restricted (No direct access)</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg-base p-3">
                <span className="text-text-primary">Model Concurrency Limit</span>
                <span className="font-semibold text-text-primary">1 Active Slot</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "state" && (
        <div className="rounded-2xl border border-border bg-bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-text-primary">Deterministic State Machine Topology</h2>
          <p className="mt-1 text-xs text-text-muted">
            Missions follow rigid, verifiable transitions enforced by `autopilot-core::state::lifecycle`.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            {[
              "Created", "Queued", "ContextAssembly", "Planning", 
              "PolicyCheck", "Executing", "Validating", "Completed"
            ].map((state, idx, arr) => (
              <div key={state} className="flex items-center gap-2">
                <div className="rounded-xl border border-border bg-bg-base px-3 py-2 text-center shadow-sm">
                  <span className="text-[10px] text-text-muted font-mono">STEP 0{idx + 1}</span>
                  <p className="text-xs font-semibold text-text-primary">{state}</p>
                </div>
                {idx < arr.length - 1 && <span className="text-text-muted">→</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "metrics" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
            <span className="text-xs font-medium text-text-muted">Token Budget</span>
            <p className="mt-2 text-xl font-bold text-text-primary">16,384 Max</p>
            <div className="mt-3 h-2 w-full rounded-full bg-border overflow-hidden">
              <div className="h-full bg-action-primary w-2/5 rounded-full" />
            </div>
            <p className="mt-2 text-[10px] text-text-muted">Current mission utilization: ~4,200 tokens</p>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
            <span className="text-xs font-medium text-text-muted">PostgreSQL Outbox Latency</span>
            <p className="mt-2 text-xl font-bold text-text-primary">0.4 ms</p>
            <div className="mt-3 h-2 w-full rounded-full bg-border overflow-hidden">
              <div className="h-full bg-emerald-500 w-1/6 rounded-full" />
            </div>
            <p className="mt-2 text-[10px] text-text-muted">FOR UPDATE SKIP LOCKED relay active</p>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
            <span className="text-xs font-medium text-text-muted">Repair Attempt Budget</span>
            <p className="mt-2 text-xl font-bold text-text-primary">0 / 3 Used</p>
            <div className="mt-3 h-2 w-full rounded-full bg-border overflow-hidden">
              <div className="h-full bg-indigo-500 w-0 rounded-full" />
            </div>
            <p className="mt-2 text-[10px] text-text-muted">Bounded autonomous repair ready</p>
          </div>
        </div>
      )}
    </div>
  );
}
