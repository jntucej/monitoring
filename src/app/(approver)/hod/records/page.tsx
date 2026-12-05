"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState, Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BookOpen, Users, Star, FileText, Clock, AlertTriangle,
  CheckCircle2, XCircle, ArrowRight, Search,
} from "lucide-react";
import Link from "next/link";

type EntityType =
  | "approvals"
  | "complaints"
  | "reviews"
  | "classes"
  | "faculty"
  | "movements"
  | "exam-proposals"
  | "flexible-classes"
  | "notifications";

const ENTITY_TABS: Array<{ id: EntityType; label: string; icon: React.ReactNode }> = [
  { id: "approvals", label: "Approvals", icon: <CheckCircle2 className="h-4 w-4" /> },
  { id: "complaints", label: "Complaints", icon: <AlertTriangle className="h-4 w-4" /> },
  { id: "reviews", label: "Class Reviews", icon: <Star className="h-4 w-4" /> },
  { id: "classes", label: "Classes", icon: <BookOpen className="h-4 w-4" /> },
  { id: "faculty", label: "Faculty", icon: <Users className="h-4 w-4" /> },
  { id: "movements", label: "Movements", icon: <ArrowRight className="h-4 w-4" /> },
  { id: "exam-proposals", label: "Exam Proposals", icon: <FileText className="h-4 w-4" /> },
  { id: "flexible-classes", label: "Flexible Classes", icon: <Clock className="h-4 w-4" /> },
  { id: "notifications", label: "Notifications", icon: <Star className="h-4 w-4" /> },
];

interface GenericRecord {
  id: string;
  title: string;
  sub?: string;
  status?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export function RecordsHub() {
  const [active, setActive] = useState<EntityType>("approvals");
  const [search, setSearch] = useState("");

  // Fetch data based on active tab
  const { data: approvals, loading: l1 } = useApiResource<{ data: { items?: GenericRecord[] } }>(
    active === "approvals" ? "/api/permissions?stage=hod&status=PENDING" : null,
    { ttlMs: 30_000 },
  );
  const { data: complaints, loading: l2 } = useApiResource<{ data: { items?: GenericRecord[] } }>(
    active === "complaints" ? "/api/complaints?status=OPEN" : null,
    { ttlMs: 30_000 },
  );
  const { data: reviews, loading: l3 } = useApiResource<{ data: { faculty?: Array<{ facultyId: string; facultyName: string | null; total: number; avg: number | null }> } }>(
    active === "reviews" ? "/api/class-sessions/reviews/summary?dept=me" : null,
    { ttlMs: 60_000 },
  );
  const { data: classes, loading: l4 } = useApiResource<{ data: GenericRecord[] }>(
    active === "classes" ? "/api/classes" : null,
    { ttlMs: 30_000 },
  );
  const { data: faculty, loading: l5 } = useApiResource<{ data: GenericRecord[] }>(
    active === "faculty" ? "/api/hod/faculty" : null,
    { ttlMs: 30_000 },
  );
  const { data: examProposals, loading: l6 } = useApiResource<{ data: { proposals?: GenericRecord[] } }>(
    active === "exam-proposals" ? "/api/hod/exam-review" : null,
    { ttlMs: 30_000 },
  );
  const { data: flexible, loading: l7 } = useApiResource<{ data: GenericRecord[] }>(
    active === "flexible-classes" ? "/api/hod/schedule" : null,
    { ttlMs: 30_000 },
  );

  const loading = l1 || l2 || l3 || l4 || l5 || l6 || l7;

  let records: GenericRecord[];
  switch (active) {
    case "approvals":
      records = (approvals?.data?.items ?? approvals?.data ?? []) as GenericRecord[];
      break;
    case "complaints":
      records = (complaints?.data?.items ?? []) as GenericRecord[];
      break;
    case "reviews":
      records = (reviews?.data?.faculty ?? []) as unknown as GenericRecord[];
      break;
    case "classes":
      records = (classes?.data ?? []) as GenericRecord[];
      break;
    case "faculty":
      records = (faculty?.data ?? []) as GenericRecord[];
      break;
    case "exam-proposals":
      records = (examProposals?.data?.proposals ?? []) as GenericRecord[];
      break;
    case "flexible-classes":
      records = (flexible?.data ?? []) as unknown as GenericRecord[];
      break;
    default:
      records = [];
  }

  const filtered = search.trim()
    ? records.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(search.toLowerCase())
      )
    : records;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Every record we store, in one place. Pick a type, search, and drill in."
        why="A single hub for approvals, complaints, reviews, classes, faculty, and more."
        contextLabel="Records Hub"
        statusTone="info"
        statusSummary={`${filtered.length} records shown`}
        primaryAction={{ label: "Dashboard", href: "/hod/dashboard" }}
        secondaryActions={[{ label: "Pulse", href: "/hod/pulse" }]}
      />

      {/* Entity tabs */}
      <div className="flex flex-wrap gap-1.5">
        {ENTITY_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => { setActive(t.id); setSearch(""); }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              active === t.id ? "bg-indigo-600 text-white" : "bg-bg-elevated text-text-secondary hover:text-text-primary"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
        <input
          className="w-full rounded-lg border border-input bg-input pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${active}…`}
        />
      </div>

      {/* Records */}
      {loading ? (
        <Card className="p-4"><p className="text-sm text-text-muted">Loading {active}…</p></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-4">
          <p className="text-sm text-text-muted">
            No {active} found{search ? ` matching "${search}"` : ""}.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.slice(0, 50).map((r, i) => (
            <RecordRow key={r.id ?? i} record={r} type={active} />
          ))}
          {filtered.length > 50 && (
            <p className="text-xs text-text-muted text-center">
              Showing 50 of {filtered.length}. Use search to narrow down.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function RecordRow({ record, type }: { record: GenericRecord; type: EntityType }) {
  const status = (record.status as string) ?? "";
  const title = (record.title as string) ?? (record.name as string) ?? (record.subject as string) ?? (record.section as string) ?? record.id;
  const sub = (record.sub as string) ?? (record.section as string) ?? (record.department as string) ?? (record.roll as string) ?? "";

  const statusColor =
    status.toUpperCase() === "APPROVED" || status === "ACTIVE" ? "text-emerald-600" :
    status.toUpperCase() === "PENDING" || status === "OPEN" ? "text-amber-600" :
    status.toUpperCase() === "REJECTED" || status === "SUSPENDED" ? "text-rose-600" :
    "text-text-muted";

  const drillHref = (() => {
    switch (type) {
      case "approvals": return record.ticket_number ? `/hod/approvals/pending?ticket=${record.ticket_number}` : "/hod/approvals/pending";
      case "classes": return record.id ? `/hod/classes/${encodeURIComponent(record.id)}/timetable` : "/hod/classes";
      case "faculty": return record.id ? `/hod/faculty/${encodeURIComponent(record.id)}/classes` : "/hod/faculty/directory";
      case "complaints": return "/hod/approvals/pending";
      case "reviews": return "/hod/class-reviews";
      default: return null;
    }
  })();

  return (
    <Card className="p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium truncate">{title}</div>
          {sub && <div className="text-xs text-text-muted truncate">{sub}</div>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {status && (
            <span className={`text-xs font-semibold ${statusColor}`}>{status}</span>
          )}
          {drillHref && (
            <Link href={drillHref} className="text-xs text-indigo-600 hover:underline flex items-center gap-1">
              View <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function HodRecordsHubPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RecordsHub />
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
