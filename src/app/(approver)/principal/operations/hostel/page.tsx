"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, ChevronDown, Home, Plus, User, Loader2 } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

interface BlockRow {
  block: string;
  name: string;
  gender: string;
  total: number;
  capacity: number;
  occupied: number;
  live_occupancy: number;
  available: number;
  fill_status: "under" | "at" | "over";
}

interface RoomRow {
  room_id: string;
  room_number: string;
  floor: number;
  capacity: number;
  live_occupancy: number;
  available: number;
  fill_status: "under" | "at" | "over";
  recommendation: string | null;
  occupants: Array<{ id: string; name: string | null; roll: string | null }>;
}

interface AssignBody { roll: string; }

export default function Page() {
  const [blocks, setBlocks] = useState<BlockRow[] | null>(null);
  const [rooms, setRooms] = useState<RoomRow[] | null>(null);
  const [block, setBlock] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [roll, setRoll] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 100) : 0);

  const loadBlocks = useCallback(async () => {
    try {
      const res = await fetch("/api/hostel/blocks", { headers: getAuthHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      setBlocks(body?.data?.blocks ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed to load hostel blocks");
    }
  }, []);

  const loadRooms = useCallback(async (blockCode: string) => {
    setRoom(null);
    try {
      const res = await fetch(`/api/hostel/blocks/${encodeURIComponent(blockCode)}/rooms`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      setRooms(body?.data?.rooms ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed to load rooms");
    }
  }, []);

  useEffect(() => { loadBlocks(); }, [loadBlocks]);

  const currentRoom = useMemo(() => rooms?.find((r) => r.room_number === room), [rooms, room]);

  const openBlock = (blockCode: string) => {
    setBlock(blockCode);
    setRoom(null);
    loadRooms(blockCode);
  };

  const assign = async () => {
    if (!block || !room || !roll.trim()) return;
    setAssigning(true);
    setAssignMsg(null);
    try {
      const res = await fetch(
        `/api/hostel/blocks/${encodeURIComponent(block)}/rooms/${encodeURIComponent(room)}/assign`,
        {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ roll: roll.trim() }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAssignMsg(body?.message ?? `HTTP ${res.status}`);
      } else {
        setAssignMsg(body?.message ?? "Assigned");
        setRoll("");
        await loadRooms(block);
      }
    } catch (e) {
      setAssignMsg(e instanceof Error ? e.message : "assign failed");
    } finally {
      setAssigning(false);
    }
  };

  const blocksData = blocks ?? [];

  return (
    <div className="space-y-5">
      <ContextSituationBar
        roleLabel="Principal"
        contextLabel="Hostel Presence Command"
        purpose="Block-wise occupancy vs capacity, drill into rooms, roster, and assign students without overbooking"
        why="Every block shows real capacity vs live occupancy. Open a block to see rooms with fill status and recommendations, then open a room for the roster and assign a student (gender + block + capacity validated)."
        statusSummary={`${blocksData.reduce((a, b) => a + b.live_occupancy, 0)}/${blocksData.reduce((a, b) => a + b.capacity, 0)} beds occupied`}
      />

      {error && (
        <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-3 text-sm">{error}</div>
      )}

      {/* Summary strip */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Stat
          title="Blocks"
          value={blocksData.length}
          subtitle="active hostel blocks"
          icon={<Building2 className="text-text-primary" />}
        />
        <Stat
          title="Capacity"
          value={blocksData.reduce((a, b) => a + b.capacity, 0)}
          subtitle="beds across blocks"
          icon={<User className="text-text-primary" />}
        />
        <Stat
          title="Occupied now"
          value={blocksData.reduce((a, b) => a + b.live_occupancy, 0)}
          subtitle={`live IN · ${pct(blocksData.reduce((a, b) => a + b.live_occupancy, 0), blocksData.reduce((a, b) => a + b.capacity, 0))}%`}
          icon={<Home className="text-text-primary" />}
        />
        <Stat
          title="Available beds"
          value={blocksData.reduce((a, b) => a + b.available, 0)}
          subtitle="beds free across blocks"
          icon={<Plus className="text-text-primary" />}
        />
      </section>

      {/* Blocks drill-down */}
      <section className="rounded-xl border border-border bg-bg-elevated p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="size-5 text-text-primary" />
          <h3 className="text-base font-semibold text-text-primary">Hostel blocks → rooms → students</h3>
        </div>

        {!block ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {blocksData.map((b) => (
              <button
                key={b.block}
                type="button"
                onClick={() => openBlock(b.block)}
                className="rounded-lg border border-border bg-bg-surface p-3 text-left hover:bg-bg-elevated-secondary transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-text-primary">Block {b.block}</div>
                    <div className="text-xs text-text-secondary">{b.name} · {b.gender}</div>
                  </div>
                  <ArrowRight className="size-4 text-text-muted" />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full border border-border bg-bg-surface">
                    <div className="h-full rounded-full bg-accent-primary" style={{ width: `${pct(b.live_occupancy, b.capacity)}%` }} />
                  </div>
                  <span className="font-mono text-xs text-text-secondary">{b.live_occupancy}/{b.capacity}</span>
                </div>
                <div className="mt-1 text-xs text-text-muted">
                  {b.fill_status === "over" ? "Over capacity" : b.fill_status === "at" ? "Full" : "Under"}
                </div>
              </button>
            ))}
            {blocksData.length === 0 && (
              <p className="text-sm text-text-muted">No hostel blocks defined.</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setBlock(null)} className="text-xs text-accent-primary hover:underline">← All blocks</button>
              <span className="text-sm font-semibold text-text-primary">{block} — rooms</span>
            </div>

            {rooms === null ? (
              <p className="text-sm text-text-muted">Loading rooms…</p>
            ) : (
              <div className="rounded-lg border border-border bg-bg-surface overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="text-text-secondary border-b border-border bg-bg-elevated-secondary">
                      <th className="px-3 py-2 font-medium">Room</th>
                      <th className="px-3 py-2 font-medium text-right">Floor</th>
                      <th className="px-3 py-2 font-medium text-right">Capacity</th>
                      <th className="px-3 py-2 font-medium text-right">Live</th>
                      <th className="px-3 py-2 font-medium text-right">Available</th>
                      <th className="px-3 py-2 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((r) => (
                      <tr
                        key={r.room_id}
                        onClick={() => setRoom(r.room_number)}
                        className="border-b border-border hover:bg-bg-surface cursor-pointer"
                      >
                        <td className="px-3 py-2 font-mono">{r.room_number}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.floor}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.capacity}</td>
                        <td className="px-3 py-2 text-right font-mono text-accent-primary">{r.live_occupancy}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.available}</td>
                        <td className="px-3 py-2 text-right">
                          <span className={`text-xs font-medium ${
                            r.fill_status === "over" ? "text-action-danger" :
                            r.fill_status === "at" ? "text-warning" : "text-text-secondary"
                          }`}>
                            {r.fill_status === "over" ? "Over" : r.fill_status === "at" ? "Full" : "Under"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {rooms.length === 0 && (
                      <tr><td colSpan={6} className="px-3 py-6 text-center text-text-muted">No rooms in this block.</td></tr>
                    )}
                  </tbody>
                </table>
                {rooms.filter((r) => r.recommendation).length > 0 && (
                  <div className="border-l-2 border-warning bg-warning/5 p-3 mt-3 text-xs">
                    <p className="font-medium text-text-primary">Recommendations</p>
                    <ul className="list-disc list-inside mt-1 text-text-secondary space-y-1">
                      {rooms.filter((r) => r.recommendation).map((r) => (
                        <li key={r.room_id}>{r.room_number}: {r.recommendation}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {room && (
              <div className="rounded-lg border border-border bg-bg-surface p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setRoom(null)} className="text-xs text-accent-primary hover:underline">← Rooms</button>
                  <span className="text-sm font-semibold text-text-primary">{block} · Room {room}</span>
                </div>

                {/* Assign form */}
                <div className="rounded-md border border-border bg-bg-elevated-secondary p-3 flex items-center gap-2">
                  <Plus className="size-4 shrink-0" />
                  <input
                    value={roll}
                    onChange={(e) => setRoll(e.target.value)}
                    placeholder="Student roll to assign"
                    className="flex-1 rounded-md border border-border bg-bg-surface px-2 py-1 text-sm"
                  />
                  <button
                    type="button"
                    onClick={assign}
                    disabled={assigning || !roll.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-accent-primary px-2 py-1 text-xs font-medium text-on-accent disabled:opacity-50"
                  >
                    {assigning ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
                    Assign
                  </button>
                  {assignMsg && <span className="text-xs text-text-secondary">{assignMsg}</span>}
                </div>

                {/* Roster */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="text-text-secondary border-b border-border">
                        <th className="px-3 py-2 font-medium">Roll</th>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium text-right">On campus</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentRoom?.occupants.map((o) => (
                        <tr key={o.id} className="border-b border-border">
                          <td className="px-3 py-2 font-mono">{o.roll}</td>
                          <td className="px-3 py-2">{o.name ?? "—"}</td>
                          <td className="px-3 py-2 text-right">✓</td>
                        </tr>
                      ))}
                      {currentRoom?.occupants.length === 0 && (
                        <tr><td colSpan={3} className="px-3 py-6 text-center text-text-muted">No students assigned yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ title, value, subtitle, icon }: { title: string; value: number | string; subtitle: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 flex items-center gap-3">
      <div className="p-2 rounded-lg bg-bg-elevated-secondary text-accent-primary">{icon}</div>
      <div>
        <div className="text-sm font-medium text-text-secondary">{title}</div>
        <div className="text-2xl font-bold text-text-primary">{value}</div>
        <div className="text-xs text-text-muted">{subtitle}</div>
      </div>
    </div>
  );
}
