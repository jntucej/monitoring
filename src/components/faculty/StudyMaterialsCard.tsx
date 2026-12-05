"use client";

/**
 * StudyMaterialsCard — upload + manage study materials for the focused class.
 *
 * Lists the faculty's study materials for the focused class (all subjects, or
 * the focused subject when one is selected), each row with title + subject
 * chip + updated date + a manage affordance. The "Upload" button opens an
 * inline form (title + optional description + file URL) that POSTs to
 * /api/faculty/study-materials — the existing backend endpoint — then
 * refreshes the list.
 *
 * This is the "how they upload and manage those things" surface the
 * dashboard lacked: the endpoint was wired but never surfaced. Every field
 * mirrors the study_materials column names (class_id, subject_code, title,
 * file_url, description) so the UI and the schema agree.
 */

import { Suspense, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Upload, FileText, Check } from "lucide-react";
import { useFacultyFocus } from "./FacultyFocusContext";

interface Material {
  id: string;
  class_id: string;
  subject_code: string;
  title: string;
  description: string | null;
  file_url: string;
  faculty_name: string | null;
  created_at: string;
}
interface MaterialsResp {
  success: boolean;
  data: { materials: Material[] };
}

function StudyMaterialsInner() {
  const { focusClassId, focusSubject } = useFacultyFocus();
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [subject, setSubject] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const { data, loading, refresh } = useApiResource<MaterialsResp>(
    `/api/faculty/study-materials?class_id=${encodeURIComponent(focusClassId ?? "")}`,
    { ttlMs: 30_000 },
  );

  const materials = (data?.data?.materials ?? [])
    .filter((m) => (focusSubject ? m.subject_code === focusSubject : true))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const submit = async () => {
    if (!focusClassId || !title.trim() || !subject.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/faculty/study-materials", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          class_id: focusClassId,
          subject_code: subject.trim(),
          title: title.trim(),
          file_url: fileUrl.trim() || "#",
          description: description.trim() || null,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refresh();
      setTitle("");
      setDescription("");
      setFileUrl("");
      setFormOpen(false);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 2000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <WidgetBoundary name="StudyMaterialsCard" title="Study materials">
      <div className="surface-card bg-bg-surface p-4">
      {loading ? <WidgetLoading /> : null}
      <div className="flex flex-col gap-3">
        {/* Header action */}
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary">
            {focusSubject ? (
              <>
                <Badge variant="entry" dot={false} className="font-mono">{focusSubject}</Badge> materials
              </>
            ) : (
              "All subjects"
            )}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-xs"
            onClick={() => setFormOpen((v) => !v)}
            disabled={!focusClassId}
          >
            {justAdded ? <Check className="mr-1 h-3 w-3" /> : <Upload className="mr-1 h-3 w-3" />}
            {justAdded ? "Added" : "Upload"}
          </Button>
        </div>

        {/* Inline upload form */}
        {formOpen && (
          <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/40">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Week 4 notes)"
              aria-label="Material title"
              className="h-8 text-xs"
            />
            <div className="flex gap-2">
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject code"
                aria-label="Subject code"
                className="h-8 flex-1 font-mono text-xs"
              />
              <Input
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="File URL (optional)"
                aria-label="File URL"
                className="h-8 flex-1 font-mono text-xs"
              />
            </div>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              aria-label="Description"
              className="h-8 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={busy || !title.trim() || !subject.trim()}>
                {busy ? "Saving…" : <Plus className="mr-1 h-3 w-3" />}
                Save
              </Button>
            </div>
          </div>
        )}

        {/* List */}
        {materials.length === 0 ? (
          <EmptyState
            title="No materials yet"
            description={focusSubject ? `No ${focusSubject} materials for this class.` : "No materials for this class."}
          />
        ) : (
          <ul className="flex flex-col gap-2 overflow-y-auto">
            {materials.map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-3 rounded-lg border border-surface-200 bg-surface-50 p-2.5 dark:border-surface-800 dark:bg-surface-900/40"
              >
                <FileText className="h-4 w-4 shrink-0 text-text-secondary" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-text-primary">{m.title}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-text-secondary">
                    <Badge variant="offline" dot={false} className="font-mono text-[10px]">
                      {m.subject_code}
                    </Badge>
                    {m.faculty_name && <span>by {m.faculty_name}</span>}
                    <span>{new Date(m.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
                <a
                  href={m.file_url || "#"}
                  target={m.file_url.startsWith("http") ? "_blank" : undefined}
                  rel="noreferrer"
                  className="text-[10px] font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  Open
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
    </WidgetBoundary>
  );
}

export function StudyMaterialsCard() {
  return (
    <Suspense fallback={<WidgetLoading />}>
      <StudyMaterialsInner />
    </Suspense>
  );
}
