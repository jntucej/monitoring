"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ArrowRight, Check, X, Lock, Unlock, QrCode, ScanLine,
  ChevronRight, Radio, EyeOff, AlertTriangle, ShieldCheck, Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { getDefaultRouteForRole } from "@/lib/route-helpers";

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


// Vercel-style shadow-as-border + elevation
const SHADOW_BORDER = "shadow-[0_0_0_1px_rgba(255,255,255,0.08)]";
const SHADOW_LIFT = "shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_4px_12px_rgba(0,0,0,0.4)]";

// Home CTA role labels → the actual role slug passed to /login?role=<slug>.
// Every value is a valid, console-backed role (see src/config/consoles.ts) so
// picking one lands on a real role dashboard, not an empty "Gate Monitor
// Console" shell.
const ROLE_LABEL: Record<string, string> = {
  student: "Student",
  faculty: "Faculty",
  hod: "HOD",
  operator: "Gate Operator",
  mess_incharge: "Mess In-Charge",
  caretaker: "Caretaker",
  principal: "Principal",
  dean: "Dean",
  admin: "Admin",
};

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
            Orchastrated campus...
          </h1>
          <p className="mt-6 max-w-lg text-[17px] text-text-muted leading-relaxed">
            {portal?.heroThesis ??
              "just. one living institutional engine. Every gate, classroom, hostel, and circular in sync"}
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
              // A <div> inside a <dl> must contain a <dt> then a <dd> (in order),
              // with no leading non-dl sibling — so the icon lives inside <dd>.
              return (
                <div key={s.label} className="flex items-baseline gap-2">
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="flex items-baseline gap-1.5">
                    <Icon className="w-3.5 h-3.5 shrink-0 text-text-muted self-center" />
                    <span className="text-xl font-semibold text-text-primary tabular-nums">{s.n}</span>
                    <span className="text-[11px] text-text-muted ml-1.5">{s.label}</span>
                  </dd>
                </div>
              );
            })}
            <div className="flex items-baseline gap-2 col-span-2 sm:col-span-1">
              <dt className="sr-only">lifecycle engine</dt>
              <dd className="flex items-center gap-2 text-[11px] text-text-muted">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 self-center" aria-hidden="true" />
                Lifecycle {pulse?.lifecycleEngineHealthy === false ? "degraded" : "active"}
              </dd>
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
                  {["2000+ disconnected heads", "Paper gate passes & manual registers", "Unverified WhatsApp circulars", "Hardcoded branches & thresholds", "Expired events cluttering calendars"].map((t) => (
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
              {[
                { label: "Student", role: "student" },
                { label: "Faculty", role: "faculty" },
                { label: "HOD", role: "hod" },
                { label: "Gate", role: "operator" },
                { label: "Mess", role: "mess_incharge" },
                { label: "Dean", role: "dean" },
                { label: "Caretaker", role: "caretaker" },
                { label: "Principal", role: "principal" },
                { label: "Admin", role: "admin" },
              ].map((r) => (
                <button key={r.role} type="button" onClick={() => setModalRole(r.role)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-border/60 text-[11px] font-semibold text-text-muted hover:bg-gray-100 hover:text-text-primary transition-all active:scale-[0.97]">
                  {r.label}<ChevronRight className="w-3 h-3 text-text-muted" />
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
              <span className="text-[11px] font-semibold tracking-wider text-text-muted">Campus Portal</span>
              <button type="button" onClick={() => setModalRole(null)} className="w-7 h-7 rounded-full bg-gray-200/70 flex items-center justify-center text-text-muted hover:text-text-primary" aria-label="Close"><X className="w-3.5 h-3.5" /></button>
            </div>
            <h3 className="text-base font-semibold text-text-primary">INSTITUTIONAL SIGN-IN</h3>
            <p className="text-[13px] text-text-muted">
              {modalRole === "Campus Portal"
                ? "Choose your role after signing in."
                : `Sign in as ${ROLE_LABEL[modalRole] ?? modalRole}`}
            </p>
            <div className="space-y-2.5">
              <input
                type="text"
                defaultValue={modalRole === "Campus Portal" ? "" : modalRole}
                placeholder="Role / Roll / email (pre-filled)"
                className="w-full rounded-xl bg-gray-100 border border-white/[0.1] px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-white/30"
              />
              <input type="password" placeholder="Password" className="w-full rounded-xl bg-gray-100 border border-white/[0.1] px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-white/30" />
            </div>
            <button type="button" onClick={() => {
              // modalRole is already a valid slug (or "Campus Portal" for the
              // generic entry). LoginForm does NOT read ?role= — the role comes
              // from the signed-in session. So we steer the post-login redirect
              // with ?next=<the role's default route>, which LoginForm honors
              // (it falls back to getDefaultRouteForRole when next is absent).
              // Pre-filling the identifier (the role slug) means the mock
              // login resolves that role's account, and ?next lands on the
              // matching dashboard instead of a bare "Gate Monitor Console".
              const base = "/login";
              if (modalRole === "Campus Portal") {
                window.location.href = base;
                return;
              }
              try {
                const defRoute = getDefaultRouteForRole(modalRole);
                window.location.href = `${base}?next=${encodeURIComponent(defRoute)}&role=${encodeURIComponent(modalRole)}`;
              } catch {
                window.location.href = `${base}?role=${encodeURIComponent(modalRole)}`;
              }
            }} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-[13px] font-semibold hover:bg-indigo-700 transition-all active:scale-[0.98]">Continue to Campus Portal</button>
          </div>
        </div>
      )}
    </div>
  );
}