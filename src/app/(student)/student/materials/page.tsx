"use client";

import React, { Suspense, useState } from "react";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { Loader2, BookOpen, ExternalLink, FileText, Video, Folder, Link as LinkIcon } from "lucide-react";

interface Material {
  id: string;
  class_id: string;
  faculty_id: string;
  subject_code: string | null;
  title: string;
  description: string | null;
  url: string;
  file_url: string;
  kind: string;
  created_at: string;
  faculty_name: string;
}

interface MaterialsResp {
  success: boolean;
  data: { materials: Material[] };
}

const KIND_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  PDF: FileText,
  VIDEO: Video,
  LINK: LinkIcon,
  FOLDER: Folder,
  OTHER: BookOpen,
};

function StudentMaterialsInner() {
  const res = useApiResource<MaterialsResp>("/api/faculty/study-materials", { ttlMs: 20_000 });
  const materials = res.data?.data?.materials ?? [];

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: "Student", href: "/student" },
          { label: "Materials" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Student"
        purpose="Access study materials uploaded by your faculty"
        contextLabel="Study Materials"
        statusSummary="View PDFs, videos, links, and other resources shared by your teachers."
        why="Faculty upload study materials for your classes. Review them to prepare for exams and assignments."
      />

      {res.loading && materials.length === 0 ? (
        <ListSkeleton rows={4} />
      ) : res.error ? (
        <div className="py-4 text-center text-sm text-amber-700">
          Failed to load materials: {res.error}
        </div>
      ) : materials.length === 0 ? (
        <EmptyState
          title="No materials yet"
          description="Your faculty haven't uploaded any study materials for your classes yet."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {materials.map((m) => {
            const Icon = KIND_ICONS[m.kind] ?? BookOpen;
            return (
              <Card key={m.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-bg-elevated p-2">
                      <Icon className="h-5 w-5 text-action-info" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-semibold text-text-primary">{m.title}</h3>
                        <Badge variant="offline" className="text-[10px]">{m.kind}</Badge>
                      </div>
                      {m.subject_code && (
                        <div className="mt-0.5 text-xs text-text-muted">{m.subject_code}</div>
                      )}
                      {m.description && (
                        <p className="mt-1 text-xs text-text-secondary line-clamp-2">{m.description}</p>
                      )}
                      <div className="mt-2 text-[10px] text-text-muted">
                        By {m.faculty_name} · {new Date(m.created_at).toLocaleDateString()}
                      </div>
                      <a
                        href={m.url || m.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function StudentMaterialsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-sm text-text-muted">Loading materials...</div>}>
      <StudentMaterialsInner />
    </Suspense>
  );
}