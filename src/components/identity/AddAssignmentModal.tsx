"use client";

// Add-assignment modal (Phase E). Submits to /api/sysadmin/assignments;
// server validates sysadmin scope, role validity, and RLS.

import { useCallback, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";


interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddAssignmentModal({ open, onClose, onSuccess }: Props) {
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [scopeType, setScopeType] = useState("institution");
  const [scopeId, setScopeId] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roles = ["principal", "vice_principal", "hod", "faculty", "student", "staff", "operator", "admin", "sysadmin", "supervisor"];
  const scopeTypes = ["institution", "campus", "division", "department", "unit", "course_offering"];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!userId || !role) { setError("userId and role are required"); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/sysadmin/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          role,
          scopeType,
          scopeId: scopeId || null,
          validFrom: validFrom || null,
          validUntil: validUntil || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error?.message || `HTTP ${res.status}`);
      }
      onClose();
      onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create assignment");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Add assignment">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <form onSubmit={submit} className="relative w-full max-w-lg rounded-xl border border-border bg-bg-surface shadow-xl p-6 mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Add assignment</h2>
          <button type="button" onClick={onClose} className="rounded-md hover:bg-bg-elevated text-text-secondary">×</button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="userId" className="text-sm font-medium">User ID</label>
            <Input id="userId" required value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="institutional user UUID" />
          </div>
          <div className="space-y-1">
            <label htmlFor="role" className="text-sm font-medium">Role</label>
            <select id="role" required value={role} onChange={(e) => setRole(e.target.value)} className="block w-full rounded-md border border-border bg-bg-surface px-3 py-1.5 text-sm">
              <option value="">Select role</option>
              {roles.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="scopeType" className="text-sm font-medium">Scope type</label>
            <select id="scopeType" value={scopeType} onChange={(e) => setScopeType(e.target.value)} className="block w-full rounded-md border border-border bg-bg-surface px-3 py-1.5 text-sm">
              {scopeTypes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="scopeId" className="text-sm font-medium">Scope id</label>
            <Input id="scopeId" value={scopeId} onChange={(e) => setScopeId(e.target.value)} placeholder="e.g. CSE" />
          </div>
          <div className="space-y-1">
            <label htmlFor="validFrom" className="text-sm font-medium">Valid from (UTC)</label>
            <Input id="validFrom" type="datetime-local" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="validUntil" className="text-sm font-medium">Valid until (UTC)</label>
            <Input id="validUntil" type="datetime-local" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
          {error && <div className="rounded-md border border-destructive/20 bg-destructive/5 p-2 text-xs text-destructive">{error}</div>}
        </div>

        <div className="mt-5 flex items-center gap-2 justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting} className="bg-action-primary text-white hover:bg-action-primary/90">Create</Button>
        </div>
      </form>
    </div>
  );
}
