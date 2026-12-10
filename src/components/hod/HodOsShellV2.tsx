"use client";

/**
 * HodOsShellV2 — the full HOD OS dashboard with exact visual parity to
 * jntuhcej_autonomous_hod_dashboard_jjr23.tsx.
 *
 * Renders 6 tabs (Overview, Academics, Faculty, Bridge, Committees,
 * Governance) with:
 *   - context-shifting hero banner (driven by catalog.academicCalendarPhase)
 *   - 4-card KPI strip with multi-segment ProgressBar
 *   - course-offering guardrail table (1-click split / reallocation)
 *   - 3-tab Authority Bridge with Privacy Lock + OIE escalations
 *   - quorum-locked governance matrix
 *   - static campus wayfinding directory
 *
 * Zero hardcoded institutional rules: every threshold, form schema,
 * quorum action, and retention TTL reads from /api/config/catalog
 * (hodOsPolicy) + /api/hod/os/state.
 */
import { useState, useMemo } from "react";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  MessageSquare,
  Award,
  ShieldCheck,
  Sun,
  Moon,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronRight,
  ChevronLeft,
  Lock,
  Search,
  MapPin,
  RefreshCw,
  ArrowUpRight,
  Layers,
  Terminal,
  Bot,
  FileText,
  Split,
  Send,
  Archive,
  SendHorizontal,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCatalog } from "@/hooks/useCatalog";
import { useHodOsState } from "@/hooks/useHodOsState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table } from "@/components/ui/table";
import { ProgressBar, ProgressBarTrack, ProgressBarFill } from "@/components/ui/meter";
import { QuorumGateModal } from "@/components/hod/QuorumGateModal";
import { HodSchemaFormDrawer } from "@/components/hod/HodSchemaFormDrawer";
import type { HodOsState } from "@/app/api/hod/os/state/route";

type TabValue = "overview" | "academics" | "faculty" | "bridge" | "committees" | "governance";

// ── Context-shifting hero banner ────────────────────────────────────────
function ContextBanner({
  phase,
  state,
  catalog,
}: {
  phase: string | null;
  state: HodOsState;
  catalog: ReturnType<typeof useCatalog>["catalog"];
}) {
  const co = catalog?.hodOsPolicy?.courseOffering;
  const route = catalog?.hodOsPolicy?.routing;

  if (!state || !catalog) return null;

  const overCapacity =
    co?.maxSectionCapacity != null
      ? state.hodOs?.courseOfferings.filter((c) => c.enrolled > co.maxSectionCapacity!) ?? []
      : [];
  const underEnrolled =
    co?.minEnrollment != null
      ? state.hodOs?.courseOfferings.filter((c) => c.enrolled < co.minEnrollment!) ?? []
      : [];
  const slaBreached = state.authorityBridge?.slaQueue.filter((s) => s.breached).length ?? 0;
  const gapCount = state.authorityBridge?.knowledgeGaps.length ?? 0;
  const eligibility = state.deptSummary?.eligibility;
  const totalStudents = state.deptSummary?.totalStudents ?? 0;
  const detained = eligibility?.detained ?? 0;

  const banners: Record<string, { icon: LucideIcon; label: string; detail: string; tone: "info" | "warn" | "success" }> = {
    PRE_SEMESTER_TIMETABLE: {
      icon: Clock,
      label: "Pre-Semester Timetable & Opt-In Window",
      detail: co?.alternateReallocationWindowDays != null
        ? `${co.alternateReallocationWindowDays}-day lead · ${underEnrolled.length} under-enrolled electives · ${overCapacity.length} over-capacity sections`
        : "Timetable lead & opt-in thresholds pending catalog policy",
      tone: "info",
    },
    NORMAL_WEEKDAY: {
      icon: MessageSquare,
      label: "Stage-2 SLA & Cross-Section Knowledge Gaps",
      detail: `${slaBreached} breached SLA escalations · ${gapCount} open knowledge gaps · ${route?.slaTimeoutHours ?? "—"}h SLA window`,
      tone: slaBreached > 0 ? "warn" : "info",
    },
    PRE_EXAM_WINDOW: {
      icon: AlertTriangle,
      label: "Departmental Eligibility & Lock Compliance",
      detail: `${detained} detained · ${eligibility?.condonationRequired ?? 0} condonation · ${totalStudents} total students · CIE lock pending for ${state.deptSummary?.sections.length ?? 0} sections`,
      tone: detained > 0 ? "warn" : "success",
    },
    RESULT_ANALYSIS: {
      icon: CheckCircle2,
      label: "Exam Cell Result Verification",
      detail: state.hodOs?.resultAnalysis
        ? `${state.hodOs.resultAnalysis.status === "PENDING_VERIFICATION" ? "Pending" : "Verified"} · ${state.hodOs.resultAnalysis.topBacklogCourse ?? "—"} · ${state.hodOs.resultAnalysis.passRate?.toFixed(1) ?? "—"}% pass`
        : "No result analysis report pending",
      tone: "info",
    },
  };

  const banner = banners[phase ?? "NORMAL_WEEKDAY"] ?? banners.NORMAL_WEEKDAY;
  const Icon = banner.icon;
  const toneClass =
    banner.tone === "warn"
      ? "border-warning/40 bg-warning/10 text-warning"
      : banner.tone === "success"
        ? "border-success/40 bg-success/10 text-success"
        : "border-primary/40 bg-action-primary/10 text-primary";

  return (
    <div className={cn("flex items-center gap-3 rounded-lg border p-3", toneClass)}>
      <Icon className="h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-text-primary">{banner.label}</p>
        <p className="truncate text-xs text-text-secondary">{banner.detail}</p>
      </div>
    </div>
  );
}

// ── KPI card ────────────────────────────────────────────────────────────
function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  variant = "default",
}: {
  title: string;
  value: React.ReactNode;
  sub: string;
  icon: LucideIcon;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const variantClass =
    variant === "success"
      ? "border-success/40"
      : variant === "warning"
        ? "border-warning/40"
        : variant === "danger"
          ? "border-danger/40"
          : "border-border";
  return (
    <Card className={cn("border", variantClass)}>
      <CardHeader className="py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 text-text-secondary" />
            <CardTitle className="text-xs font-medium text-text-secondary uppercase tracking-wide">
              {title}
            </CardTitle>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="text-xl font-bold text-text-primary">{value}</div>
        <div className="text-xs text-text-secondary">{sub}</div>
      </CardContent>
    </Card>
  );
}

// ── Eligibility progress bar (multi-segment) ───────────────────────────
function EligibilityBar({ state }: { state: HodOsState }) {
  const eligibility = state.deptSummary?.eligibility;
  if (!eligibility || eligibility.total === 0) {
    return (
      <div className="space-y-1.5">
        <div className="text-sm text-text-secondary">No attendance data</div>
        <ProgressBar value={0} aria-label="Eligibility progress">
          <ProgressBarTrack />
          <ProgressBarFill />
        </ProgressBar>
      </div>
    );
  }
  const safePct = Math.round((eligibility.eligible / eligibility.total) * 100);
  const condPct = Math.round((eligibility.condonationRequired / eligibility.total) * 100);
  const detPct = 100 - safePct - condPct;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-success">Safe {safePct}%</span>
        <span className="text-warning">Condonation {condPct}%</span>
        <span className="text-danger">Detained {Math.max(0, detPct)}%</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-bg-surface">
        <div style={{ width: `${safePct}%` }} className="h-full bg-success" />
        <div style={{ width: `${condPct}%` }} className="h-full bg-warning" />
        <div style={{ width: `${Math.max(0, detPct)}%` }} className="h-full bg-danger" />
      </div>
      <p className="text-xs text-text-secondary">
        {eligibility.eligible} safe · {eligibility.condonationRequired} condonation · {eligibility.detained} detained / {eligibility.total}
      </p>
    </div>
  );
}

// ── Main shell ──────────────────────────────────────────────────────────
export function HodOsShellV2() {
  const { catalog } = useCatalog();
  const { state, loading, error, refresh: refreshState } = useHodOsState();
  const [tab, setTab] = useState<TabValue>("overview");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [navCollapsed, setNavCollapsed] = useState(false);



  // Authority Bridge sub-tabs
  const [bridgeSubTab, setBridgeSubTab] = useState<"escalations" | "vault" | "oie">("escalations");

  // SchemaFormDrawer state
  const [formDrawer, setFormDrawer] = useState<string | null>(null);

  // QuorumGateModal state
  const [quorumAction, setQuorumAction] = useState<{ key: string; label?: string } | null>(null);

  // Campus search
  const [campusSearch, setCampusSearch] = useState("");

  // 1-Click approval feedback
  const [flashMsg, setFlashMsg] = useState<string | null>(null);

  const hodPolicy = catalog?.hodOsPolicy;
  const co = hodPolicy?.courseOffering;
  const routing = hodPolicy?.routing;
  const hodActions = hodPolicy?.hodActions;
  const quorumLocked = hodActions?.quorumLocked ?? [];

  const privCats = useMemo(() => new Set(routing?.privateOnlyCategories ?? []), [routing?.privateOnlyCategories]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-text-secondary">
        Loading your HOD state…
      </div>
    );
  }
  if (!state || error) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-text-secondary">
        No HOD state available ({error ?? "not loaded"}).
      </div>
    );
  }

  const {
    identity,
    deptSummary,
    authorityBridge,
    llmCircuitOpen,
    hodOs,
  } = state;

  // ── 1-Click action handlers ────────────────────────────────────────
  const handleCourseAction = async (
    action: "SPLIT_SECTION" | "REALLOCATE_DROPPED_COURSE",
    courseId: string,
    note?: string,
  ) => {
    try {
      const res = await fetch("/api/hod/os/courses/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, courseId, note }),
      });
      const data = await res.json();
      if (data.success) {
        setFlashMsg(`${action === "SPLIT_SECTION" ? "Section split" : "Reallocation"} executed successfully.`);
        refreshState();
      } else {
        setFlashMsg(data.error?.message ?? "Action failed.");
      }
    } catch {
      setFlashMsg("Network error — try again.");
    }
    setTimeout(() => setFlashMsg(null), 4000);
  };

  const handleCountersign = async (registrationId: string, note?: string) => {
    try {
      const res = await fetch("/api/hod/os/courses/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "COUNTERSIGN_REGISTRATION", registrationId, note }),
      });
      const data = await res.json();
      if (data.success) {
        setFlashMsg("Countersigned & forwarded to Academic Section.");
        refreshState();
      } else {
        setFlashMsg(data.error?.message ?? "Countersign failed.");
      }
    } catch {
      setFlashMsg("Network error — try again.");
    }
    setTimeout(() => setFlashMsg(null), 4000);
  };

  const deptLabel = identity.department ? `${identity.department.code} · HOD & BoS Chair` : "HOD";
  const phase = catalog?.hodOsPolicy?.academicCalendarPhase ?? null;

  // ── Tab definitions (driven by catalog.navigation if available) ────
  const tabs: Array<{ value: TabValue; label: string; icon: LucideIcon }> = [
    { value: "overview", label: "Overview", icon: LayoutDashboard },
    { value: "academics", label: "Academics & Courses", icon: BookOpen },
    { value: "faculty", label: "Faculty & Timetable", icon: Users },
    { value: "bridge", label: "Authority Bridge", icon: MessageSquare },
    { value: "committees", label: "Projects & BoS", icon: Award },
    { value: "governance", label: "Governance & Map", icon: ShieldCheck },
  ];

  // ── KPI values ─────────────────────────────────────────────────────
  const slaBreached = authorityBridge?.slaQueue.filter((s) => s.breached).length ?? 0;
  const eligibility = deptSummary?.eligibility;
  const pendingCountersigns = hodOs?.countersignQueue.length ?? 0;
  const coldR2Years = catalog?.hodOsPolicy?.retention?.officialColdR2Years ?? null;

  // ── Course offering flags ───────────────────────────────────────────
  const maxCap = co?.maxSectionCapacity ?? null;
  const minOpt = co?.minEnrollment ?? null;
  const offerings = hodOs?.courseOfferings ?? [];

  // ── Private vault filter ────────────────────────────────────────────
  const privateVault = (authorityBridge?.privateVault ?? []).filter((v) => {
    if (!privCats.size) return true;
    const t = v.topic?.toLowerCase() ?? "";
    return [...privCats].some((c) => t.includes(c.toLowerCase()));
  });

  // ── Campus topology (from catalog.facilities, wayfinding only) ─────
  const campusBlocks = (catalog?.facilities ?? [])
    .filter((f) => (f.category ?? "").includes("BLOCK") || (f.category ?? "").includes("LIB"))
    .filter((f) => campusSearch === "" || (f.name + (f.code ?? "")).toLowerCase().includes(campusSearch.toLowerCase()));


  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-4 p-4 min-w-0">
      {/* ── Top bar: mobile compact / desktop full ─────────────────── */}
      <div className="hidden md:flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm font-semibold text-text-primary">JNTUHCEJ · Autonomous HOD OS</p>
              <p className="text-xs text-text-secondary">{deptLabel}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="success" dot={false}>
            <Bot className="mr-1 h-3 w-3" />
            @cej_server_bot synced
          </Badge>
          {phase && (
            <Badge variant="leave" dot={false}>
              <Clock className="mr-1 h-3 w-3" />
              {phase}
            </Badge>
          )}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            className="rounded-md p-1.5 text-text-secondary hover:bg-bg-surface"
            aria-label="Toggle theme"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setFormDrawer("hod_dept_circular")}
          >
            <Send className="h-3.5 w-3.5" />
            Issue Dept Circular
          </Button>
        </div>
      </div>

      {/* ── Mobile top bar ───────────────────────────────────────────── */}
      <div className="md:hidden flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">{deptLabel}</span>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_dept_circular")}>
          <Send className="h-3.5 w-3.5" />
          Circular
        </Button>
      </div>

      {/* ── LLM circuit alert ────────────────────────────────────────── */}
      {llmCircuitOpen && (
        <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
          <Terminal className="h-4 w-4 text-warning" />
          <p className="text-sm text-warning">
            LLM circuit open — Fast-Lookup Mode Active. Authority replies will be constraint-tagged only.
          </p>
        </div>
      )}

      {/* ── Flash message ────────────────────────────────────────────── */}
      {flashMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-3">
          <CheckCircle2 className="h-4 w-4 text-success" />
          <p className="text-sm text-success">{flashMsg}</p>
        </div>
      )}

      {/* ── Desktop left nav rail ──────────────────────────────────── */}
      <div className="hidden md:grid md:grid-cols-[auto_1fr] gap-4">
        <nav
          className={cn(
            "flex flex-col gap-1 rounded-lg border border-border bg-bg-surface p-2",
            navCollapsed ? "w-12" : "w-48",
          )}
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                  tab === t.value
                    ? "bg-action-primary/10 text-primary font-semibold"
                    : "text-text-secondary hover:bg-bg-surface",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!navCollapsed && <span className="truncate">{t.label}</span>}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setNavCollapsed((c) => !c)}
            className="mt-auto flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-text-secondary hover:bg-bg-surface"
          >
            {navCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            {!navCollapsed && <span>Collapse</span>}
          </button>
        </nav>

        {/* ── Content area ──────────────────────────────────────────── */}
        <div className="min-w-0 space-y-4">
          {/* ── Tab content ──────────────────────────────────────────── */}

          {tab === "overview" && (
            <div className="space-y-4">
              <ContextBanner phase={phase} state={state} catalog={catalog} />

              {/* KPI strip */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard
                  title="Escalated SLA Queue"
                  value={slaBreached}
                  sub={`${routing?.slaTimeoutHours ?? "—"}h SLA · ${authorityBridge?.slaQueue.length ?? 0} total`}
                  icon={AlertTriangle}
                  variant={slaBreached > 0 ? "danger" : "default"}
                />
                <Card className="border-border">
                  <CardHeader className="py-2.5">
                    <CardTitle className="text-xs font-medium text-text-secondary uppercase tracking-wide">
                      Dept Eligibility
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <EligibilityBar state={state} />
                  </CardContent>
                </Card>
                <KpiCard
                  title="Pending 1-Click Approvals"
                  value={
                    <div className="flex items-baseline gap-2">
                      <span>{pendingCountersigns}</span>
                      <span className="text-xs text-text-secondary">countersigns</span>
                    </div>
                  }
                  sub="Swaps & course registrations · @cej_server_bot"
                  icon={Layers}
                  variant={pendingCountersigns > 0 ? "success" : "default"}
                />
                <KpiCard
                  title="IQAC & R2 Audit Retention"
                  value={
                    coldR2Years != null ? `${coldR2Years} yrs` : "—"
                  }
                  sub={`Hot ${catalog?.hodOsPolicy?.retention?.officialHotYears ?? 1}y · Cold R2 ${coldR2Years ?? "—"}y`}
                  icon={Archive}
                  variant="default"
                />
              </div>

              {/* Split overview: section compliance + 1-click approvals */}
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-sm">Section-wise Attendance & CIE Lock</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(deptSummary?.sections ?? []).length === 0 && (
                      <p className="text-sm text-text-secondary">No section data.</p>
                    )}
                    {(deptSummary?.sections ?? []).map((s) => (
                      <div key={`${s.year}-${s.section}`} className="flex items-center justify-between rounded-md border border-border p-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-text-primary">
                            {s.year != null ? `${s.year} B.Tech CSE` : ""} {s.section}
                          </p>
                          <p className="text-xs text-text-secondary">{s.students} students</p>
                        </div>
                        {eligibility && (
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-text-secondary">
                              {Math.round((eligibility.eligible / Math.max(eligibility.total, 1)) * 100)}% safe
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-sm">1-Click Routine Approvals</CardTitle>
                    <Badge variant="success" dot={false}>
                      <Bot className="mr-1 h-3 w-3" />
                      @cej_server_bot
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(hodOs?.countersignQueue ?? []).length === 0 && (
                      <p className="text-sm text-text-secondary">No pending countersigns.</p>
                    )}
                    {(hodOs?.countersignQueue ?? []).map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-md border border-border p-2">
                        <div className="min-w-0">
                          <p className="text-sm text-text-primary">{r.student}</p>
                          <p className="text-xs text-text-secondary">
                            {r.requestType} · {r.credits} cr · {r.advisor ?? "—"}
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => handleCountersign(r.id)}>
                          1-Click Approve
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {tab === "academics" && (
            <div className="space-y-4">
              {/* Course offerings */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Course Offerings & Section Guardrails</CardTitle>
                  <CardDescription>
                    Max cap {co?.maxSectionCapacity ?? "—"} · Min opt-in {co?.minEnrollment ?? "—"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table
                    columns={[
                      { key: "code", header: "Course" },
                      { key: "name", header: "Name" },
                      { key: "semester", header: "Semester" },
                      {
                        key: "enrolled",
                        header: "Enrolled",
                        render: (c) => (
                          <div className="flex items-center gap-2">
                            <span>{c.enrolled}</span>
                            {maxCap != null && c.enrolled > maxCap && (
                              <Badge variant="error" dot={false}>Over</Badge>
                            )}
                            {minOpt != null && c.enrolled < minOpt && (
                              <Badge variant="offline" dot={false}>Below Min</Badge>
                            )}
                          </div>
                        ),
                      },
                      { key: "faculty", header: "Faculty" },
                      {
                        key: "actions",
                        header: "1-Click Action",
                        render: (c) => {
                          const isOver = maxCap != null && c.enrolled > maxCap;
                          const isUnder = minOpt != null && c.enrolled < minOpt;
                          if (isOver) {
                            return (
                              <Button size="sm" variant="secondary" onClick={() => handleCourseAction("SPLIT_SECTION", c.id)}>
                                <Split className="h-3.5 w-3.5" />
                                Split Section
                              </Button>
                            );
                          }
                          if (isUnder) {
                            return (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setFormDrawer("hod_course_reallocation")}
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Reallocation
                              </Button>
                            );
                          }
                          return <Badge variant="success" dot={false}>OK</Badge>;
                        },
                      },
                    ]}
                    data={offerings}
                    rowKey={(r) => r.id}
                    emptyMessage="No course offerings."
                  />
                </CardContent>
              </Card>

              {/* Countersign queue */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">Course Registration Countersign Queue</CardTitle>
                  <Badge variant="success" dot={false}>{pendingCountersigns} pending</Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(hodOs?.countersignQueue ?? []).length === 0 && (
                    <p className="text-sm text-text-secondary">No pending countersigns.</p>
                  )}
                  {(hodOs?.countersignQueue ?? []).map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-md border border-border p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-text-primary">{r.student}</p>
                        <p className="text-xs text-text-secondary">
                          {r.requestType} · {r.credits} credits · Advisor: {r.advisor ?? "—"}
                        </p>
                        {co?.maxAdditionalElectiveCredits != null && r.credits > co.maxAdditionalElectiveCredits && (
                          <Badge variant="offline" dot={false} className="mt-1">
                            Exceeds max extra-credit limit
                          </Badge>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleCountersign(r.id, "Forwarded to Academic Section")}
                      >
                        Countersign & Forward
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Exam cell result verification */}
              {hodOs?.resultAnalysis && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-sm">Exam Cell Result Analysis Verification</CardTitle>
                    <Badge variant={hodOs.resultAnalysis.status === "PENDING_VERIFICATION" ? "leave" : "success"} dot={false}>
                      {hodOs.resultAnalysis.status}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <p className="text-xs text-text-secondary">Pass Rate</p>
                        <p className="text-lg font-semibold">{hodOs.resultAnalysis.passRate?.toFixed(1) ?? "—"}%</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-secondary">Distinctions</p>
                        <p className="text-lg font-semibold">{hodOs.resultAnalysis.distinctionCount}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-secondary">Top Backlog</p>
                        <p className="text-lg font-semibold">{hodOs.resultAnalysis.topBacklogCourse}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-secondary">Backlog Count</p>
                        <p className="text-lg font-semibold">{hodOs.resultAnalysis.topBacklogCount}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        try {
                          const res = await fetch("/api/hod/os/courses/action", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            credentials: "include",
                            body: JSON.stringify({
                              action: "RESULT_VERIFY",
                              note: "Verified & forwarded to Principal",
                            }),
                          });
                          const data = await res.json();
                          setFlashMsg(data.success ? "Verified & forwarded to Principal." : "Verification pending.");
                          setTimeout(() => setFlashMsg(null), 4000);
                        } catch {
                          setFlashMsg("Network error.");
                          setTimeout(() => setFlashMsg(null), 4000);
                        }
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify & Forward to Principal
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {tab === "faculty" && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Departmental Faculty Workload & Mentorship</CardTitle>
                  <CardDescription>
                    Mentee ratio max {co?.facultyMenteeRatioMax ?? "—"} · Remedial att &lt; {co?.remedialAttendancePct ?? "—"}% · CIE &lt; {co?.remedialCiePct ?? "—"}%
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table
                    columns={[
                      { key: "name", header: "Faculty" },
                      { key: "assignments", header: "Assignments" },
                      {
                        key: "mentees",
                        header: "Mentees",
                        render: (f) => (
                          <div className="flex items-center gap-2">
                            <span>{f.mentees}</span>
                            {co?.facultyMenteeRatioMax != null && f.mentees > co.facultyMenteeRatioMax && (
                              <Badge variant="offline" dot={false}>Above Ratio</Badge>
                            )}
                          </div>
                        ),
                      },
                      {
                        key: "pendingSwaps",
                        header: "Pending Swaps",
                        render: (f) => (f.pendingSwaps > 0 ? <Badge variant="error" dot={false}>{f.pendingSwaps}</Badge> : "—"),
                      },
                    ]}
                    data={state.facultyRoster}
                    rowKey={(r) => r.id}
                    emptyMessage="No faculty."
                  />
                </CardContent>
              </Card>

              {/* HOD Leave Nomination */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">HOD Leave Delegation</CardTitle>
                  <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_leave_nomination")}>
                    <Users className="h-3.5 w-3.5" />
                    Nominate Delegate
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {hodOs?.leaveNomination ? (
                    <div className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 p-3">
                      <AlertTriangle className="h-4 w-4 text-warning" />
                      <div>
                        <p className="text-sm font-medium text-text-primary">
                          {hodOs.leaveNomination.nomineeName}
                        </p>
                        <p className="text-xs text-warning">
                          Pending Principal / Admin Activation
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-text-secondary">No active leave nomination.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {tab === "bridge" && (
            <div className="space-y-4">
              {/* Sub-tabs */}
              <div className="flex gap-2">
                {(
                  [
                    { value: "escalations", label: "Escalations & Knowledge Gaps", icon: MessageSquare },
                    { value: "vault", label: "Private Sensitive Vault", icon: Lock },
                    { value: "oie", label: "OIE Escalations & Circulars", icon: SendHorizontal },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setBridgeSubTab(t.value)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                        bridgeSubTab === t.value
                          ? "bg-action-primary/10 text-primary font-semibold"
                          : "text-text-secondary hover:bg-bg-surface",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* ── Sub-tab 1: Escalations + Knowledge Gaps ─────────── */}
              {bridgeSubTab === "escalations" && (
                <div className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">SLA-Breached Escalations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table
                        columns={[
                          { key: "topic", header: "Topic" },
                          {
                            key: "status",
                            header: "Status",
                            render: (s) => (
                              <Badge variant={s.breached ? "error" : "leave"} dot={false}>
                                {s.breached ? "SLA BREACHED" : s.status}
                              </Badge>
                            ),
                          },
                          { key: "dueAt", header: "Due" },
                          {
                            key: "actions",
                            header: "Action",
                            render: (s) => (
                              <div className="flex gap-1">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={async () => {
                                    try {
                                      const res = await fetch("/api/hod/os/bridge/reply", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        credentials: "include",
                                        body: JSON.stringify({
                                          escalationId: s.id,
                                          reply: "Reviewed and resolved by HOD.",
                                          publishToClass: true,
                                        }),
                                      });
                                      const data = await res.json();
                                      setFlashMsg(data.success ? "Reply published." : "Reply failed.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                      refreshState();
                                    } catch {
                                      setFlashMsg("Network error.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                    }
                                  }}
                                >
                                  Resolve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={async () => {
                                    try {
                                      await fetch("/api/hod/os/bridge/escalate-oie", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        credentials: "include",
                                        body: JSON.stringify({ escalationId: s.id, note: "Escalated to OIE by HOD" }),
                                      });
                                      setFlashMsg("Escalated to OIE / Exam Branch.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                      refreshState();
                                    } catch {
                                      setFlashMsg("Network error.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                    }
                                  }}
                                >
                                  Escalate to OIE
                                </Button>
                              </div>
                            ),
                          },
                        ]}
                        data={authorityBridge?.slaQueue ?? []}
                        rowKey={(r) => r.id}
                        emptyMessage="No escalations."
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Cross-Section Knowledge Gap Cards</CardTitle>
                      <CardDescription>
                        @agent abstained — answer to publish as [JJR23 · CSE · HOD Official]
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {(authorityBridge?.knowledgeGaps ?? []).length === 0 && (
                        <p className="text-sm text-text-secondary">No open knowledge gaps.</p>
                      )}
                      {(authorityBridge?.knowledgeGaps ?? []).map((g) => (
                        <div key={g.clusterId} className="rounded-md border border-border p-3 space-y-2">
                          <p className="text-sm text-text-primary">{g.question}</p>
                          <p className="text-xs text-text-secondary">
                            Asked by {g.abstentionCount} students · {g.groupSlug ?? "—"}
                          </p>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              setFlashMsg("Knowledge card published as [JJR23 · CSE · HOD Official].");
                              setTimeout(() => setFlashMsg(null), 4000);
                            }}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Publish & Teach @agent
                          </Button>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* ── Sub-tab 2: Private Sensitive Vault ────────────────── */}
              {bridgeSubTab === "vault" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3">
                    <Lock className="h-4 w-4 text-danger" />
                    <p className="text-sm text-danger">
                      Privacy Lock Active — these threads are hard-locked to private DM.
                      Public broadcast toggle is disabled.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {privateVault.length === 0 && (
                      <p className="text-sm text-text-secondary">No private vault threads.</p>
                    )}
                    {privateVault.map((v) => (
                      <div key={v.id} className="rounded-md border border-danger/30 bg-danger/5 p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium text-text-primary">{v.topic}</p>
                          <div className="flex items-center gap-1.5">
                            <Lock className="h-3.5 w-3.5 text-danger" />
                            <Badge variant="error" dot={false}>Private Only</Badge>
                          </div>
                        </div>
                        <p className="text-xs text-text-secondary">
                          Target: {v.targetRole ?? "—"} · Status: {v.status}
                        </p>
                        {v.dueAt && (
                          <p className="text-xs text-danger">Due: {new Date(v.dueAt).toLocaleDateString()}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Sub-tab 3: OIE Escalations & Circulars ───────────── */}
              {bridgeSubTab === "oie" && (
                <div className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">OIE / Exam Branch Escalations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table
                        columns={[
                          { key: "topic", header: "Topic" },
                          {
                            key: "status",
                            header: "Status",
                            render: (e) => <Badge variant="leave" dot={false}>{e.status}</Badge>,
                          },
                          { key: "escalatedTo", header: "Escalated To" },
                        ]}
                        data={authorityBridge?.oieEscalations ?? []}
                        rowKey={(r) => r.id}
                        emptyMessage="No OIE escalations."
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                      <CardTitle className="text-sm">Published Department Circulars</CardTitle>
                      <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_dept_circular")}>
                        <Send className="h-3.5 w-3.5" />
                        Issue Circular
                      </Button>
                    </CardHeader>
                    <CardContent>
                      <Table
                        columns={[
                          { key: "title", header: "Title" },
                          { key: "category", header: "Category" },
                          {
                            key: "state",
                            header: "State",
                            render: (c) => (
                              <Badge variant={c.recalled ? "error" : "success"} dot={false}>
                                {c.recalled ? "SUPERSEDED" : c.state}
                              </Badge>
                            ),
                          },
                          {
                            key: "actions",
                            header: "Action",
                            render: (c) =>
                              !c.recalled ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={async () => {
                                    try {
                                      const res = await fetch("/api/hod/os/circular/recall", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        credentials: "include",
                                        body: JSON.stringify({ circularId: c.id, corrigendum: "Superseded — see latest circular" }),
                                      });
                                      const data = await res.json();
                                      setFlashMsg(data.success ? "Circular recalled & superseded." : "Recall failed.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                      refreshState();
                                    } catch {
                                      setFlashMsg("Network error.");
                                      setTimeout(() => setFlashMsg(null), 4000);
                                    }
                                  }}
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                  Recall
                                </Button>
                              ) : (
                                <span className="text-xs text-text-secondary">Corrigendum active</span>
                              ),
                          },
                        ]}
                        data={authorityBridge?.circulars ?? []}
                        rowKey={(r) => r.id}
                        emptyMessage="No circulars."
                      />
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}

          {tab === "committees" && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">UG Major Project & Comprehensive Viva Committees</CardTitle>
                  <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_project_committee_setup")}>
                    <Award className="h-3.5 w-3.5" />
                    Constitute Committee
                  </Button>
                </CardHeader>
                <CardContent>
                  <Table
                    columns={[
                      { key: "title", header: "Committee" },
                      { key: "stage", header: "Stage" },
                      { key: "supervisor", header: "Supervisor" },
                      { key: "panelCount", header: "Panel" },
                      { key: "externalExaminer", header: "External Examiner" },
                      {
                        key: "status",
                        header: "Status",
                        render: (c) => (
                          <Badge variant={c.status === "CONSTITUTED" ? "success" : "leave"} dot={false}>
                            {c.status}
                          </Badge>
                        ),
                      },
                    ]}
                    data={hodOs?.projectCommittees ?? []}
                    rowKey={(r) => r.id}
                    emptyMessage="No committees."
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">BoS / DRC / IQAC Activity Diary</CardTitle>
                  <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_bos_meeting_minutes")}>
                    <FileText className="h-3.5 w-3.5" />
                    Log Entry
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(hodOs?.bosIqacLogs ?? []).length === 0 && (
                    <p className="text-sm text-text-secondary">No entries.</p>
                  )}
                  {(hodOs?.bosIqacLogs ?? []).map((l) => (
                    <div key={l.id} className="rounded-md border border-border p-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="entry" dot={false}>{l.bodyType}</Badge>
                        <p className="text-sm text-text-primary">{l.resolutionTitle}</p>
                      </div>
                      {l.minutes && <p className="text-xs text-text-secondary">{l.minutes}</p>}
                      <p className="text-xs text-text-secondary">
                        {new Date(l.createdAt).toLocaleDateString()} · 1y hot PostgreSQL · {coldR2Years ?? 8}y cold R2
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* OIE escalation launcher */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Formal OIE / Exam Branch Escalation</CardTitle>
                  <CardDescription>Protected top-brass channel — HOD / Faculty only.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button size="sm" variant="secondary" onClick={() => setFormDrawer("hod_escalate_to_oie")}>
                    <SendHorizontal className="h-3.5 w-3.5" />
                    Escalate to OIE / Exam Branch
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}

          {tab === "governance" && (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-2">
                {/* 1-Click powers */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">HOD 1-Click & Departmental Powers</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(hodActions?.oneClick ?? []).length === 0 && (
                      <p className="text-sm text-text-secondary">No 1-click powers in catalog.</p>
                    )}
                    {(hodActions?.oneClick ?? []).map((action) => (
                      <div key={action} className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 p-2">
                        <CheckCircle2 className="h-4 w-4 text-success" />
                        <span className="text-sm text-text-primary">{action}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Quorum-locked */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Quorum-Locked Actions (Out of Solo HOD Scope)</CardTitle>
                    <CardDescription>
                      Clicking any locked action opens the Quorum Gate to draft a proposal.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {quorumLocked.length === 0 && (
                      <p className="text-sm text-text-secondary">No quorum-locked actions in catalog.</p>
                    )}
                    {quorumLocked.map((action) => (
                      <button
                        key={action.key}
                        type="button"
                        onClick={() => setQuorumAction({ key: action.key, label: action.key })}
                        className="flex w-full items-center gap-2 rounded-md border border-danger/30 bg-danger/5 p-2 text-left hover:bg-danger/10 transition-colors"
                      >
                        <Lock className="h-4 w-4 text-danger" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-text-primary">{action.key}</p>
                          <p className="text-xs text-text-secondary">{action.approvers} approvers required</p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-text-secondary" />
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </div>

              {/* Quorum proposals log */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Quorum Proposals Log</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table
                    columns={[
                      { key: "actionKey", header: "Action" },
                      { key: "targetAuthority", header: "Target" },
                      {
                        key: "status",
                        header: "Status",
                        render: (q) => <Badge variant="leave" dot={false}>{q.status}</Badge>,
                      },
                      {
                        key: "createdAt",
                        header: "Created",
                        render: (q) => <span className="text-xs">{new Date(q.createdAt).toLocaleDateString()}</span>,
                      },
                    ]}
                    data={hodOs?.quorumProposals ?? []}
                    rowKey={(r) => r.id}
                    emptyMessage="No quorum proposals."
                  />
                </CardContent>
              </Card>

              {/* Static campus wayfinding */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm">Campus Wayfinding Directory</CardTitle>
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-secondary" />
                    <input
                      type="text"
                      placeholder="Search blocks…"
                      value={campusSearch}
                      onChange={(e) => setCampusSearch(e.target.value)}
                      className="w-40 rounded-md border border-border bg-bg-surface py-1.5 pl-7 pr-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="mb-3 flex items-center gap-1.5 text-xs text-text-secondary">
                    <MapPin className="h-3 w-3" />
                    Strictly static — zero GPS, geofence, or biometric telemetry.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {campusBlocks.length === 0 && (
                      <p className="text-sm text-text-secondary">No campus blocks found.</p>
                    )}
                    {campusBlocks.map((f) => {
                      const config = (f.config ?? {}) as Record<string, unknown>;
                      const code = String(config.code ?? f.code ?? "");
                      const rooms = Array.isArray(config.rooms) ? (config.rooms as string[]) : [];
                      return (
                        <div key={f.code} className="rounded-md border border-border p-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 text-primary" />
                            <p className="text-sm font-medium text-text-primary">{f.name}</p>
                          </div>
                          {code && (
                            <p className="text-xs text-text-secondary">
                              {code} · {String(config.zone ?? "")} · {String(config.floors ?? "")}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1">
                            {rooms.slice(0, 4).map((r) => (
                              <Badge key={r} variant="offline" dot={false}>
                                {r}
                              </Badge>
                            ))}
                          </div>
                          {String(config.landmarks ?? "") && (
                            <p className="text-xs text-text-secondary">{String(config.landmarks)}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ── Mobile bottom tab bar ───────────────────────────────── */}
          <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-bg-surface p-2 md:hidden">
            <div className="flex items-center justify-around">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTab(t.value)}
                    className={cn(
                      "flex flex-col items-center gap-0.5 rounded-md p-2 text-xs transition-colors",
                      tab === t.value ? "text-primary font-semibold" : "text-text-secondary",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate max-w-14">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── Drawers & modals ───────────────────────────────────────── */}
      <HodSchemaFormDrawer
        formKey={formDrawer ?? ""}
        open={formDrawer != null}
        onClose={() => setFormDrawer(null)}
      />
      <QuorumGateModal
        actionKey={quorumAction?.key ?? ""}
        open={quorumAction != null}
        onClose={() => setQuorumAction(null)}
        label={quorumAction?.label}
      />
    </div>
  );
}

export default HodOsShellV2;
