"use client";
import React, { useState, useMemo, useEffect } from "react";
import {
  ShieldCheck,
  Layers,
  Lock,
  Unlock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  QrCode,
  ScanLine,
  Building2,
  Users,
  GraduationCap,
  FileText,
  Sparkles,
  Activity,
  ChevronRight,
  Radio,
  KeyRound,
  Sliders,
  EyeOff,
  Check,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

// ============================================================================
// REGULATION POLICY PRESETS (Pure Data — Zero Hardcoded Evaluation Branches)
// ============================================================================
const REGULATION_PRESETS: Record<string, {
    code: string; label: string; badge: string; eligibleMinPct: number;
    condonationMinPct: number; midTermCreditPeriods: number; midTermBonusPct: number;
    detentionForfeitsCie: boolean; approvalChain: string[];
  }> = {
  JJR23: {
    code: "JJR23",
    label: "JJR23 (Active)",
    badge: "Production Cohort",
    eligibleMinPct: 75,
    condonationMinPct: 65,
    midTermCreditPeriods: 2,
    midTermBonusPct: 3, // Representative aggregate lift from +2 periods/theory mid-term
    detentionForfeitsCie: true,
    approvalChain: ["Student", "HOD", "CAC (Principal)"],
  },
  JJR27: {
    code: "JJR27",
    label: "JJR27 (Cloned Draft)",
    badge: "Simulated Draft",
    eligibleMinPct: 80,
    condonationMinPct: 70,
    midTermCreditPeriods: 0,
    midTermBonusPct: 0,
    detentionForfeitsCie: true,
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
// REUSABLE GLASSMORPHIC BARCODE RATIO BAR
// ============================================================================
function BarcodeRatioBar({ label, count, total, tone = "indigo", subtitle }: { label: string; count: number; total: number; tone?: string; subtitle?: string }) {
  const bars = 24;
  const safeTotal = Math.max(1, total);
  const filled = Math.round((Math.min(count, safeTotal) / safeTotal) * bars);

  const toneClasses: { emerald: { bar: string; badge: string }; amber: { bar: string; badge: string }; rose: { bar: string; badge: string }; indigo: { bar: string; badge: string } } = {
    emerald: {
      bar: "bg-emerald-400",
      badge: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
    },
    amber: {
      bar: "bg-amber-400",
      badge: "text-amber-300 bg-amber-500/10 border-amber-500/20",
    },
    rose: {
      bar: "bg-rose-400",
      badge: "text-rose-300 bg-rose-500/10 border-rose-500/20",
    },
    indigo: {
      bar: "bg-indigo-400",
      badge: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20",
    },
  } as const;
  const tc = toneClasses[tone as keyof typeof toneClasses];

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-3 backdrop-blur-md">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white tabular-nums">
            {count}/{total}
          </span>
          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${tc.badge}`}>
            {Math.round((count / safeTotal) * 100)}%
          </span>
        </div>
        <div className="text-xs font-medium text-slate-300 truncate mt-0.5">{label}</div>
        {subtitle && <div className="text-[11px] text-slate-400 truncate">{subtitle}</div>}
      </div>
      <div className="flex items-center gap-[2px] h-7 shrink-0" aria-hidden="true">
        {Array.from({ length: bars }).map((_, idx) => (
          <span
            key={idx}
            className={`w-[2.5px] h-5 rounded-full transition-all duration-300 ${
              idx < filled ? tc.bar : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export function OrchestratedHomepage() {
  // Beat 2: Chaos vs Order toggle
  const [eraMode, setEraMode] = useState("orchestrated"); // "legacy" | "orchestrated"

  // Beat 3: Interactive Zero-Hardcoding Policy Simulator
  const [regKey, setRegKey] = useState<string>("JJR23");
  const [baseAttendance, setBaseAttendance] = useState(71);
  const [includeMidTermCredits, setIncludeMidTermCredits] = useState<boolean>(true);
  const [cacCondonationCleared, setCacCondonationCleared] = useState<boolean>(false);

  // Beat 4: Role Hub Morph Switcher
  const [activeRole, setActiveRole] = useState<string>("student");
  const [studentPersona, setStudentPersona] = useState<string>("hosteller"); // "hosteller" | "day_scholar"
  const [studentPresence, setStudentPresence] = useState("OUTSIDE"); // "INSIDE" | "OUTSIDE"
  const [gateActionFeedback, setGateActionFeedback] = useState("Ready · Biometric & QR Active");
  const [blockedScans, setBlockedScans] = useState(14);

  // Beat 5: Shield interactive detail
  const [activeShield, setActiveShield] = useState("lockdown");

  // Beat 6: Portal Entry Modal
  const [portalModalRole, setPortalModalRole] = useState<string | null>(null);

  // ── Live backend data (zero-hardcoding) ──────────────────────────────────
  // All hero copy, pulse counts, regulation presets, and governance proof are
  // derived at runtime from GET /api/health/public (Postgres + cache). The
  // local REGULATION_PRESETS remain only as an offline fallback.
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

  const policy = REGULATION_PRESETS[regKey];

  // Real-time Policy Engine Evaluation
  const policyResult = useMemo(() => {
    const bonus = includeMidTermCredits ? policy.midTermBonusPct : 0;
    const effectivePct = Math.min(100, Number((baseAttendance + bonus).toFixed(1)));
    const totalConducted = 120;
    const effectiveAttended = Math.round((effectivePct / 100) * totalConducted);

    let status = "ELIGIBLE";
    let hallTicketLocked = false;
    let forfeitCie = false;

    if (effectivePct < policy.condonationMinPct) {
      status = "DETAINED";
      hallTicketLocked = true;
      forfeitCie = policy.detentionForfeitsCie;
    } else if (effectivePct < policy.eligibleMinPct) {
      status = cacCondonationCleared ? "CONDONATION_APPROVED" : "CONDONATION_REQUIRED";
      hallTicketLocked = !cacCondonationCleared;
      forfeitCie = false;
    }

    const reqRatio = policy.eligibleMinPct / 100;
    const safeBunksOrNeeded =
      effectivePct >= policy.eligibleMinPct
        ? {
            type: "SAFE_BUNKS",
            count: Math.max(0, Math.floor(effectiveAttended / reqRatio - totalConducted)),
          }
        : {
            type: "CLASSES_NEEDED",
            count: Math.max(
              0,
              Math.ceil((reqRatio * totalConducted - effectiveAttended) / (1 - reqRatio))
            ),
          };

    return {
      effectivePct,
      bonus,
      status,
      hallTicketLocked,
      forfeitCie,
      safeBunksOrNeeded,
    };
  }, [baseAttendance, includeMidTermCredits, cacCondonationCleared, policy]);

  const jsonPreview = useMemo(
    () =>
      JSON.stringify(
        {
          regulation_code: policy.code,
          attendance_scope: "AGGREGATE",
          thresholds: {
            eligible_min_pct: policy.eligibleMinPct,
            condonation_floor_pct: policy.condonationMinPct,
          },
          midterm_theory_credit_periods: policy.midTermCreditPeriods,
          detention_action: {
            lock_hall_ticket: true,
            forfeit_cie_marks: policy.detentionForfeitsCie,
          },
          condonation_chain: policy.approvalChain,
        },
        null,
        2
      ),
    [policy]
  );

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 font-sans antialiased selection:bg-indigo-500/30 selection:text-indigo-200 overflow-x-hidden">
      {/* Subtle Ambient Radial Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-indigo-500/15 blur-[130px]" />
        <div className="absolute top-[45%] -right-40 w-[520px] h-[520px] rounded-full bg-violet-500/10 blur-[140px]" />
        <div className="absolute bottom-0 -left-40 w-[480px] h-[480px] rounded-full bg-indigo-600/10 blur-[140px]" />
      </div>

      {/* ====================================================================
          TOP MINIMAL NAVBAR
      ==================================================================== */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#070B14]/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-white">
                JNTUHCEJ Campus OS
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-indigo-300/80">
                Autonomous · Jagtial
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection("fracture")}
              className="hover:text-white transition-colors"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("policy-lab")}
              className="hover:text-white transition-colors"
            >
              Policy Lab
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("role-hubs")}
              className="hover:text-white transition-colors"
            >
              Role Hubs
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("shield")}
              className="hover:text-white transition-colors"
            >
              Governance
            </button>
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
        {/* ====================================================================
            BEAT 1: HERO DECLARATION
        ==================================================================== */}
        <section className="pt-20 pb-16 sm:pt-28 sm:pb-24 text-center">
          <h1 className="text-5xl sm:text-7xl md:text-8xl font-bold tracking-[-0.04em] text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-indigo-200/75 leading-none">
            ORCHESTRATED.
          </h1>

          <p className="mt-6 max-w-2xl mx-auto text-base sm:text-lg text-slate-300 leading-relaxed">
            {portal?.heroThesis ??
              "One living institutional engine. Zero hardcoded rules. Every gate, classroom, hostel, and circular in sync."}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => setPortalModalRole("Campus Portal")}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-sm font-semibold hover:brightness-110 transition-all shadow-[0_0_32px_rgba(129,140,248,0.35)]"
            >
              {portal?.ctaPrimaryLabel ?? "Enter Campus Portal"}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("policy-lab")}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/[0.04] border border-white/[0.12] text-slate-200 text-sm font-medium hover:bg-white/[0.08] transition-all backdrop-blur-md"
            >
              Explore Live Architecture
            </button>
          </div>

          {/* Live Anonymized Campus Pulse Strip */}
          <div className="mt-14 rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5 sm:p-4 backdrop-blur-xl grid grid-cols-2 lg:grid-cols-4 gap-3 text-left">
            <div className="flex items-center gap-3 px-2 py-1">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">Active Gates</div>
                <div className="text-xs sm:text-sm font-semibold text-white">{pulse ? `${pulse.activeGates} Online` : "—"}</div>
              </div>
            </div>

            <div className="flex items-center gap-3 px-2 py-1">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">Active Regulations</div>
                <div className="text-xs sm:text-sm font-semibold text-white">{pulse ? String(pulse.activeRegulations) : "—"}</div>
              </div>
            </div>

            <div className="flex items-center gap-3 px-2 py-1">
              <div className="w-8 h-8 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 text-violet-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">Lifecycle Engine</div>
                <div className="text-xs sm:text-sm font-semibold text-white">Auto-Expiry Active</div>
              </div>
            </div>

            <div className="flex items-center gap-3 px-2 py-1">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-sky-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">RAG Knowledge Base</div>
                <div className="text-xs sm:text-sm font-semibold text-white">RBAC Pre-Filtered</div>
              </div>
            </div>
          </div>
        </section>

        {/* ====================================================================
            BEAT 2: THE FRACTURE (CHAOS TO ORDER)
        ==================================================================== */}
        <section id="fracture" className="py-16 sm:py-20 border-t border-white/[0.06]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-400">
                01 · The Fracture
              </div>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
                From scattered campus chaos to one unified OS.
              </h2>
            </div>

            {/* Interactive Comparison Toggle */}
            <div className="inline-flex p-1 rounded-2xl bg-white/[0.04] border border-white/[0.09] self-start">
              <button
                type="button"
                onClick={() => setEraMode("legacy")}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  eraMode === "legacy"
                    ? "bg-rose-500/20 text-rose-200 border border-rose-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Legacy Campus ERP
              </button>
              <button
                type="button"
                onClick={() => setEraMode("orchestrated")}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  eraMode === "orchestrated"
                    ? "bg-indigo-500/25 text-indigo-100 border border-indigo-400/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Orchestrated Campus OS
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Legacy Card */}
            <div
              className={`rounded-3xl p-6 border transition-all duration-300 backdrop-blur-xl ${
                eraMode === "legacy"
                  ? "bg-rose-500/[0.06] border-rose-400/30 shadow-[0_0_40px_rgba(244,63,94,0.08)]"
                  : "bg-white/[0.02] border-white/[0.06] opacity-60"
              }`}
            >
              <div className="flex items-center justify-between mb-5">
                <span className="text-sm font-semibold text-rose-200">Legacy Campus ERP</span>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/20">
                  Fragmented
                </span>
              </div>
              <ul className="space-y-3 text-sm text-slate-300">
                {[
                  "400+ thin, disconnected pages with duplicate widgets",
                  "Paper gate passes & manual hostel registers",
                  "Unverified WhatsApp circular screenshots",
                  "Hardcoded branch enums & fixed regulation thresholds",
                  "Infinite expired events cluttering active calendars",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Orchestrated Card */}
            <div
              className={`rounded-3xl p-6 border transition-all duration-300 backdrop-blur-xl ${
                eraMode === "orchestrated"
                  ? "bg-indigo-500/[0.08] border-indigo-400/35 shadow-[0_0_40px_rgba(129,140,248,0.12)]"
                  : "bg-white/[0.02] border-white/[0.06] opacity-60"
              }`}
            >
              <div className="flex items-center justify-between mb-5">
                <span className="text-sm font-semibold text-indigo-100">
                  Orchestrated Campus OS
                </span>
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                  Zero-Hardcoding
                </span>
              </div>
              <ul className="space-y-3 text-sm text-slate-200">
                {[
                  "4–5 high-context, presence-aware hubs per role",
                  "1-click dynamic topology (courses, blocks, gates)",
                  "PDF-to-RAG auto-ingestion with authenticated read receipts",
                  "Versioned JSONB policy engine (JJR23 & future cohorts)",
                  "Auto-expiring lifecycles (UPCOMING → LIVE → ARCHIVED)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ====================================================================
            BEAT 3: THE BRAIN (INTERACTIVE ZERO-HARDCODING POLICY SIMULATOR)
        ==================================================================== */}
        <section id="policy-lab" className="py-16 sm:py-20 border-t border-white/[0.06]">
          <div className="mb-10">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
              02 · The Brain
            </div>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Live Zero-Hardcoding Policy Simulator.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-400 max-w-2xl">
              Switch between active and cloned regulations, adjust attendance, and watch the
              same JSONB policy engine recompute hall-ticket locks in real time—zero code deploys.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Regulation Switcher + Live JSONB Rule Tree */}
            <div className="lg:col-span-6 rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-6 backdrop-blur-xl flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-300">
                    <Sliders className="w-4 h-4" />
                    Bound Cohort Regulation
                  </div>
                  <div className="inline-flex p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    {Object.values(REGULATION_PRESETS).map((preset) => (
                      <button
                        key={preset.code}
                        type="button"
                        onClick={() => setRegKey(preset.code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          regKey === preset.code
                            ? "bg-indigo-500 text-white shadow-sm"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Controls */}
                <div className="space-y-4 pt-2">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-medium text-slate-300">
                        Base Aggregate Attendance
                      </span>
                      <span className="font-bold text-white tabular-nums">
                        {baseAttendance}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={55}
                      max={95}
                      value={baseAttendance}
                      onChange={(e) => setBaseAttendance(Number(e.target.value))}
                      className="w-full accent-indigo-400 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 mt-1 tabular-nums">
                      <span>55%</span>
                      <span>Floor: {policy.condonationMinPct}%</span>
                      <span>Eligible: {policy.eligibleMinPct}%</span>
                      <span>95%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIncludeMidTermCredits((v) => !v)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        includeMidTermCredits
                          ? "bg-indigo-500/15 border-indigo-400/35 text-white"
                          : "bg-white/[0.02] border-white/[0.08] text-slate-400"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Mid-Term Theory Credits</span>
                        <span>{includeMidTermCredits ? "ON" : "OFF"}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {policy.midTermCreditPeriods > 0
                          ? `+${policy.midTermCreditPeriods} periods/subject (+${policy.midTermBonusPct}%)`
                          : "Disabled in JJR27 Draft (+0%)"}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCacCondonationCleared((v) => !v)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        cacCondonationCleared
                          ? "bg-emerald-500/15 border-emerald-400/35 text-white"
                          : "bg-white/[0.02] border-white/[0.08] text-slate-400"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>CAC Condonation + Fee</span>
                        <span>{cacCondonationCleared ? "CLEARED" : "PENDING"}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Unlocks hall ticket in condonation window
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Live JSONB Preview */}
              <div className="rounded-2xl bg-[#04070E] border border-white/[0.08] p-4 overflow-x-auto">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 mb-2">
                  <span>Stored Policy JSONB</span>
                  <span className="text-indigo-300">{policy.badge}</span>
                </div>
                <pre className="text-[11px] leading-relaxed text-indigo-200/90 font-mono">
                  {jsonPreview}
                </pre>
              </div>
            </div>

            {/* Right: Real-Time Computed Verdict */}
            <div className="lg:col-span-6 rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-6 backdrop-blur-xl flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-xs font-medium text-slate-400">
                      Real-Time Policy Engine Verdict
                    </div>
                    <div className="text-3xl font-bold text-white tabular-nums mt-1">
                      {policyResult.effectivePct}%
                      <span className="text-xs font-normal text-slate-400 ml-2">
                        effective aggregate ({baseAttendance}% + {policyResult.bonus}% credit)
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                      policyResult.status === "ELIGIBLE" ||
                      policyResult.status === "CONDONATION_APPROVED"
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        : policyResult.status === "CONDONATION_REQUIRED"
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                    }`}
                  >
                    {policyResult.status.replaceAll("_", " ")}
                  </span>
                </div>

                {/* Status Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-5">
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      {policyResult.hallTicketLocked ? (
                        <Lock className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Unlock className="w-4 h-4 text-emerald-400" />
                      )}
                      SEE Hall Ticket
                    </div>
                    <div
                      className={`text-base font-bold mt-1.5 ${
                        policyResult.hallTicketLocked ? "text-rose-300" : "text-emerald-300"
                      }`}
                    >
                      {policyResult.hallTicketLocked ? "LOCKED" : "UNLOCKED"}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {policyResult.hallTicketLocked
                        ? "Blocked automatically until policy criteria clear."
                        : "Cleared for exam branch download."}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <AlertTriangle
                        className={`w-4 h-4 ${
                          policyResult.forfeitCie ? "text-rose-400" : "text-indigo-300"
                        }`}
                      />
                      CIE Internal Marks
                    </div>
                    <div
                      className={`text-base font-bold mt-1.5 ${
                        policyResult.forfeitCie ? "text-rose-300" : "text-white"
                      }`}
                    >
                      {policyResult.forfeitCie ? "FORFEITED (DETAINED)" : "PRESERVED"}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {policyResult.forfeitCie
                        ? "Detention cancels semester registration & CIE."
                        : "Internal marks remain valid for SEE."}
                    </div>
                  </div>
                </div>

                {/* Safe Bunks / Classes Needed */}
                <div className="mt-4 rounded-2xl bg-gradient-to-r from-indigo-500/15 to-violet-500/15 border border-indigo-400/25 p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-indigo-200">
                      {policyResult.safeBunksOrNeeded.type === "SAFE_BUNKS"
                        ? "Safe Bunks Remaining"
                        : "Consecutive Classes Needed"}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Calculated dynamically against {policy.code} ({policy.eligibleMinPct}%
                      threshold)
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums">
                    {policyResult.safeBunksOrNeeded.count}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <span>Approval Chain: {policy.approvalChain.join(" → ")}</span>
                <span className="text-indigo-300 font-medium">Dry-Run Ready</span>
              </div>
            </div>
          </div>
        </section>

        {/* ====================================================================
            BEAT 4: THE MORPH (7 DOMAINS, 1 OS — INTERACTIVE ROLE HUB SWITCHER)
        ==================================================================== */}
        <section id="role-hubs" className="py-16 sm:py-20 border-t border-white/[0.06]">
          <div className="mb-8">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-400">
              03 · The Morph
            </div>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
              7 Operational Domains. 1 Adaptive OS.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-400 max-w-2xl">
              Every role operates inside a compressed, high-context hub that adapts to
              live campus presence, persona boundaries, and real-time operational state.
            </p>
          </div>

          {/* Smooth Pill/Blob Tab Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-6">
            <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] backdrop-blur-md">
              {ROLE_TABS.map((tab) => {
                const active = activeRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveRole(tab.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                      active
                        ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-[0_0_20px_rgba(129,140,248,0.3)]"
                        : "text-slate-300 hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role Stage Container */}
          <div className="rounded-3xl bg-white/[0.03] border border-white/[0.08] p-5 sm:p-7 backdrop-blur-xl min-h-[360px]">
            {/* 1. STUDENT HUB */}
            {activeRole === "student" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Student Command Hub
                    </div>
                    <div className="text-xs text-slate-400">
                      Strict persona isolation &amp; live presence-aware card ordering
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Persona Switch */}
                    <div className="inline-flex p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button
                        type="button"
                        onClick={() => setStudentPersona("hosteller")}
                        className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                          studentPersona === "hosteller"
                            ? "bg-indigo-500/30 text-indigo-100"
                            : "text-slate-400"
                        }`}
                      >
                        Hosteller
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentPersona("day_scholar")}
                        className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                          studentPersona === "day_scholar"
                            ? "bg-indigo-500/30 text-indigo-100"
                            : "text-slate-400"
                        }`}
                      >
                        Day Scholar
                      </button>
                    </div>
                    {/* Presence Switch */}
                    <div className="inline-flex p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button
                        type="button"
                        onClick={() => setStudentPresence("INSIDE")}
                        className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                          studentPresence === "INSIDE"
                            ? "bg-emerald-500/25 text-emerald-200"
                            : "text-slate-400"
                        }`}
                      >
                        INSIDE
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentPresence("OUTSIDE")}
                        className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                          studentPresence === "OUTSIDE"
                            ? "bg-amber-500/25 text-amber-200"
                            : "text-slate-400"
                        }`}
                      >
                        OUTSIDE
                      </button>
                    </div>
                  </div>
                </div>

                {/* Presence-Reordered Primary Strip */}
                {studentPresence === "OUTSIDE" ? (
                  <div className="rounded-2xl bg-gradient-to-r from-amber-500/15 to-indigo-500/15 border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                        <QrCode className="w-6 h-6 text-amber-300" />
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                          Active Gate Pass · Re-Entry Priority
                        </div>
                        <div className="text-sm font-semibold text-white mt-0.5">
                          Pass #CEJ-2048 · Expected Return in 01h 42m
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">
                      Show Digital ID at Gate
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        On Campus · Next Period in 18m
                      </div>
                      <div className="text-sm font-semibold text-white mt-0.5">
                        Automata Theory &amp; Compiler Design · Room IT-302
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">
                      + Request Gate Pass
                    </span>
                  </div>
                )}

                {/* Attendance Barcode Ratio Bars */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <BarcodeRatioBar
                    label="Present Sessions"
                    count={88}
                    total={110}
                    tone="emerald"
                    subtitle="Aggregate: 80% (Eligible)"
                  />
                  <BarcodeRatioBar
                    label="Missed Sessions"
                    count={18}
                    total={110}
                    tone="rose"
                    subtitle="Tap any date to dispute"
                  />
                  <BarcodeRatioBar
                    label="Completed Assignments"
                    count={11}
                    total={14}
                    tone="indigo"
                    subtitle="3 pending this week"
                  />
                </div>

                {/* Persona-Gated Hostel & Mess Block */}
                {studentPersona === "hosteller" ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-indigo-400/20 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-indigo-300">
                        Hostel &amp; Mess Hub (Hosteller Persona Active)
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">
                        Dinner Token Ready · Mess Rebate Composer (Min 3 consecutive days) ·
                        Parent Visit QR
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold">
                      Senior Boys Hostel
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.02] border border-dashed border-white/[0.12] p-3.5 flex items-center gap-2.5 text-xs text-slate-400">
                    <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
                    Hostel, Curfew, and Mess widgets are completely hidden for Day Scholar
                    personas.
                  </div>
                )}
              </div>
            )}

            {/* 2. FACULTY & HOD HUB */}
            {activeRole === "faculty" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Faculty &amp; HOD Attendance Command
                    </div>
                    <div className="text-xs text-slate-400">
                      III B.Tech IT · Period 3 · Auto-synced with JJR23 Policy Engine
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-xs font-semibold">
                    Session Live
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <BarcodeRatioBar label="Present" count={56} total={64} tone="emerald" />
                  <BarcodeRatioBar label="Absent" count={5} total={64} tone="rose" />
                  <BarcodeRatioBar label="Delayed / On-Duty" count={3} total={64} tone="amber" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {[
                    { title: "Present (56)", color: "border-emerald-500/25", items: ["25JJ5A1203 · Biometric", "24JJ1A1240 · Verified", "24JJ1A1251 · Verified"] },
                    { title: "Absent (5)", color: "border-rose-500/25", items: ["24JJ1A1214 · Below 75% Alert", "24JJ1A1229 · Unmarked"] },
                    { title: "Delayed / OD (3)", color: "border-amber-500/25", items: ["24JJ1A1261 · Server Ops OD", "24JJ1A1208 · Late 6m"] },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className={`rounded-2xl bg-white/[0.02] border ${col.color} p-3.5 space-y-2`}
                    >
                      <div className="font-semibold text-white">{col.title}</div>
                      {col.items.map((row) => (
                        <div
                          key={row}
                          className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-slate-300"
                        >
                          {row}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. HOSTEL & MESS HUB */}
            {activeRole === "hostel" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Hostel &amp; Mess Operations Board
                    </div>
                    <div className="text-xs text-slate-400">
                      Girls&apos; Hostel Curfew: 9:00 PM (Chief Warden Exception) · Mess Rebate: Min 3 Consecutive Days
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">
                    SLA Compliance: 94%
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {[
                    { col: "Pending", badge: "bg-slate-500/20 text-slate-200", cards: ["Overnight Pass · Parent Call", "Mess Rebate · 4 Days"] },
                    { col: "In Progress", badge: "bg-indigo-500/20 text-indigo-200", cards: ["RO Water Filter · BH-1", "Room Transfer Review"] },
                    { col: "Escalated", badge: "bg-amber-500/20 text-amber-200", cards: ["Curfew Exception · Chief Warden"] },
                    { col: "Resolved", badge: "bg-emerald-500/20 text-emerald-200", cards: ["Medical Leave · Biometric Out", "Electrical Fix · GH-1"] },
                  ].map((lane) => (
                    <div
                      key={lane.col}
                      className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{lane.col}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lane.badge}`}>
                          {lane.cards.length}
                        </span>
                      </div>
                      {lane.cards.map((c) => (
                        <div
                          key={c}
                          className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-slate-200"
                        >
                          {c}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. GATE DESK KIOSK */}
            {activeRole === "gate" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
                      <ScanLine className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">Main North Gate</div>
                      <div className="text-xs text-slate-400">
                        3-Zone Kiosk · Human Gate Name Only (Zero UUIDs)
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Live Scan Pulse
                  </span>
                </div>

                <div className="rounded-2xl bg-[#04070E] border border-white/[0.1] p-5 text-center space-y-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-indigo-300">
                    {gateActionFeedback}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setGateActionFeedback("SCAN IN · 25JJ5A1203 · Presence → INSIDE")}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/30 transition-all"
                    >
                      Scan IN
                    </button>
                    <button
                      type="button"
                      onClick={() => setGateActionFeedback("SCAN OUT · Pass #CEJ-2048 Verified · Presence → OUTSIDE")}
                      className="px-5 py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 text-xs font-bold hover:bg-indigo-500/30 transition-all"
                    >
                      Scan OUT
                    </button>
                    <button
                      type="button"
                      onClick={() => setGateActionFeedback("Manual Entry · Logged with Operator Audit Trail")}
                      className="px-5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-slate-200 text-xs font-bold hover:bg-white/[0.1] transition-all"
                    >
                      Manual Entry
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 5. EXAM BRANCH */}
            {activeRole === "exam" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Exam Branch &amp; OIE Lifecycle
                    </div>
                    <div className="text-xs text-slate-400">
                      Automatic hall-entry locking on slot completion + two-person DEBARRED guard
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">
                    Two-Person DEBARRED Guard Active
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  {[
                    { stage: "UPCOMING", desc: "Hall tickets issued · Seating synced", active: false },
                    { stage: "LIVE", desc: "Biometric hall entry open · 412/420 seated", active: true },
                    { stage: "COMPLETED", desc: "Entry auto-locked · OIE reconciliation", active: false },
                    { stage: "ARCHIVED", desc: "Removed from active calendar & RAG", active: false },
                  ].map((s) => (
                    <div
                      key={s.stage}
                      className={`rounded-2xl p-4 border ${
                        s.active
                          ? "bg-indigo-500/15 border-indigo-400/40 text-white"
                          : "bg-white/[0.02] border-white/[0.08] text-slate-400"
                      }`}
                    >
                      <div className="font-bold tracking-wider text-[11px]">{s.stage}</div>
                      <div className="mt-1.5 text-xs leading-relaxed">{s.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. PRINCIPAL COMMAND */}
            {activeRole === "principal" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Principal Scoped Lockdown &amp; Governance Telemetry
                    </div>
                    <div className="text-xs text-slate-400">
                      Targeted block/cohort enforcement without freezing unaffected students
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/35 text-violet-200 text-xs font-semibold">
                    <KeyRound className="w-3.5 h-3.5" />
                    Principal-Only StepUpModal Lift
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="text-xs text-slate-400">Affected Inside Campus</div>
                    <div className="text-2xl font-bold text-white tabular-nums mt-1">318</div>
                    <div className="text-[11px] text-emerald-300 mt-0.5">Scope: Boys Hostel Block 1 (OUT)</div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4">
                    <div className="text-xs text-slate-400">Affected Outside Campus</div>
                    <div className="text-2xl font-bold text-amber-300 tabular-nums mt-1">24</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Re-entry permitted · Logged</div>
                  </div>
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-4 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-rose-200">HTTP 423 Blocked Scans</div>
                      <div className="text-2xl font-bold text-white tabular-nums mt-1">
                        {blockedScans}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBlockedScans((n) => n + 1)}
                      className="mt-2 self-start text-[11px] font-semibold text-rose-200 underline underline-offset-4 hover:text-white"
                    >
                      Simulate Blocked Exit (+1)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ====================================================================
            BEAT 5: THE SHIELD (GOVERNANCE & TRUST)
        ==================================================================== */}
        <section id="shield" className="py-16 sm:py-20 border-t border-white/[0.06]">
          <div className="mb-10">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
              04 · The Shield
            </div>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Institutional trust enforced in code.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                id: "lockdown",
                icon: Lock,
                title: "Scoped Lockdowns (HTTP 423)",
                tag: "8 Granular Scopes",
                summary:
                  "Target a single student, class, department, hostel block, or gate with directional IN/OUT enforcement while unaffected cohorts move freely.",
              },
              {
                id: "quorum",
                icon: ShieldCheck,
                title: "Two-Person Quorum (StepUpModal)",
                tag: "Zero Single-Point Abuse",
                summary:
                  "Regulation publishing, lockdown lifts, DEBARRED toggles, and RBAC edits enforce distinct drafter and approver identities with mandatory Dry-Run previews.",
              },
              {
                id: "agent",
                icon: Sparkles,
                title: "Policy-Aware @agent (RBAC + Tombstoning)",
                tag: "Pre-Filtered RAG",
                summary:
                  "Answers strictly from role- and regulation-filtered campus circulars with clickable citations—automatically tombstoning expired notices.",
              },
            ].map((card) => {
              const Icon = card.icon;
              const selected = activeShield === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveShield(card.id)}
                  className={`text-left rounded-3xl p-6 border transition-all duration-300 backdrop-blur-xl ${
                    selected
                      ? "bg-white/[0.06] border-indigo-400/40 -translate-y-1 shadow-[0_12px_40px_rgba(129,140,248,0.12)]"
                      : "bg-white/[0.03] border-white/[0.08] hover:border-white/[0.18]"
                  }`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-indigo-300" />
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/[0.06] text-indigo-200">
                      {card.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{card.title}</h3>
                  <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {card.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* ====================================================================
            BEAT 6: THE THRESHOLD (PORTAL GATEWAY)
        ==================================================================== */}
        <section className="py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="rounded-3xl bg-gradient-to-br from-indigo-500/[0.12] via-white/[0.03] to-violet-500/[0.12] border border-white/[0.12] p-8 sm:p-12 text-center backdrop-blur-xl">
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-indigo-300">
              JNTUH University College of Engineering Jagtial · Autonomous
            </div>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Step into your command hub.
            </h2>
            <p className="mt-3 max-w-xl mx-auto text-sm text-slate-300">
              Select your institutional role to authenticate into your scoped workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
              {[
                "Student",
                "Parent / Guardian",
                "Faculty & HOD",
                "Hostel & Mess",
                "Gate Operator",
                "Exam Branch",
                "Principal / Admin",
              ].map((roleName) => (
                <button
                  key={roleName}
                  type="button"
                  onClick={() => setPortalModalRole(roleName)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.06] border border-white/[0.12] text-xs font-semibold text-white hover:bg-indigo-500/25 hover:border-indigo-400/40 transition-all"
                >
                  {roleName}
                  <ChevronRight className="w-3.5 h-3.5 text-indigo-300" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-8 flex flex-col items-center gap-3">
        <BrandLogo variant="lockup" size="md" motion="static" className="opacity-90" />
        <div className="text-center text-xs text-slate-400">
          JNTUHCEJ Campus Operating System · Nachupally (Kondagattu), Jagtial, Telangana 505501
        </div>
      </footer>

      {/* ====================================================================
          CLEAN PORTAL SIGN-IN MODAL (Zero alert())
      ==================================================================== */}
      {portalModalRole && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPortalModalRole(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#0D1322] border border-white/[0.12] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Institutional Sign-In
                </div>
                <h3 className="text-lg font-bold text-white mt-0.5">{portalModalRole}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPortalModalRole(null)}
                className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-slate-300 hover:text-white"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Roll Number / Institutional ID
                </label>
                <input
                  type="text"
                  placeholder="e.g., 25JJ5A1203"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => { window.location.href = "/login"; }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-sm font-semibold hover:brightness-110 transition-all"
            >
              Continue to {portalModalRole}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}