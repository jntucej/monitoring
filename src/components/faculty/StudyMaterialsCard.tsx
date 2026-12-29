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
 */

import { Suspense, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Plus, Upload, FileText, Check } from "lucide-react";
import { useFacultyFocus } from "./FacultyFocusContext";
import { facultyButtonClass } from "@/components/faculty/shared/FacultyUI";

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

const INPUT_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

function StudyMaterialsInner() {
  const { focusClassId, focusSubject } = useFacultyFocus();
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const { data, loading, refresh } = useApiResource<MaterialsResp>(
    `/api/faculty/study-materials?class_id=${encodeURIComponent(focusClassId ?? "")}`,
    { ttlMs: 30_000 },
  );

  const materials = (data?.data?.materials ?? [])
    .filter((m) => (focusSubject ? m.subject_code === focusSubject : true))
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

  const submit = async () => {
    if (!focusClassId || !title.trim() || !subject.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = selectedFile
        ? await (async () => {
            const fd = new FormData();
            fd.append("file", selectedFile);
            fd.append("class_id", focusClassId);
            fd.append("subject_code", subject.trim());
            fd.append("title", title.trim());
            if (description.trim())
              fd.append("description", description.trim());
            return fetch("/api/faculty/study-materials/upload", {
              method: "POST",
              headers: getAuthHeaders(),
              credentials: "include",
              body: fd,
            });
          })()
        : await fetch("/api/faculty/study-materials", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...getAuthHeaders(),
            },
            credentials: "include",
            body: JSON.stringify({
              class_id: focusClassId,
              subject_code: subject.trim(),
              title: title.trim(),
              file_url: fileUrl.trim() || "#",
              description: description.trim() || null,
            }),
          });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(
          err?.error?.message ?? err?.message ?? `HTTP ${res.status}`,
        );
      }
      await refresh();
      setTitle("");
      setDescription("");
      setFileUrl("");
      setSelectedFile(null);
      setFormOpen(false);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <WidgetBoundary name="StudyMaterialsCard" title="Study materials">
      <div className="surface-card min-w-0 bg-bg-surface p-4">
        {loading ? <WidgetLoading /> : null}
        <div className="flex flex-col gap-3">
          {/* Header action */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-text-secondary">
              {focusSubject ? (
                <>
                  <Badge variant="entry" dot={false} className="font-mono">
                    {focusSubject}
                  </Badge>{" "}
                  materials
                </>
              ) : (
                "All subjects"
              )}
            </span>
            <button
              type="button"
              className={facultyButtonClass(
                "secondary",
                "md",
                justAdded ? "text-action-success" : "",
              )}
              onClick={() => setFormOpen((v) => !v)}
              disabled={!focusClassId}
            >
              {justAdded ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Upload className="size-3.5" aria-hidden="true" />
              )}
              {justAdded ? "Added" : "Upload"}
            </button>
          </div>

          {/* Inline upload form */}
          {formOpen && (
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated p-3">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g. Week 4 notes)"
                aria-label="Material title"
                className={INPUT_CLASS}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject code"
                  aria-label="Subject code"
                  className={`${INPUT_CLASS} font-mono sm:flex-1`}
                />
                <input
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="File URL (optional)"
                  aria-label="File URL"
                  className={`${INPUT_CLASS} font-mono sm:flex-1`}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  className="text-xs text-text-secondary"
                  htmlFor="material-file"
                >
                  Upload file (PDF / image / video) — optional; leave blank to
                  use a URL
                </label>
                <input
                  id="material-file"
                  type="file"
                  accept="application/pdf,image/*,video/mp4,video/webm"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  aria-label="Upload file"
                  className={`${INPUT_CLASS} file:mr-2 file:border-0 file:bg-transparent file:text-sm`}
                />
                {selectedFile && (
                  <span className="truncate text-xs text-text-secondary font-mono">
                    {selectedFile.name} (
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                  </span>
                )}
              </div>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description (optional)"
                aria-label="Description"
                className={INPUT_CLASS}
              />
              {error && (
                <p role="alert" className="text-sm text-text-error">
                  {error}
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  className={facultyButtonClass("ghost", "md")}
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={facultyButtonClass("primary", "md")}
                  onClick={submit}
                  disabled={
                    busy ||
                    !title.trim() ||
                    !subject.trim() ||
                    (!selectedFile && !fileUrl.trim())
                  }
                >
                  {busy ? (
                    "Saving…"
                  ) : (
                    <Plus className="size-3.5" aria-hidden="true" />
                  )}
                  Save
                </button>
              </div>
            </div>
          )}

          {/* List */}
          {materials.length === 0 ? (
            <EmptyState
              title="No materials yet"
              description={
                focusSubject
                  ? `No ${focusSubject} materials for this class.`
                  : "No materials for this class."
              }
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {materials.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-bg-elevated p-2.5"
                >
                  <FileText
                    className="size-4 shrink-0 text-text-secondary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-text-primary">
                      {m.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-text-secondary">
                      <Badge
                        variant="offline"
                        dot={false}
                        className="font-mono text-[10px]"
                      >
                        {m.subject_code}
                      </Badge>
                      {m.faculty_name && <span>by {m.faculty_name}</span>}
                      <span>
                        {new Date(m.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                  </div>
                  <a
                    href={m.file_url || "#"}
                    target={
                      m.file_url.startsWith("http") ? "_blank" : undefined
                    }
                    rel="noreferrer"
                    className="inline-flex min-h-11 shrink-0 items-center px-2 text-xs font-medium text-action-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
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
