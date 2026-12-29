"use client";

/**
 * /faculty/materials — publish notes, slides and links per class.
 *
 * Backed by /api/faculty/study-materials (GET/POST). The server verifies the
 * caller teaches the class before accepting an upload. This page surfaces
 * the same feed the dashboard widgets read, but as a full workspace with the
 * subject and description fields.
 */
import React, { useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders } from "@/lib/utils";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
} from "lucide-react";
import {
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FACULTY_PAGE_CLASS,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

interface Material {
  id: string;
  class_id: string;
  subject_code: string | null;
  title: string;
  description: string | null;
  url: string;
  file_url?: string;
  kind: string;
  created_at: string;
  faculty_name?: string;
}

interface MaterialsResp {
  success: boolean;
  data: { materials: Material[] };
}

const KINDS = ["PDF", "VIDEO", "LINK", "FOLDER", "OTHER"] as const;

const FIELD_CLASS =
  "mt-1.5 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

export default function FacultyMaterialsPage() {
  return (
    <React.Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyInlineLoading label="Loading materials…" />
        </div>
      }
    >
      <MaterialsInner />
    </React.Suspense>
  );
}

function MaterialsInner() {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const [classFilter, setClassFilter] = useUrlState("class");
  const list = useApiResource<MaterialsResp>(
    classFilter
      ? `/api/faculty/study-materials?class_id=${encodeURIComponent(classFilter)}`
      : "/api/faculty/study-materials",
    { ttlMs: 20_000 },
  );

  const [classId, setClassId] = useState("");
  const [subject, setSubject] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [kind, setKind] = useState<string>("PDF");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const labelFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of focusOptions) m.set(o.classId, o.className);
    return (id: string) => m.get(id) ?? id.slice(0, 8);
  }, [focusOptions]);

  const materials = list.data?.data?.materials ?? [];

  const subjectOptions = useMemo(() => {
    const o = focusOptions.find((f) => f.classId === classId);
    return o?.subjects?.length ? o.subjects : [];
  }, [focusOptions, classId]);

  const publish = async () => {
    setError(null);
    setMessage(null);
    if (!classId || !title.trim() || !subject.trim()) {
      setError("Pick a class, subject and add a title.");
      return;
    }
    if (!file && !url.trim()) {
      setError("Add a file or a link to publish.");
      return;
    }
    setBusy(true);
    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.append("class_id", classId);
        fd.append("subject_code", subject.trim().toUpperCase());
        fd.append("title", title.trim());
        fd.append("kind", kind);
        if (description.trim()) fd.append("description", description.trim());
        fd.append("file", file, file.name);
        res = await fetch("/api/faculty/study-materials/upload", {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: fd,
        });
      } else {
        res = await fetch("/api/faculty/study-materials", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify({
            class_id: classId,
            subject_code: subject.trim().toUpperCase(),
            title: title.trim(),
            file_url: url.trim(),
            kind,
            description: description.trim() || undefined,
          }),
        });
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setMessage("Material published.");
      setTitle("");
      setUrl("");
      setSubject("");
      setDescription("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await list.refresh();
      invalidateApiCache("/api/faculty/study-materials");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish material");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${FACULTY_PAGE_CLASS} max-w-5xl`}>
      <Breadcrumbs
        items={[{ label: "Workbench", href: "/faculty" }, { label: "Materials" }]}
      />

      <FacultyPageHeader
        title="Study materials"
        subtitle="Share notes, slides and reference links. Students see them for their own class."
        icon={BookOpen}
      />

      <FacultyCard title="Publish material" icon={Plus}>
        <div className="space-y-3">
          {classesLoading ? (
            <FacultyInlineLoading label="Loading your classes…" />
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No classes are assigned to you yet.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-text-secondary">
                  Class
                  <select
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      setSubject("");
                    }}
                    className={FIELD_CLASS}
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>
                        {o.className}
                      </option>
                    ))}
                  </select>
                </label>
                {subjectOptions.length > 0 ? (
                  <label className="block text-xs font-semibold text-text-secondary">
                    Subject <span className="text-action-danger">*</span>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className={FIELD_CLASS}
                    >
                      <option value="">Publish for which subject…</option>
                      {subjectOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="block text-xs font-semibold text-text-secondary">
                    Subject <span className="text-action-danger">*</span>
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value.toUpperCase())}
                      placeholder="e.g. DS"
                      className={FIELD_CLASS}
                    />
                  </label>
                )}
              </div>

              <label className="block text-xs font-semibold text-text-secondary">
                Title
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Week 4 — Normalization"
                  className={FIELD_CLASS}
                />
              </label>

              <label className="block text-xs font-semibold text-text-secondary">
                File (PDF, DOC, PPT, XLS, image, ZIP, video — optional)
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full cursor-pointer text-sm text-text-secondary file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-bg-surface file:px-3 file:py-2 file:text-xs file:font-semibold file:text-text-primary"
                />
                {file && (
                  <span className="mt-1 block text-xs text-text-secondary">{file.name}</span>
                )}
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <label className="block text-xs font-semibold text-text-secondary">
                  Link (URL) — leave empty if uploading a file
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://…"
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">
                  Type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className={FIELD_CLASS}
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-text-secondary">
                Description (optional)
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What this covers"
                  className={FIELD_CLASS}
                />
              </label>

              <button
                type="button"
                onClick={publish}
                disabled={busy}
                className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                Publish
              </button>
            </>
          )}
          {message && (
            <FacultyAlert tone="success">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4" aria-hidden="true" /> {message}
              </span>
            </FacultyAlert>
          )}
          {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}
        </div>
      </FacultyCard>

      <FacultyCard
        title={`Library (${materials.length})`}
        icon={BookOpen}
        action={
          <label className="flex items-center gap-2 text-xs text-text-secondary">
            <span className="font-semibold">Filter</span>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-11 rounded-lg border border-border bg-bg-surface px-2 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="">All my classes</option>
              {focusOptions.map((o) => (
                <option key={o.classId} value={o.classId}>
                  {o.className}
                </option>
              ))}
            </select>
          </label>
        }
      >
        {list.loading ? (
          <FacultyInlineLoading label="Loading materials…" />
        ) : list.error ? (
          <p className="py-6 text-center text-sm text-action-warning">
            Materials are unavailable right now ({list.error}).
          </p>
        ) : materials.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            No materials published yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {materials.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-text-primary">{m.title}</span>
                    <Badge variant="entry">{m.kind}</Badge>
                    {m.subject_code && <Badge variant="offline">{m.subject_code}</Badge>}
                  </div>
                  <div className="mt-1 break-words text-xs text-text-secondary">
                    {labelFor(m.class_id)} · {new Date(m.created_at).toLocaleDateString()}
                    {m.description ? ` · ${m.description}` : ""}
                  </div>
                </div>
                <a
                  href={m.file_url ?? m.url}
                  target="_blank"
                  rel="noreferrer"
                  className={facultyButtonClass("secondary", "md", "shrink-0")}
                >
                  Open <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </FacultyCard>

      <DrillDownNav
        links={[
          { href: "/faculty/academics", label: "Academics" },
          { href: "/faculty/attendance", label: "Attendance" },
          { href: "/faculty/marks", label: "Marks" },
          { href: "/faculty/assignments", label: "Assignments" },
          { href: "/faculty/materials", label: "Materials" },
        ]}
      />
    </div>
  );
}
