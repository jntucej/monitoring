"use client";

// /principal/operations/hostel/[block] — dedicated hostel block detail page.
// Replaces the EntityInspector side-panel pattern per user preference.
// Shows: occupancy, resident list, curfew status, pending out-passes, mess
// summary, and escalation links.

import { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BedDouble,
  DoorOpen,
  KeyRound,
  Utensils,
  AlertTriangle,
  CheckCircle2,
  Users,
  ShieldAlert,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { DataTable } from "@/components/ui/DataTable";

interface BlockResponse {
  success?: boolean;
  data: Array<{
    id?: string;
    name?: string;
    block_name?: string;
    total_rooms?: number;
    capacity?: number;
    occupied?: number;
    status?: string;
  }>;
}

interface BlockStudentsResponse {
  success?: boolean;
  data: Array<{
    id: string;
    name?: string;
    rollNumber?: string;
    uniqueId?: string;
    roomNumber?: string | null;
    inCampus?: boolean;
    gender?: string;
  }>;
}

interface BlockRoomsResponse {
  success?: boolean;
  data: Array<{
    roomNumber?: string;
    floor?: number;
    capacity?: number;
    occupied?: number;
    occupants?: string[];
  }>;
}

interface PassesResponse {
  success?: boolean;
  data?: {
    items?: Array<{
      id: string;
      ticket_number: string;
      student_name?: string | null;
      status: string;
      from_date?: string | null;
      to_date?: string | null;
    }>;
  };
}

interface EscalationsResponse {
  success?: boolean;
  data?: {
    escalations: Array<{
      id: string;
      case_id: string;
      reason: string;
      severity: string;
      status: string;
      target_context?: string | null;
      created_at: string;
    }>;
    total: number;
  };
}

export default function HostelBlockDetailPage() {
  const params = useParams<{ block: string }>();
  const router = useRouter();
  const block = decodeURIComponent(params?.block ?? "");

  const { data: blocksData, loading } = useApiResource<BlockResponse>("/api/hostel/blocks", {
    ttlMs: 30_000,
  });
  const { data: studentsData } = useApiResource<BlockStudentsResponse>(
    `/api/hostel/blocks/${encodeURIComponent(block)}/students`,
    { ttlMs: 30_000 },
  );
  const { data: roomsData } = useApiResource<BlockRoomsResponse>(
    `/api/hostel/blocks/${encodeURIComponent(block)}/rooms`,
    { ttlMs: 30_000 },
  );
  const { data: passesData } = useApiResource<PassesResponse>(
    "/api/permissions?workflow=hostel&status=PENDING&limit=50",
    { ttlMs: 60_000, enabled: true },
  );
  const { data: escalationsData } = useApiResource<EscalationsResponse>(
    "/api/principal/escalations?open=true&limit=50",
    { ttlMs: 60_000 },
  );

  const blockMeta = useMemo(() => {
    const all = blocksData?.data ?? [];
    return all.find(
      (b) =>
        (b.name ?? b.block_name ?? "").toLowerCase() === block.toLowerCase() ||
        b.id?.toLowerCase() === block.toLowerCase(),
    );
  }, [blocksData, block]);

  const blockStudents = useMemo(
    () => (Array.isArray(studentsData?.data) ? studentsData.data : []),
    [studentsData],
  );
  const blockRooms = useMemo(
    () => (Array.isArray(roomsData?.data) ? roomsData.data : []),
    [roomsData],
  );

  // Filter passes by this block's students
  const blockPasses = useMemo(() => {
    const studentIds = new Set(blockStudents.map((s) => s.id));
    const all = passesData?.data?.items ?? [];
    if (studentIds.size === 0) return all.slice(0, 20);
    return all.filter((p) => {
      const name = (p.student_name ?? "").toLowerCase();
      const match = blockStudents.some(
        (s) =>
          (s.name ?? "").toLowerCase().includes(name) ||
          (s.uniqueId ?? "").toLowerCase() === name,
      );
      return match;
    });
  }, [passesData, blockStudents]);

  // Filter escalations that mention this block
  const blockEscalations = useMemo(() => {
    const all = escalationsData?.data?.escalations ?? [];
    const bLc = block.toLowerCase();
    return all.filter(
      (e) =>
        (e.target_context ?? "").toLowerCase().includes(bLc) ||
        e.case_id.toLowerCase().includes(bLc),
    );
  }, [escalationsData, block]);

  if (loading && !blockMeta) return <Loading />;

  if (!blockMeta) {
    return (
      <div className="space-y-4">
        <PageHeader title={`Hostel Block: ${block}`} subtitle="Not found" />
        <div className="surface-card p-6 text-center space-y-2">
          <p className="text-sm font-medium text-text-primary">Hostel block not found</p>
          <p className="text-xs text-text-muted">
            No block named &ldquo;{block}&rdquo; matched the loaded hostel data.
          </p>
          <button
            type="button"
            onClick={() => router.push("/principal/operations/hostel")}
            className="action-btn min-h-9 inline-flex items-center gap-1.5 bg-action-primary px-3 py-1.5 text-xs font-semibold text-white"
          >
            <ArrowLeft className="size-3.5" />
            Back to Hostel Operations
          </button>
        </div>
        <DrillDownNav
          links={[
            { href: "/principal/operations/hostel", label: "Hostel" },
            { href: "/principal/operations", label: "Operations" },
            { href: "/principal", label: "Approvals" },
          ]}
        />
      </div>
    );
  }

  const cap = blockMeta.capacity ?? blockMeta.total_rooms ?? 0;
  const occ = blockMeta.occupied ?? 0;
  const pct = cap > 0 ? Math.round((occ / cap) * 100) : 0;

  // Boys / girls split (if gender data present)
  const boys = blockStudents.filter((s) => s.gender?.toLowerCase() === "male").length;
  const girls = blockStudents.filter((s) => s.gender?.toLowerCase() === "female").length;
  const hasGenderData = boys + girls > 0;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => router.push("/principal/operations/hostel")}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft className="size-4" />
        Back to Hostel Operations
      </button>

      <PageHeader
        title={`${blockMeta.name ?? blockMeta.block_name ?? block}`}
        subtitle={`Status: ${blockMeta.status ?? "ACTIVE"} · ${occ} of ${cap || "—"} occupied (${pct}%)`}
      />

      {/* Occupancy KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="surface-card p-3">
          <div className="flex items-center gap-2">
            <BedDouble className="size-4 text-action-primary" />
            <div>
              <p className="text-[11px] text-text-muted">Capacity</p>
              <p className="text-lg font-semibold text-text-primary">{cap || "—"}</p>
            </div>
          </div>
        </div>
        <div className="surface-card p-3">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-action-primary" />
            <div>
              <p className="text-[11px] text-text-muted">Occupied</p>
              <p className="text-lg font-semibold text-text-primary">{occ}</p>
            </div>
          </div>
        </div>
        <div className="surface-card p-3">
          <div className="flex items-center gap-2">
            <DoorOpen className="size-4 text-emerald-500" />
            <div>
              <p className="text-[11px] text-text-muted">Vacancy</p>
              <p className="text-lg font-semibold text-text-primary">
                {cap > 0 ? Math.max(0, cap - occ) : "—"}
              </p>
            </div>
          </div>
        </div>
        <div className="surface-card p-3">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`size-4 ${pct >= 90 ? "text-action-danger" : pct >= 75 ? "text-action-warning" : "text-action-success"}`}
            />
            <div>
              <p className="text-[11px] text-text-muted">Occupancy Rate</p>
              <p
                className={`text-lg font-semibold ${
                  pct >= 90 ? "text-action-danger" : pct >= 75 ? "text-action-warning" : "text-action-success"
                }`}
              >
                {cap > 0 ? `${pct}%` : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Boys / Girls split */}
      {hasGenderData && (
        <div className="grid grid-cols-2 gap-3">
          <div className="surface-card p-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-blue-600">
              <Users className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-text-primary">Boys</p>
              <p className="text-lg font-semibold text-text-primary">{boys}</p>
            </div>
          </div>
          <div className="surface-card p-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500/15 text-pink-600">
              <Users className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-text-primary">Girls</p>
              <p className="text-lg font-semibold text-text-primary">{girls}</p>
            </div>
          </div>
        </div>
      )}

      {/* Resident list */}
      <section className="surface-card p-4 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Users className="size-4 text-action-primary" />
          Residents ({blockStudents.length})
        </h2>
        {blockStudents.length === 0 ? (
          <p className="text-xs text-text-muted flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-action-success" />
            No resident records loaded for this block yet.
          </p>
        ) : (
          <DataTable
            mobileLayout="cards"
            data={blockStudents}
            keyExtractor={(r) => r.id}
            columns={[
              { header: "Name", accessor: (r) => r.name ?? r.uniqueId ?? "—" },
              { header: "Roll No.", accessor: (r) => r.rollNumber ?? r.uniqueId ?? "—" },
              { header: "Room", accessor: (r) => r.roomNumber ?? "—" },
              {
                header: "Gender",
                accessor: (r) => (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      r.gender?.toLowerCase() === "male"
                        ? "bg-blue-500/15 text-blue-600"
                        : r.gender?.toLowerCase() === "female"
                          ? "bg-pink-500/15 text-pink-600"
                          : "bg-bg-elevated text-text-muted"
                    }`}
                  >
                    {r.gender ?? "—"}
                  </span>
                ),
              },
              {
                header: "On Campus",
                accessor: (r) => (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      r.inCampus
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-rose-500/15 text-rose-600"
                    }`}
                  >
                    {r.inCampus ? "IN" : "OUT"}
                  </span>
                ),
              },
            ]}
          />
        )}
      </section>

      {/* Rooms */}
      {blockRooms.length > 0 && (
        <section className="surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <DoorOpen className="size-4 text-action-primary" />
            Rooms ({blockRooms.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {blockRooms.map((r, i) => (
              <div key={i} className="border border-border bg-bg-base p-2.5">
                <p className="text-xs font-semibold text-text-primary">
                  Room {r.roomNumber ?? i + 1}
                </p>
                <p className="text-[11px] text-text-muted">
                  {r.occupied ?? 0} / {r.capacity ?? "—"} occupied
                  {r.floor ? ` · Floor ${r.floor}` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pending passes for this block */}
      {blockPasses.length > 0 && (
        <section className="surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="size-4 text-action-warning" />
            Pending Out-Passes ({blockPasses.length})
          </h2>
          <DataTable
            mobileLayout="cards"
            data={blockPasses}
            keyExtractor={(r) => r.id}
            onRowClick={(r) =>
              router.push(`/principal/approvals?ticket=${encodeURIComponent(r.ticket_number)}`)
            }
            columns={[
              {
                header: "Ticket",
                accessor: (r) => (
                  <span className="font-mono text-xs text-action-primary">
                    {r.ticket_number}
                  </span>
                ),
              },
              { header: "Student", accessor: (r) => r.student_name ?? "—" },
              {
                header: "From",
                accessor: (r) =>
                  r.from_date ? new Date(r.from_date).toLocaleDateString() : "—",
              },
              {
                header: "To",
                accessor: (r) =>
                  r.to_date ? new Date(r.to_date).toLocaleDateString() : "—",
              },
              {
                header: "Status",
                accessor: (r) => (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                    {r.status}
                  </span>
                ),
              },
            ]}
          />
        </section>
      )}

      {/* Escalations tied to this block */}
      {blockEscalations.length > 0 && (
        <section className="surface-card p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ShieldAlert className="size-4 text-action-danger" />
            Open Escalations ({blockEscalations.length})
          </h2>
          <ul className="divide-y divide-border text-xs space-y-2">
            {blockEscalations.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <p className="font-medium text-text-primary truncate">{e.reason}</p>
                  <p className="text-[11px] text-text-muted">
                    {e.severity} · {new Date(e.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Link
                  href={`/principal/escalations/${e.id}`}
                  className="shrink-0 text-xs font-medium text-action-primary hover:underline"
                >
                  View &rarr;
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Mess & welfare quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          href="/principal/operations"
          className="surface-card flex items-center gap-3 p-3 hover:bg-bg-elevated transition-colors"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600">
            <Utensils className="size-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-text-primary">Mess &amp; Operations</p>
            <p className="text-[11px] text-text-muted">
              Daily logs, mess reviews, special items
            </p>
          </div>
        </Link>
        <Link
          href="/principal/passes"
          className="surface-card flex items-center gap-3 p-3 hover:bg-bg-elevated transition-colors"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <KeyRound className="size-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-text-primary">All Hostel Passes</p>
            <p className="text-[11px] text-text-muted">
              Issue, review, or approve hostel out-passes
            </p>
          </div>
        </Link>
      </div>

      <DrillDownNav
        links={[
          { href: "/principal/operations/hostel", label: "Hostel" },
          { href: "/principal/operations", label: "Operations" },
          { href: "/principal", label: "Approvals" },
        ]}
      />
    </div>
  );
}
