"use client";


import { useState, useCallback, useEffect } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useUIStore } from "@/stores/uiStore";
import { useApi } from "@/hooks/useApi";
import { useEntityInspector } from "@/components/shared/useEntityInspector";
import { useEntityResolver, type EntityInspection } from "@/components/shared/entityResolvers";
import { EntityInspector } from "@/components/shared/EntityInspector";
import {DoorOpen, Plus, Pencil, Power, Trash2, Search, UserCog, X, Monitor}  from "lucide-react";
import { GateClaimCodePanel } from "@/components/supervisor/GateClaimCodePanel";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

/**
 * Per-row child component: lazily resolves the "gate" kind when the card
 * is clicked, then hands the full inspection back to the page's inspector
 * state. Hooks must live in a component, not in the page's map callback.
 */
function GateCardInspector({ gate, onInspect }: { gate: Gate; onInspect: (m: EntityInspection) => void }) {
  const { inspection, loading, error } = useEntityResolver("gate", gate.id);
  useEffect(() => {
    if (inspection) onInspect(inspection);
  }, [inspection, onInspect]);
  if (loading || error) {
    return (
      <div className="flex items-center gap-2 text-xs text-text-muted px-3 py-4">
        {error ? "Could not load gate details" : "Loading gate…"}
      </div>
    );
  }
  return null;
}

interface Gate {
  id: string;
  location_code?: string;
  locationCode?: string;
  name: string;
  location?: string;
  type?: string;
  audience?: string;
  is_active?: boolean;
}

interface AssignableUser {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  gateId?: string;
  uniqueId?: string;
  isKioskDefault?: boolean;
}

interface KioskOperator {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  uniqueId?: string;
  gateId?: string | null;
  isKioskDefault?: boolean;
}

const AUDIENCES = [
  { value: "all", label: "All (any audience)" },
  { value: "boys", label: "Boys" },
  { value: "girls", label: "Girls" },
  { value: "backup", label: "Backup / Overflow" },
];

const GATE_TYPES = [
  { value: "main", label: "Main Campus" },
  { value: "hostel", label: "Hostel" },
  { value: "backup", label: "Backup / Overflow" },
  { value: "system", label: "System / Fallback" },
];

export default function SysAdminGatesPage() {
const api = useApi();
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const { addToast } = useUIStore();

  const [gates, setGates] = useState<Gate[]>([]);
  const [_loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Gate | null>(null);
  const [assigningGate, setAssigningGate] = useState<Gate | null>(null);
  /** The gate card whose inspector child is currently fetching. */
  const [inspectingGate, setInspectingGate] = useState<Gate | null>(null);

  const [form, setForm] = useState({ locationCode: "", name: "", location: "", type: "main", audience: "all" });

  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<AssignableUser[]>([]);

  // Kiosk default operator panel state
  const [kioskOperator, setKioskOperator] = useState<KioskOperator | null>(null);
  const [kioskGate, setKioskGate] = useState<string>("");
  const [kioskBusy, setKioskBusy] = useState(false);

  const loadKioskOperator = useCallback(async () => {
    try {
      const res = await fetch("/api/users", { headers: api.getHeaders(), cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !Array.isArray(json?.data)) return;
      const operators = json.data.filter(
        (u: KioskOperator) => u.role === "operator" || u.uniqueId?.toUpperCase() === "OPERATOR"
      );
      // Find the explicitly-flagged kiosk default first; fall back to 'OPERATOR'
      const flagged = operators.find((u: KioskOperator) => u.isKioskDefault);
      const fallback = operators.find((u: KioskOperator) => u.uniqueId?.toUpperCase() === "OPERATOR");
      const current: KioskOperator | null = flagged ?? fallback ?? null;
      setKioskOperator(current);
      if (current?.gateId) setKioskGate(current.gateId);
    } catch { /* silent */ }
  }, [api]);

  const setKioskDefault = async (userId: string, gateId: string | null) => {
    setKioskBusy(true);
    try {
      const headers = { ...api.getHeaders(), "Content-Type": "application/json" };
      const body: Record<string, unknown> = {};
      // Clear all other flags, set this one
      body.isKioskDefault = true;
      if (gateId !== null) body.gateId = gateId;
      const res = await fetch(`/api/users/${userId}`, { method: "PATCH", headers, body: JSON.stringify(body) });
      const json = await res.json();
      if (res.ok && json.success !== false) {
        addToast({ variant: "success", title: "Updated", message: "Default gate operator saved. The kiosk will now auto-sign in as this operator." });
        await loadKioskOperator();
      } else {
        addToast({ variant: "error", title: "Error", message: json.error?.message || "Failed to update default gate operator." });
      }
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to update default gate operator." });
    } finally {
      setKioskBusy(false);
    }
  };

  const clearKioskDefault = async () => {
    if (!kioskOperator) return;
    setKioskBusy(true);
    try {
      const headers = { ...api.getHeaders(), "Content-Type": "application/json" };
      const res = await fetch(`/api/users/${kioskOperator.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ isKioskDefault: false }),
      });
      const json = await res.json();
      if (res.ok && json.success !== false) {
        addToast({ variant: "success", title: "Cleared", message: "Default gate operator designation removed." });
        setKioskOperator(null);
        setKioskGate("");
      } else {
        addToast({ variant: "error", title: "Error", message: json.error?.message || "Failed to clear designation." });
      }
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to clear designation." });
    } finally {
      setKioskBusy(false);
    }
  };

  const loadGates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/gates", { headers: api.getHeaders(), cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success) setGates(json.data || []);
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to load gates." });
    } finally {
      setLoading(false);
    }
  }, [addToast, api]);

  useEffect(() => { loadGates(); loadKioskOperator(); }, [loadGates, loadKioskOperator]);

  // --- search users by name/roll/email for the assign picker ---
  const searchUsers = useCallback(async (q: string) => {
    setUserQuery(q);
    if (q.trim().length < 1) { setUserResults([]); return; }
    try {
      const res = await fetch(`/api/users?q=${encodeURIComponent(q.trim())}`, { headers: api.getHeaders(), cache: "no-store" });
      const json = await res.json();
      setUserResults(Array.isArray(json?.data) ? json.data.slice(0, 10) : []);
    } catch { setUserResults([]); }
  }, [api]);

  const saveGate = async (e: React.FormEvent) => {
    e.preventDefault();
    const headers = { ...api.getHeaders(), "Content-Type": "application/json" };
    const payload = { locationCode: form.locationCode, name: form.name, location: form.location, type: form.type, audience: form.audience };
    let ok = false;
    if (editing) {
      const res = await fetch(`/api/gates/${encodeURIComponent(editing.id)}`, { method: "PATCH", headers, body: JSON.stringify(payload) });
      ok = (await res.json()).success === true;
    } else {
      const res = await fetch("/api/gates", { method: "POST", headers, body: JSON.stringify(payload) });
      ok = (await res.json()).success === true;
    }
    if (ok) {
      addToast({ variant: "success", title: "Saved", message: editing ? "Gate updated." : "Gate created." });
      setShowAdd(false); setEditing(null);
      setForm({ locationCode: "", name: "", location: "", type: "main", audience: "all" });
      loadGates();
    } else {
      addToast({ variant: "error", title: "Error", message: "Failed to save gate." });
    }
  };

  const toggleActive = async (g: Gate) => {
    const headers = { ...api.getHeaders(), "Content-Type": "application/json" };
    const res = await fetch(`/api/gates/${encodeURIComponent(g.id)}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ isActive: !(g.is_active ?? true) }),
    });
    const json = await res.json();
    if (json.success) {
      addToast({ variant: "success", title: "Updated", message: `${g.name} is now ${g.is_active ? "inactive" : "active"}.` });
      loadGates();
    }
  };

  const removeGate = async (g: Gate) => {
    if (!confirm(`Deactivate gate "${g.name}"? (Historical logs are kept.)`)) return;
    const res = await fetch(`/api/gates/${encodeURIComponent(g.id)}`, { method: "DELETE", headers: api.getHeaders() });
    const json = await res.json();
    if (json.success) {
      addToast({ variant: "success", title: "Deactivated", message: `${g.name} hidden from live dashboards.` });
      loadGates();
    }
  };

  const assignUserToGate = async (u: AssignableUser) => {
    if (!assigningGate) return;
    const headers = { ...api.getHeaders(), "Content-Type": "application/json" };
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ gateId: assigningGate.id }),
    });
    const json = await res.json();
    if (res.ok && json.success !== false) {
      addToast({ variant: "success", title: "Assigned", message: `${u.name || u.email || u.id} → ${assigningGate.name}. They can now access only this gate.` });
      setAssigningGate(null); setUserQuery(""); setUserResults([]);
    } else {
      addToast({ variant: "error", title: "Error", message: json.error?.message || "Failed to assign." });
    }
  };

  const locationCodeOf = (g: Gate) => g.location_code || g.locationCode || "";

  // Card click → mount the per-row resolver child, which fetches the full
  // "gate" inspection and hands it to the shared inspector state.
  const openGateInspector = (g: Gate) => setInspectingGate(g);

  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <ContextSituationBar
          roleLabel="System Admin"
          purpose="Manage and monitor gates, operator bindings, claim codes, and kiosk defaults."
          why="Use this view to onboard operators onto gates, mint 6-digit claim codes, and configure kiosk terminals."
          contextLabel="Gates & Operator Onboarding"
          statusSummary="Review current gates state, assign operators, or mint claim codes below."
          primaryAction={{ label: "Enroll New Person", href: "/sysadmin/people" }}
          secondaryAction={{ label: "Access Keys", href: "/sysadmin/access-keys" }}
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-2xl font-bold text-text-primary flex items-center gap-2.5">
              <DoorOpen className="size-5 text-action-success" /> Gate Management
            </p>
            <p className="text-sm text-text-muted mt-1">{gates.length} gates · add / edit / assign operators · all DB-driven</p>
          </div>
          <button onClick={() => { setEditing(null); setForm({ locationCode: "", name: "", location: "", type: "main", audience: "all" }); setShowAdd(true); }}
            className="surface-card flex items-center gap-2 px-4 py-2.5 min-h-11 bg-action-success text-text-primary text-sm font-semibold hover:bg-action-success self-start">
            <Plus className="w-4 h-4" /> Add Gate
          </button>
        </div>

        {/* Gates grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {gates.map((g) => (
            <div key={g.id} className="surface-card bg-bg-elevated p-4 space-y-3 cursor-pointer hover:bg-bg-surface transition-colors" onClick={() => openGateInspector(g)}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-text-primary">{g.name}</div>
                  <div className="text-xs text-text-muted mt-0.5">{g.location || "—"}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase shrink-0 ${g.is_active ? "bg-emerald-500/15 text-action-success" : "bg-bg-elevated text-text-muted"}`}>
                  {g.is_active ? "Active" : "Off"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className="surface-card px-2 py-0.5 bg-sky-500/10 text-action-info font-mono">{locationCodeOf(g) || g.id.slice(0, 8)}</span>
                <span className="surface-card px-2 py-0.5 bg-purple-500/10 text-purple-300">{g.type || "—"}</span>
                {g.audience && <span className="surface-card px-2 py-0.5 bg-amber-500/10 text-action-warning capitalize">{g.audience}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => { setEditing(g); setForm({ locationCode: locationCodeOf(g), name: g.name, location: g.location || "", type: g.type || "main", audience: g.audience || "all" }); setShowAdd(true); }}
                  className="surface-card p-2 min-h-11 min-w-11 flex items-center justify-center hover:bg-bg-elevated text-action-info" title="Edit"><Pencil className="w-4 h-4" /></button>
                <button type="button" onClick={() => setAssigningGate(g)} className="surface-card p-2 min-h-11 min-w-11 flex items-center justify-center hover:bg-bg-elevated text-action-success" title="Assign user to this gate"><UserCog className="w-4 h-4" /></button>
                <button type="button" onClick={() => toggleActive(g)} className="surface-card p-2 min-h-11 min-w-11 flex items-center justify-center hover:bg-bg-elevated text-action-warning" title={g.is_active ? "Deactivate" : "Activate"}><Power className="w-4 h-4" /></button>
                <button type="button" onClick={() => removeGate(g)} className="surface-card p-2 min-h-11 min-w-11 flex items-center justify-center hover:bg-bg-elevated text-action-danger" title="Deactivate (soft)"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>

        {/* Add / Edit modal */}
        {showAdd && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <form onSubmit={saveGate} className="surface-card bg-bg-elevated w-full max-w-md p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  {editing ? <Pencil className="w-4 h-4 text-action-info" /> : <Plus className="w-4 h-4 text-action-success" />}
                  {editing ? "Edit Gate" : "New Gate"}
                </h2>
                <button type="button" onClick={() => setShowAdd(false)} className="text-text-muted hover:text-text-primary p-2 min-h-11 min-w-11 flex items-center justify-center"><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-text-muted block mb-1">Gate code *</label>
                  <input required value={form.locationCode} onChange={(e) => setForm({ ...form, locationCode: e.target.value })}
                    placeholder="e.g. MAIN_BOYS" className="surface-card w-full min-h-11 px-3 py-2 bg-bg-surface text-text-primary font-mono focus:outline-none focus:" />
                </div>
                <div>
                  <label className="text-text-muted block mb-1">Display name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Main Gate - Boys" className="surface-card w-full min-h-11 px-3 py-2 bg-bg-surface text-text-primary focus:outline-none focus:" />
                </div>
                <div>
                  <label className="text-text-muted block mb-1">Location description</label>
                  <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. North campus near block 3" className="surface-card w-full min-h-11 px-3 py-2 bg-bg-surface text-text-primary focus:outline-none focus:" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-text-muted block mb-1">Type</label>
                    <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                      className="surface-card w-full min-h-11 px-3 py-2 bg-bg-surface text-text-primary focus:outline-none focus:">
                      {GATE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-text-muted block mb-1">Audience scope</label>
                    <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}
                      className="surface-card w-full min-h-11 px-3 py-2 bg-bg-surface text-text-primary focus:outline-none focus:">
                      {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="surface-card px-4 py-2 min-h-11 hover:bg-bg-elevated text-text-secondary text-xs font-semibold">Cancel</button>
                <button type="submit" className="surface-card px-4 py-2 min-h-11 bg-action-success hover:bg-action-success text-text-primary text-xs font-bold">Save Gate</button>
              </div>
            </form>
          </div>
        )}

        {/* Assign operator modal */}
        {assigningGate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="surface-card bg-bg-elevated w-full max-w-md p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  <UserCog className="w-5 h-5 text-action-success" /> Assign Operator → {assigningGate.name}
                </h2>
                <button type="button" onClick={() => setAssigningGate(null)} className="text-text-muted hover:text-text-primary"><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-text-muted block mb-1">Search user by name, roll or email</label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input autoFocus value={userQuery} onChange={(e) => searchUsers(e.target.value)}
                      placeholder="Type at least 2 chars..." className="surface-card w-full min-h-11 pl-9 pr-3 py-2 bg-bg-surface text-text-primary focus:outline-none focus:" />
                  </div>
                </div>
                <div className="max-h-5 overflow-y-auto space-y-1.5 divide-y divide-border/50">
                  {userResults.map((u) => (
                    <div key={u.id} className="pt-2 first:pt-0 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-text-primary">{u.name || u.email || u.id}</div>
                        <div className="text-xs text-text-muted">{u.role} · {u.uniqueId || u.email}</div>
                      </div>
                      <button type="button" onClick={() => assignUserToGate(u)}
                        className="surface-card px-3 py-1.5 min-h-11 bg-action-success hover:bg-action-success text-text-primary font-bold shrink-0 flex items-center justify-center">
                        Assign
                      </button>
                    </div>
                  ))}
                  {userQuery.trim().length >= 2 && userResults.length === 0 && (
                    <p className="text-center py-4 text-text-muted">No matching users found.</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setAssigningGate(null)} className="surface-card px-4 py-2 min-h-11 hover:bg-bg-elevated text-text-secondary text-xs font-semibold">Done</button>
              </div>
            </div>
          </div>
        )}

        {/* Gate-claim codes (OTP strings the operator enters to self-assign) */}
        {inspectingGate && (
          <GateCardInspector gate={inspectingGate} onInspect={(m) => { inspect(m); setInspectingGate(null); }} />
        )}

        <WidgetBoundary title="Gate-Claim Codes (OTP assign)">
          <div className="surface-card bg-bg-elevated p-4 sm:p-5">
            <p className="text-xs text-text-muted mb-4">
              Generate a one-time string code for a gate. Hand it to an operator (in person, read aloud, or via chat) —
              they enter it at the kiosk / operator console and get assigned to that gate automatically. No other
              admin action required.
            </p>
            <GateClaimCodePanel />
          </div>
        </WidgetBoundary>

        {/* Kiosk default operator designation */}
        <WidgetBoundary title="Gate-Kiosk Default Session">
          <div className="surface-card bg-bg-elevated p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-action-success" /> Kiosk Default Operator
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Designate one operator account to act as the default identity for unattended touch-kiosks.
                </p>
              </div>
              {kioskOperator && (
                <button type="button" onClick={clearKioskDefault} disabled={kioskBusy}
                  className="surface-card px-3 py-1.5 min-h-11 text-action-danger hover:bg-rose-500/10 text-xs font-semibold disabled:opacity-50 self-start">
                  Clear Designation
                </button>
              )}
            </div>

            {kioskOperator ? (
              <div className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-bg-surface/60 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-text-primary">{kioskOperator.name || kioskOperator.email || kioskOperator.id}</span>
                    <span className="surface-card px-2 py-0.5 bg-emerald-500/15 text-action-success font-mono text-xs">Active Kiosk ID</span>
                  </div>
                  <div className="text-text-muted font-mono text-xs">Unique ID: {kioskOperator.uniqueId || "—"}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={kioskGate} onChange={(e) => setKioskGate(e.target.value)}
                    className="surface-card px-2.5 py-1.5 min-h-11 bg-bg-surface text-text-primary text-xs focus:outline-none">
                    <option value="">Select Default Gate…</option>
                    {gates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button type="button" onClick={() => setKioskDefault(kioskOperator.id, kioskGate || null)} disabled={kioskBusy || !kioskGate}
                    className="surface-card px-3 py-1.5 min-h-11 bg-action-success hover:bg-action-success text-text-primary font-bold disabled:opacity-50">
                    Save Gate Bind
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="surface-card text-xs text-amber-400/90 bg-amber-500/10 p-3">
                  No operator account is currently designated as the kiosk default. Choose an operator below to promote them.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select id="kiosk-select" className="surface-card px-3 py-2 min-h-11 bg-bg-surface text-text-primary text-xs focus:outline-none flex-1">
                    <option value="">Select operator account…</option>
                  </select>
                  <button type="button" onClick={() => {
                    const sel = (document.getElementById("kiosk-select") as HTMLSelectElement)?.value;
                    if (sel) setKioskDefault(sel, gates[0]?.id || null);
                  }} disabled={kioskBusy} className="surface-card px-4 py-2 min-h-11 bg-action-success hover:bg-action-success text-text-primary text-xs font-bold">
                    Designate as Kiosk Default
                  </button>
                </div>
              </div>
            )}
          </div>
        </WidgetBoundary>

        <EntityInspector inspection={inspection} onClose={() => { closeInspection(); setInspectingGate(null); }} />
      </div>
    </AuthGuard>
  );
}
