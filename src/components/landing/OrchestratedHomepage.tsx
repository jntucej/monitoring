"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ArrowRight, Check, X, Lock, Unlock, QrCode, ScanLine,
  ChevronRight, Radio, EyeOff, AlertTriangle, ShieldCheck, Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

// ── Types ──────────────────────────────────────────────────────────────────
type Preset = {
  code: string; label: string; badge: string; eligibleMinPct: number;
  condonationMinPct: number; midTermCreditPeriods: number; midTermBonusPct: number;
  detentionForfeitsCie: boolean; approvalChain: string[];
};

// Offline fallback only — live values come from GET /api/health/public.
const FALLBACK_PRESETS: Record<string, Preset> = {
  JJR23: {
    code: "JJR23", label: "JJR23", badge: "Active", eligibleMinPct: 75,
    condonationMinPct: 65, midTermCreditPeriods: 2, midTermBonusPct: 3,
    detentionForfeitsCie: true, approvalChain: ["Student", "HOD", "CAC (Principal)"],
  },
  JJR27: {
    code: "JJR27", label: "JJR27", badge: "Draft", eligibleMinPct: 80,
    condonationMinPct: 70, midTermCreditPeriods: 0, midTermBonusPct: 0,
    detentionForfeitsCie: true, approvalChain: ["Student", "Faculty Advisor", "HOD", "CAC (Principal)"],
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

// ── Main ───────────────────────────────────────────────────────────────────
export function OrchestratedHomepage() {
  const [eraMode, setEraMode] = useState("orchestrated");
  const [regKey, setRegKey] = useState<string>("JJR23");
  const [baseAttendance, setBaseAttendance] = useState(71);
  const [includeMidTerm, setIncludeMidTerm] = useState(true);
  const [cacCleared, setCacCleared] = useState(false);
  const [activeRole, setActiveRole] = useState("student");
  const [persona, setPersona] = useState("hosteller");
  const [presence, setPresence] = useState("OUTSIDE");
  const [gateFeedback, setGateFeedback] = useState("Ready · Biometric & QR Active");
  const [blocked, setBlocked] = useState(14);
  const [activeShield, setActiveShield] = useState("lockdown");
  const [modalRole, setModalRole] = useState<string | null>(null);

  // Live backend data — zero hardcoding.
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

  const livePresets: Record<string, Preset> = useMemo(() => {
    const sims = health?.simulatorRegulations;
    if (!Array.isArray(sims) || sims.length === 0) return FALLBACK_PRESETS;
    const out: Record<string, Preset> = {};
    for (const s of sims) {
      out[s.code] = {
        code: s.code, label: s.code, badge: s.code === "JJR23" ? "Active" : "Draft",
        eligibleMinPct: s.eligibleMinPct, condonationMinPct: s.condonationMinPct,
        midTermCreditPeriods: s.midTermCreditPeriods, midTermBonusPct: s.midTermBonusPct,
        detentionForfeitsCie: s.detentionForfeitsCie, approvalChain: s.approvalChain,
      };
    }
    return out;
  }, [health]);

  const policy = livePresets[regKey] ?? Object.values(livePresets)[0] ?? FALLBACK_PRESETS.JJR23;

  const result = useMemo(() => {
    const bonus = includeMidTerm ? policy.midTermBonusPct : 0;
    const eff = Math.min(100, Number((baseAttendance + bonus).toFixed(1)));
    const conducted = 120;
    const attended = Math.round((eff / 100) * conducted);
    let status = "ELIGIBLE";
    let locked = false;
    let forfeit = false;
    if (eff < policy.condonationMinPct) {
      status = "DETAINED"; locked = true; forfeit = policy.detentionForfeitsCie;
    } else if (eff < policy.eligibleMinPct) {
      status = cacCleared ? "CONDONATION_APPROVED" : "CONDONATION_REQUIRED";
      locked = !cacCleared; forfeit = false;
    }
    const ratio = policy.eligibleMinPct / 100;
    const bunks = eff >= policy.eligibleMinPct
      ? { type: "SAFE_BUNKS", count: Math.max(0, Math.floor(attended / ratio - conducted)) }
      : { type: "CLASSES_NEEDED", count: Math.max(0, Math.ceil((ratio * conducted - attended) / (1 - ratio))) };
    return { eff, bonus, status, locked, forfeit, bunks };
  }, [baseAttendance, includeMidTerm, cacCleared, policy]);

  const jsonPreview = useMemo(
    () => JSON.stringify({
      regulation_code: policy.code, attendance_scope: "AGGREGATE",
      thresholds: { eligible_min_pct: policy.eligibleMinPct, condonation_floor_pct: policy.condonationMinPct },
      midterm_credit_periods: policy.midTermCreditPeriods,
      detention_action: { lock_hall_ticket: true, forfeit_cie_marks: policy.detentionForfeitsCie },
      condonation_chain: policy.approvalChain,
    }, null, 2),
    [policy]
  );

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen bg-[#0A0C12] text-slate-100 font-sans antialiased selection:bg-indigo-500/30 selection:text-indigo-100 overflow-x-hidden">
      {/* NAV — quiet, functional */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#0A0C12]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
            <span className="text-sm font-semibold tracking-tight text-white hidden sm:inline">JNTUHCEJ</span>
          </div>
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-400">
            <button type="button" onClick={() => scrollTo("fracture")} className="hover:text-white transition-colors">Architecture</button>
            <button type="button" onClick={() => scrollTo("policy-lab")} className="hover:text-white transition-colors">Policy Lab</button>
            <button type="button" onClick={() => scrollTo("role-hubs")} className="hover:text-white transition-colors">Role Hubs</button>
            <button type="button" onClick={() => scrollTo("shield")} className="hover:text-white transition-colors">Governance</button>
          </nav>
          <button
            type="button"
            onClick={() => setModalRole("Campus Portal")}
            className="px-4 py-2 rounded-full bg-white text-[#0A0C12] text-xs font-semibold hover:bg-indigo-100 transition-all"
          >
            Enter Portal
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        {/* HERO — one clear thought, one clear action */}
        <section className="pt-20 pb-14 sm:pt-28 sm:pb-20">
          <h1 className="text-5xl sm:text-7xl md:text-[5.5rem] font-bold tracking-[-0.045em] leading-[0.95] text-white max-w-3xl">
            The campus,{"\n"}orchestrated.
          </h1>
          <p className="mt-7 max-w-xl text-lg text-slate-400 leading-relaxed">
            {portal?.heroThesis ??
              "One living institutional engine. Every gate, classroom, hostel, and circular in sync — no hardcoded rules."}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setModalRole("Campus Portal")}
              className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-all"
            >
              {portal?.ctaPrimaryLabel ?? "Enter Campus Portal"}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollTo("policy-lab")}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-white/[0.14] text-slate-300 text-sm font-medium hover:bg-white/[0.05] transition-all"
            >
              See how it works
            </button>
          </div>

          {/* Live pulse — quiet proof line */}
          <dl className="mt-16 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5 border-t border-white/[0.08] pt-7 max-w-3xl">
            {[
              { icon: Radio, n: pulse?.activeGates ?? "—", label: "gates online", tone: "text-emerald-400" },
              { icon: ShieldCheck, n: pulse?.activeRegulations ?? "—", label: "active regulations", tone: "text-indigo-400" },
              { icon: Sparkles, n: pulse?.activeDepartments ?? "—", label: "departments", tone: "text-violet-400" },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="flex items-baseline gap-2.5">
                  <Icon className={`w-4 h-4 shrink-0 ${s.tone}`} />
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <span className="text-2xl font-bold text-white tabular-nums">{s.n}</span>
                    <span className="text-xs text-slate-500 ml-1.5">{s.label}</span>
                  </dd>
                </div>
              );
            })}
            <div className="flex items-baseline gap-2.5 col-span-2 sm:col-span-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0 self-center" />
              <dd className="text-xs text-slate-500">Lifecycle {pulse?.lifecycleEngineHealthy === false ? "degraded" : "auto-expiring"}</dd>
            </div>
          </dl>
        </section>

        {/* FRACTURE — editorial two-column, not cards */}
        <section id="fracture" className="py-16 sm:py-24 border-t border-white/[0.07]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12">
            <div className="md:col-span-4">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                From scattered chaos to one system.
              </h2>
              <div className="mt-6 inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.09]">
                <button type="button" onClick={() => setEraMode("legacy")}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${eraMode === "legacy" ? "bg-rose-500/20 text-rose-200" : "text-slate-500 hover:text-slate-300"}`}>
                  Before
                </button>
                <button type="button" onClick={() => setEraMode("orchestrated")}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${eraMode === "orchestrated" ? "bg-indigo-500/25 text-indigo-100" : "text-slate-500 hover:text-slate-300"}`}>
                  With Campus OS
                </button>
              </div>
            </div>
            <div className="md:col-span-8">
              {eraMode === "legacy" ? (
                <ul className="space-y-3.5 text-slate-400">
                  {["400+ disconnected pages", "Paper gate passes & manual registers", "Unverified WhatsApp circulars", "Hardcoded branches & thresholds", "Expired events cluttering calendars"].map((t) => (
                    <li key={t} className="flex items-start gap-3 text-[15px]"><X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" /><span>{t}</span></li>
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5 text-[15px] text-slate-300">
                  {["4–5 high-context hubs per role", "1-click dynamic topology", "PDF-to-RAG auto-ingestion", "Versioned JSONB policy engine", "Auto-expiring lifecycles", "Two-person governance"].map((t) => (
                    <li key={t} className="flex items-start gap-3"><Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /><span>{t}</span></li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* POLICY LAB — the working proof */}
        <section id="policy-lab" className="py-16 sm:py-24 border-t border-white/[0.07]">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Try the policy engine.</h2>
            <p className="mt-3 text-slate-400 text-[15px] leading-relaxed">
              Switch regulations, move the attendance slider, and watch hall-ticket locks recompute live — the same JSONB engine that runs in production.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Controls */}
            <div className="lg:col-span-5 rounded-2xl border border-white/[0.09] p-5 sm:p-6 flex flex-col gap-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-400">Regulation</span>
                <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
                  {Object.values(livePresets).map((p) => (
                    <button key={p.code} type="button" onClick={() => setRegKey(p.code)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${regKey === p.code ? "bg-indigo-500 text-white" : "text-slate-500 hover:text-white"}`}>
                      {p.code}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <span className="text-sm text-slate-400">Base attendance</span>
                  <span className="text-2xl font-bold text-white tabular-nums">{baseAttendance}%</span>
                </div>
                <input type="range" min={55} max={95} value={baseAttendance} onChange={(e) => setBaseAttendance(Number(e.target.value))}
                  className="w-full accent-indigo-400 cursor-pointer" />
                <div className="flex justify-between text-[11px] text-slate-500 mt-2 tabular-nums">
                  <span>55%</span><span>Floor {policy.condonationMinPct}%</span><span>Eligible {policy.eligibleMinPct}%</span><span>95%</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => setIncludeMidTerm((v) => !v)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${includeMidTerm ? "bg-indigo-500/15 border-indigo-400/35" : "border-white/[0.08] text-slate-500"}`}>
                  <div className="flex items-center justify-between text-xs font-semibold"><span>Mid-term credits</span><span>{includeMidTerm ? "ON" : "OFF"}</span></div>
                  <div className="text-[11px] text-slate-500 mt-1">{policy.midTermCreditPeriods > 0 ? `+${policy.midTermCreditPeriods} periods` : "Not in this reg"}</div>
                </button>
                <button type="button" onClick={() => setCacCleared((v) => !v)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${cacCleared ? "bg-emerald-500/15 border-emerald-400/35" : "border-white/[0.08] text-slate-500"}`}>
                  <div className="flex items-center justify-between text-xs font-semibold"><span>CAC condonation</span><span>{cacCleared ? "CLEARED" : "PENDING"}</span></div>
                  <div className="text-[11px] text-slate-500 mt-1">Unlocks in window</div>
                </button>
              </div>

              <pre className="rounded-xl bg-[#06080E] border border-white/[0.08] p-4 overflow-x-auto text-[11px] leading-relaxed text-indigo-200/80 font-mono">{jsonPreview}</pre>
            </div>

            {/* Verdict */}
            <div className="lg:col-span-7 rounded-2xl border border-white/[0.09] p-5 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-start justify-between gap-3 pb-5 border-b border-white/[0.08]">
                  <div>
                    <div className="text-sm text-slate-500">Verdict</div>
                    <div className="text-5xl font-bold text-white tabular-nums mt-1">
                      {result.eff}%
                      <span className="text-sm font-normal text-slate-500 ml-2">effective ({baseAttendance}% + {result.bonus}%)</span>
                    </div>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                    result.status === "ELIGIBLE" || result.status === "CONDONATION_APPROVED"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : result.status === "CONDONATION_REQUIRED"
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  }`}>
                    {result.status.replaceAll("_", " ")}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4 mt-6">
                  <div className="rounded-xl border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500">{result.locked ? <Lock className="w-4 h-4 text-rose-400" /> : <Unlock className="w-4 h-4 text-emerald-400" />}Hall ticket</div>
                    <div className={`text-lg font-bold mt-1.5 ${result.locked ? "text-rose-300" : "text-emerald-300"}`}>{result.locked ? "Locked" : "Unlocked"}</div>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500"><AlertTriangle className={`w-4 h-4 ${result.forfeit ? "text-rose-400" : "text-indigo-300"}`} />CIE marks</div>
                    <div className={`text-lg font-bold mt-1.5 ${result.forfeit ? "text-rose-300" : "text-white"}`}>{result.forfeit ? "Forfeited" : "Preserved"}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-xl bg-indigo-500/[0.12] border border-indigo-400/25 p-4 flex items-center justify-between gap-4">
                  <span className="text-sm font-medium text-indigo-200">{result.bunks.type === "SAFE_BUNKS" ? "Safe bunks left" : "Classes needed"}</span>
                  <span className="text-3xl font-bold text-white tabular-nums">{result.bunks.count}</span>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <span>{policy.approvalChain.join(" → ")}</span>
                <span className="text-indigo-400 font-medium">Dry-run ready</span>
              </div>
            </div>
          </div>
        </section>

        {/* ROLE HUBS */}
        <section id="role-hubs" className="py-16 sm:py-24 border-t border-white/[0.07]">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Six roles. One OS.</h2>
            <p className="mt-3 text-slate-400 text-[15px] leading-relaxed">
              Each role gets a focused hub that adapts to live presence, persona, and operational state.
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-7">
            <div className="inline-flex items-center gap-1 p-1.5 rounded-full bg-white/[0.04] border border-white/[0.08]">
              {ROLE_TABS.map((t) => (
                <button key={t.id} type="button" onClick={() => setActiveRole(t.id)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${activeRole === t.id ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white hover:bg-white/[0.04]"}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.09] p-5 sm:p-8 min-h-[340px]">
            {activeRole === "student" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <span className="text-sm font-semibold text-white">Student hub</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button type="button" onClick={() => setPersona("hosteller")} className={`px-3 py-1 rounded-full font-semibold transition-all ${persona === "hosteller" ? "bg-indigo-500/30 text-indigo-100" : "text-slate-500"}`}>Hosteller</button>
                      <button type="button" onClick={() => setPersona("day_scholar")} className={`px-3 py-1 rounded-full font-semibold transition-all ${persona === "day_scholar" ? "bg-indigo-500/30 text-indigo-100" : "text-slate-500"}`}>Day scholar</button>
                    </div>
                    <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs">
                      <button type="button" onClick={() => setPresence("INSIDE")} className={`px-3 py-1 rounded-full font-semibold transition-all ${presence === "INSIDE" ? "bg-emerald-500/25 text-emerald-200" : "text-slate-500"}`}>Inside</button>
                      <button type="button" onClick={() => setPresence("OUTSIDE")} className={`px-3 py-1 rounded-full font-semibold transition-all ${presence === "OUTSIDE" ? "bg-amber-500/25 text-amber-200" : "text-slate-500"}`}>Outside</button>
                    </div>
                  </div>
                </div>
                {presence === "OUTSIDE" ? (
                  <div className="rounded-xl bg-amber-500/[0.12] border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <QrCode className="w-6 h-6 text-amber-300" />
                      <div><div className="text-xs font-bold tracking-wider text-amber-300">ACTIVE GATE PASS</div><div className="text-sm font-semibold text-white mt-0.5">Pass #CEJ-2048 · Return in 1h 42m</div></div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">Show ID</span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div><div className="text-xs font-bold tracking-wider text-emerald-300">ON CAMPUS · NEXT CLASS 18m</div><div className="text-sm font-semibold text-white mt-0.5">Automata Theory · IT-302</div></div>
                    <span className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white">+ Request pass</span>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3 text-center">
                  {[{ l: "Present", v: "88/110", t: "text-emerald-300" }, { l: "Missed", v: "18", t: "text-rose-300" }, { l: "Assignments", v: "11/14", t: "text-indigo-300" }].map((s) => (
                    <div key={s.l} className="rounded-xl border border-white/[0.08] p-4">
                      <div className={`text-2xl font-bold tabular-nums ${s.t}`}>{s.v}</div>
                      <div className="text-xs text-slate-500 mt-1">{s.l}</div>
                    </div>
                  ))}
                </div>
                {persona === "hosteller" ? (
                  <div className="rounded-xl border border-indigo-400/20 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div><div className="text-xs font-semibold text-indigo-300">Hostel & mess</div><div className="text-xs text-slate-400 mt-0.5">Dinner token ready · Mess rebate · Parent visit QR</div></div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold">Boys Hostel 1</span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/[0.12] p-3.5 flex items-center gap-2.5 text-xs text-slate-500">
                    <EyeOff className="w-4 h-4 shrink-0" />Hostel, curfew, and mess widgets are hidden for day scholars.
                  </div>
                )}
              </div>
            )}

            {activeRole === "faculty" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <span className="text-sm font-semibold text-white">Faculty & HOD</span>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-xs font-semibold">Session live</span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  {[{ l: "Present", v: "56/64", t: "text-emerald-300" }, { l: "Absent", v: "5", t: "text-rose-300" }, { l: "Delayed / OD", v: "3", t: "text-amber-300" }].map((s) => (
                    <div key={s.l} className="rounded-xl border border-white/[0.08] p-4"><div className={`text-2xl font-bold tabular-nums ${s.t}`}>{s.v}</div><div className="text-xs text-slate-500 mt-1">{s.l}</div></div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === "hostel" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <span className="text-sm font-semibold text-white">Hostel & mess ops</span>
                  <span className="px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">SLA 94%</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {[
                    { c: "Pending", items: ["Overnight pass", "Mess rebate · 4d"] },
                    { c: "In progress", items: ["RO filter · BH-1", "Room transfer"] },
                    { c: "Escalated", items: ["Curfew exception"] },
                    { c: "Resolved", items: ["Medical leave", "Electrical · GH-1"] },
                  ].map((lane) => (
                    <div key={lane.c} className="rounded-xl border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="font-semibold text-white">{lane.c}</div>
                      {lane.items.map((i) => <div key={i} className="p-2.5 rounded-lg bg-white/[0.04] text-slate-300">{i}</div>)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === "gate" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <ScanLine className="w-5 h-5 text-emerald-300" />
                    <div><div className="text-sm font-bold text-white">Main North Gate</div><div className="text-xs text-slate-500">3-zone kiosk · human names only</div></div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />Live</span>
                </div>
                <div className="rounded-xl bg-[#06080E] border border-white/[0.1] p-6 text-center space-y-4">
                  <div className="text-xs tracking-[0.16em] text-indigo-300">{gateFeedback}</div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button type="button" onClick={() => setGateFeedback("SCAN IN · 25JJ5A1203 · Inside")} className="px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/30 transition-all">Scan in</button>
                    <button type="button" onClick={() => setGateFeedback("SCAN OUT · Pass #CEJ-2048 · Outside")} className="px-5 py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 text-xs font-bold hover:bg-indigo-500/30 transition-all">Scan out</button>
                    <button type="button" onClick={() => setGateFeedback("Manual entry · audit logged")} className="px-5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-slate-300 text-xs font-bold hover:bg-white/[0.1] transition-all">Manual</button>
                  </div>
                </div>
              </div>
            )}

            {activeRole === "exam" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <span className="text-sm font-semibold text-white">Exam branch & OIE</span>
                  <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">Two-person guard</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  {[
                    { s: "UPCOMING", d: "Hall tickets issued" },
                    { s: "LIVE", d: "Biometric · 412/420" },
                    { s: "COMPLETED", d: "Entry auto-locked" },
                    { s: "ARCHIVED", d: "Removed from RAG" },
                  ].map((x, i) => (
                    <div key={x.s} className={`rounded-xl p-4 border ${i === 1 ? "bg-indigo-500/15 border-indigo-400/40 text-white" : "border-white/[0.08] text-slate-500"}`}>
                      <div className="font-bold tracking-wider text-[11px]">{x.s}</div>
                      <div className="mt-1.5 leading-relaxed">{x.d}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === "principal" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <span className="text-sm font-semibold text-white">Principal governance</span>
                  <span className="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/35 text-violet-200 text-xs font-semibold">Principal-only lift</span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-white/[0.08] p-4"><div className="text-xs text-slate-500">Inside</div><div className="text-2xl font-bold text-white tabular-nums mt-1">318</div><div className="text-[11px] text-emerald-300 mt-0.5">Boys Hostel 1</div></div>
                  <div className="rounded-xl border border-white/[0.08] p-4"><div className="text-xs text-slate-500">Outside</div><div className="text-2xl font-bold text-amber-300 tabular-nums mt-1">24</div><div className="text-[11px] text-slate-500 mt-0.5">Re-entry logged</div></div>
                  <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-4"><div className="text-xs text-rose-200">HTTP 423 blocked</div><div className="text-2xl font-bold text-white tabular-nums mt-1">{blocked}</div><button type="button" onClick={() => setBlocked((n) => n + 1)} className="mt-1 text-[11px] font-semibold text-rose-200 underline underline-offset-4 hover:text-white">+1</button></div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SHIELD — three proofs, editorial, no card grid */}
        <section id="shield" className="py-16 sm:py-24 border-t border-white/[0.07]">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-10 max-w-lg">Trust, enforced in code.</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-8">
            {[
              { id: "lockdown", icon: Lock, title: "Scoped lockdowns", tag: "HTTP 423", body: "Target one student, class, block, or gate with directional IN/OUT enforcement while everyone else moves freely." },
              { id: "quorum", icon: ShieldCheck, title: "Two-person quorum", tag: "StepUpModal", body: "Publishing, lockdown lifts, and RBAC edits require distinct drafter and approver with a mandatory dry-run preview." },
              { id: "agent", icon: Sparkles, title: "Policy-aware @agent", tag: "RBAC + tombstoning", body: "Answers only from role-filtered circulars with citations — expired notices tombstone automatically." },
            ].map((c) => {
              const Icon = c.icon;
              const sel = activeShield === c.id;
              return (
                <button key={c.id} type="button" onClick={() => setActiveShield(c.id)} className="text-left group">
                  <div className="flex items-center gap-2.5 mb-3">
                    <Icon className={`w-5 h-5 ${sel ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"}`} />
                    <span className="text-[10px] font-semibold tracking-wider text-slate-500">{c.tag}</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{c.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{c.body}</p>
                </button>
              );
            })}
          </div>
          {gov && (
            <p className="mt-8 text-xs text-slate-500 tabular-nums">
              GPS cutoff {gov.gpsMaxAccuracyMeters}m · hot audit {gov.retentionHotAuditDays}d · cold R2 {gov.retentionColdR2Years}y
            </p>
          )}
        </section>

        {/* CTA */}
        <section className="py-16 sm:py-24 border-t border-white/[0.07]">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Step into your hub.</h2>
            <p className="mt-3 text-slate-400 text-[15px]">Pick your role to authenticate into your scoped workspace.</p>
            <div className="mt-7 flex flex-wrap gap-2">
              {["Student", "Parent", "Faculty & HOD", "Hostel & Mess", "Gate Operator", "Exam Branch", "Principal / Admin"].map((r) => (
                <button key={r} type="button" onClick={() => setModalRole(r)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-white/[0.12] text-xs font-semibold text-slate-200 hover:bg-indigo-500/20 hover:border-indigo-400/40 transition-all">
                  {r}<ChevronRight className="w-3.5 h-3.5 text-indigo-400" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.07] py-10 flex flex-col items-center gap-3">
        <BrandLogo variant="lockup" size="md" motion="static" className="opacity-90" />
        <div className="text-center text-xs text-slate-500">JNTUHCEJ Campus Operating System · Nachupally (Kondagattu), Jagtial, Telangana 505501</div>
      </footer>

      {modalRole && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setModalRole(null)}>
          <div className="w-full max-w-md rounded-2xl bg-[#0D1017] border border-white/[0.12] p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-indigo-300">INSTITUTIONAL SIGN-IN</span>
              <button type="button" onClick={() => setModalRole(null)} className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-slate-400 hover:text-white" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <h3 className="text-lg font-bold text-white">{modalRole}</h3>
            <div className="space-y-3">
              <input type="text" placeholder="Roll number / institutional ID" className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400" />
              <input type="password" placeholder="Password" className="w-full rounded-xl bg-white/[0.04] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400" />
            </div>
            <button type="button" onClick={() => { window.location.href = "/login"; }} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-all">Continue to {modalRole}</button>
          </div>
        </div>
      )}
    </div>
  );
}