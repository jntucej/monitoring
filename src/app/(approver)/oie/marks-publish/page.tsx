"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { Suspense, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { postJson } from "@/lib/utils";
import { CheckCircle2, Loader2, Send, AlertTriangle } from "lucide-react";
import type { Role } from "@/lib/types";

interface PublishResult {
  success: boolean;
  published?: number;
  examType?: string;
  error?: { code?: string; message?: string } | string;
}

const EXAM_TYPES = [
  { value: "INTERNAL", label: "Internal (Mid-Sem)" },
  { value: "CONTINUOUS", label: "Continuous Assessment" },
  { value: "MIDTERM", label: "Mid-Term" },
  { value: "LAB", label: "Lab" },
  { value: "FINAL", label: "Final / End-Sem" },
  { value: "PRACTICAL", label: "Practical" },
];

function MarksPublishInner() {
  const user = useAuthStore((s) => s.user);
  const [examType, setExamType] = useState("INTERNAL");
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [term, setTerm] = useState("");
  const [signOffNote, setSignOffNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ published: number; examType: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const publish = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const json = await postJson("/api/exam/results/publish", {
        examType,
        academicYear: Number(academicYear),
        term: term.trim() || undefined,
        signOffNote: signOffNote.trim() || undefined,
      });
      setResult({ published: Number(json.published ?? 0), examType: json.examType as string });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: "OIE", href: "/oie" },
          { label: "Marks Publish" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Controller (Examinations)"
        purpose="Publish locked faculty marks so students and parents can view them"
        contextLabel="Marks Publication"
        statusSummary="Select an exam window with LOCKED marks and publish them. After publishing, students can view their marks."
        why="Marks must be published by the Controller of Examinations after faculty locks them. Only LOCKED marks can be published."
        primaryAction={{ label: "Examination Reports", href: "/oie/examination-reports" }}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4" /> Publish locked marks
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-text-secondary">
              Exam type
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
                className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
              >
                {EXAM_TYPES.map((et) => (
                  <option key={et.value} value={et.value}>{et.label}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-text-secondary">
              Academic year
              <Input
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2027"
                className="mt-1"
              />
            </label>
            <label className="text-xs text-text-secondary">
              Term (optional)
              <Input
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Term 1"
                className="mt-1"
              />
            </label>
          </div>

          <label className="text-xs text-text-secondary">
            Sign-off note (optional)
            <Input
              value={signOffNote}
              onChange={(e) => setSignOffNote(e.target.value)}
              placeholder="Verified and approved for publication"
              className="mt-1"
            />
          </label>

          <Button onClick={publish} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Publish marks
          </Button>

          {result && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              Published {result.published} mark(s) for {result.examType}. Students can now view them.
            </div>
          )}
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How marks flow to students</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-text-secondary">
          <div className="flex items-start gap-2">
            <Badge variant="offline" className="mt-0.5">1</Badge>
            <span>Faculty enters marks as DRAFT via <code className="text-xs">/faculty/marks</code></span>
          </div>
          <div className="flex items-start gap-2">
            <Badge variant="offline" className="mt-0.5">2</Badge>
            <span>Faculty submits → marks become LOCKED (no further edits by faculty)</span>
          </div>
          <div className="flex items-start gap-2">
            <Badge variant="offline" className="mt-0.5">3</Badge>
            <span>Controller of Examinations publishes → marks become PUBLISHED</span>
          </div>
          <div className="flex items-start gap-2">
            <Badge variant="success" className="mt-0.5">4</Badge>
            <span>Students and parents can now view their marks via <code className="text-xs">/student/marks</code></span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function MarksPublishPage() {
  return (
    <AuthGuard allowedRoles={["controller_examinations", "admin", "sysadmin", "oie", "principal"] as Role[]}>
      <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center"><PageLoading /></div>}>
        <MarksPublishInner />
      </Suspense>
    <DrillDownNav links={[
  { href: "/oie", label: "Approvals" },
  { href: "/oie/examination-day-access", label: "Exam Day Access" },
  { href: "/oie/queue/pending", label: "Pending Queue" }
]} />
</AuthGuard>
  );
}