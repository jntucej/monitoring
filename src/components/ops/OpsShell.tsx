"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, type Column } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  Utensils, BedDouble, Wrench, UserCog, ShieldCheck, Lock,
  AlertTriangle, CheckCircle2, Clock,
} from "lucide-react";

/**
 * OpsShell — the /ops & /ops/work-orders surface for the 4 estate sub-roles.
 * Catalog-filtered: one component, role-driven complexity.
 *   MESS_INCHARGE  -> net-plates KPI + daily-rate lock + 7d forecast + menu/hygiene
 *   CARETAKER      -> block bed grid + night roll + amenities + open tickets
 *   SUPERVISOR     -> triage queue + proof verification + worker roster
 *   WORKER         -> mobile-first large task cards (zero tables)
 * All numbers read from GET /api/ops/state (live DB) — zero hardcoded
 * capacities, rupee bands, SLA hours, or block lists.
 */

type OpsRole = "MESS_INCHARGE" | "CARETAKER" | "SUPERVISOR" | "WORKER";

/** Map the live session role (snake_case) to the /ops sub-role. */
function mapToOpsRole(sessionRole: string | null | undefined): OpsRole {
  switch (sessionRole) {
    case "mess_incharge":
      return "MESS_INCHARGE";
    case "caretaker":
      return "CARETAKER";
    case "supervisor":
      return "SUPERVISOR";
    case "worker":
      return "WORKER";
    default:
      return "CARETAKER";
  }
}

export function OpsShell({ view, role: roleProp }: { view: "ops" | "work"; role?: OpsRole }) {
  const { role: sessionRole } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const role: OpsRole = roleProp ?? mapToOpsRole(sessionRole);
  // Publish for the harness drawer (separate module).
  useEffect(() => {
    (window as any).__OPS_ROLE = role;
  }, [role]);

  const fetchState = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        role === "MESS_INCHARGE"
          ? "?role=MESS_INCHARGE&mess=BOYS_MESS"
          : role === "CARETAKER"
            ? "?role=CARETAKER&block=BOYS_HOSTEL"
            : role === "SUPERVISOR"
              ? "?role=SUPERVISOR"
              : "?role=WORKER";
      const res = await fetch(`/api/ops/state${qs}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (!j.success) throw new Error(j.error ?? "Unknown");
      setData(j.data);
      setError(null);
    } catch (e: any) {
      setError(e.message ?? "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="text-sm text-zinc-400">Loading {role} ops state…</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="h-28"><CardContent><Skeleton className="h-4 w-24 mb-3" /><Skeleton className="h-8 w-16" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }
  if (error || !data) {
    return <EmptyState title="Ops state unavailable" description={error ?? "Unknown error"} />;
  }

  // WORKER is mobile-first task cards only — no KPI strip / tables.
  if (role === "WORKER") {
    return <WorkerTaskStack data={data} onRefresh={fetchState} view={view} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{role} · {role === "MESS_INCHARGE" ? "Boys' Mess" : role === "CARETAKER" ? "Boys' Hostel" : "Estate"}</h1>
          <p className="text-sm text-zinc-400">{view === "ops" ? "Live Shift" : "Ledger & Map"}</p>
        </div>
        <Badge variant={role === "SUPERVISOR" ? "entry" : "exit"}>
          <Lock className="size-3" /> Estate Ops
        </Badge>
      </div>

      <KpiStrip data={data} role={role} />

      {view === "ops" ? (
        <OpsLiveView data={data} role={role} onRefresh={fetchState} />
      ) : (
        <OpsWorkView data={data} role={role} onRefresh={fetchState} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- KPI ---- */
function KpiStrip({ data, role }: { data: any; role: OpsRole }) {
  const kpi = data.kpi ?? {};
  const cards: { label: string; value: unknown; sub?: string; tone: BadgeVariant }[] =
    role === "MESS_INCHARGE"
      ? [
          { label: "Net Plates to Cook", value: kpi.netPlatesToCook ?? 0, sub: `of ${kpi.totalResidents ?? 0} residents`, tone: "entry" },
          { label: "Dynamic Daily Rate", value: kpi.computedDailyRateInr != null ? `₹${kpi.computedDailyRateInr}` : "unlocked", sub: kpi.withinCatalogBand === false ? "outside band" : "vs catalog band", tone: kpi.withinCatalogBand === false ? "dayout" : "entry" },
          { label: "Rebate Absentees", value: kpi.activeRebateAbsentees ?? 0, sub: "≥3-day approved", tone: "exit" },
          { label: "Daily Log", value: kpi.dailyLogStatus ?? "OPEN", sub: "LOCKED / OPEN", tone: kpi.dailyLogStatus === "LOCKED" ? "success" : "entry" },
        ]
      : role === "CARETAKER"
        ? [
            { label: "Block Beds Occupied", value: kpi.occupiedBeds ?? 0, sub: "active allotments", tone: "entry" },
            { label: "Night Roll", value: kpi.nightRollStatus ?? "OPEN", sub: "SUBMITTED / OPEN", tone: kpi.nightRollStatus === "SUBMITTED" ? "success" : "dayout" },
            { label: "Open Repairs", value: kpi.openTickets ?? 0, sub: "with SUPERVISOR/WORKER", tone: "exit" },
            { label: "Awaiting Verification", value: kpi.pendingVerification ?? 0, sub: "worker proof ready", tone: "dayout" },
          ]
        : [
            { label: "Unassigned Triage", value: kpi.unassigned ?? 0, sub: "from caretaker/mess", tone: "dayout" },
            { label: "In-Progress Jobs", value: kpi.inProgress ?? 0, sub: "dispatched to workers", tone: "entry" },
            { label: "Proof To Verify", value: kpi.pendingVerification ?? 0, sub: "ready for sign-off", tone: "exit" },
            { label: "SLA Breaches", value: kpi.breached ?? 0, sub: "escalated to VP/EMO", tone: "error" },
          ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <Card key={c.label}>
          <CardContent className="space-y-1">
            <div className="text-xs text-zinc-400">{c.label}</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold">{String(c.value)}</span>
              <Badge variant={c.tone}>{c.sub ?? ""}</Badge>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------- LIVE VIEW --- */
function OpsLiveView({ data, role, onRefresh }: { data: any; role: OpsRole; onRefresh: () => void }) {
  const tabDefault = role === "MESS_INCHARGE" ? "forecast" : role === "CARETAKER" ? "roll" : "triage";
  return (
    <Card>
      <CardContent>
        <Tabs value={tabDefault}>
          <Tabs.List>
            {role === "MESS_INCHARGE" && (
              <>
                <Tabs.Tab value="forecast"><Utensils className="mr-1 size-4" /> 7-Day Forecast</Tabs.Tab>
                <Tabs.Tab value="menu">Menu & Hygiene</Tabs.Tab>
              </>
            )}
            {role === "CARETAKER" && (
              <>
                <Tabs.Tab value="roll"><BedDouble className="mr-1 size-4" /> Night Roll & Rooms</Tabs.Tab>
                <Tabs.Tab value="verify">Pending Verification</Tabs.Tab>
                <Tabs.Tab value="amenity">Amenity Checklist</Tabs.Tab>
              </>
            )}
            {role === "SUPERVISOR" && (
              <>
                <Tabs.Tab value="triage"><Wrench className="mr-1 size-4" /> Triage & Dispatch</Tabs.Tab>
                <Tabs.Tab value="proof">Proof Verification</Tabs.Tab>
                <Tabs.Tab value="roster"><UserCog className="mr-1 size-4" /> Worker Roster</Tabs.Tab>
              </>
            )}
          </Tabs.List>
          {role === "MESS_INCHARGE" && (
            <>
              <Tabs.Panel value="forecast"><MessForecast data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="menu"><MessMenuHygiene data={data} onRefresh={onRefresh} /></Tabs.Panel>
            </>
          )}
          {role === "CARETAKER" && (
            <>
              <Tabs.Panel value="roll"><CaretakerRoll data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="verify"><CaretakerVerify data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="amenity"><CaretakerAmenity data={data} onRefresh={onRefresh} /></Tabs.Panel>
            </>
          )}
          {role === "SUPERVISOR" && (
            <>
              <Tabs.Panel value="triage"><SupTriage data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="proof"><SupProof data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="roster"><SupRoster data={data} /></Tabs.Panel>
            </>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
}

/* ----------------------------------------------------------- WORK VIEW --- */
function OpsWorkView({ data, role, onRefresh }: { data: any; role: OpsRole; onRefresh: () => void }) {
  const tabDefault = role === "MESS_INCHARGE" ? "ledger" : role === "CARETAKER" ? "assets" : "preventive";
  return (
    <Card>
      <CardContent>
        <Tabs value={tabDefault}>
          <Tabs.List>
            {role === "MESS_INCHARGE" && (
              <>
                <Tabs.Tab value="ledger"><Utensils className="mr-1 size-4" /> Locked Rate Ledger & Kitchen Tickets</Tabs.Tab>
                <Tabs.Tab value="map">Static Wayfinding</Tabs.Tab>
              </>
            )}
            {role === "CARETAKER" && (
              <>
                <Tabs.Tab value="assets"><Wrench className="mr-1 size-4" /> Maintenance & Asset Ledger</Tabs.Tab>
                <Tabs.Tab value="map">Static Block & Floor Locator</Tabs.Tab>
              </>
            )}
            {role === "SUPERVISOR" && (
              <>
                <Tabs.Tab value="preventive"><Clock className="mr-1 size-4" /> Preventive & Closed Ledger</Tabs.Tab>
                <Tabs.Tab value="map">Static Block & Utility Map</Tabs.Tab>
              </>
            )}
          </Tabs.List>
          {role === "MESS_INCHARGE" && (
            <>
              <Tabs.Panel value="ledger">
                <LedgerTable data={data} onRefresh={onRefresh} />
              </Tabs.Panel>
              <Tabs.Panel value="map"><StaticMap note="Static dining-hall / kitchen / store locator only — zero GPS or biometric telemetry." /></Tabs.Panel>
            </>
          )}
          {role === "CARETAKER" && (
            <>
              <Tabs.Panel value="assets"><AssetLedger data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="map"><StaticMap note="Static block / floor / room directory — zero GPS or biometric reader feeds." /></Tabs.Panel>
            </>
          )}
          {role === "SUPERVISOR" && (
            <>
              <Tabs.Panel value="preventive"><AssetLedger data={data} onRefresh={onRefresh} /></Tabs.Panel>
              <Tabs.Panel value="map"><StaticMap note="Static block / utility locator — zero GPS or biometric reader feeds." /></Tabs.Panel>
            </>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
}

/** Shared static-map placeholder: catalog-driven directory, no live telemetry. */
function StaticMap({ note }: { note: string }) {
  return (
    <EmptyState title="Static Wayfinding" description={note} />
  );
}

/** MESS_INCHARGE: chronological DAILY_MESS_RATE_LOCKED ledger + kitchen tickets. */
function LedgerTable({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const cols: Column<any>[] = [
    { key: "rate_date", header: "Date", render: (r) => <code className="text-[11px]">{String(r.rate_date)}</code> },
    { key: "procurement_inr", header: "Procurement ₹", render: (r) => <span>₹{r.procurement_inr}</span> },
    { key: "computed_rate_inr", header: "Rate ₹/plate", render: (r) => <span>{r.computed_rate_inr}</span> },
    { key: "within_catalog_band", header: "Band", render: (r) => (r.within_catalog_band === false ? <Badge variant="error">outside</Badge> : <Badge variant="success">in-band</Badge>) },
    { key: "synced_to_hostel_manager", header: "HM Sync", render: (r) => (r.synced_to_hostel_manager ? <Badge variant="success">synced</Badge> : <Badge variant="offline">pending</Badge>) },
  ];
  return (
    <div className="space-y-3">
      <Table columns={cols} data={(data.procurementLedger as any[]) ?? []} rowKey={(r: any) => String(r.rate_date)} emptyMessage="No locked daily rates yet" />
      <div className="text-xs text-zinc-400">idempotency: processed_events</div>
    </div>
  );
}

/** CARETAKER / SUPERVISOR: full work-order lifecycle ledger. */
function AssetLedger({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const cols: Column<any>[] = [
    { key: "id", header: "WO", render: (r) => <code className="text-[11px]">{String(r.id ?? r.ticket_code ?? "").slice(0, 8)}</code> },
    { key: "subject", header: "Subject" },
    { key: "trade", header: "Trade", render: (r) => <Badge variant="exit">{r.trade}</Badge> },
    { key: "status", header: "Status", render: (r) => <Badge variant={r.status === "CLOSED" ? "success" : r.status === "OPEN" ? "dayout" : "entry"}>{r.status}</Badge> },
    { key: "photo_proof_url", header: "Proof", render: (r) => (r.photo_proof_url ? <Badge variant="success">proof</Badge> : <Badge variant="offline">none</Badge>) },
  ];
  return (
    <Table columns={cols} data={((data.maintenanceTickets as any[]) ?? (data.workOrders as any[]) ?? [])} rowKey={(r: any) => String(r.id)} emptyMessage="No maintenance tickets" />
  );
}

function MessForecast({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const [proc, setProc] = useState("");
  const cols: Column<any>[] = [
    { key: "date", header: "Date", render: (r) => <code className="text-[11px]">{r.date}</code> },
    { key: "totalResidents", header: "Residents" },
    { key: "approvedRebates", header: "Rebates" },
    { key: "netPlates", header: "Net Plates", render: (r) => <Badge variant="entry">{r.netPlates}</Badge> },
    { key: "alreadyLocked", header: "Locked", render: (r) => (r.alreadyLocked ? <Badge variant="success">LOCKED</Badge> : <Badge variant="exit">OPEN</Badge>) },
  ];
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">Lock Today's Daily Rate</span>
          <Badge variant={data.kpi?.dailyLogStatus === "LOCKED" ? "success" : "dayout"}>{data.kpi?.dailyLogStatus}</Badge>
        </div>
        <div className="flex gap-2">
          <input value={proc} onChange={(e) => setProc(e.target.value)} placeholder="Procurement ₹"
            className="rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 text-sm w-40" />
          <Button size="sm" variant="primary" onPress={async () => {
            const res = await fetch("/api/ops/mess/lock-daily-rate", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mess: "BOYS_MESS", active_residents: data.kpi?.totalResidents, approved_rebates: data.kpi?.activeRebateAbsentees, procurement_inr: Number(proc) }),
            });
            const j = await res.json();
            alert(j.data?.note ?? j.error);
            onRefresh();
          }}>Lock & Sync to HM</Button>
        </div>
      </Card>
      <Table columns={cols} data={data.upcomingRebateCalendar ?? []} rowKey={(r: any) => r.date} emptyMessage="No forecast rows" />
    </div>
  );
}

function MessMenuHygiene({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const mh = data.menuAndHygiene ?? {};
  const cols: Column<any>[] = [
    { key: "mess_day_id", header: "Day", render: (r: any) => String(r.day_of_week ?? "") },
    { key: "item", header: "Menu Item" },
  ];
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="text-sm font-medium mb-2">Daily Hygiene & Quality</div>
        <div className="flex gap-2">
          <Badge variant="entry">Avg rating {mh.hygiene?.avg_rating ?? 0}</Badge>
          <Badge variant="exit">{mh.hygiene?.review_count ?? 0} reviews (7d)</Badge>
        </div>
      </Card>
      <Table columns={cols} data={mh.menu ?? []} rowKey={(r: any) => String(r.mess_day_id)} emptyMessage="No live menu rows" />
    </div>
  );
}

function CaretakerRoll({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const cols: Column<any>[] = [
    { key: "room_code", header: "Room" },
    { key: "bed_no", header: "Bed" },
    { key: "roll_number", header: "Student" },
    { key: "full_name", header: "Name" },
  ];
  return (
    <div className="space-y-4">
      <Card className="p-4 flex items-center justify-between">
        <div className="text-sm">Night Roll: <Badge variant={data.kpi?.nightRollStatus === "SUBMITTED" ? "success" : "dayout"}>{data.kpi?.nightRollStatus}</Badge></div>
        <Button size="sm" variant="primary" onPress={async () => {
          const res = await fetch("/api/ops/caretaker/night-roll", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ block: "BOYS_HOSTEL", present_roll: (data.roomsGrid ?? []).map((r: any) => ({ student_id: r.id ?? null, present: true })) }),
          });
          const j = await res.json();
          alert(j.data?.note ?? j.error);
          onRefresh();
        }}>Submit Night Roll</Button>
      </Card>
      <Table columns={cols} data={data.roomsGrid ?? []} rowKey={(r: any) => `${r.room_code}-${r.bed_no}`} emptyMessage="No active allotments" />
    </div>
  );
}

function CaretakerVerify({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const pending = (data.maintenanceTickets ?? []).filter((t: any) => t.status === "PENDING_VERIFICATION");
  const cols: Column<any>[] = [
    { key: "id", header: "Ticket", render: (r: any) => <code className="text-[11px]">{String(r.id).slice(0, 8)}</code> },
    { key: "subject", header: "Subject" },
    { key: "trade", header: "Trade", render: (r: any) => <Badge variant="exit">{r.trade}</Badge> },
    { key: "photo_proof_url", header: "Proof", render: (r: any) => (r.photo_proof_url ? <Badge variant="success">proof</Badge> : <Badge variant="dayout">no proof</Badge>) },
    {
      key: "act", header: "", render: (r: any) => (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onPress={async () => {
            const res = await fetch("/api/ops/caretaker/ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "VERIFY_CLOSE", ticket_id: r.id, photo_proof_url: r.photo_proof_url }) });
            alert((await res.json()).data?.note); onRefresh();
          }}>Verify & Close</Button>
          <Button size="sm" variant="danger" onPress={async () => {
            const res = await fetch("/api/ops/caretaker/ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "REOPEN", ticket_id: r.id, rework_note: "Reopen with note" }) });
            alert((await res.json()).data?.note); onRefresh();
          }}>Reopen</Button>
        </div>
      ),
    },
  ];
  return <Table columns={cols} data={pending} rowKey={(r: any) => r.id} emptyMessage="No PENDING_VERIFICATION tickets" />;
}

function CaretakerAmenity({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  return (
    <div className="space-y-2">
      {(data.amenityChecklist ?? []).map((a: any) => (
        <div key={a.item} className="flex items-center justify-between p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50">
          <span className="text-sm">{a.item}</span>
          <div className="flex gap-2">
            <Badge variant={a.issue ? "error" : "success"}>{a.status}</Badge>
            <Button size="sm" variant="ghost" onPress={async () => {
              const res = await fetch("/api/ops/caretaker/ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "RAISE", block: "BOYS_HOSTEL", trade: a.item.toLowerCase().includes("ro") ? "water_ro" : "housekeeping", priority: "high", subject: `${a.item} — reported`, detail: "Convert issue to ticket" }) });
              alert((await res.json()).data?.note); onRefresh();
            }}>Issue → Ticket</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function SupTriage({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const open = (data.workOrders ?? []).filter((t: any) => t.status === "OPEN");
  const cols: Column<any>[] = [
    { key: "id", header: "WO", render: (r: any) => <code className="text-[11px]">{String(r.id).slice(0, 8)}</code> },
    { key: "source_role", header: "Source", render: (r: any) => <Badge variant="exit">{r.source_role}</Badge> },
    { key: "trade", header: "Trade" },
    { key: "priority", header: "Priority", render: (r: any) => <Badge variant={r.priority === "critical" ? "error" : "dayout"}>{r.priority}</Badge> },
    { key: "subject", header: "Subject" },
    {
      key: "act", header: "", render: (r: any) => (
        <Button size="sm" variant="primary" onPress={async () => {
          const wk = (data.workerRoster ?? [])[0];
          if (!wk) { alert("No worker in roster to dispatch to"); return; }
          const res = await fetch("/api/ops/supervisor/dispatch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: r.id, worker_id: wk.id, priority: r.priority }) });
          alert((await res.json()).data?.note); onRefresh();
        }}>Assign Worker</Button>
      ),
    },
  ];
  return <Table columns={cols} data={open} rowKey={(r: any) => r.id} emptyMessage="Triage queue empty" />;
}

function SupProof({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const pending = (data.workOrders ?? []).filter((t: any) => t.status === "PENDING_VERIFICATION");
  const cols: Column<any>[] = [
    { key: "id", header: "WO", render: (r: any) => <code className="text-[11px]">{String(r.id).slice(0, 8)}</code> },
    { key: "subject", header: "Subject" },
    { key: "photo_proof_url", header: "Proof", render: (r: any) => (r.photo_proof_url ? <Badge variant="success">proof</Badge> : <Badge variant="dayout">none</Badge>) },
    {
      key: "act", header: "", render: (r: any) => (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onPress={async () => {
            const res = await fetch("/api/ops/supervisor/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: r.id, action: "VERIFY_AND_CLOSE" }) });
            alert((await res.json()).data?.note); onRefresh();
          }}>Approve & Close</Button>
          <Button size="sm" variant="danger" onPress={async () => {
            const res = await fetch("/api/ops/supervisor/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: r.id, action: "REOPEN_WITH_NOTE", note: "rework" }) });
            alert((await res.json()).data?.note); onRefresh();
          }}>Reopen</Button>
        </div>
      ),
    },
  ];
  return <Table columns={cols} data={pending} rowKey={(r: any) => r.id} emptyMessage="No proof awaiting verification" />;
}

function SupRoster({ data }: { data: any }) {
  const cols: Column<any>[] = [
    { key: "name", header: "Worker" },
    { key: "active_tasks", header: "Active Load", render: (r: any) => <Badge variant={Number(r.active_tasks) > 2 ? "dayout" : "entry"}>{r.active_tasks}</Badge> },
  ];
  return <Table columns={cols} data={data.workerRoster ?? []} rowKey={(r: any) => r.id} emptyMessage="No workers in roster" />;
}

/* ------------------------------------------------- WORKER mobile stack --- */
function WorkerTaskStack({ data, onRefresh, view }: { data: any; onRefresh: () => void; view: "ops" | "work" }) {
  const tasks = data.assignedTasks ?? [];
  const history = data.completedHistory ?? [];

  if (view === "work") {
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <Badge variant="dayout">{history.filter((t: any) => t.status === "PENDING_VERIFICATION").length} awaiting check</Badge>
          <Badge variant="success">{history.filter((t: any) => t.status === "CLOSED").length} verified</Badge>
        </div>
        {history.length === 0 ? (
          <EmptyState title="No completed jobs yet" description="Your submitted proofs will appear here." />
        ) : (
          history.map((t: any) => (
            <Card key={t.id}><CardContent className="flex items-center justify-between">
              <span className="text-sm">{t.subject}</span>
              <Badge variant={t.status === "CLOSED" ? "success" : "dayout"}>{t.status === "CLOSED" ? "VERIFIED" : "PENDING"}</Badge>
            </CardContent></Card>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {tasks.filter((t: any) => t.status === "REOPENED").map((t: any) => (
        <Card key={t.id} className="border-red-300 dark:border-red-800">
          <CardContent className="space-y-2">
            <Badge variant="error"><AlertTriangle className="size-3" /> REWORK REQUIRED</Badge>
            <div className="text-lg font-bold">{t.block_code}{t.room_code ? ` · ${t.room_code}` : ""}</div>
            <div className="text-sm">{t.subject}</div>
            <div className="text-xs text-zinc-400">{t.rework_note ?? "Reopen by supervisor"}</div>
            <Button className="w-full min-h-12" variant="primary" onPress={async () => {
              await fetch("/api/ops/worker/task-action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: t.id, action: "START" }) });
              onRefresh();
            }}>Start Task</Button>
          </CardContent>
        </Card>
      ))}
      {tasks.filter((t: any) => ["ASSIGNED", "IN_PROGRESS"].includes(t.status)).map((t: any) => (
        <Card key={t.id}><CardContent className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold">{t.block_code}{t.room_code ? ` · ${t.room_code}` : ""}</span>
            <div className="flex gap-1">
              <Badge variant="exit">{t.trade}</Badge>
              <Badge variant={t.priority === "critical" ? "error" : "dayout"}>{t.priority}</Badge>
            </div>
          </div>
          <div className="text-sm">{t.subject}</div>
          {t.status === "ASSIGNED" ? (
            <Button className="w-full min-h-12" variant="primary" onPress={async () => {
              await fetch("/api/ops/worker/task-action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: t.id, action: "START" }) });
              onRefresh();
            }}><ShieldCheck className="size-4" /> Start Task</Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button className="min-h-12" variant="secondary" onPress={async () => {
                const url = prompt("Photo proof URL (optional)") ?? "";
                await fetch("/api/ops/worker/task-action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: t.id, action: "SUBMIT_PROOF", photo_proof_url: url }) });
                onRefresh();
              }}><CheckCircle2 className="size-4" /> Mark Done + Proof</Button>
              <Button className="min-h-12" variant="ghost" onPress={async () => {
                const note = prompt("What's blocked?") ?? "parts needed";
                await fetch("/api/ops/worker/task-action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticket_id: t.id, action: "FLAG_BLOCKED", note }) });
                onRefresh();
              }}><Clock className="size-4" /> Blocked</Button>
            </div>
          )}
        </CardContent></Card>
      ))}
      {tasks.length === 0 && <EmptyState title="No assigned tasks" description="Wait for SUPERVISOR to dispatch a work order." />}
    </div>
  );
}
