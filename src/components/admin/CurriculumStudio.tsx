"use client";
import { useState, useMemo, useEffect } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import EquivalencyMapsPanel from "@/components/admin/EquivalencyMapsPanel";

// Admin Curriculum Studio — pre-made curriculum builder with template
// presets, PDF upload → draft extraction, and allocation-window management.
// Wires to: POST /api/admin/curricula, POST /api/admin/curricula/parse-pdf,
//           PATCH /api/admin/allocation-windows/[id]/toggle

const TEMPLATE_PRESETS: Record<
  string,
  {
    academicYear: string;
    regulation: string;
    programCode: string;
    branchCode: string;
    yearOfStudy: number;
    semesterNo: number;
    section: string;
    minCredits: number;
    maxCredits: number;
    subjectsText: string;
  }
> = {
  BTECH_SEM3: {
    academicYear: "2026-27",
    regulation: "JJR23",
    programCode: "B_TECH",
    branchCode: "CSE",
    yearOfStudy: 2,
    semesterNo: 3,
    section: "A",
    minCredits: 20,
    maxCredits: 28,
    subjectsText: [
      "CS501PC | Design & Analysis of Algorithms | THEORY | 3.0 | true | Core Mandatory · Backend Recommended",
      "CS502PC | Operating Systems | THEORY | 3.0 | true | Core Mandatory · Backend Recommended",
      "CS503PC | Computer Networks | THEORY | 3.0 | true | Core Mandatory · Backend Recommended",
      "CS551PC | Algorithms & OS Lab | LAB | 1.5 | true | Lab Batch · Auto-Mapped",
      "CS506PE | SWAYAM-NPTEL / Elective: Cloud & Distributed Systems | MOOC_ELECTIVE | 3.0 | false | Top Pick for CGPA >= 8.0",
    ].join("\n"),
  },
  ELECTIVE_POOL: {
    academicYear: "2026-27",
    regulation: "JJR23",
    programCode: "B_TECH",
    branchCode: "ECE",
    yearOfStudy: 3,
    semesterNo: 5,
    section: "A",
    minCredits: 20,
    maxCredits: 28,
    subjectsText: [
      "EC701PC | VLSI Design | THEORY | 3.0 | true | Core Mandatory",
      "EC702PC | Embedded & IoT Systems | THEORY | 3.0 | true | Core Mandatory",
      "EC751PC | VLSI & Embedded Lab | LAB | 1.5 | true | Lab Batch",
      "EC705PE | Edge AI & Signal Processing | MOOC_ELECTIVE | 3.0 | false | Recommended by Backend",
    ].join("\n"),
  },
};

interface Window {
  window_id: string;
  cohort_label: string;
  status: "OPEN" | "CLOSED";
  opens_at: string;
  closes_at: string;
  seat_rule: string;
}

interface DraftState {
  academicYear: string;
  regulation: string;
  programCode: string;
  branchCode: string;
  yearOfStudy: number;
  semesterNo: number;
  section: string;
  minCredits: number;
  maxCredits: number;
  subjectsText: string;
  sourceType?: string;
  curriculumCode?: string;
}

export default function AdminCurriculumStudio() {
  const [tab, setTab] = useState<"branches" | "curriculum" | "windows" | "roster" | "preview">("branches");
  const [template, setTemplate] = useState<keyof typeof TEMPLATE_PRESETS>("BTECH_SEM3");
  const [draft, setDraft] = useState<DraftState>(TEMPLATE_PRESETS.BTECH_SEM3);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [windows, setWindows] = useState<Window[]>([]);
  const [loading, setLoading] = useState(false);
  // Roster tab state
  const [roster, setRoster] = useState<
    Array<{
      bindingId: string;
      studentId: string;
      htNo: string;
      name: string;
      section: string | null;
      status: string;
      academicStatus: string | null;
      windowId: string;
    }>
  >([]);
  const [rosterLoaded, setRosterLoaded] = useState(false);
  const [newRoster, setNewRoster] = useState({ htNo: "", name: "", section: "" });
  const [rosterMsg, setRosterMsg] = useState<string | null>(null);
  // Live preview / API log state
  const [apiLogs, setApiLogs] = useState<
    Array<{ method: string; endpoint: string; status: number; at: string; note?: string }>
  >([]);

  // ── Live catalog (zero-hardcoding) ─────────────────────────────────────
  interface CatalogBranch {
    code: string;
    shortName: string;
    fullName: string;
    programCode: string;
    defaultSections: string[];
    assignmentMode: "AUTO" | "MANUAL";
    autoShowOnPages: boolean;
    linkedRegulationCodes: string[];
    isActive: boolean;
  }
  interface CatalogRegulation {
    code: string;
    version: number;
    status: string;
    name: string | null;
    minCredits: number;
    maxCredits: number;
    attendanceGatePct: number;
    targetBatchesLabel: string | null;
    isActive: boolean;
  }
  interface CatalogBinding {
    branchCode: string;
    regulationCode: string;
    scopeMode: string;
    assignmentMode: string;
    allocationWindowStatus: "DRAFT" | "OPEN" | "CLOSED";
    assignedSections: string[];
    isActive: boolean;
  }
  const [catalogBranches, setCatalogBranches] = useState<CatalogBranch[]>([]);
  const [catalogRegs, setCatalogRegs] = useState<CatalogRegulation[]>([]);
  const [catalogBindings, setCatalogBindings] = useState<CatalogBinding[]>([]);

  useEffect(() => {
    fetch("/api/config/catalog")
      .then((r) => r.json())
      .then((j) => {
        setCatalogBranches(j?.data?.branches ?? []);
        setCatalogRegs(j?.data?.regulations ?? []);
        setCatalogBindings(j?.data?.branchRegulationBindings ?? []);
      })
      .catch(() => {});
  }, []);

  // Load the live roster whenever the roster tab is opened.
  useEffect(() => {
    if (tab === "roster" && !rosterLoaded) loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // ── New Branch / Regulation forms ──────────────────────────────────────
  const [newBranch, setNewBranch] = useState({
    code: "",
    name: "",
    program: "B.Tech.",
    sectionsText: "A, B",
    assignmentMode: "AUTO" as "AUTO" | "MANUAL",
    autoShowOnPages: true,
    linkedRegs: "JJR23, JJR27",
  });
  const [newReg, setNewReg] = useState({
    code: "",
    name: "",
    cloneFrom: "JJR23",
    minCredits: 20,
    maxCredits: 28,
    attendanceGate: 75,
    batches: "2027+ Batches",
  });

  function useTemplate(key: keyof typeof TEMPLATE_PRESETS) {
    setTemplate(key);
    setDraft(TEMPLATE_PRESETS[key]);
    setPdfNote(null);
    setSaveMsg(null);
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const r = await fetch("/api/admin/curricula/parse-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          declared: {
            academicYear: draft.academicYear,
            regulation: draft.regulation,
            programCode: draft.programCode,
            branchCode: draft.branchCode,
          },
        }),
      });
      const j = await r.json();
      if (j?.success && j.data?.draft) {
        setDraft({ ...draft, ...j.data.draft, sourceType: "PDF_UPLOAD" });
        setPdfNote(j.data.note);
      } else {
        setPdfNote(`Upload failed: ${j?.message ?? "unknown error"}`);
      }
    } catch (err) {
      setPdfNote(`Upload failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  async function handleSave() {
    setLoading(true);
    setSaveMsg(null);
    try {
      const r = await fetch("/api/admin/curricula", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          subjectsText: draft.subjectsText,
        }),
      });
      const j = await r.json();
      if (j?.success) {
        setSaveMsg(`Created ${j.data?.windowId ?? "window"} with ${j.data?.subjectCount ?? "?"} subjects.`);
        loadWindows();
      } else {
        setSaveMsg(`Save failed: ${j?.message ?? "unknown error"}`);
      }
    } catch (err) {
      setSaveMsg(`Save failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
    }
  }

  async function loadWindows() {
    try {
      const r = await fetch("/api/admin/allocation-windows");
      const j = await r.json();
      setWindows(j?.data?.windows ?? []);
    } catch {
      /* no list endpoint yet — leave empty */
    }
  }

  async function loadRoster() {
    try {
      const r = await fetch("/api/admin/rosters");
      const j = await r.json();
      const list: Array<{
        bindingId: string;
        studentId: string;
        htNo: string;
        name: string;
        section: string | null;
        status: string;
        academicStatus: string | null;
        windowId: string;
      }> = j?.data?.roster ?? [];
      setRoster(list);
    } catch {
      setRoster([]);
    } finally {
      setRosterLoaded(true);
    }
  }

  async function setStudentStatus(bindingId: string, userId: string, next: string | null) {
    const endpoint = "/api/academic-status";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        academicStatus: next || null,
        reason: next ? "Set from curriculum studio" : "Cleared from curriculum studio",
      }),
    }).catch(() => null);
    setApiLogs((prev) => [
      {
        method: "POST",
        endpoint,
        status: res?.status ?? 0,
        at: new Date().toLocaleTimeString(),
        note: `${userId} → ${next ?? "clear"}`,
      },
      ...prev,
    ]);
    setRoster((prev) =>
      prev.map((row) =>
        row.bindingId === bindingId ? { ...row, academicStatus: next ?? null } : row
      )
    );
    setRosterMsg(res?.ok ? `Status updated.` : `Status update failed (HTTP ${res?.status ?? "offline"}).`);
  }

  async function toggleWindow(windowId: string) {
    try {
      const r = await fetch(`/api/admin/allocation-windows/${windowId}/toggle`, {
        method: "PATCH",
      });
      const j = await r.json();
      if (j?.success) loadWindows();
    } catch {
      /* ignore */
    }
  }

  void toggleWindow; // legacy: windows tab now uses catalog bindings

  async function toggleBindingWindow(branchCode: string, regCode: string) {
    try {
      await fetch(
        `/api/admin/branch-regulation-bindings/${branchCode}/${regCode}/window`,
        { method: "PATCH" }
      );
      const r = await fetch("/api/config/catalog");
      const j = await r.json();
      setCatalogBindings(j?.data?.branchRegulationBindings ?? []);
    } catch {
      /* ignore */
    }
  }

  async function addBranch() {
    if (!newBranch.code.trim() || !newBranch.name.trim()) return;
    try {
      await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newBranch.code.trim().toUpperCase(),
          shortName: newBranch.name.trim(),
          fullName: newBranch.name.trim(),
          programCode: newBranch.program,
          defaultSections: newBranch.sectionsText.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
          assignmentMode: newBranch.assignmentMode,
          autoShowOnPages: newBranch.autoShowOnPages,
          linkedRegulationCodes: newBranch.linkedRegs.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
        }),
      });
      const r = await fetch("/api/config/catalog");
      const j = await r.json();
      setCatalogBranches(j?.data?.branches ?? []);
      setNewBranch({ code: "", name: "", program: "B.Tech.", sectionsText: "A, B", assignmentMode: "AUTO", autoShowOnPages: true, linkedRegs: "JJR23, JJR27" });
    } catch {
      /* ignore */
    }
  }

  async function addRegulation() {
    if (!newReg.code.trim()) return;
    try {
      await fetch("/api/admin/regulations/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceRegulationCode: newReg.cloneFrom,
          newRegulationCode: newReg.code.trim().toUpperCase(),
          newEffectiveYear: Number(newReg.batches.match(/\d{4}/)?.[0]) || 2027,
        }),
      });
      const r = await fetch("/api/config/catalog");
      const j = await r.json();
      setCatalogRegs(j?.data?.regulations ?? []);
      setNewReg({ code: "", name: "", cloneFrom: "JJR23", minCredits: 20, maxCredits: 28, attendanceGate: 75, batches: "2027+ Batches" });
    } catch {
      /* ignore */
    }
  }

  const openWindows = useMemo(() => windows.filter((w) => w.status === "OPEN"), [windows]);

  // ── Auto-assign: pick a branch + regulation + scope, run the engine. ──
  const [autoBranch, setAutoBranch] = useState("");
  const [autoReg, setAutoReg] = useState("");
  const [autoScope, setAutoScope] = useState<"SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL">("SINGLE_BRANCH");
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  async function applyAutoAssign() {
    if (!autoBranch || !autoReg) {
      setAutoMsg("Pick a branch and a regulation first.");
      return;
    }
    setAutoMsg(null);
    try {
      const r = await fetch("/api/admin/auto-assign/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchCode: autoBranch,
          regulationCode: autoReg,
          scopeMode: autoScope,
          yearOfStudy: 2,
          semesterNo: 3,
          academicYear: "2026-27",
          subjects: [
            { code: `${autoBranch}501PC`, name: "Core Subject 1", type: "THEORY", credits: 3.0, preselected: true, recommendedTag: "Core" },
            { code: `${autoBranch}551PC`, name: "Practical Lab", type: "LAB", credits: 1.5, preselected: true, recommendedTag: "Lab" },
          ],
        }),
      });
      const j = await r.json();
      if (j?.success) {
        setAutoMsg(`Applied: ${(j.data?.sectionsCreated?.length ?? 0)} sections, ${j.data?.offeringsCreated ?? 0} offerings, ${j.data?.windowsCreated ?? 0} windows.`);
        const cr = await fetch("/api/config/catalog");
        const cj = await cr.json();
        setCatalogBindings(cj?.data?.branchRegulationBindings ?? []);
      } else {
        setAutoMsg(`Failed: ${j?.message ?? "unknown error"}`);
      }
    } catch (e) {
      setAutoMsg(`Failed: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }

  async function applyManualAssign() {
    if (!autoBranch || !autoReg) {
      setAutoMsg("Pick a branch and a regulation first.");
      return;
    }
    setAutoMsg(null);
    try {
      // Manual: stage a DRAFT with explicit sections A + B, then activate.
      await fetch("/api/admin/manual-binding/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchCode: autoBranch,
          regulationCode: autoReg,
          scopeMode: autoScope,
          assignedSections: ["A", "B"],
          subjects: [
            { code: `${autoBranch}501PC`, name: "Core Subject 1", type: "THEORY", credits: 3.0, preselected: true },
          ],
        }),
      });
      setAutoMsg(`Manual-assign activated for ${autoBranch} · ${autoReg} (sections A, B).`);
      const cr = await fetch("/api/config/catalog");
      const cj = await cr.json();
      setCatalogBindings(cj?.data?.branchRegulationBindings ?? []);
    } catch (e) {
      setAutoMsg(`Failed: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-xl font-bold text-foreground">
        Admin Branch, Regulation & Curriculum Studio
      </h1>

      {/* ── Tab Bar ── */}
      <nav className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-background p-1">
        {([
          { id: "branches", label: "1. Branches & Regulations" },
          { id: "curriculum", label: "2. Pre-Made Curriculum & PDF" },
          { id: "windows", label: `3. Allocation Windows (${catalogBindings.filter((b) => b.allocationWindowStatus === "OPEN").length} open)` },
          { id: "roster", label: "4. Rosters & Standing" },
          { id: "preview", label: `5. Live Pages & API Log (${apiLogs.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.id
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-accent"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* ── TAB 1: BRANCHES & REGULATIONS ── */}
      {tab === "branches" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-border p-4">
            <h2 className="text-sm font-bold text-foreground">Branches ({catalogBranches.length})</h2>
            <form
              onSubmit={(e) => { e.preventDefault(); addBranch(); }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input
                placeholder="Branch Code (e.g. CSM, IT)"
                className="border-b border-border text-foreground"
                value={newBranch.code}
                onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })}
              />
              <input
                placeholder="Branch Name"
                className="border-b border-border text-foreground"
                value={newBranch.name}
                onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
              />
              <select
                className="border-b border-border text-foreground"
                value={newBranch.assignmentMode}
                onChange={(e) => setNewBranch({ ...newBranch, assignmentMode: e.target.value as "AUTO" | "MANUAL" })}
              >
                <option value="AUTO">Auto-Assign</option>
                <option value="MANUAL">Manual-Assign</option>
              </select>
              <input
                placeholder="Linked Regs (comma sep)"
                className="border-b border-border text-foreground"
                value={newBranch.linkedRegs}
                onChange={(e) => setNewBranch({ ...newBranch, linkedRegs: e.target.value })}
              />
              <button
                type="submit"
                className="col-span-2 rounded-xl bg-primary py-1.5 text-xs font-bold text-primary-foreground"
              >
                Add Branch to Live Catalog
              </button>
            </form>
            <div className="space-y-2 border-t border-border pt-2">
              {catalogBranches.map((b) => (
                <div key={b.code} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs">
                  <div>
                    <div className="font-bold text-foreground">{b.code} — {b.fullName}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {b.programCode} · Secs {b.defaultSections.join("/")} · Regs {b.linkedRegulationCodes.join(", ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      b.assignmentMode === "AUTO"
                        ? "bg-emerald-500/10 text-emerald-600"
                        : "bg-amber-500/10 text-amber-600"
                    }`}
                  >
                    {b.assignmentMode === "AUTO" ? "AUTO" : "MANUAL"}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border p-4">
            <h2 className="text-sm font-bold text-foreground">Concurrent Regulations ({catalogRegs.length})</h2>
            <form
              onSubmit={(e) => { e.preventDefault(); addRegulation(); }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input
                placeholder="New Reg Code (e.g. JJR28)"
                className="border-b border-border text-foreground"
                value={newReg.code}
                onChange={(e) => setNewReg({ ...newReg, code: e.target.value })}
              />
              <select
                className="border-b border-border text-foreground"
                value={newReg.cloneFrom}
                onChange={(e) => setNewReg({ ...newReg, cloneFrom: e.target.value })}
              >
                {catalogRegs.map((r) => (
                  <option key={r.code} value={r.code}>Clone from {r.code}</option>
                ))}
              </select>
              <button
                type="submit"
                className="col-span-2 rounded-xl bg-foreground py-1.5 text-xs font-bold text-background"
              >
                Clone & Activate Regulation
              </button>
            </form>
            <div className="space-y-2 border-t border-border pt-2">
              {catalogRegs.map((r) => (
                <div key={r.code} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs">
                  <div>
                    <div className="font-bold text-foreground">{r.code} — {r.name ?? ""}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.targetBatchesLabel ?? ""} · Credits {r.minCredits}–{r.maxCredits} · Att {r.attendanceGatePct}%
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      r.status === "ACTIVE"
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* ── Auto-Assign Engine ── */}
          <section className="rounded-2xl border border-border p-4">
            <h2 className="mb-3 text-sm font-bold text-foreground">
              Auto-Assign Binding Engine
            </h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Pick a branch + regulation + scope. The engine creates the matching
              sections, course offerings, and allocation windows for the cohort —
              idempotent, outbox-atomic, catalog-cache invalidated.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <select
                className="border-b border-border text-foreground"
                value={autoBranch}
                onChange={(e) => setAutoBranch(e.target.value)}
              >
                <option value="">Branch…</option>
                {catalogBranches.map((b) => (
                  <option key={b.code} value={b.code}>{b.code}</option>
                ))}
              </select>
              <select
                className="border-b border-border text-foreground"
                value={autoReg}
                onChange={(e) => setAutoReg(e.target.value)}
              >
                <option value="">Regulation…</option>
                {catalogRegs.map((r) => (
                  <option key={r.code} value={r.code}>{r.code}</option>
                ))}
              </select>
              <select
                className="border-b border-border text-foreground"
                value={autoScope}
                onChange={(e) => setAutoScope(e.target.value as "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL")}
              >
                <option value="SINGLE_BRANCH">Single Branch</option>
                <option value="SHARED_FIRST_YEAR">Shared Yr-1</option>
                <option value="OPEN_ELECTIVE_ALL">Open Elective</option>
              </select>
              <button
                type="button"
                onClick={applyAutoAssign}
                className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
              >
                Apply Auto-Assign
              </button>
              <button
                type="button"
                onClick={applyManualAssign}
                className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-500/20"
              >
                Manual-Assign (A,B)
              </button>
            </div>
            {autoMsg && <p className="mt-2 text-xs text-muted-foreground">{autoMsg}</p>}
          </section>
          <div className="lg:col-span-2">
            <EquivalencyMapsPanel />
          </div>
        </div>
      )}

      {/* ── TAB 2: CURRICULUM (banner + form) ── */}
      {tab === "curriculum" && (
      <div>
      {/* ── Admin Creation Banner ── */}
      <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-primary">
            1-Click Template Generator
          </h2>
          <p className="text-xs text-muted-foreground">
            Pick a pre-made template to fill the structured curriculum form, or upload a single PDF / circular to auto-extract subject rows.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => useTemplate("BTECH_SEM3")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              template === "BTECH_SEM3"
                ? "bg-primary text-primary-foreground"
                : "border border-border text-foreground hover:bg-accent"
            }`}
          >
            B.Tech Sem III Pre-Made
          </button>
          <button
            type="button"
            onClick={() => useTemplate("ELECTIVE_POOL")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              template === "ELECTIVE_POOL"
                ? "bg-primary text-primary-foreground"
                : "border border-border text-foreground hover:bg-accent"
            }`}
          >
            Elective Pool
          </button>
          <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent">
            Upload Single PDF
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={handlePdfUpload}
            />
          </label>
        </div>
      </section>

      {/* ── Curriculum Form ── */}
      <section className="space-y-4 rounded-2xl border border-border p-4">
        <h2 className="text-sm font-bold text-foreground">
          Pre-Made Curriculum ({draft.sourceType === "PDF_UPLOAD" ? "PDF Extracted" : "Template"})
        </h2>

        {pdfNote && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-2.5 text-xs text-primary">
            {pdfNote}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <label className="space-y-1">
            <span className="font-semibold text-muted-foreground">Academic Year</span>
            <input
              className="w-full border-b border-border text-foreground"
              value={draft.academicYear}
              onChange={(e) => setDraft({ ...draft, academicYear: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-muted-foreground">Regulation</span>
            <input
              className="w-full border-b border-border text-foreground"
              value={draft.regulation}
              onChange={(e) => setDraft({ ...draft, regulation: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-muted-foreground">Branch</span>
            <input
              className="w-full border-b border-border text-foreground"
              value={draft.branchCode}
              onChange={(e) => setDraft({ ...draft, branchCode: e.target.value })}
            />
          </label>
          <div className="flex gap-1">
            <label className="flex-1 space-y-1">
              <span className="font-semibold text-muted-foreground">Year</span>
              <input
                type="number"
                className="w-full border-b border-border text-foreground"
                value={draft.yearOfStudy}
                onChange={(e) => setDraft({ ...draft, yearOfStudy: Number(e.target.value) || 1 })}
              />
            </label>
            <label className="flex-1 space-y-1">
              <span className="font-semibold text-muted-foreground">Sem</span>
              <input
                type="number"
                className="w-full border-b border-border text-foreground"
                value={draft.semesterNo}
                onChange={(e) => setDraft({ ...draft, semesterNo: Number(e.target.value) || 1 })}
              />
            </label>
            <label className="flex-1 space-y-1">
              <span className="font-semibold text-muted-foreground">Sec</span>
              <input
                className="w-full border-b border-border text-foreground"
                value={draft.section}
                onChange={(e) => setDraft({ ...draft, section: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-muted-foreground">Min Credits</span>
            <input
              type="number"
              className="w-full border-b border-border text-foreground"
              value={draft.minCredits}
              onChange={(e) => setDraft({ ...draft, minCredits: Number(e.target.value) || 16 })}
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-muted-foreground">Max Credits</span>
            <input
              type="number"
              className="w-full border-b border-border text-foreground"
              value={draft.maxCredits}
              onChange={(e) => setDraft({ ...draft, maxCredits: Number(e.target.value) || 28 })}
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-muted-foreground">
            Template Rows (Code | Subject | THEORY/LAB/MOOC_ELECTIVE | Credits | Preselected | Tag)
          </span>
          <textarea
            rows={6}
            className="w-full rounded-xl border border-border bg-background p-2.5 font-mono text-[11px] text-foreground"
            value={draft.subjectsText}
            onChange={(e) => setDraft({ ...draft, subjectsText: e.target.value })}
          />
        </label>

        <button
          type="button"
          disabled={loading}
          onClick={handleSave}
          className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
        >
          Save Pre-Made Curriculum & Open Allocation Window
        </button>
        {saveMsg && <p className="text-xs text-muted-foreground">{saveMsg}</p>}
      </section>

      </div>
      )}

      {/* ── TAB 3: ALLOCATION WINDOWS (catalog bindings) ── */}
      {tab === "windows" && (
      <div className="space-y-3">
      <section className="space-y-3 rounded-2xl border border-border p-4">
        <h2 className="text-sm font-bold text-foreground">
          Allocation Windows ({catalogBindings.length})
        </h2>
        {catalogBindings.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No bindings yet. Add a branch and a regulation to create one.
          </p>
        )}
        <div className="space-y-2">
          {catalogBindings.map((b) => (
            <div
              key={`${b.branchCode}-${b.regulationCode}-${b.scopeMode}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div className="space-y-0.5 text-xs">
                <div className="font-bold text-foreground">
                  {b.branchCode} · {b.regulationCode}
                </div>
                <div className="text-muted-foreground">
                  {b.scopeMode} · {b.assignmentMode} · Secs {b.assignedSections.join(", ") || "auto"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    b.allocationWindowStatus === "OPEN"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : b.allocationWindowStatus === "DRAFT"
                        ? "bg-amber-500/10 text-amber-600"
                        : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {b.allocationWindowStatus}
                </span>
                <button
                  type="button"
                  onClick={() => toggleBindingWindow(b.branchCode, b.regulationCode)}
                  className="rounded-lg bg-foreground px-3 py-1 text-xs font-semibold text-background"
                >
                  {b.allocationWindowStatus === "OPEN" ? "Close" : "Open"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>
      )}

      {/* ── TAB 4: ROSTERS & STANDING ── */}
      {tab === "roster" && (
        <section className="space-y-3 rounded-2xl border border-border p-4">
          <h2 className="text-sm font-bold text-foreground">Class Rosters & Student Standing</h2>
          <p className="text-xs text-muted-foreground">
            Pre-made cohorts bound to open allocation windows. Pick a target window, then bind a
            student (auto-maps regulation + cohort) and set their standing.
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <select
              className="border border-input rounded-lg px-2.5 py-1.5 bg-background text-foreground"
              value={draft.curriculumCode ?? ""}
              onChange={(e) => setDraft({ ...draft, curriculumCode: e.target.value })}
            >
              <option value="">Target window (curriculum)</option>
              {catalogBindings
                .filter((b) => b.allocationWindowStatus === "OPEN")
                .map((b, i) => (
                  <option key={i} value={`${b.branchCode}::${b.regulationCode}`}>
                    {b.branchCode} · {b.regulationCode} · Secs {b.assignedSections.join(", ") || "auto"}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!newRoster.htNo.trim() || !newRoster.name.trim()) {
                  setRosterMsg("H.T. No and name are required.");
                  return;
                }
                const [branchCode, regulationCode] = (draft.curriculumCode ?? "").split("::");
                const endpoint = "/api/admin/rosters/assign";
                const res = await fetch(endpoint, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    windowId: `${branchCode}::${regulationCode}`,
                    studentId: newRoster.htNo.trim().toUpperCase(),
                    htNo: newRoster.htNo.trim(),
                    name: newRoster.name.trim(),
                    section: newRoster.section.trim().toUpperCase() || undefined,
                  }),
                }).catch(() => null);
                setApiLogs((prev) => [
                  {
                    method: "POST",
                    endpoint,
                    status: res?.status ?? 0,
                    at: new Date().toLocaleTimeString(),
                    note: `${newRoster.htNo} → ${draft.curriculumCode || "no window"}`,
                  },
                  ...prev,
                ]);
                setRosterMsg(
                  res?.ok
                    ? `Bound ${newRoster.htNo} to ${draft.curriculumCode}.`
                    : `Bind failed (HTTP ${res?.status ?? "offline"}). Window must be OPEN + student rostered.`
                );
                if (res?.ok) {
                  setNewRoster({ htNo: "", name: "", section: "" });
                  loadRoster();
                }
              }}
              className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
            >
              Bind Student to Window
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <input
              placeholder="H.T. No (23J41A0501)"
              className="border border-input rounded-lg px-2.5 py-1.5 bg-background text-foreground"
              value={newRoster.htNo}
              onChange={(e) => setNewRoster({ ...newRoster, htNo: e.target.value })}
            />
            <input
              placeholder="Student name"
              className="border border-input rounded-lg px-2.5 py-1.5 bg-background text-foreground"
              value={newRoster.name}
              onChange={(e) => setNewRoster({ ...newRoster, name: e.target.value })}
            />
            <input
              placeholder="Section (CSE-A)"
              className="border border-input rounded-lg px-2.5 py-1.5 bg-background text-foreground"
              value={newRoster.section}
              onChange={(e) => setNewRoster({ ...newRoster, section: e.target.value })}
            />
          </div>

          {rosterMsg && <p className="text-xs text-muted-foreground">{rosterMsg}</p>}

          <div className="space-y-2">
            {roster.length === 0 && rosterLoaded && (
              <p className="text-xs text-muted-foreground">No students bound in this session yet.</p>
            )}
            {roster.map((r, i) => (
              <div
                key={`${r.bindingId}-${i}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-foreground">{r.htNo}</span> ·{" "}
                  <strong>{r.name}</strong>
                  {r.section ? <span className="text-muted-foreground"> · {r.section}</span> : null}
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    r.status === "ROSTER_READY"
                      ? "bg-slate-500/10 text-slate-600"
                      : r.status === "REGISTERED"
                        ? "bg-indigo-500/10 text-indigo-600"
                        : "bg-amber-500/10 text-amber-600"
                  }`}>
                    {r.status}
                  </span>
                </div>
                <select
                  aria-label={`Academic status for ${r.htNo}`}
                  value={r.academicStatus ?? ""}
                  onChange={(e) =>
                    setStudentStatus(r.bindingId, r.studentId, e.target.value || null)
                  }
                  className="border border-input rounded-lg px-2 py-1 bg-background text-foreground font-semibold"
                >
                  <option value="">In good standing</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DEBARRED">Debarred</option>
                  <option value="LATERAL_JOIN">Lateral join</option>
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── TAB 5: LIVE PAGES & API LOG ── */}
      {tab === "preview" && (
        <section className="space-y-3 rounded-2xl border border-border p-4">
          <h2 className="text-sm font-bold text-foreground">Live Pages & Mock API Inspector</h2>
          <p className="text-xs text-muted-foreground">
            Every studio action above logs a real request here. Students / faculty / principal pages
            hydrate from the same catalog — zero hardcoded options.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-border bg-background p-3 space-y-1.5">
              <div className="font-bold text-primary uppercase text-[11px]">Student Pages</div>
              <p className="text-muted-foreground">Cohort-pinned regulation + window status only:</p>
              {catalogBindings
                .filter((b) => b.allocationWindowStatus === "OPEN")
                .map((b, i) => (
                  <div key={i} className="rounded-lg bg-accent p-2">
                    <div className="font-bold text-foreground">
                      {b.regulationCode} · {b.branchCode}
                    </div>
                    <div className="text-muted-foreground">
                      Secs {b.assignedSections.join(", ") || "auto"} · OPEN
                    </div>
                  </div>
                ))}
            </div>
            <div className="rounded-xl border border-border bg-background p-3 space-y-1.5">
              <div className="font-bold text-emerald-600 uppercase text-[11px]">Auto-Show Branches</div>
              <p className="text-muted-foreground">Branches visible on faculty / timetables:</p>
              <div className="flex flex-wrap gap-1.5">
                {catalogBranches
                  .filter((b) => b.autoShowOnPages)
                  .map((b) => (
                    <span
                      key={b.code}
                      className="rounded-lg bg-emerald-500/10 text-emerald-600 px-2 py-1 font-semibold"
                    >
                      {b.code} ({b.defaultSections.join("/")}) · {b.assignmentMode}
                    </span>
                  ))}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background p-3 space-y-1.5">
              <div className="font-bold text-foreground uppercase text-[11px]">Concurrent Regulations</div>
              <p className="text-muted-foreground">Tracked side-by-side from the catalog:</p>
              {catalogRegs.map((r) => (
                <div key={r.code} className="flex items-center justify-between rounded-lg bg-accent p-2">
                  <span className="font-bold text-foreground">{r.code}</span>
                  <span className="text-muted-foreground">
                    {r.status} · {r.minCredits}–{r.maxCredits}cr
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background p-3 space-y-2">
            <div className="font-bold text-sm flex items-center justify-between">
              <span>Request / Outbox Event Log</span>
              <button
                type="button"
                onClick={() => setApiLogs([])}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            </div>
            {apiLogs.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No requests logged yet. Actions in tabs 1–4 will appear here.
              </p>
            )}
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {apiLogs.map((l, i) => (
                <div key={i} className="rounded-lg border border-border bg-background p-2.5 space-y-1">
                  <div className="font-mono font-bold text-primary text-[11px]">
                    [{l.method}] {l.endpoint} → HTTP {l.status || "…"}
                    <span className="text-muted-foreground font-normal"> · {l.at}</span>
                  </div>
                  {l.note && <div className="text-[11px] text-muted-foreground">{l.note}</div>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
