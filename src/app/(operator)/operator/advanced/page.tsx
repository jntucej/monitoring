// @ts-nocheck
"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { OperatorShell } from "@/app/(operator)/OperatorShell";
import { 
  ShieldCheck, 
  ScanLine, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  Users, 
  DoorOpen, 
  Zap,
  Sliders,
  Send
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";

export default function AdvancedOperatorDashboard() {
  const { data, mutate, loading } = useApiResource<any>("/api/operator/advanced");
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleResolve = async (scanId: string) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/operator/advanced", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve_exception", scanId, reason: "Operator verified physical pass" })
      });
      if (res.ok) {
        setToast(`Exception ${scanId} cleared successfully.`);
        mutate();
        setTimeout(() => setToast(null), 3500);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const op = data?.operator || {};
  const metrics = data?.metrics || { scansToday: 0, successfulIn: 0, successfulOut: 0, flaggedExceptions: 0, slaAdherence: "100%" };
  const scans = data?.recentScans || [];
  const tools = data?.quickTools || [];

  return (
    <OperatorShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-16 p-4 sm:p-6">
        
        {/* Header & Shift Status */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-neutral-900 tracking-tight">Operator Advanced Desk</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {op.status || "Active"}
              </span>
            </div>
            <p className="text-xs text-neutral-500 font-medium">
              Assigned Gate: <strong className="text-neutral-900">{op.gateName || "Gate 1"}</strong> • Shift: {op.shiftTime || "06:00 – 14:00"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => mutate()}
              className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium flex items-center gap-2 transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Gate
            </button>
          </div>
        </div>

        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 shadow-sm animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {toast}
          </div>
        )}

        {/* Hero KPI Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Scans Today</p>
              <h3 className="text-2xl font-bold text-neutral-900 mt-1">{metrics.scansToday}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800">
              <ScanLine className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-600 uppercase tracking-wider">IN / OUT Flow</p>
              <h3 className="text-xl font-bold text-emerald-900 mt-1">{metrics.successfulIn} IN / {metrics.successfulOut} OUT</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <DoorOpen className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-amber-600 uppercase tracking-wider">Flagged Exceptions</p>
              <h3 className="text-2xl font-bold text-amber-900 mt-1">{metrics.flaggedExceptions}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-indigo-600 uppercase tracking-wider">SLA Adherence</p>
              <h3 className="text-2xl font-bold text-indigo-900 mt-1">{metrics.slaAdherence}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Zap className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Quick Tools & Toggles */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-neutral-900 tracking-tight flex items-center gap-2">
              <Sliders className="w-4 h-4 text-neutral-600" />
              Advanced Operator Tools & Hardware Toggles
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-100 text-neutral-600">Hardware Bridge Connected</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {tools.map((t: any) => (
              <div key={t.id} className="p-4 rounded-xl border border-neutral-200/80 bg-neutral-50/50 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-neutral-900">{t.label}</h4>
                  <p className="text-[10px] text-emerald-600 font-medium mt-0.5">{t.active ? "Enabled & Active" : "Standby Mode"}</p>
                </div>
                <div className={`w-3 h-3 rounded-full ${t.active ? "bg-emerald-500 shadow-sm shadow-emerald-500/50" : "bg-neutral-300"}`} />
              </div>
            ))}
          </div>
        </div>

        {/* Recent Scan Stream & Exception Resolution */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-neutral-900 tracking-tight flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-neutral-600" />
              Live Gate Scan Stream & Exception Log
            </h3>
            <span className="text-xs text-neutral-400 font-mono">Real-time Telemetry</span>
          </div>

          <div className="divide-y divide-neutral-100">
            {scans.map((s: any) => (
              <div key={s.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 first:pt-0 last:pb-0">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-neutral-900">{s.studentName}</span>
                    <span className="text-xs font-mono text-neutral-500">({s.rollNumber})</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      s.direction === "IN" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"
                    }`}>
                      {s.direction}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      s.status.includes("Flagged") ? "bg-amber-50 text-amber-700 border border-amber-200" : "bg-neutral-100 text-neutral-700"
                    }`}>
                      {s.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 font-mono">Timestamp: {s.time}</p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center">
                  {s.status.includes("Flagged") && (
                    <button
                      onClick={() => handleResolve(s.id)}
                      disabled={actionLoading}
                      className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium transition-all shadow-sm flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Override & Clear
                    </button>
                  )}
                  <button
                    onClick={() => alert(`Inspection Details for ${s.studentName} (${s.rollNumber})\nDirection: ${s.direction}\nTime: ${s.time}\nStatus: ${s.status}`)}
                    className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-medium transition-all"
                  >
                    Inspect Pass
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </OperatorShell>
  );
}
