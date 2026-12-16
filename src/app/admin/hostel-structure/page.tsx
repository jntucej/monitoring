"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Building2,
  Users,
  BedDouble,
  Plus,
  Save,
  X,
  Loader2,
  ChevronDown,
  ChevronRight,
  Trash2,
  Pencil,
  Layers,
  Lock,
} from "lucide-react";

/* ── types ─────────────────────────────────────────────────────────────── */

interface Building {
  id: string;
  code: string;
  name: string;
  gender: string;
  total_floors: number;
  curfew_time: string;
  status: string;
  rooms_total: number;
  rooms_occupied: number;
  beds_total: number;
  students_current: number;
}

interface Room {
  room_number: string;
  floor: number;
  bed_capacity: number;
  current_occupancy: number;
  status: string;
  students?: { name: string; roll: string; student_type: string }[];
}

interface RosterResponse {
  building: { code: string; name: string; gender: string };
  blocks: Array<{ block: string; floors: Array<{ floor: number; rooms: Room[] }> }>;
  unassigned_students: Array<{ name: string; roll: string; student_type: string }>;
  summary: {
    total_students: number;
    total_beds: number;
    occupied_beds: number;
    vacant_beds: number;
    occupancy_pct: number;
  } | null;
}

interface StructureResponse {
  buildings: Building[];
  total: number;
  categorization?: {
    by_type: Array<{ code: string; label: string; count: number }>;
    by_year: Array<{ code: string; label: string; count: number }>;
    by_gender: Array<{ code: string; label: string; count: number }>;
    hostellers: number;
    day_scholars: number;
  } | null;
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="surface-card p-3 min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-text-muted">{label}</div>
      <div className="text-xl font-semibold text-text-primary mt-0.5">{value}</div>
    </div>
  );
}

/** Horizontal distribution bars for a single category. */
function CategoryBreakdown({ title, items }: { title: string; items: Array<{ label: string; count: number }> }) {
  const total = items.reduce((s, i) => s + i.count, 0);
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="surface-card p-3 min-w-0">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{title}</h4>
        <span className="text-[10px] text-text-muted">{total} total</span>
      </div>
      <div className="space-y-1.5">
        {items.map((i) => (
          <div key={i.label} className="flex items-center gap-2">
            <span className="w-24 shrink-0 text-[11px] text-text-primary truncate">{i.label}</span>
            <div className="flex-1 h-1.5 rounded-full bg-bg-elevated/60 overflow-hidden">
              <div
                className="h-full rounded-full bg-bg-elevated-primary"
                style={{ width: `${Math.round((i.count / max) * 100)}%` }}
              />
            </div>
            <span className="w-7 shrink-0 text-right text-[11px] font-medium text-text-muted">{i.count}</span>
          </div>
        ))}
        {items.length === 0 && <p className="text-[11px] text-text-muted/60">No students categorised yet</p>}
      </div>
    </div>
  );
}

function BuildingForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "mixed">("male");
  const [totalFloors, setTotalFloors] = useState(1);
  const [curfew, setCurfew] = useState("21:00");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToast();

  const submit = useCallback(async () => {
    if (!code.trim() || !name.trim()) {
      setError("code and name are required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/hostel-structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "building",
          code: code.trim().toUpperCase(),
          name: name.trim(),
          gender,
          total_floors: totalFloors,
          curfew_time: curfew,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? json?.error?.code ?? `HTTP ${res.status}`);
      addToast({ variant: "success", title: "Building created", message: `${code} added` });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      addToast({ variant: "error", message: "Failed to create building" });
    } finally {
      setSubmitting(false);
    }
  }, [code, name, gender, totalFloors, curfew, addToast, onDone]);

  return (
    <div className="surface-card p-4 border-2 border-accent-primary/30 space-y-3">
      <div className="text-xs font-semibold text-accent-primary">New building</div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">CODE</label>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BOYS_HOSTEL" />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">NAME</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Boys Hostel Block 1" />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">GENDER</label>
          <select
            className="w-full h-9 rounded-lg border border-border bg-bg-elevated/50 px-2 text-sm text-text-primary"
            value={gender}
            onChange={(e) => setGender(e.target.value as "male" | "female" | "mixed")}
          >
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="mixed">Mixed</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">FLOORS</label>
          <Input
            type="number"
            min={1}
            value={totalFloors}
            onChange={(e) => setTotalFloors(Number(e.target.value))}
          />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">CURFEW</label>
          <Input value={curfew} onChange={(e) => setCurfew(e.target.value)} placeholder="21:00" />
        </div>
      </div>
      {error && <p className="text-xs text-action-danger">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
          Create
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          <X className="w-3 h-3" /> Cancel
        </Button>
      </div>
    </div>
  );
}

/* ── room form ─────────────────────────────────────────────────────────── */

function RoomForm({
  buildingId,
  buildingCode,
  maxFloor,
  onDone,
  onCancel,
}: {
  buildingId: string;
  buildingCode: string;
  maxFloor: number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [floor, setFloor] = useState(1);
  const [roomNumber, setRoomNumber] = useState("");
  const [bedCapacity, setBedCapacity] = useState(4);
  const [status, setStatus] = useState<"vacant" | "occupied" | "maintenance" | "reserved">("vacant");
  const [blockLabel, setBlockLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToast();

  const submit = useCallback(async () => {
    if (!roomNumber.trim()) {
      setError("room number is required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/hostel-structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "room",
          building_id: buildingId,
          floor_number: floor,
          room_number: roomNumber.trim(),
          bed_capacity: bedCapacity,
          status,
          block_label: blockLabel.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? json?.error?.code ?? `HTTP ${res.status}`);
      addToast({ variant: "success", title: "Room created", message: `${floor}F · ${roomNumber}` });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      addToast({ variant: "error", message: "Failed to create room" });
    } finally {
      setSubmitting(false);
    }
  }, [buildingId, floor, roomNumber, bedCapacity, status, blockLabel, addToast, onDone]);

  return (
    <div className="surface-card p-4 border-2 border-accent-primary/30 space-y-3">
      <div className="text-xs font-semibold text-accent-primary">New room · {buildingCode}</div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">FLOOR</label>
          <Input type="number" min={1} max={maxFloor} value={floor} onChange={(e) => setFloor(Number(e.target.value))} />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">ROOM NUMBER</label>
          <Input value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="101" />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">BEDS</label>
          <Input type="number" min={1} value={bedCapacity} onChange={(e) => setBedCapacity(Number(e.target.value))} />
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">STATUS</label>
          <select
            className="w-full h-9 rounded-lg border border-border bg-bg-elevated/50 px-2 text-sm text-text-primary"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="vacant">Vacant</option>
            <option value="occupied">Occupied</option>
            <option value="maintenance">Maintenance</option>
            <option value="reserved">Reserved</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] font-medium text-text-muted block mb-1">BLOCK LABEL</label>
          <Input value={blockLabel} onChange={(e) => setBlockLabel(e.target.value)} placeholder="A" />
        </div>
      </div>
      {error && <p className="text-xs text-action-danger">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
          Create
        </Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>
          <X className="w-3 h-3" /> Cancel
        </Button>
      </div>
    </div>
  );
}

/* ── main page ────────────────────────────────────────────────────────── */

function HostelStructureInner() {
  const [genderFilter, setGenderFilter] = useState<"" | "male" | "female">("");
  const queryParams = new URLSearchParams({ include: "categorization" });
  if (genderFilter) queryParams.set("gender", genderFilter);
  const { data, loading, error } = useApiResource<StructureResponse>(
    `/api/hostel-structure?${queryParams.toString()}`,
    { enabled: true }
  );
  const buildings = data?.buildings ?? [];
  const cat = data?.categorization;

  const [showBuildingForm, setShowBuildingForm] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [roomFormFor, setRoomFormFor] = useState<string | null>(null);

  return (
    <WidgetBoundary title="Hostel Structure">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Admin"
          purpose="Configure hostel buildings, floors, and rooms. Assign gender, capacity, and status per room."
          why="Caretakers and wardens see their assigned hostel read-only; only admin/sysadmin can edit structure."
          contextLabel="Hostel Structure Config"
          statusSummary={`${buildings.length} building${buildings.length === 1 ? "" : "s"} · ${buildings.reduce((s, b) => s + b.rooms_total, 0)} rooms`}
          severity="info"
        />

        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10">
            {error}
          </div>
        )}

        {/* Gender filter */}
        <div className="surface-card p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-text-secondary">Filter by gender:</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setGenderFilter("")}
              className={`px-3 py-1 text-xs rounded ${genderFilter === "" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"}`}
            >
              All hostels
            </button>
            <button
              onClick={() => setGenderFilter("male")}
              className={`px-3 py-1 text-xs rounded ${genderFilter === "male" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"}`}
            >
              🧑 Male hostels
            </button>
            <button
              onClick={() => setGenderFilter("female")}
              className={`px-3 py-1 text-xs rounded ${genderFilter === "female" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"}`}
            >
              👩 Female hostels
            </button>
          </div>
        </div>

        {loading && !data && <TableSkeleton rows={4} />}

        {showBuildingForm && (
          <BuildingForm
            onDone={() => {
              setShowBuildingForm(false);
              invalidateApiCache(genderFilter ? `/api/hostel-structure?gender=${genderFilter}` : "/api/hostel-structure");
            }}
            onCancel={() => setShowBuildingForm(false)}
          />
        )}

        {roomFormFor && (
          <RoomForm
            buildingId={roomFormFor}
            buildingCode={buildings.find((b) => b.id === roomFormFor)?.code ?? ""}
            maxFloor={buildings.find((b) => b.id === roomFormFor)?.total_floors ?? 1}
            onDone={() => {
              setRoomFormFor(null);
              invalidateApiCache(genderFilter ? `/api/hostel-structure?gender=${genderFilter}` : "/api/hostel-structure");
            }}
            onCancel={() => setRoomFormFor(null)}
          />
        )}

        {cat && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatTile label="Hostellers" value={cat.hostellers} />
              <StatTile label="Day scholars" value={cat.day_scholars} />
              <StatTile label="Students total" value={cat.hostellers + cat.day_scholars} />
              <StatTile
                label="Unassigned"
                value={Math.max(0, (cat.hostellers + cat.day_scholars) - buildings.reduce((s, b) => s + (b.students_current ?? 0), 0))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <CategoryBreakdown title="By type" items={cat.by_type} />
              <CategoryBreakdown title="By year" items={cat.by_year} />
              <CategoryBreakdown title="By gender" items={cat.by_gender} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-primary">Buildings</h2>
          <Button size="sm" onClick={() => setShowBuildingForm(true)}>
            <Plus className="w-3 h-3" /> Add building
          </Button>
        </div>

        {buildings.length === 0 && !loading && (
          <div className="surface-card p-8 text-center text-text-muted text-sm">
            No buildings yet. Create one to start assigning floors and rooms.
          </div>
        )}

        <div className="space-y-3">
          {buildings.map((b) => {
            const isOpen = expanded[b.id];
            const occupancyPct = b.beds_total > 0 ? Math.round(((b.students_current ?? 0) / b.beds_total) * 100) : 0;
            return (
              <div key={b.id} className="surface-card overflow-hidden">
                {/* header */}
                <button
                  type="button"
                  className="w-full flex items-center gap-3 p-4 text-left hover:bg-bg-elevated/30 transition-colors"
                  onClick={() => setExpanded((p) => ({ ...p, [b.id]: !isOpen }))}
                >
                  <Building2 className="w-4 h-4 text-accent-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-semibold text-text-primary">{b.code}</span>
                      <span className="text-xs text-text-muted">{b.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-bg-elevated/50 border border-border text-text-muted uppercase">
                        {b.gender}
                      </span>
                      {b.status !== "active" && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-500">
                          {b.status}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-[11px] text-text-muted flex-wrap">
                      <span className="flex items-center gap-1">
                        <Layers className="w-3 h-3" /> {b.total_floors}F
                      </span>
                      <span className="flex items-center gap-1">
                        <BedDouble className="w-3 h-3" /> {b.beds_total} beds
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" /> {b.students_current} students
                      </span>
                      <span className="flex items-center gap-1">
                        <Plus className="w-3 h-3" /> {b.rooms_total} rooms
                      </span>
                      <div className="flex-1 min-w-20">
                        <div className="h-1 rounded-full bg-bg-elevated overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full"
                            style={{ width: `${occupancyPct}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-[10px]">{occupancyPct}%</span>
                    </div>
                  </div>
                  {isOpen ? <ChevronDown className="w-4 h-4 text-text-muted shrink-0" /> : <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />}
                </button>

                {/* expanded content */}
                {isOpen && (
                  <div className="border-t border-border p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-text-muted">
                        Floors · {b.code}
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => setRoomFormFor(b.id)}>
                        <Plus className="w-3 h-3" /> Add room
                      </Button>
                    </div>
                    <p className="text-xs text-text-muted">
                      Rooms will appear here once created. Students are linked to rooms via the roster view at{" "}
                      <code className="text-accent-primary">/caretaker/roster</code>.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* read-only indicator */}
        <div className="flex items-center gap-2 text-xs text-text-muted p-3 surface-card">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          Caretakers, deputy wardens, and hostel managers see their assigned building read-only via the roster endpoint.
          Only admin and sysadmin can create or edit structure.
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default function HostelStructurePage() {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <HostelStructureInner />
      </Suspense>
    </AuthGuard>
  );
}
