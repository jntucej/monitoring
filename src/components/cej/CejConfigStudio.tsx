"use client";

import { useEffect, useMemo, useState } from "react";
import { Tabs } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  BookOpen, Users, Upload, ShieldCheck,
  FileText, RefreshCw, CheckCircle2, Sparkles, ArrowRight,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

/* ------------------------------------------------------------------ */
/* Types — populated from /api/config/catalog; zero hardcoded data.   */
/* ------------------------------------------------------------------ */
type Catalog = {
  regulations: any[];
  branches: any[];
  bindings: any[];
  rollFormatRules: any[];
  allocationWindows: any[];
  curriculumSubjects: any[];
  courseOfferings: any[];
  facultyProfiles: any[];
  mentorGroups: any[];
  timetableSlots: any[];
  roleCapabilities: any[];
};

type StudioTab = "catalog" | "imports" | "faculty" | "mentors" | "student";

const TABS: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
  { id: "catalog", label: "Catalog", icon: <BookOpen size={14} /> },
  { id: "imports", label: "Import Workbench", icon: <Upload size={14} /> },
  { id: "faculty", label: "Faculty", icon: <Users size={14} /> },
  { id: "mentors", label: "Mentor Groups", icon: <Sparkles size={14} /> },
  { id: "student", label: "Student View", icon: <FileText size={14} /> },
];

function statusBadge(status: string): BadgeVariant {
  const s = status.toUpperCase();
  if (["OPEN", "ACTIVE", "APPROVED_GROUPED"].includes(s)) return "success";
  if (["CLOSED", "REJECTED", "CANCELLED", "ERROR"].includes(s)) return "error";
  if (["DRAFT", "DOWNTIME", "WARNING"].includes(s)) return "dayout";
  return "leave";
}

export function CejConfigStudio() {
  const token = useAuthStore((s) => s.token);
  const currentSessionToken = useAuthStore((s) => s.user?.currentSessionToken);
  const { addToast } = useUIStore();

  const headers = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = `Bearer ${token}`;
    if (currentSessionToken) h["X-Session-Token"] = currentSessionToken;
    return h;
  }, [token, currentSessionToken]);

  const [activeTab, setActiveTab] = useState<StudioTab>("catalog");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);

  // import workbench
  const [csvText, setCsvText] = useState("");
  const [importResult, setImportResult] = useState<any>(null);
  const [importing, setImporting] = useState(false);

  // student view
  const [htNo, setHtNo] = useState("");
  const [options, setOptions] = useState<any>(null);
  const [selectedOfferings, setSelectedOfferings] = useState<string[]>([]);
  const [submitResult, setSubmitResult] = useState<any>(null);

  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/config/catalog", { headers });
      const json = await res.json();
      if (json.success) setCatalog(json.data);
      else addToast({ variant: "error", title: "Catalog load failed", message: json.error?.message || "HTTP " + res.status });
    } catch (e: any) {
      addToast({ variant: "error", title: "Catalog load failed", message: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCatalog(); }, []);

  const handleValidate = async () => {
    setImporting(true);
    try {
      const res = await fetch("/api/admin/imports/students/validate", {
        method: "POST", headers, body: JSON.stringify({ csv: csvText }),
      });
      const json = await res.json();
      if (json.success) {
        setImportResult(json.data);
        addToast({
          variant: "success", title: "Validation complete",
          message: `${json.data.valid} valid, ${json.data.warning} warning, ${json.data.error} error`,
        });
      } else {
        addToast({ variant: "error", title: "Validation failed", message: json.error?.message });
      }
    } catch (e: any) {
      addToast({ variant: "error", title: "Validate error", message: e.message });
    } finally {
      setImporting(false);
    }
  };

  const handleCommit = async () => {
    if (!importResult?.batchCode) return;
    setImporting(true);
    try {
      const res = await fetch("/api/admin/imports/students/commit", {
        method: "POST", headers, body: JSON.stringify({ batchCode: importResult.batchCode }),
      });
      const json = await res.json();
      if (json.success) {
        addToast({
          variant: "success", title: "Committed",
          message: `${json.data.committed} committed, ${json.data.skippedDuplicates ?? 0} duplicates skipped`,
        });
        setImportResult(null);
      } else {
        addToast({ variant: "error", title: "Commit failed", message: json.error?.message });
      }
    } catch (e: any) {
      addToast({ variant: "error", title: "Commit error", message: e.message });
    } finally {
      setImporting(false);
    }
  };

  const handleOptions = async () => {
    if (!htNo.trim()) return;
    try {
      const res = await fetch(`/api/registrations/options?ht_no=${encodeURIComponent(htNo.trim())}`, { headers });
      const json = await res.json();
      if (json.success) setOptions(json.data);
      else addToast({ variant: "error", title: "Options load failed", message: json.error?.message });
    } catch (e: any) {
      addToast({ variant: "error", title: "Options error", message: e.message });
    }
  };

  const handleSubmit = async () => {
    if (!options || selectedOfferings.length === 0) return;
    try {
      const res = await fetch("/api/registrations/submit", {
        method: "POST", headers,
        body: JSON.stringify({
          htNo: options.student.htNo ?? htNo,
          offeringIds: selectedOfferings,
          windowId: options.window?.id,
          regulationId: options.regulation?.id,
          semesterNo: options.regulation?.semesterNo,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSubmitResult(json.data);
        addToast({ variant: "success", title: "Registration submitted", message: `${json.data.totalCredits} credits` });
      } else {
        addToast({ variant: "error", title: "Submission failed", message: json.error?.message });
      }
    } catch (e: any) {
      addToast({ variant: "error", title: "Submit error", message: e.message });
    }
  };

  if (loading || !catalog) {
    return (
      <div className="space-y-4">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <RefreshCw size={14} className="animate-spin" /> Loading configuration catalog…
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Catalog summary */}
      <Card className="p-4">
        <div className="mb-3 flex items-center gap-4 text-xs">
          <div>
            <span className="text-[var(--text-muted)]">Regulations</span>
            <span className="ml-2">{catalog.regulations.length}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Branches</span>
            <span className="ml-2">{catalog.branches.length}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Offerings</span>
            <span className="ml-2">{catalog.courseOfferings.length}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Faculty</span>
            <span className="ml-2">{catalog.facultyProfiles.length}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={fetchCatalog} className="ml-auto">
            <RefreshCw size={14} />
          </Button>
        </div>
      </Card>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab((v as StudioTab) ?? activeTab)}>
        <Tabs.List>
          {TABS.map((t) => (
            <Tabs.Tab key={t.id} value={t.id}>
              <span className="inline-flex items-center gap-1">{t.icon}{t.label}</span>
            </Tabs.Tab>
          ))}
        </Tabs.List>

        {/* ── Catalog panel ── */}
        <Tabs.Panel value="catalog">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Regulations ({catalog.regulations.length})</h3>
              {catalog.regulations.map((r: any) => (
                <div key={r.code} className="mb-2 rounded border border-[var(--border)] p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono">{r.code}</span>
                    <Badge variant={statusBadge(r.status)}>{r.status}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">{r.description}</div>
                </div>
              ))}
            </Card>

            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Allocation Windows ({catalog.allocationWindows.length})</h3>
              {catalog.allocationWindows.map((w: any) => (
                <div key={w.id} className="mb-2 rounded border border-[var(--border)] p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>{w.cohortLabel ?? w.label ?? w.id}</span>
                    <Badge variant={statusBadge(w.status)}>{w.status}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">
                    {w.opensAt ? `Opens ${w.opensAt}` : ""} {w.closesAt ? `· closes ${w.closesAt}` : ""}
                  </div>
                </div>
              ))}
            </Card>

            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Roll Format Rules ({catalog.rollFormatRules.length})</h3>
              {catalog.rollFormatRules.map((r: any) => (
                <div key={r.ruleCode} className="mb-2 rounded border border-[var(--border)] p-3 text-xs">
                  <div className="font-mono">{r.ruleCode}</div>
                  <div className="text-[var(--text-muted)]">{r.exampleRoll}</div>
                </div>
              ))}
            </Card>

            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Curriculum Subjects ({catalog.curriculumSubjects.length})</h3>
              {catalog.curriculumSubjects.slice(0, 12).map((s: any) => (
                <div key={s.id} className="mb-1 text-xs">
                  <span className="font-mono">{s.courseCode}</span>
                  <span className="text-[var(--text-muted)]"> — {s.title}</span>
                </div>
              ))}
            </Card>
          </div>
        </Tabs.Panel>

        {/* ── Imports panel ── */}
        <Tabs.Panel value="imports">
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold">Student CSV / JSON Import Workbench</h3>
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              Paste CSV (header: ht_no,name,department,section) or JSON array. Dry-run stages rows;
              commit atomically commits VALID + WARNING rows, quarantines ERROR rows.
            </p>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"ht_no,name,department,section\n2023CSE001,Ananya,CSE,A"}
              className="mb-3 h-32 w-full rounded border border-[var(--border)] bg-transparent p-3 font-mono text-xs outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
            <div className="flex gap-2">
              <Button onClick={handleValidate} disabled={importing || !csvText.trim()}>
                <ShieldCheck size={14} /> {importing ? "Validating…" : "Dry-Run Validate"}
              </Button>
              {importResult?.batchCode && (
                <Button variant="secondary" onClick={handleCommit}>
                  <CheckCircle2 size={14} /> Commit Valid Rows ({(importResult.valid ?? 0) + (importResult.warning ?? 0)})
                </Button>
              )}
            </div>
            {importResult && (
              <div className="mt-4 rounded border border-[var(--border)] p-3">
                <div className="mb-2 flex gap-4 text-xs">
                  <span className="text-[var(--action-primary)]">{importResult.valid} valid</span>
                  <span className="text-[var(--action-warning)]">{importResult.warning} warning</span>
                  <span className="text-[var(--action-error)]">{importResult.error} error</span>
                </div>
                {(importResult.rows ?? []).slice(0, 10).map((r: any) => (
                  <div key={r.row} className="mb-1 text-xs">
                    <span className="font-mono">{r.htNo}</span>
                    <Badge variant={statusBadge(r.status)}>{r.status}</Badge>
                    {r.errors?.length > 0 && <span className="ml-2 text-[var(--action-error)]">{r.errors.join("; ")}</span>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Tabs.Panel>

        {/* ── Faculty panel ── */}
        <Tabs.Panel value="faculty">
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold">Faculty Profiles ({catalog.facultyProfiles.length})</h3>
            {catalog.facultyProfiles.map((f: any) => (
              <div key={f.id} className="mb-2 flex items-center justify-between rounded border border-[var(--border)] p-3 text-sm">
                <div>
                  <div>{f.displayName}</div>
                  <div className="text-xs text-[var(--text-muted)]">{f.designation ?? ""} · {f.departmentCode ?? ""}</div>
                </div>
                <div className="flex items-center gap-2">
                  {f.isMentorEligible && <Badge variant="success">Mentor-eligible</Badge>}
                  <Badge variant={f.isActive ? "success" : "error"}>{f.isActive ? "ACTIVE" : "INACTIVE"}</Badge>
                </div>
              </div>
            ))}
          </Card>
        </Tabs.Panel>

        {/* ── Mentor groups panel ── */}
        <Tabs.Panel value="mentors">
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold">Mentor Groups ({catalog.mentorGroups.length})</h3>
            {catalog.mentorGroups.map((g: any) => (
              <div key={g.id} className="mb-2 rounded border border-[var(--border)] p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span>{g.label}</span>
                  <Badge variant={statusBadge(g.status)}>{g.status}</Badge>
                </div>
                <div className="mt-1 text-xs text-[var(--text-muted)]">
                  {g.mentorName ?? "Unassigned mentor"} · target {g.targetSize} · {g.currentCount ?? 0} enrolled
                </div>
              </div>
            ))}
          </Card>
        </Tabs.Panel>

        {/* ── Student pre-made registration view ── */}
        <Tabs.Panel value="student">
          <Card className="p-4">
            <h3 className="mb-2 text-sm font-semibold">Student Pre-Made Registration View</h3>
            <div className="mb-4 flex items-end gap-2">
              <Input
                label="Hall Ticket No."
                value={htNo}
                onChange={(e) => setHtNo(e.target.value)}
                placeholder="e.g. 2023CSE001"
                className="w-64"
              />
              <Button onClick={handleOptions} disabled={!htNo.trim()}>
                <ArrowRight size={14} /> Load Options
              </Button>
            </div>

            {options && (
              <div>
                <div className="mb-4 flex flex-wrap gap-4 text-xs text-[var(--text-muted)]">
                  <span>Student: <b className="text-[var(--text-primary)]">{options.student.name}</b></span>
                  {options.regulation && (
                    <span>Regulation: <b className="text-[var(--text-primary)]">{options.regulation.code}</b> ({options.regulation.minCredits}–{options.regulation.maxCredits} cr)</span>
                  )}
                  {options.window && (
                    <span>Window: <Badge variant={statusBadge(options.window.status)}>{options.window.status}</Badge></span>
                  )}
                </div>

                <div className="space-y-2">
                  {options.options.map((o: any) => (
                    <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded border border-[var(--border)] p-3 text-sm hover:bg-[var(--bg-elevated)]">
                      <input
                        type="checkbox"
                        checked={selectedOfferings.includes(o.id)}
                        onChange={() => {
                          setSelectedOfferings((prev) =>
                            prev.includes(o.id) ? prev.filter((x: string) => x !== o.id) : [...prev, o.id]
                          );
                        }}
                        className="mt-1"
                      />
                      <div>
                        <div className="font-medium">{o.title} <span className="font-mono text-xs text-[var(--text-muted)]">({o.courseCode})</span></div>
                        {o.optionHelperText && <div className="mt-1 text-xs text-[var(--text-muted)]">{o.optionHelperText}</div>}
                        <div className="mt-1 text-xs text-[var(--text-muted)]">{o.credits} credits · {o.category}</div>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <Button onClick={handleSubmit} disabled={selectedOfferings.length === 0 || !options.activeWindowOpen}>
                    <CheckCircle2 size={14} /> Submit Registration
                  </Button>
                  {!options.activeWindowOpen && (
                    <span className="text-xs text-[var(--action-warning)]">Window is closed — submissions are disabled</span>
                  )}
                </div>
                {submitResult && (
                  <div className="mt-3 rounded border border-[var(--action-primary)]/30 bg-[var(--action-primary)]/10 p-3 text-sm">
                    <CheckCircle2 size={14} className="text-[var(--action-primary)]" />
                    <span className="ml-2">Submitted: {submitResult.totalCredits} credits, status {submitResult.status}</span>
                  </div>
                )}
              </div>
            )}
          </Card>
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}
