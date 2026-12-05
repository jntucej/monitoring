"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /faculty/materials — publish notes, slides and links per class.
 *
 * Backed by /api/faculty/study-materials (GET/POST). The server verifies the
 * caller teaches the class before accepting an upload. This page surfaces
 * the same feed the dashboard widgets read, but as a full workspace with the
 * subject and description fields.
 */
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, CheckCircle2, ExternalLink, Loader2, Plus } from "lucide-react";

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

export default function FacultyMaterialsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading materials…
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

  const publish = async () => {
    setError(null);
    setMessage(null);
    if (!classId || !title.trim() || !url.trim()) {
      setError("Pick a class, add a title and a link.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/faculty/study-materials", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          class_id: classId,
          subject_code: subject.trim() || undefined,
          title: title.trim(),
          file_url: url.trim(),
          kind,
          description: description.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? json?.error ?? `HTTP ${res.status}`);
      }
      setMessage("Material published.");
      setTitle("");
      setUrl("");
      setDescription("");
      await list.refresh();
      invalidateApiCache("/api/faculty/study-materials");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish material");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Materials" },
        ]}
      />
      <header>
        <h1 className="text-xl font-semibold text-text-primary">Study materials</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Share notes, slides and reference links. Students see them for their own class.
        </p>
      </header>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Plus className="h-4 w-4" /> Publish material</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {classesLoading ? (
            <p className="text-sm text-text-secondary">Loading your classes…</p>
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">No classes are assigned to you yet.</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-text-secondary">
                  Class
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                  >
                    <option value="">Select a class…</option>
                    {focusOptions.map((o) => (
                      <option key={o.classId} value={o.classId}>{o.className}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-text-secondary">
                  Subject (optional)
                  <Input value={subject} onChange={(e) => setSubject(e.target.value.toUpperCase())} placeholder="e.g. DS" className="mt-1" />
                </label>
              </div>

              <label className="block text-xs text-text-secondary">
                Title
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Week 4 — Normalization" className="mt-1" />
              </label>

              <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                <label className="text-xs text-text-secondary">
                  Link (URL)
                  <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="mt-1" />
                </label>
                <label className="text-xs text-text-secondary">
                  Type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                  >
                    {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </label>
              </div>

              <label className="block text-xs text-text-secondary">
                Description (optional)
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this covers" className="mt-1" />
              </label>

              <Button onClick={publish} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Publish
              </Button>
            </>
          )}
          {message && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {message}
            </p>
          )}
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4" /> Library ({materials.length})
          </CardTitle>
          <label className="text-xs text-text-secondary">
            Filter
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="ml-2 rounded-md border border-border bg-bg-surface px-2 py-1 text-xs text-text-primary"
            >
              <option value="">All my classes</option>
              {focusOptions.map((o) => (
                <option key={o.classId} value={o.classId}>{o.className}</option>
              ))}
            </select>
          </label>
        </CardHeader>
        <CardContent>
          {list.loading ? (
            <p className="py-4 text-center text-sm text-text-secondary">Loading materials…</p>
          ) : list.error ? (
            <p className="py-4 text-center text-sm text-amber-700">
              Materials are unavailable right now ({list.error}).
            </p>
          ) : materials.length === 0 ? (
            <p className="py-4 text-center text-sm text-text-secondary">No materials published yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {materials.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-text-primary">{m.title}</span>
                      <Badge variant="entry">{m.kind}</Badge>
                      {m.subject_code && <Badge variant="offline">{m.subject_code}</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-text-secondary">
                      {labelFor(m.class_id)} · {new Date(m.created_at).toLocaleDateString()}
                      {m.description ? ` · ${m.description}` : ""}
                    </div>
                  </div>
                  <a
                    href={m.file_url ?? m.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-sky-600 hover:underline"
                  >
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/faculty/academics" className="text-xs text-action-primary underline">Academics →</Link>
        <Link href="/faculty/attendance" className="text-xs text-action-primary underline">Attendance →</Link>
        <Link href="/faculty/marks" className="text-xs text-action-primary underline">Marks →</Link>
        <Link href="/faculty/assignments" className="text-xs text-action-primary underline">Assignments →</Link>
        <Link href="/faculty/materials" className="text-xs text-action-primary underline">Materials →</Link>
      </div>
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/faculty/academics" className="text-xs text-action-primary underline">Academics →</Link>
        <Link href="/faculty/attendance" className="text-xs text-action-primary underline">Attendance →</Link>
        <Link href="/faculty/marks" className="text-xs text-action-primary underline">Marks →</Link>
        <Link href="/faculty/assignments" className="text-xs text-action-primary underline">Assignments →</Link>
        <Link href="/faculty/materials" className="text-xs text-action-primary underline">Materials →</Link>
      </div>      <DrillDownNav links={ [
  { href: "/faculty/academics", label: "Academics" },
  { href: "/faculty/attendance", label: "Attendance" },
  { href: "/faculty/marks", label: "Marks" },
  { href: "/faculty/assignments", label: "Assignments" },
  { href: "/faculty/materials", label: "Materials" },
] } />

    </div>
  );
}
