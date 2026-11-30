"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ShieldCheck, Layers, Lock, Unlock, ArrowRight, CheckCircle2, AlertTriangle,
  XCircle, QrCode, ScanLine, FileText, Sparkles, ChevronRight, Radio, KeyRound,
  Sliders, EyeOff, X,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

// ============================================================================
// REGULATION PRESETS — offline fallback; live values come from
// GET /api/health/public → simulatorRegulations when available.
// ============================================================================
type Preset = {
  code: string; label: string; badge: string; eligibleMinPct: number;
  condonationMinPct: number; midTermCreditPeriods: number; midTermBonusPct: number;
  detentionForfeitsCie: boolean; approvalChain: string[];
};

const REGULATION_PRESETS: Record<string, Preset> = {
  JJR23: {
    code: "JJR23", label: "JJR23 (Active)", badge: "Production Cohort",
    eligibleMinPct: 75, condonationMinPct: 65, midTermCreditPeriods: 2,
    midTermBonusPct: 3, detentionForfeitsCie: true,
    approvalChain: ["Student", "HOD", "CAC (Principal)"],
  },
  JJR27: {
    code: "JJR27", label: "JJR27 (Cloned Draft)", badge: "Simulated Draft",
    eligibleMinPct: 80, condonationMinPct: 70, midTermCreditPeriods: 0,
    midTermBonusPct: 0, detentionForfeitsCie: true,
    approvalChain: ["Student", "Faculty Advisor", "HOD", "CAC (Principal)"],
  },
};

const ROLE_TABS: { id: string; label: string }[] = [
  { id: "student", label: "Student" },
  { id: "faculty", label: "Faculty & HOD" },
  { id: "hostel", label: "Hostel & Mess" },
  { id: "gate", label: "Gate Desk" },
  { id: "exam", label: "Exam Branch" },
  { id: "principal", label: "Principal" },
];

// ============================================================================
// BARCODE RATIO BAR — the one data-viz primitive, reused everywhere.
// ============================================================================
function BarcodeRatioBar({ label, count, total, tone = "indigo", subtitle }: {
  label: string; count: number; total: number; tone?: "emerald" | "amber" | "rose" | "indigo"; subtitle?: string;
}) {
  const bars = 24;
  const safeTotal = Math.max(1, total);
  const filled = Math.round((Math.min(count, safeTotal) / safeTotal) * bars);
  const toneClasses = {
    emerald: { bar: "bg-emerald-400", badge: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20" },
    amber: { bar: "bg-amber-400", badge: "text-amber-300 bg-amber-500/10 border-amber-500/20" },
    rose: { bar: "bg-rose-400", badge: "text-rose-300 bg-rose-500/10 border-rose-500/20" },
    indigo: { bar: "bg-indigo-400", badge: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20" },
  } as const;
  const tc = toneClasses[tone];

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white tabular-nums">{count}/{total}</span>
          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${tc.badge}`}>
            {Math.round((count / safeTotal) * 100)}%
          </span>
        </div>
        <div className="text-xs font-medium text-slate-300 truncate mt-0.5">{label}</div>
        {subtitle && <div className="text-[11px] text-slate-400 truncate">{subtitle}</div>}
      </div>
      <div className="flex items-center gap-[2px] h-7 shrink-0" aria-hidden="true">
        {Array.from({ length: bars }).map((_, idx) => (
          <span key={idx} className={`w-[2.5px] h-5 rounded-full transition-all duration-300 ${idx < filled ? tc.bar : "bg-white/10"}`} />
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN
// ============================================================================
export function OrchestratedHomepage() {
  const [eraMode, setEraMode] = useState("orchestrated");
  const [regKey, setRegKey] = useState<string>("JJR23");
  const [baseAttendance, setBaseAttendance] = useState(71);
  const [includeMidTermCredits, setIncludeMidTermCredits] = useState<boolean>(true);
  const [cacCondonationCleared, setCacCondonationCleared] = useState<boolean>(false);
  const [activeRole, setActiveRole] = useState<string>("student");
  const [studentPersona, setStudentPersona] = useState<string>("hosteller");
  const [studentPresence, setStudentPresence] = useState("OUTSIDE");
  const [gateActionFeedback, setGateActionFeedback] = useState("Ready · Biometric & QR Active");
  const [blockedScans, setBlockedScans] = useState(14);
  const [activeShield, setActiveShield] = useState("lockdown");
  const [portalModalRole, setPortalModalRole] = useState<string | null>(null);

  // Live backend data (zero-hardcoding). Offline fallbacks keep the page whole.
  const [health, setHealth] = useState<any | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/health/public", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!cancelled && j?.data) setHealth(j.data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const portal = health?.portal;
  const pulse = health?.pulse;
  const gov = health?.governanceProof;

  // Live regulation presets from the backend (fallback to local).
  const livePresets: Record<string, Preset> = useMemo(() => {
    const sims = health?.simulatorRegulations;
    if (!Array.isArray(sims) || sims.length === 0) return REGULATION_PRESETS;
    const out: Record<string, Preset> = {};
    for (const s of sims) {
      out[s.code] = {
        code: s.code, label: `${s.code}${s.code === "JJR23" ? " (Active)" : " (Draft)"}`,
        badge: s.code === "JJR23" ? "Production Cohort" : "Simulated Draft",
        eligibleMinPct: s.eligibleMinPct, condonationMinPct: s.condonationMinPct,
        midTermCreditPeriods: s.midTermCreditPeriods, midTermBonusPct: s.midTermBonusPct,
        detentionForfeitsCie: s.detentionForfeitsCie, approvalChain: s.approvalChain,
      };
    }
    return out;
  }, [health]);

  const policy = livePresets[regKey] ?? Object.values(livePresets)[0] ?? REGULATION_PRESETS.JJR23;

  const policyResult = useMemo(() => {
    const bonus = includeMidTermCredits ? policy.midTermBonusPct : 0;
    const effectivePct = Math.min(100, Number((baseAttendance + bonus).toFixed(1)));
    const totalConducted = 120;
    const effectiveAttended = Math.round((effectivePct / 100) * totalConducted);
    let status = "ELIGIBLE";
    let hallTicketLocked = false;
    let forfeitCie = false;
    if (effectivePct < policy.condonationMinPct) {
      status = "DETAINED"; hallTicketLocked = true; forfeitCie = policy.detentionForfeitsCie;
    } else if (effectivePct < policy.eligibleMinPct) {
      status = cacCondonationCleared ? "CONDONATION_APPROVED" : "CONDONATION_REQUIRED";
      hallTicketLocked = !cacCondonationCleared; forfeitCie = false;
    }
    const reqRatio = policy.eligibleMinPct / 100;
    const safeBunksOrNeeded = effectivePct >= policy.eligibleMinPct
      ? { type: "SAFE_BUNKS", count: Math.max(0, Math.floor(effectiveAttended / reqRatio - totalConducted)) }
      : { type: "CLASSES_NEEDED", count: Math.max(0, Math.ceil((reqRatio * totalConducted - effectiveAttended) / (1 - reqRatio))) };
    return { effectivePct, bonus, status, hallTicketLocked, forfeitCie, safeBunksOrNeeded };
  }, [baseAttendance, includeMidTermCredits, cacCondonationCleared, policy]);

  const jsonPreview = useMemo(
    () => JSON.stringify({
      regulation_code: policy.code,
      attendance_scope: "AGGREGATE",
      thresholds: { eligible_min_pct: policy.eligibleMinPct, condonation_floor_pct: policy.condonationMinPct },
      midterm_theory_credit_periods: policy.midTermCreditPeriods,
      detention_action: { lock_hall_ticket: true, forfeit_cie_marks: policy.detentionForfeitsCie },
      condonation_chain: policy.approvalChain,
    }, null, 2),
    [policy]
  );

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 font-sans antialiased selection:bg-indigo-500/30 selection:text-indigo-100 overflow-x-hidden">
      {/* Ambient field — one authored atmosphere */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[820px] h-[440px] rounded-full bg-indigo-500/[0.13] blur-[140px]" />
        <div className="absolute bottom-0 -left-40 w-[520px] h-[520px] rounded-full bg-violet-600/[0.08] blur-[150px]" />
      </div>

      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#070B14]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
            <div className="leading-tight hidden sm:block">
              <div className="text-sm font-semibold tracking-tight text-white">JNTUHCEJ Campus OS</div>
              <div className="text-[10px] tracking-[0.14em] text-indigo-300/80">JAGTIAL · AUTONOMOUS</div>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <button type="button" onClick={() => scrollToSection("fracture")} className="hover:text-white transition-colors">Architecture</button>
            <button type="button" onClick={() => scrollToSection("policy-lab")} className="hover:text-white transition-colors">Policy Lab</button>
            <button type="button" onClick={() => scrollToSection("role-hubs")} className="hover:text-white transition-colors">Role Hubs</button>
            <button type="button" onClick={() => scrollToSection("shield")} className="hover:text-white transition-colors">Governance</button>
          </nav>
          <button
            type="button"
            onClick={() => setPortalModalRole("Campus Portal")}
            className="px-4 py-2 rounded-full bg-white text-[#070B14] text-xs font-semibold hover:bg-indigo-100 transition-all shadow-[0_0_24px_rgba(129,140,248,0.28)]"
          >
            Enter Portal
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        {/* HERO — the one authored moment */}
        <section className="pt-20 pb-16 sm:pt-28 sm:pb-24">
          <h1 className="text-[16vw] sm:text-7xl md:text-8xl font-bold tracking-[-0.045em] leading-[0.92] text-white">
            ORCHESTRATED<span className="text-indigo-400">.</span>
          </h1>
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <p className="lg:col-span-7 text-lg sm:text-xl text-slate-300 leading-relaxed max-w-2xl">
              {portal?.heroThesis ??
                "One living institutional engine. Zero hardcoded rules. Every gate, classroom, hostel, and circular in sync."}
            </p>
            <div className="lg:col-span-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setPortalModalRole("Campus Portal")}
                className="group inline-flex items-center justify-between gap-3 px-6 py-4 rounded-2xl bg-indigo-500 text-white text-base font-semibold hover:bg-indigo-400 transition-all shadow-[0_8px_32px_rgba(99,102,241,0.35)]"
              >
                {portal?.ctaPrimaryLabel ?? "Enter Campus Portal"}
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("policy-lab")}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.12] text-slate-200 text-sm font-medium hover:bg-white/[0.08] transition-all"
              >
                Explore Live Architecture
              </button>
            </div>
          </div>

          {/* Live pulse — one line of proof */}
          <div className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-white/[0.08] pt-6 text-sm">
            <span className="inline-flex items-center gap-2 text-slate-300">
              <Radio className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-white tabular-nums">{pulse ? pulse.activeGates : "—"}</span> gates online
            </span>
            <span className="inline-flex items-center gap-2 text-slate-300">
              <FileText className="w-4 h-4 text-indigo-300" />
              <span className="font-semibold text-white tabular-nums">{pulse ? pulse.activeRegulations : "—"}</span> active regulations
            </span>
            <span className="inline-flex items-center gap-2 text-slate-300">
              <Layers className="w-4 h-4 text-violet-300" />
              <span className="font-semibold text-white tabular-nums">{pulse ? pulse.activeDepartments : "—"}</span> departments
            </span>
            <span className="inline-flex items-center gap-2 text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Lifecycle {pulse?.lifecycleEngineHealthy === false ? "degraded" : "auto-expiring"}
            </span>
          </div>
        </section>

        {/* FRACTURE — asymmetric two-column */}
        <section id="fracture" className="py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white max-w-xl">
              From scattered campus chaos to one unified OS.
            </h2>
            <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.09] self-start shrink-0">
              <button type="button" onClick={() => setEraMode("legacy")}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${eraMode === "legacy" ? "bg-rose-500/20 text-rose-200" : "text-slate-400 hover:text-slate-200"}`}>
                Legacy ERP
              </button>
              <button type="button" onClick={() => setEraMode("orchestrated")}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${eraMode === "orchestrated" ? "bg-indigo-500/25 text-indigo-100" : "text-slate-400 hover:text-slate-200"}`}>
                Orchestrated OS
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
            <div className={`md:col-span-2 rounded-3xl p-6 border transition-all duration-300 ${eraMode === "legacy" ? "bg-rose-500/[0.06] border-rose-400/30" : "bg-white/[0.02] border-white/[0.06] opacity-60"}`}>
              <div className="text-sm font-semibold text-rose-200 mb-5">Legacy Campus ERP</div>
              <ul className="space-y-3 text-sm text-slate-300">
                {["400+ thin, disconnected pages", "Paper gate passes & manual registers", "Unverified WhatsApp circulars", "Hardcoded branch & threshold enums", "Expired events cluttering calendars"].map((item) => (
                  <li key={item} className="flex items-start gap-2.5"><XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" /><span>{item}</span></li>
                ))}
              </ul>
            </div>
            <div className={`md:col-span-3 rounded-3xl p-6 md:p-8 border transition-all duration-300 ${eraMode === "orchestrated" ? "bg-indigo-500/[0.08] border-indigo-400/35" : "bg-white/[0.02] border-white/[0.06] opacity-60"}`}>
              <div className="flex items-center justify-between mb-6">
                <div className="text-sm font-semibold text-indigo-100">Orchestrated Campus OS</div>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">Zero-Hardcoding</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm text-slate-200">
                {["4–5 high-context hubs per role", "1-click dynamic topology", "PDF-to-RAG auto-ingestion", "Versioned JSONB policy engine", "Auto-expiring lifecycles", "Two-person governance"].map((item) => (
                  <li key={item} className="flex items-start gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /><span>{item}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* POLICY LAB — interactive proof */}
        <section id="policy-lab" className="py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="mb-12 max-w-2xl">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">Live policy simulator.</h2>
            <p className="mt-4 text-base sm:text-lg text-slate-400 leading-relaxed">
              Switch regulations, adjust attendance, and watch the same JSONB engine recompute hall-ticket locks in real time — zero code deploys.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-300"><Sliders className="w-4 h-4" />Bound Regulation</div>
                <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
                  {Object.values(livePresets).map((preset) => (
                    <button key={preset.code} type="button" onClick={() => setRegKey(preset.code)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${regKey === preset.code ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"}`}>
                      {preset.code}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-sm mb-3">
                  <span className="font-medium text-slate-300">Base Aggregate Attendance</span>
                  <span className="font-bold text-white tabular-nums text-lg">{baseAttendance}%</span>
                </div>
                <input type="range" min={55} max={95} value={baseAttendance} onChange={(e) => setBaseAttendance(Number(e.target.value))}
                  className="w-full accent-indigo-400 cursor-pointer" />
                <div className="flex justify-between text-[11px] text-slate-400 mt-2 tabular-nums">
                  <span>55%</span><span>Floor {policy.condonationMinPct}%</span><span>Eligible {policy.eligibleMinPct}%</span><span>95%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button type="button" onClick={() => setIncludeMidTermCredits((v) => !v)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${includeMidTermCredits ? "bg-indigo-500/15 border-indigo-400/35 text-white" : "bg-white/[0.02] border-white/[0.08] text-slate-400"}`}>
                  <div className="flex items-center justify-between text-xs font-semibold"><span>Mid-Term Credits</span><span>{includeMidTermCredits ? "ON" : "OFF"}</span></div>
                  <div className="text-[11px] text-slate-400 mt-1">{policy.midTermCreditPeriods > 0 ? `+${policy.midTermCreditPeriods} periods (+${policy.midTermBonusPct}%)` : "Disabled in JJR27"}</div>
                </button>
                <button type="button" onClick={() => setCacCondonationCleared((v) => !v)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${cacCondonationCleared ? "bg-emerald-500/15 border-emerald-400/35 text-white" : "bg-white/[0.02] border-white/[0.08] text-slate-400"}`}>
                  <div className="flex items-center justify-between text-xs font-semibold"><span>CAC Condonation</span><span>{cacCondonationCleared ? "CLEARED" : "PENDING"}</span></div>
                  <div className="text-[11px] text-slate-400 mt-1">Unlocks hall ticket in window</div>
                </button>
              </div>

              <div className="rounded-2xl bg-[#04070E] border border-white/[0.08] p-4 overflow-x-auto">
                <pre className="text-[11px] leading-relaxed text-indigo-200/90 font-mono">{jsonPreview}</pre>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-2 pb-5 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-medium text-slate-400">Policy Engine Verdict</div>
                    <div className="text-4xl font-bold text-white tabular-nums mt-1">
                      {policyResult.effectivePct}%
                      <span className="text-sm font-normal text-slate-400 ml-2">effective ({baseAttendance}% + {policyResult.bonus}% credit)</span>
                    </div>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-xs font-bold border ${policyResult.status === "ELIGIBLE" || policyResult.status === "CONDONATION_APPROVED" ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : policyResult.status === "CONDONATION_REQUIRED" ? "bg-amber-500/15 text-amber-300 border-amber-500/30" : "bg-rose-500/15 text-rose-300 border-rose-500/30"}`}>
                    {policyResult.status.replaceAll("_", " ")}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400">{policyResult.hallTicketLocked ? <Lock className="w-4 h-4 text-rose-400" /> : <Unlock className="w-4 h-4 text-emerald-400" />}SEE Hall Ticket</div>
                    <div className={`text-lg font-bold mt-1.5 ${policyResult.hallTicketLocked ? "text-rose-300" : "text-emerald-300"}`}>{policyResult.hallTicketLocked ? "LOCKED" : "UNLOCKED"}</div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400"><AlertTriangle className={`w-4 h-4 ${policyResult.forfeitCie ? "text-rose-400" : "text-indigo-300"}`} />CIE Internal Marks</div>
                    <div className={`text-lg font-bold mt-1.5 ${policyResult.forfeitCie ? "text-rose-300" : "text-white"}`}>{policyResult.forfeitCie ? "FORFEITED" : "PRESERVED"}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl bg-indigo-500/[0.12] border border-indigo-400/25 p-4 flex items-center justify-between gap-4">
                  <div className="text-sm font-semibold text-indigo-200">{policyResult.safeBunksOrNeeded.type === "SAFE_BUNKS" ? "Safe Bunks Remaining" : "Classes Needed"}</div>
                  <div className="text-3xl font-bold text-white tabular-nums">{policyResult.safeBunksOrNeeded.count}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <span>Approval: {policy.approvalChain.join(" → ")}</span>
                <span className="text-indigo-300 font-medium">Dry-Run Ready</span>
              </div>
            </div>
          </div>
        </section>

        {/* ROLE HUBS */}
        <section id="role-hubs" className="py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="mb-12 max-w-2xl">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">Six domains. One adaptive OS.</h2>
            <p className="mt-4 text-base sm:text-lg text-slate-400 leading-relaxed">
              Every role operates inside a compressed, high-context hub that adapts to live presence, persona boundaries, and operational state.
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8">
            <div className="inline-flex items-center gap-1 p-1.5 rounded-full bg-white/[0.04] border border-white/[0.08]">
              {ROLE_TABS.map((tab) => (
                <button key={tab.id} type="button" onClick={() => setActiveRole(tab.id)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 ${activeRole === tab.id ? "bg-indigo-500 text-white" : "text-slate-300 hover:text-white hover:bg-white/[0.04]"}`}>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-8 min-h-[360px]">
            {activeRole === "student" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="text-sm font-semibold text-white">Student Command Hub</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button type="button" onClick={() => setStudentPersona("hosteller")} className={`px-3 py-1 rounded-full font-semibold transition-all ${studentPersona === "hosteller" ? "bg-indigo-500/30 text-indigo-100" : "text-slate-400"}`}>Hosteller</button>
                      <button type="button" onClick={() => setStudentPersona("day_scholar")} className={`px-3 py-1 rounded-full font-semibold transition-all ${studentPersona === "day_scholar" ? "bg-indigo-500/30 text-indigo-100" : "text-slate-400"}`}>Day Scholar</button>
                    </div>
                    <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button type="button" onClick={() => setStudentPresence("INSIDE")} className={`px-3 py-1 rounded-full font-semibold transition-all ${studentPresence === "INSIDE" ? "bg-emerald-500/25 text-emerald-200" : "text-slate-400"}`}>INSIDE</button>
                      <button type="button" onClick={() => setStudentPresence("OUTSIDE")} className={`px-3 py-1 rounded-full font-semibold transition-all ${studentPresence === "OUTSIDE" ? "bg-amber-500/25 text-amber-200" : "text-slate-400"}`}>OUTSIDE</button>
                    </div>
                  </div>
                </div>

                {studentPresence === "OUTSIDE" ? (
                  <div className="rounded-2xl bg-amber-500/[0.12] border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center"><QrCode className="w-6 h-6 text-amber-300" /></div>
                      <div>
                        <div className="text-xs font-bold tracking-wider text-amber-300">ACTIVE GATE PASS · RE-ENTRY</div>
                        <div className="text-sm font-semibold text-white mt-0.5">Pass #CEJ-2048 · Return in 01h 42m</div>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">Show Digital ID</span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold tracking-wider text-emerald-300">ON CAMPUS · NEXT PERIOD 18m</div>
                      <div className="text-sm font-semibold text-white mt-0.5">Automata Theory · Room IT-302</div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">+ Request Gate Pass</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <BarcodeRatioBar label="Present Sessions" count={88} total={110} tone="emerald" subtitle="Aggregate 80% · Eligible" />
                  <BarcodeRatioBar label="Missed Sessions" count={18} total={110} tone="rose" subtitle="Tap any date to dispute" />
                  <BarcodeRatioBar label="Assignments" count={11} total={14} tone="indigo" subtitle="3 pending this week" />
                </div>

                {studentPersona === "hosteller" ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-indigo-400/20 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-indigo-300">Hostel & Mess Hub</div>
                      <div className="text-xs text-slate-300 mt-0.5">Dinner token ready · Mess rebate composer · Parent visit QR</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold">Senior Boys Hostel</span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.02] border border-dashed border-white/[0.12] p-3.5 flex items-center gap-2.5 text-xs text-slate-400">
                    <EyeOff className="w-4 h-4 shrink-0" />Hostel, curfew, and mess widgets are hidden for Day Scholar personas.
                  </div>
                )}
              </div>
            )}

            {activeRole === "faculty" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="text-sm font-semibold text-white">Faculty & HOD Attendance</div>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-xs font-semibold">Session Live</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <BarcodeRatioBar label="Present" count={56} total={64} tone="emerald" />
                  <BarcodeRatioBar label="Absent" count={5} total={64} tone="rose" />
                  <BarcodeRatioBar label="Delayed / OD" count={3} total={64} tone="amber" />
                </div>
              </div>
            )}

            {activeRole === "hostel" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="text-sm font-semibold text-white">Hostel & Mess Operations</div>
                  <span className="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">SLA 94%</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {[
                    { col: "Pending", cards: ["Overnight Pass · Parent Call", "Mess Rebate · 4 Days"] },
                    { col: "In Progress", cards: ["RO Water Filter · BH-1", "Room Transfer"] },
                    { col: "Escalated", cards: ["Curfew Exception · Warden"] },
                    { col: "Resolved", cards: ["Medical Leave · Biometric", "Electrical Fix · GH-1"] },
                  ].map((lane) => (
                    <div key={lane.col} className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="font-semibold text-white">{lane.col}</div>
                      {lane.cards.map((c) => <div key={c} className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-slate-200">{c}</div>)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === "gate" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center"><ScanLine className="w-5 h-5 text-emerald-300" /></div>
                    <div><div className="text-sm font-bold text-white">Main North Gate</div><div className="text-xs text-slate-400">3-Zone Kiosk · Human name only</div></div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />Live</span>
                </div>
                <div className="rounded-2xl bg-[#04070E] border border-white/[0.1] p-6 text-center space-y-4">
                  <div className="text-xs tracking-[0.18em] text-indigo-300">{gateActionFeedback}</div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button type="button" onClick={() => setGateActionFeedback("SCAN IN · 25JJ5A1203 · INSIDE")} className="px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/30 transition-all">Scan IN</button>
                    <button type="button" onClick={() => setGateActionFeedback("SCAN OUT · Pass #CEJ-2048 · OUTSIDE")} className="px-5 py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 text-xs font-bold hover:bg-indigo-500/30 transition-all">Scan OUT</button>
                    <button type="button" onClick={() => setGateActionFeedback("Manual Entry · Audit logged")} className="px-5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-slate-200 text-xs font-bold hover:bg-white/[0.1] transition-all">Manual Entry</button>
                  </div>
                </div>
              </div>
            )}

            {activeRole === "exam" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="text-sm font-semibold text-white">Exam Branch & OIE Lifecycle</div>
                  <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">Two-Person Guard</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  {[
                    { stage: "UPCOMING", desc: "Hall tickets issued", active: false },
                    { stage: "LIVE", desc: "Biometric entry · 412/420", active: true },
                    { stage: "COMPLETED", desc: "Entry auto-locked", active: false },
                    { stage: "ARCHIVED", desc: "Removed from RAG", active: false },
                  ].map((s) => (
                    <div key={s.stage} className={`rounded-2xl p-4 border ${s.active ? "bg-indigo-500/15 border-indigo-400/40 text-white" : "bg-white/[0.02] border-white/[0.08] text-slate-400"}`}>
                      <div className="font-bold tracking-wider text-[11px]">{s.stage}</div>
                      <div className="mt-1.5 leading-relaxed">{s.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === "principal" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="text-sm font-semibold text-white">Principal Governance</div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/35 text-violet-200 text-xs font-semibold"><KeyRound className="w-3.5 h-3.5" />Principal-Only Lift</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4"><div className="text-xs text-slate-400">Affected Inside</div><div className="text-2xl font-bold text-white tabular-nums mt-1">318</div><div className="text-[11px] text-emerald-300 mt-0.5">Boys Hostel Block 1</div></div>
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4"><div className="text-xs text-slate-400">Affected Outside</div><div className="text-2xl font-bold text-amber-300 tabular-nums mt-1">24</div><div className="text-[11px] text-slate-400 mt-0.5">Re-entry logged</div></div>
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-4"><div className="text-xs text-rose-200">HTTP 423 Blocked</div><div className="text-2xl font-bold text-white tabular-nums mt-1">{blockedScans}</div><button type="button" onClick={() => setBlockedScans((n) => n + 1)} className="mt-1 text-[11px] font-semibold text-rose-200 underline underline-offset-4 hover:text-white">Simulate +1</button></div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SHIELD */}
        <section id="shield" className="py-16 sm:py-24 border-t border-white/[0.06]">
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white mb-12 max-w-xl">Trust enforced in code.</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { id: "lockdown", icon: Lock, title: "Scoped Lockdowns", tag: "HTTP 423", summary: "Target a single student, class, department, hostel block, or gate with directional IN/OUT enforcement while unaffected cohorts move freely." },
              { id: "quorum", icon: ShieldCheck, title: "Two-Person Quorum", tag: "StepUpModal", summary: "Regulation publishing, lockdown lifts, DEBARRED toggles, and RBAC edits enforce distinct drafter and approver identities with mandatory Dry-Run previews." },
              { id: "agent", icon: Sparkles, title: "Policy-Aware @agent", tag: "RBAC + Tombstoning", summary: "Answers strictly from role- and regulation-filtered campus circulars with clickable citations — automatically tombstoning expired notices." },
            ].map((card) => {
              const Icon = card.icon;
              const selected = activeShield === card.id;
              return (
                <button key={card.id} type="button" onClick={() => setActiveShield(card.id)}
                  className={`text-left rounded-3xl p-6 border transition-all duration-300 ${selected ? "bg-white/[0.06] border-indigo-400/40 -translate-y-1 shadow-[0_12px_40px_rgba(129,140,248,0.12)]" : "bg-white/[0.03] border-white/[0.08] hover:border-white/[0.18]"}`}>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center"><Icon className="w-5 h-5 text-indigo-300" /></div>
                    <span className="text-[10px] font-semibold tracking-wider px-2.5 py-1 rounded-full bg-white/[0.06] text-indigo-200">{card.tag}</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{card.title}</h3>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{card.summary}</p>
                </button>
              );
            })}
          </div>
          {gov && (
            <p className="mt-6 text-xs text-slate-400 tabular-nums">
              GPS cutoff {gov.gpsMaxAccuracyMeters}m · hot audit {gov.retentionHotAuditDays}d · cold R2 {gov.retentionColdR2Years}y
            </p>
          )}
        </section>

        {/* THRESHOLD */}
        <section className="py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="rounded-3xl bg-indigo-500/[0.10] border border-white/[0.12] p-8 sm:p-14 text-center">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">Step into your command hub.</h2>
            <p className="mt-4 max-w-xl mx-auto text-base text-slate-300">Select your institutional role to authenticate into your scoped workspace.</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
              {["Student", "Parent / Guardian", "Faculty & HOD", "Hostel & Mess", "Gate Operator", "Exam Branch", "Principal / Admin"].map((roleName) => (
                <button key={roleName} type="button" onClick={() => setPortalModalRole(roleName)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.06] border border-white/[0.12] text-xs font-semibold text-white hover:bg-indigo-500/25 hover:border-indigo-400/40 transition-all">
                  {roleName}<ChevronRight className="w-3.5 h-3.5 text-indigo-300" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] py-10 flex flex-col items-center gap-3">
        <BrandLogo variant="lockup" size="md" motion="static" className="opacity-90" />
        <div className="text-center text-xs text-slate-400">JNTUHCEJ Campus Operating System · Nachupally (Kondagattu), Jagtial, Telangana 505501</div>
      </footer>

      {portalModalRole && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setPortalModalRole(null)}>
          <div className="w-full max-w-md rounded-3xl bg-[#0D1322] border border-white/[0.12] p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold tracking-wider text-indigo-300">INSTITUTIONAL SIGN-IN</div>
              <button type="button" onClick={() => setPortalModalRole(null)} className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-slate-300 hover:text-white" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <h3 className="text-lg font-bold text-white">{portalModalRole}</h3>
            <div className="space-y-3">
              <input type="text" placeholder="Roll Number / Institutional ID" className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-400" />
              <input type="password" placeholder="••••••••" className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-400" />
            </div>
            <button type="button" onClick={() => { window.location.href = "/login"; }} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-all">Continue to {portalModalRole}</button>
          </div>
        </div>
      )}
    </div>
  );
}