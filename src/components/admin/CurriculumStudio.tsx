"use client";
import { useState, useMemo } from "react";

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
}

export default function AdminCurriculumStudio() {
  const [template, setTemplate] = useState<keyof typeof TEMPLATE_PRESETS>("BTECH_SEM3");
  const [draft, setDraft] = useState<DraftState>(TEMPLATE_PRESETS.BTECH_SEM3);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [windows, setWindows] = useState<Window[]>([]);
  const [loading, setLoading] = useState(false);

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

  const openWindows = useMemo(() => windows.filter((w) => w.status === "OPEN"), [windows]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="text-xl font-bold text-foreground">
        Admin Curriculum Studio & Allocation Windows
      </h1>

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

      {/* ── Allocation Windows ── */}
      <section className="space-y-3 rounded-2xl border border-border p-4">
        <h2 className="text-sm font-bold text-foreground">
          Allocation Windows ({windows.length})
        </h2>
        {windows.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No windows yet. Save a curriculum above to create one.
          </p>
        )}
        <div className="space-y-2">
          {windows.map((w) => (
            <div
              key={w.window_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div className="space-y-0.5 text-xs">
                <div className="font-bold text-foreground">{w.cohort_label}</div>
                <div className="text-muted-foreground">
                  {w.opens_at.slice(0, 10)} → {w.closes_at.slice(0, 10)} · {w.seat_rule}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    w.status === "OPEN"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {w.status}
                </span>
                <button
                  type="button"
                  onClick={() => toggleWindow(w.window_id)}
                  className="rounded-lg bg-foreground px-3 py-1 text-xs font-semibold text-background"
                >
                  {w.status === "OPEN" ? "Close" : "Open"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
