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
  Heart, ShieldCheck, Clock, QrCode, MapPin, AlertTriangle,
  Lock, CheckCircle2, XCircle,
} from "lucide-react";

type FamRole = "PARENT" | "GUARDIAN" | "VISITOR";

function mapFamRole(r: string | null | undefined): FamRole {
  switch (r) {
    case "parent": return "PARENT";
    case "guardian": return "GUARDIAN";
    case "visitor": return "VISITOR";
    default: return "PARENT";
  }
}

export function FamilyShell({ view }: { view: "pulse" | "passes" }) {
  const { role } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const famRole: FamRole = mapFamRole(role);

  const fetchState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/family/state?role=${famRole}`);
      const j = await res.json();
      if (!j.success) throw new Error(j.error ?? "Unknown");
      setData(j.data);
      setError(null);
    } catch (e: any) {
      setError(e.message ?? "Failed");
    } finally {
      setLoading(false);
    }
  }, [famRole]);

  useEffect(() => { fetchState(); }, [fetchState]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <Card key={i} className="h-24"><CardContent><Skeleton className="h-4 w-20 mb-2" /><Skeleton className="h-6 w-12" /></CardContent></Card>)}
        </div>
      </div>
    );
  }
  if (error || !data) return <EmptyState title="Family state unavailable" description={error ?? "Unknown"} />;

  if (famRole === "VISITOR") {
    return <VisitorView data={data} view={view} onRefresh={fetchState} />;
  }
  return <WardView data={data} famRole={famRole} view={view} onRefresh={fetchState} />;
}

/* ============================================================ PARENT/GUARDIAN */
function WardView({ data, famRole, view, onRefresh }: { data: any; famRole: FamRole; view: "pulse" | "passes"; onRefresh: () => void }) {
  const ward = data.ward;
  const pulse = data.academicPulse;
  const gate = pulse?.hallTicketGate ?? "—";
  const consentBadge: BadgeVariant = gate === "ELIGIBLE" ? "success" : gate === "CONDONATION_REQUIRED" ? "dayout" : "error";

  if (view === "passes") {
    return <PassesView data={data} onRefresh={onRefresh} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{famRole} · Ward {ward?.name ?? "(no ward linked)"}</h1>
          <p className="text-sm text-zinc-400">Roll {ward?.handle ?? "—"} · Block {ward?.hostelBlock || "—"}</p>
        </div>
        <Badge variant="exit"><Lock className="size-3" /> Read-Only Academic</Badge>
      </div>

      {/* Pinned Step-2 consent banner */}
      {data.pendingConsents?.length > 0 && (
        <Card className="border-zinc-300 dark:border-zinc-700">
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="dayout"><Clock className="size-3" /> {data.pendingConsents.length} pending consent(s)</Badge>
              {famRole === "GUARDIAN" && <Badge variant="exit">Scoped · Parent CC</Badge>}
            </div>
            {data.pendingConsents.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between p-2 rounded bg-zinc-100 dark:bg-zinc-800/50">
                <div>
                  <div className="text-sm font-medium">{c.reason}</div>
                  <div className="text-xs text-zinc-400">{new Date(c.from_datetime).toLocaleString()} → {new Date(c.to_datetime).toLocaleString()}</div>
                </div>
                {!c.guardianScoped ? (
                  <Badge variant="dayout">Parent Consent Required</Badge>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onPress={async () => {
                      const otp = prompt("OTP (any 6 digits):") ?? "";
                      const res = await fetch("/api/family/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pass_id: c.id, decision: "APPROVE", otp_code: otp }) });
                      alert((await res.json()).data?.note); onRefresh();
                    }}><CheckCircle2 className="size-4" /> Approve Consent</Button>
                    <Button size="sm" variant="ghost" onPress={async () => {
                      const res = await fetch("/api/family/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pass_id: c.id, decision: "DECLINE" }) });
                      alert((await res.json()).data?.note); onRefresh();
                    }}><XCircle className="size-4" /> Decline</Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 3-card ward summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card><CardContent className="space-y-1">
          <div className="text-xs text-zinc-400">Hall Ticket Gate</div>
          <Badge variant={consentBadge}>{gate}</Badge>
          <div className="text-xs text-zinc-400 mt-2">
            {(["attendance","dues","disciplinary"] as const).map((k) => (
              <div key={k} className="flex items-center gap-1">
                {pulse?.hallTicketChecklist?.[k] ? <CheckCircle2 className="size-3 text-emerald-500" /> : <AlertTriangle className="size-3 text-amber-500" />}
                <span className="capitalize">{k}{k === "attendance" ? ` (${pulse?.attendancePct ?? 0}/${pulse?.attendanceThresholdPct ?? 75}%)` : ""}</span>
              </div>
            ))}
          </div>
        </CardContent></Card>
        <Card><CardContent className="space-y-1">
          <div className="text-xs text-zinc-400">Attendance Pulse</div>
          <div className="text-2xl font-bold">{pulse?.attendancePct ?? 0}%</div>
          <div className="text-xs text-zinc-400">subject-wise in /family/passes</div>
        </CardContent></Card>
        {data.duesLedger && (
          <Card><CardContent className="space-y-2">
            <div className="text-xs text-zinc-400">Pending Dues & Mess Balance</div>
            <div className="text-2xl font-bold">₹{data.duesLedger.balanceInr ?? 0}</div>
            <Button size="sm" variant="primary" onPress={async () => {
              const res = await fetch("/api/family/pay-dues", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ward_user_id: ward.userId, utr_number: `UTR-${Date.now()}` }) });
              alert((await res.json()).data?.note); onRefresh();
            }}>Pay Now (SBI Collect / UPI)</Button>
          </CardContent></Card>
        )}
      </div>

      {/* Alerts & circulars */}
      <Card><CardContent>
        <Tabs value="alerts">
          <Tabs.List>
            <Tabs.Tab value="alerts"><AlertTriangle className="mr-1 size-4" /> Safety Alerts</Tabs.Tab>
            <Tabs.Tab value="circulars">Official Circulars</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="alerts">
            {data.alertsFeed?.length ? data.alertsFeed.map((a: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2 rounded bg-zinc-100 dark:bg-zinc-800/50 mb-2">
                <span className="text-sm">{a.event_type}</span>
                <Badge variant="error">{new Date(a.created_at).toLocaleString()}</Badge>
              </div>
            )) : <EmptyState title="No active alerts" description="Curfew-overdue events appear here." />}
          </Tabs.Panel>
          <Tabs.Panel value="circulars">
            <EmptyState title="No official circulars" description="Recalled circulars render struck-through SUPERSEDED." />
          </Tabs.Panel>
        </Tabs>
      </CardContent></Card>
    </div>
  );
}

/* ============================================================ PARENT/GUARDIAN passes */
function PassesView({ data, onRefresh }: { data: any; onRefresh: () => void }) {
  const cols: Column<any>[] = [
    { key: "id", header: "Pass", render: (r) => <code className="text-[11px]">{String(r.id).slice(0, 8)}</code> },
    { key: "reason", header: "Type" },
    { key: "from_datetime", header: "From", render: (r) => <span className="text-xs">{new Date(r.from_datetime).toLocaleString()}</span> },
    { key: "guardian_status", header: "Step-2", render: (r) => <Badge variant={r.guardian_status === "APPROVED_PARENT" ? "success" : "dayout"}>{r.guardian_status}</Badge> },
    { key: "admin_status", header: "Step-3", render: (r) => <Badge variant={r.admin_status === "APPROVED" ? "success" : "exit"}>{r.admin_status}</Badge> },
    { key: "final_status", header: "Final", render: (r) => <Badge variant={r.final_status === "APPROVED" ? "success" : "exit"}>{r.final_status}</Badge> },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Pass History & 5-Step Audit</h1>
      <Card><CardContent>
        <Table columns={cols} data={(data.passHistory as any[]) ?? []} rowKey={(r: any) => String(r.id)} emptyMessage="No passes yet — seed one from the harness" />
      </CardContent></Card>
      <Card><CardContent>
        <h3 className="text-sm font-medium mb-2">Static Campus Wayfinding</h3>
        <EmptyState title="Static map" description="Blocks, hostel gates, admin offices, visitor parking — zero live GPS/biometric feeds." />
      </CardContent></Card>
    </div>
  );
}

/* ============================================================ VISITOR */
function VisitorView({ data, view, onRefresh }: { data: any; view: "pulse" | "passes"; onRefresh: () => void }) {
  const p = data.activePass;
  if (view === "passes") {
    const cols: Column<any>[] = [
      { key: "purpose", header: "Purpose" },
      { key: "destination_block", header: "Destination" },
      { key: "gate_in_at", header: "Gate In", render: (r) => r.gate_in_at ? `${new Date(r.gate_in_at).toLocaleString()} · ${r.operator_location_id ?? "gate"}` : "—" },
      { key: "gate_out_at", header: "Gate Out", render: (r) => r.gate_out_at ? `${new Date(r.gate_out_at).toLocaleString()} · ${r.operator_location_id ?? "gate"}` : "—" },
      { key: "operator_location_id", header: "Gate" },
      { key: "status", header: "Status", render: (r) => <Badge variant={r.status === "CHECKED_OUT" ? "success" : r.status === "CHECKED_IN" ? "entry" : "dayout"}>{r.status}</Badge> },
    ];
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Visit Log & Gate Timestamps</h1>
        <Card><CardContent><Table columns={cols} data={(data.visitHistory as any[]) ?? []} rowKey={(r: any) => String(r.id)} emptyMessage="No past visits" /></CardContent></Card>
        <Button size="sm" variant="secondary" onPress={() => window.open("/api/family/export/csv", "_blank")}>
          Export CSV
        </Button>
      </div>
    );
  }

  const statusBadge: BadgeVariant =
    p?.status === "APPROVED" || p?.status === "CHECKED_IN" ? "success"
    : p?.status === "PENDING_HOST" ? "dayout" : "exit";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Visitor · Guest Access</h1>
        <Button variant="primary" size="sm" onPress={async () => {
          const res = await fetch("/api/family/visitor/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ visitor_name: "Demo", visitor_phone: data.visitorProfile?.phone ?? "9999999999", purpose: "Parent Visit", destination_block: "Admin Block", valid_until: new Date(Date.now() + 4 * 3600_000).toISOString() }) });
          alert((await res.json()).data?.note); onRefresh();
        }}><QrCode className="size-4" /> Request Visit Pass</Button>
      </div>

      {/* Hero digital guest pass */}
      <Card><CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Digital Guest Pass</span>
          <Badge variant={statusBadge}>{p?.status ?? "NO ACTIVE PASS"}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="aspect-square rounded-lg bg-zinc-900 flex items-center justify-center text-zinc-100">
            {p ? <QrCode className="size-16" /> : <Lock className="size-8 text-zinc-500" />}
          </div>
          <div className="text-sm space-y-1">
            {p ? (
              <>
                <div>Host: {p.host_name ?? "—"}</div>
                <div>Destination: {p.destination_block}</div>
                <div>Purpose: {p.purpose}</div>
                {p.valid_until && <div className="flex items-center gap-1"><Clock className="size-3" /> valid till {new Date(p.valid_until).toLocaleString()}</div>}
              </>
            ) : <div className="text-zinc-400">Request a pass to unlock the QR.</div>}
          </div>
        </div>
      </CardContent></Card>

      {/* Public guidelines */}
      <Card><CardContent className="space-y-2">
        <h3 className="text-sm font-medium">Public Campus Guidelines</h3>
        {(data.publicNotices ?? []).map((n: string, i: number) => (
          <div key={i} className="flex items-center gap-2 text-sm"><MapPin className="size-3 text-zinc-400" /> {n}</div>
        ))}
      </CardContent></Card>
    </div>
  );
}
