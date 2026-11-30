"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, Plus, Search, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { errMsg } from "@/lib/err-msg";
import { getAuthHeaders } from "@/lib/utils";

type Person = {
  id: string;
  unique_id?: string | null;
  name: string;
  role: string;
  email: string;
  phone?: string | null;
  department_id?: string | null;
  status?: string;
  created_at?: string;
};

const ROLES = [
  "student", "faculty", "staff", "operator", "admin", "sysadmin",
  "principal", "hod", "guardian", "parent", "visitor", "worker",
  "supervisor", "hostel_manager", "mess_incharge", "oie",
];

/**
 * PeopleManager — manage the user roster inside the SysAdmin Mission Control
 * "People" workbench. Reads GET /api/admin/users and creates via
 * POST /api/admin/users (the same endpoints the legacy /sysadmin/people page
 * used), so no feature is lost — it's surfaced in the dashboard.
 */
export function PeopleManager() {
  const [people, setPeople] = useState<Person[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  // Add-person form
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", role: "student", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50", offset: "0" });
      if (q.trim()) params.set("q", q.trim());
      if (roleFilter !== "all") params.set("role", roleFilter);
      const r = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = await r.json();
      const payload = json?.data ?? json;
      setPeople(payload.users ?? []);
      setTotal(Number(payload.total ?? (payload.users ?? []).length));
    } catch (e) {
      setPeople([]);
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async () => {
    setSubmitting(true);
    setResult(null);
    try {
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          name: form.name,
          role: form.role,
          email: form.email,
          phone: form.phone || undefined,
        }),
      });
      const json = await r.json().catch(() => ({}));
      if (r.ok) {
        const created = json?.data ?? json;
        setResult({ ok: true, msg: `Created ${created?.name ?? form.name} (${form.role})` });
        setForm({ name: "", role: "student", email: "", phone: "" });
        setShowAdd(false);
        void load();
      } else {
        setResult({ ok: false, msg: json?.error ?? json?.message ?? `HTTP ${r.status}` });
      }
    } catch (e) {
      setResult({ ok: false, msg: errMsg(e) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WidgetBoundary name="people-manager">
      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <h3 className="text-sm font-semibold">People Roster</h3>
            <span className="text-[10px] text-zinc-500">{total} users</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-white/10 text-[11px] hover:bg-zinc-100 dark:hover:bg-white/5"
            >
              <RefreshCw className="w-3 h-3" /> Reload
            </button>
            <button
              type="button"
              onClick={() => { setShowAdd((s) => !s); setResult(null); }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" /> Add Person
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or email…"
              className="w-full pl-8 pr-2 min-h-[38px] rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent text-xs"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="min-h-[38px] px-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent text-xs"
          >
            <option value="all">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        {showAdd && (
          <div className="rounded-lg border border-zinc-200 dark:border-white/10 p-3 space-y-2 bg-zinc-50 dark:bg-white/[0.02]">
            <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">New person → POST /api/admin/users</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name"
                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs" />
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" type="email"
                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs" />
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs">
                {ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
              </select>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (optional)"
                className="min-h-[38px] px-2.5 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs" />
            </div>
            {result && (
              <div className={`flex items-center gap-1.5 text-[11px] ${result.ok ? "text-emerald-500" : "text-rose-500"}`}>
                {result.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} {result.msg}
              </div>
            )}
            <button
              type="button"
              onClick={handleAdd}
              disabled={submitting || !form.name || !form.email}
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {submitting ? "Creating…" : "Create Person"}
            </button>
          </div>
        )}

        <div className="space-y-1.5 max-h-[320px] overflow-y-auto">
          {loading && people.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">Loading roster…</div>
          ) : people.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">No users match.</div>
          ) : (
            people.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-white/10">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}>
                  {(p.name?.[0] ?? "?").toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{p.name}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{p.email} · {p.role}</div>
                </div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${p.status === "active" ? "bg-emerald-500/10 text-emerald-600" : "bg-zinc-500/10 text-zinc-500"}`}>
                  {p.status ?? "active"}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </WidgetBoundary>
  );
}
