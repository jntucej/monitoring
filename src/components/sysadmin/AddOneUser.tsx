"use client";

// AddOneUser — quick single-user creation for the Data & Import view.
// POSTs to /api/admin/users (admin/sysadmin). Complements the bulk CSV import.

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, UserPlus } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

const ROLES = ["student", "faculty", "staff", "operator", "hod", "principal", "vice_principal", "guardian", "parent", "visitor"];

export function AddOneUser({ onCreated }: { onCreated?: () => void }) {
  const addToast = useUIStore((s) => s.addToast);
  const searchParams = useSearchParams();
  // Auto-open the form when ?addUser=1 is present (e.g. "New user" from Staff view).
  const [open, setOpen] = useState(() => searchParams?.get("addUser") === "1");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "student" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: `User “${form.name}” created`, variant: "success" });
      setForm({ name: "", email: "", role: "student" });
      setOpen(false);
      onCreated?.();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Create failed", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="surface-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserPlus className="size-4" style={{ color: "var(--accent)" }} />
          <div>
            <div className="text-sm font-semibold text-white">Add one user</div>
            <div className="text-xs text-zinc-500">Create a single account without a CSV.</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{ backgroundColor: "var(--accent)" }}
          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white"
        >
          <Plus className="size-3.5" /> {open ? "Close" : "Add user"}
        </button>
      </div>

      {open && (
        <form onSubmit={submit} className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium mb-1 text-zinc-400">Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Aarav Sharma" className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white" />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium mb-1 text-zinc-400">Email</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="a@college.edu" className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white" />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium mb-1 text-zinc-400">Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white">
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="sm:col-span-1">
            <button type="submit" disabled={busy} style={{ backgroundColor: "var(--accent)" }} className="w-full min-h-[42px] rounded-xl text-xs font-semibold text-white disabled:opacity-50">
              {busy ? "Creating…" : "Create user"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}