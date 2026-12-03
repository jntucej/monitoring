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

// Vercel-style shadow-as-border + elevation
const SHADOW_BORDER = "shadow-[0_0_0_1px_rgba(255,255,255,0.08)]";
const SHADOW_LIFT = "shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_4px_12px_rgba(0,0,0,0.4)]";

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
    <div className="min-h-screen bg-bg-base text-text-muted font-sans antialiased selection:bg-indigo-500/30 selection:text-indigo-100 overflow-x-hidden relative">
      {/* NAV */}
      <header className="sticky top-0 z-40 bg-bg-base/80 backdrop-blur-xl border-b border-border">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo
              variant="mark"
              size="md"
              motion="reactive"
              showWordmark={false}
              fluid
              style={{ ["--blg-crest-w" as string]: "clamp(26px, 3.2vw, 32px)" }}
              className="shrink-0"
            />
            <span className="text-xs sm:text-sm font-bold tracking-tight text-text-primary whitespace-nowrap">JNTUHCEJ</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-[13px] text-text-muted">
            <button type="button" onClick={() => scrollTo("fracture")} className="hover:text-text-primary transition-colors">Architecture</button>
            <button type="button" onClick={() => scrollTo("policy-lab")} className="hover:text-text-primary transition-colors">Policy Lab</button>
            <button type="button" onClick={() => scrollTo("role-hubs")} className="hover:text-text-primary transition-colors">Roles</button>
            <button type="button" onClick={() => scrollTo("shield")} className="hover:text-text-primary transition-colors">Governance</button>
          </nav>
          <button
            type="button"
            onClick={() => setModalRole("Campus Portal")}
            className="px-3.5 py-1.5 rounded-full bg-indigo-600 text-white text-[12px] font-semibold hover:bg-indigo-700 transition-all active:scale-[0.97]"
          >
            Enter Portal
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-5 sm:px-6">
        {/* HERO */}
        <section className="pt-20 pb-14 sm:pt-28 sm:pb-20">
          <h1 className="text-[2.75rem] leading-[1.05] sm:text-6xl md:text-7xl font-semibold tracking-[-0.03em] text-text-primary max-w-2xl">
            The campus, orchestrated.
          </h1>
          <p className="mt-6 max-w-lg text-[17px] text-text-muted leading-relaxed">
            {portal?.heroThesis ??
              "One living institutional engine. Every gate, classroom, hostel, and circular in sync — no hardcoded rules."}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setModalRole("Campus Portal")}
              className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-indigo-600 text-white text-[13px] font-semibold hover:bg-indigo-700 transition-all active:scale-[0.97]"
            >
              {portal?.ctaPrimaryLabel ?? "Enter Campus Portal"}
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollTo("policy-lab")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-text-muted text-[13px] font-medium hover:text-text-primary transition-all active:scale-[0.97]"
            >
              See how it works
            </button>
          </div>

          <dl className="mt-14 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 max-w-2xl">
            {[
              { icon: Radio, n: pulse?.activeGates ?? "—", label: "gates online" },
              { icon: ShieldCheck, n: pulse?.activeRegulations ?? "—", label: "regulations" },
              { icon: Sparkles, n: pulse?.activeDepartments ?? "—", label: "departments" },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="flex items-baseline gap-2">
                  <Icon className="w-3.5 h-3.5 shrink-0 text-text-muted self-center" />
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <span className="text-xl font-semibold text-text-primary tabular-nums">{s.n}</span>
                    <span className="text-[11px] text-text-muted ml-1.5">{s.label}</span>
                  </dd>
                </div>
              );
            })}
            <div className="flex items-baseline gap-2 col-span-2 sm:col-span-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 self-center" />
              <dd className="text-[11px] text-text-muted">Lifecycle {pulse?.lifecycleEngineHealthy === false ? "degraded" : "active"}</dd>
            </div>
          </dl>
        </section>

        {/* FRACTURE */}
        <section id="fracture" className="py-14 sm:py-20 border-t border-border">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10">
            <div className="md:col-span-4">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">
                From scattered chaos to one system.
              </h2>
              <div className="mt-5 inline-flex p-0.5 rounded-full bg-gray-100 border border-border/60">
                <button type="button" onClick={() => setEraMode("legacy")}
                  className={`px-3.5 py-1 rounded-full text-[11px] font-semibold transition-all ${eraMode === "legacy" ? "bg-gray-200 text-rose-300" : "text-text-muted hover:text-text-muted"}`}>
                  Before
                </button>
                <button type="button" onClick={() => setEraMode("orchestrated")}
                  className={`px-3.5 py-1 rounded-full text-[11px] font-semibold transition-all ${eraMode === "orchestrated" ? "bg-gray-200 text-text-primary" : "text-text-muted hover:text-text-muted"}`}>
                  With Campus OS
                </button>
              </div>
            </div>
            <div className="md:col-span-8">
              {eraMode === "legacy" ? (
                <ul className="space-y-2.5 text-text-muted">
                  {["400+ disconnected pages", "Paper gate passes & manual registers", "Unverified WhatsApp circulars", "Hardcoded branches & thresholds", "Expired events cluttering calendars"].map((t) => (
                    <li key={t} className="flex items-start gap-2.5 text-[14px]"><X className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" /><span>{t}</span></li>
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[14px] text-text-muted">
                  {["4–5 high-context hubs per role", "1-click dynamic topology", "PDF-to-RAG auto-ingestion", "Versioned JSONB policy engine", "Auto-expiring lifecycles", "Two-person governance"].map((t) => (
                    <li key={t} className="flex items-start gap-2.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span>{t}</span></li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* POLICY LAB */}
        <section id="policy-lab" className="py-14 sm:py-20 border-t border-border">
          <div className="max-w-xl mb-10">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">Try the policy engine.</h2>
            <p className="mt-2.5 text-text-muted text-[14px] leading-relaxed">
              Switch regulations, move the slider, and watch hall-ticket locks recompute live — the same JSONB engine that runs in production.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className={`lg:col-span-5 rounded-2xl surface-card ${SHADOW_BORDER} p-5 flex flex-col gap-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-text-muted">Regulation</span>
                <div className="inline-flex p-0.5 rounded-full bg-gray-100 border border-border/60">
                  {Object.values(livePresets).map((p) => (
                    <button key={p.code} type="button" onClick={() => setRegKey(p.code)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${regKey === p.code ? "bg-indigo-600 text-white" : "text-text-muted hover:text-text-primary"}`}>
                      {p.code}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between mb-2.5">
                  <span className="text-[13px] text-text-muted">Base attendance</span>
                  <span className="text-xl font-semibold text-text-primary tabular-nums">{baseAttendance}%</span>
                </div>
                <input type="range" min={55} max={95} value={baseAttendance} onChange={(e) => setBaseAttendance(Number(e.target.value))}
                  className="w-full accent-white cursor-pointer" />
                <div className="flex justify-between text-[10px] text-text-muted mt-1.5 tabular-nums">
                  <span>55</span><span>Floor {policy.condonationMinPct}</span><span>Eligible {policy.eligibleMinPct}</span><span>95</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => setIncludeMidTerm((v) => !v)}
                  className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] ${includeMidTerm ? "bg-gray-200/70 border-white/[0.12]" : "border-border/60 text-text-muted"}`}>
                  <div className="flex items-center justify-between text-[11px] font-semibold"><span>Mid-term</span><span>{includeMidTerm ? "ON" : "OFF"}</span></div>
                  <div className="text-[10px] text-text-muted mt-0.5">{policy.midTermCreditPeriods > 0 ? `+${policy.midTermCreditPeriods} periods` : "N/A"}</div>
                </button>
                <button type="button" onClick={() => setCacCleared((v) => !v)}
                  className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] ${cacCleared ? "bg-emerald-500/10 border-emerald-500/25" : "border-border/60 text-text-muted"}`}>
                  <div className="flex items-center justify-between text-[11px] font-semibold"><span>CAC</span><span>{cacCleared ? "OK" : "—"}</span></div>
                  <div className="text-[10px] text-text-muted mt-0.5">condonation</div>
                </button>
              </div>
              <pre className="rounded-xl bg-gray-50 border border-border p-3.5 overflow-x-auto text-[10px] leading-relaxed text-text-muted font-mono">{jsonPreview}</pre>
            </div>

            <div className={`lg:col-span-7 rounded-2xl surface-card ${SHADOW_BORDER} p-5 sm:p-7 flex flex-col justify-between gap-5`}>
              <div>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-border/60">
                  <div>
                    <div className="text-[13px] text-text-muted">Verdict</div>
                    <div className="text-4xl font-semibold text-text-primary tabular-nums mt-0.5">
                      {result.eff}%
                      <span className="text-[13px] font-normal text-text-muted ml-2">({baseAttendance} + {result.bonus})</span>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    result.status === "ELIGIBLE" || result.status === "CONDONATION_APPROVED"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : result.status === "CONDONATION_REQUIRED"
                      ? "bg-amber-500/15 text-amber-300"
                      : "bg-rose-500/15 text-rose-300"
                  }`}>
                    {result.status.replaceAll("_", " ")}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-5">
                  <div className="rounded-xl border border-border/60 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-text-muted">{result.locked ? <Lock className="w-3.5 h-3.5 text-rose-400" /> : <Unlock className="w-3.5 h-3.5 text-emerald-400" />}Hall ticket</div>
                    <div className={`text-base font-semibold mt-1 ${result.locked ? "text-rose-300" : "text-emerald-300"}`}>{result.locked ? "Locked" : "Unlocked"}</div>
                  </div>
                  <div className="rounded-xl border border-border/60 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-text-muted"><AlertTriangle className={`w-3.5 h-3.5 ${result.forfeit ? "text-rose-400" : "text-text-muted"}`} />CIE marks</div>
                    <div className={`text-base font-semibold mt-1 ${result.forfeit ? "text-rose-300" : "text-text-primary"}`}>{result.forfeit ? "Forfeited" : "Preserved"}</div>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-gray-100 border border-border/60 p-3.5 flex items-center justify-between gap-4">
                  <span className="text-[13px] text-text-muted">{result.bunks.type === "SAFE_BUNKS" ? "Safe bunks left" : "Classes needed"}</span>
                  <span className="text-2xl font-semibold text-text-primary tabular-nums">{result.bunks.count}</span>
                </div>
              </div>
              <div className="text-[10px] text-text-muted flex items-center justify-between pt-3 border-t border-border/50">
                <span>{policy.approvalChain.join(" → ")}</span>
                <span className="text-text-muted font-medium">Dry-run ready</span>
              </div>
            </div>
          </div>
        </section>

        {/* ROLE HUBS */}
        <section id="role-hubs" className="py-14 sm:py-20 border-t border-border">
          <div className="max-w-xl mb-8">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">Six roles. One OS.</h2>
            <p className="mt-2.5 text-text-muted text-[14px] leading-relaxed">
              Each role gets a focused hub that adapts to live presence, persona, and state.
            </p>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-6">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-gray-100 border border-border/60">
              {ROLE_TABS.map((t) => (
                <button key={t.id} type="button" onClick={() => setActiveRole(t.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${activeRole === t.id ? "bg-indigo-600 text-white" : "text-text-muted hover:text-text-primary"}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className={`rounded-2xl surface-card ${SHADOW_BORDER} p-5 sm:p-7 min-h-[320px]`}>
            {activeRole === "student" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <span className="text-[13px] font-semibold text-text-primary">Student hub</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex p-0.5 rounded-full bg-gray-100 border border-border/60 text-[11px]">
                      <button type="button" onClick={() => setPersona("hosteller")} className={`px-2.5 py-0.5 rounded-full font-semibold transition-all ${persona === "hosteller" ? "bg-gray-300/70 text-text-primary" : "text-text-muted"}`}>Hosteller</button>
                      <button type="button" onClick={() => setPersona("day_scholar")} className={`px-2.5 py-0.5 rounded-full font-semibold transition-all ${persona === "day_scholar" ? "bg-gray-300/70 text-text-primary" : "text-text-muted"}`}>Day</button>
                    </div>
                    <div className="inline-flex p-0.5 rounded-full bg-gray-100 border border-border/60 text-[11px]">
                      <button type="button" onClick={() => setPresence("INSIDE")} className={`px-2.5 py-0.5 rounded-full font-semibold transition-all ${presence === "INSIDE" ? "bg-emerald-500/20 text-emerald-300" : "text-text-muted"}`}>In</button>
                      <button type="button" onClick={() => setPresence("OUTSIDE")} className={`px-2.5 py-0.5 rounded-full font-semibold transition-all ${presence === "OUTSIDE" ? "bg-amber-500/20 text-amber-300" : "text-text-muted"}`}>Out</button>
                    </div>
                  </div>
                </div>
                {presence === "OUTSIDE" ? (
                  <div className="rounded-xl bg-amber-500/[0.08] border border-amber-500/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <QrCode className="w-5 h-5 text-amber-400" />
                      <div><div className="text-[10px] font-bold tracking-wider text-amber-400">ACTIVE GATE PASS</div><div className="text-[13px] font-semibold text-text-primary mt-0.5">Pass #CEJ-2048 · 1h 42m left</div></div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-gray-200 text-[11px] font-semibold text-text-primary">Show ID</span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div><div className="text-[10px] font-bold tracking-wider text-emerald-400">ON CAMPUS · NEXT 18m</div><div className="text-[13px] font-semibold text-text-primary mt-0.5">Automata Theory · IT-302</div></div>
                    <span className="px-2.5 py-1 rounded-full bg-gray-200 text-[11px] font-semibold text-text-primary">Request pass</span>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  {[{ l: "Present", v: "88/110", t: "text-emerald-300" }, { l: "Missed", v: "18", t: "text-rose-300" }, { l: "Work", v: "11/14", t: "text-text-muted" }].map((s) => (
                    <div key={s.l} className="rounded-xl border border-border/60 p-3.5">
                      <div className={`text-xl font-semibold tabular-nums ${s.t}`}>{s.v}</div>
                      <div className="text-[10px] text-text-muted mt-0.5">{s.l}</div>
                    </div>
                  ))}
                </div>
                {persona === "hosteller" ? (
                  <div className="rounded-xl border border-border/60 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div><div className="text-[11px] font-semibold text-text-muted">Hostel & mess</div><div className="text-[11px] text-text-muted mt-0.5">Dinner ready · Rebate · Visit QR</div></div>
                    <span className="px-2 py-0.5 rounded-full bg-gray-200/70 text-[10px] font-semibold text-text-muted">Boys 1</span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border/60 p-3 flex items-center gap-2 text-[11px] text-text-muted">
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />Hostel widgets hidden for day scholars.
                  </div>
                )}
              </div>
            )}
            {activeRole === "faculty" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <span className="text-[13px] font-semibold text-text-primary">Faculty & HOD</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">Live</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  {[{ l: "Present", v: "56/64", t: "text-emerald-300" }, { l: "Absent", v: "5", t: "text-rose-300" }, { l: "OD", v: "3", t: "text-amber-300" }].map((s) => (
                    <div key={s.l} className="rounded-xl border border-border/60 p-3.5"><div className={`text-xl font-semibold tabular-nums ${s.t}`}>{s.v}</div><div className="text-[10px] text-text-muted mt-0.5">{s.l}</div></div>
                  ))}
                </div>
              </div>
            )}
            {activeRole === "hostel" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <span className="text-[13px] font-semibold text-text-primary">Hostel & mess</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200/70 text-text-muted text-[10px] font-semibold">SLA 94%</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  {[
                    { c: "Pending", items: ["Overnight pass", "Rebate · 4d"] },
                    { c: "Active", items: ["RO filter · BH-1", "Transfer"] },
                    { c: "Escalated", items: ["Curfew exception"] },
                    { c: "Done", items: ["Medical leave", "Electrical · GH-1"] },
                  ].map((lane) => (
                    <div key={lane.c} className="rounded-xl border border-border/60 p-3 space-y-2">
                      <div className="font-semibold text-text-primary">{lane.c}</div>
                      {lane.items.map((i) => <div key={i} className="p-2 rounded-lg bg-gray-100 text-text-muted">{i}</div>)}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {activeRole === "gate" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <div className="flex items-center gap-2.5">
                    <ScanLine className="w-4 h-4 text-emerald-400" />
                    <div><div className="text-[13px] font-bold text-text-primary">Main North Gate</div><div className="text-[10px] text-text-muted">3-zone kiosk</div></div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />Live</span>
                </div>
                <div className="rounded-xl bg-gray-50 border border-border p-6 text-center space-y-3.5">
                  <div className="text-[11px] tracking-[0.14em] text-text-muted">{gateFeedback}</div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button type="button" onClick={() => setGateFeedback("SCAN IN · 25JJ5A1203 · In")} className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/30 transition-all active:scale-[0.97]">Scan in</button>
                    <button type="button" onClick={() => setGateFeedback("SCAN OUT · #CEJ-2048 · Out")} className="px-4 py-2 rounded-xl bg-gray-200/70 border border-white/[0.1] text-text-primary text-[11px] font-bold hover:bg-gray-300/70 transition-all active:scale-[0.97]">Scan out</button>
                    <button type="button" onClick={() => setGateFeedback("Manual · audit logged")} className="px-4 py-2 rounded-xl border border-border/60 text-text-muted text-[11px] font-bold hover:text-text-primary transition-all active:scale-[0.97]">Manual</button>
                  </div>
                </div>
              </div>
            )}
            {activeRole === "exam" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <span className="text-[13px] font-semibold text-text-primary">Exam branch & OIE</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 text-[10px] font-semibold">Two-person</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-[11px]">
                  {[
                    { s: "UPCOMING", d: "Tickets issued" },
                    { s: "LIVE", d: "Biometric · 412/420" },
                    { s: "DONE", d: "Auto-locked" },
                    { s: "ARCHIVED", d: "RAG removed" },
                  ].map((x, i) => (
                    <div key={x.s} className={`rounded-xl p-3.5 border ${i === 1 ? "bg-gray-200/70 border-white/[0.12] text-text-primary" : "border-border/60 text-text-muted"}`}>
                      <div className="font-bold tracking-wider text-[10px]">{x.s}</div>
                      <div className="mt-1 leading-relaxed">{x.d}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {activeRole === "principal" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-border/60">
                  <span className="text-[13px] font-semibold text-text-primary">Principal</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-text-muted text-[10px] font-semibold">Owner lift</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl border border-border/60 p-3.5"><div className="text-[10px] text-text-muted">Inside</div><div className="text-xl font-semibold text-text-primary tabular-nums mt-0.5">318</div><div className="text-[10px] text-emerald-400 mt-0.5">Boys 1</div></div>
                  <div className="rounded-xl border border-border/60 p-3.5"><div className="text-[10px] text-text-muted">Outside</div><div className="text-xl font-semibold text-amber-300 tabular-nums mt-0.5">24</div><div className="text-[10px] text-text-muted mt-0.5">Re-entry</div></div>
                  <div className="rounded-xl bg-rose-500/[0.08] border border-rose-500/20 p-3.5"><div className="text-[10px] text-rose-300">423 blocked</div><div className="text-xl font-semibold text-text-primary tabular-nums mt-0.5">{blocked}</div><button type="button" onClick={() => setBlocked((n) => n + 1)} className="mt-0.5 text-[10px] font-semibold text-rose-300 underline underline-offset-2 hover:text-text-primary">+1</button></div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SHIELD */}
        <section id="shield" className="py-14 sm:py-20 border-t border-border">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary mb-8 max-w-md">Trust, enforced in code.</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-6">
            {[
              { id: "lockdown", icon: Lock, title: "Scoped lockdowns", tag: "423", body: "Target one student, class, block, or gate with directional IN/OUT while others move freely." },
              { id: "quorum", icon: ShieldCheck, title: "Two-person quorum", tag: "StepUp", body: "Publishing, lifts, and RBAC edits need distinct drafter and approver with a dry-run preview." },
              { id: "agent", icon: Sparkles, title: "Policy-aware agent", tag: "RBAC", body: "Answers only from role-filtered circulars with citations — expired notices tombstone." },
            ].map((c) => {
              const Icon = c.icon;
              const sel = activeShield === c.id;
              return (
                <button key={c.id} type="button" onClick={() => setActiveShield(c.id)} className="text-left group">
                  <div className="flex items-center gap-2 mb-2.5">
                    <Icon className={`w-4 h-4 ${sel ? "text-text-primary" : "text-text-muted group-hover:text-text-muted"}`} />
                    <span className="text-[10px] font-semibold tracking-wider text-text-muted">{c.tag}</span>
                  </div>
                  <h3 className="text-[14px] font-semibold text-text-primary">{c.title}</h3>
                  <p className="mt-1.5 text-[13px] text-text-muted leading-relaxed">{c.body}</p>
                </button>
              );
            })}
          </div>
          {gov && (
            <p className="mt-7 text-[11px] text-text-muted tabular-nums">
              GPS {gov.gpsMaxAccuracyMeters}m · audit {gov.retentionHotAuditDays}d · R2 {gov.retentionColdR2Years}y
            </p>
          )}
        </section>

        {/* CTA */}
        <section className="py-14 sm:py-20 border-t border-border">
          <div className="max-w-md">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">Step into your hub.</h2>
            <p className="mt-2 text-text-muted text-[14px]">Pick your role to authenticate.</p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {["Student", "Parent", "Faculty & HOD", "Hostel", "Gate", "Exam", "Principal"].map((r) => (
                <button key={r} type="button" onClick={() => setModalRole(r)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-border/60 text-[11px] font-semibold text-text-muted hover:bg-gray-100 hover:text-text-primary transition-all active:scale-[0.97]">
                  {r}<ChevronRight className="w-3 h-3 text-text-muted" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border py-12 flex flex-col items-center gap-3">
        <BrandLogo variant="lockup" size="lg" motion="static" className="opacity-95 scale-110" />
        <div className="text-center text-xs text-text-muted">JNTUHCEJ Campus OS · Jagtial, Telangana 505501</div>
      </footer>

      {modalRole && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setModalRole(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-[#111] border border-white/[0.1] p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-text-muted">INSTITUTIONAL SIGN-IN</span>
              <button type="button" onClick={() => setModalRole(null)} className="w-7 h-7 rounded-full bg-gray-200/70 flex items-center justify-center text-text-muted hover:text-text-primary" aria-label="Close"><X className="w-3.5 h-3.5" /></button>
            </div>
            <h3 className="text-base font-semibold text-text-primary">{modalRole}</h3>
            <div className="space-y-2.5">
              <input type="text" placeholder="Roll number / ID" className="w-full rounded-xl bg-gray-100 border border-white/[0.1] px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-white/30" />
              <input type="password" placeholder="Password" className="w-full rounded-xl bg-gray-100 border border-white/[0.1] px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-white/30" />
            </div>
            <button type="button" onClick={() => { window.location.href = "/login"; }} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-[13px] font-semibold hover:bg-indigo-700 transition-all active:scale-[0.98]">Continue to {modalRole}</button>
          </div>
        </div>
      )}
    </div>
  );
}