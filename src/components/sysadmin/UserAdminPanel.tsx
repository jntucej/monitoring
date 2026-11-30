"use client";

// src/components/sysadmin/UserAdminPanel.tsx
// Hosts the three user-inspector sub-widgets that require a selected user:
//   UserRolesPanel (grant/revoke roles), EnrollmentCodeModal (issue codes),
//   HodIdInput (assign HoD). No standalone page — lives in More Modules.
// Picks a user from /api/users, then feeds the selected userId in.

import { useCallback, useEffect, useState } from "react";
import { Search, X, Shield } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { UserRolesPanel } from "@/components/sysadmin/UserRolesPanel";
import { EnrollmentCodeModal } from "@/components/sysadmin/EnrollmentCodeModal";
import { HodIdInput } from "@/components/sysadmin/HodIdInput";

type PickedUser = { id: string; name: string; email: string; role?: string };

export function UserAdminPanel() {
  const api = useApi();
  const [users, setUsers] = useState<PickedUser[]>([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<PickedUser | null>(null);
  const [showEnrollment, setShowEnrollment] = useState(false);
  const [hodRaw, setHodRaw] = useState("");
  const [hodId, setHodId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/users", { headers: api.getHeaders(), cache: "no-store" });
      const j = await r.json();
      const data = j?.data ?? j;
      setUsers(Array.isArray(data) ? (data as PickedUser[]) : []);
    } catch {
      setUsers([]);
    }
    setLoading(false);
  }, [api]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const filtered = q.trim()
    ? users.filter((u) => `${u.name} ${u.email} ${u.role ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))
    : users;

  return (
    <div className="space-y-3">
      {!selected ? (
        <div className="space-y-2">
          <div className="text-xs text-zinc-500">Pick a user to manage their roles, enrollment code, and HoD assignment.</div>
          <div className="relative max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={loading ? "Loading users…" : `Search ${users.length} users`}
              className="w-full pl-8 pr-2 min-h-[36px] rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-auto">
            {filtered.slice(0, 40).map((u) => (
              <button
                key={u.id}
                onClick={() => { setSelected(u); setHodRaw(""); setHodId(null); }}
                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-white/10 text-[11px] hover:bg-zinc-50 dark:hover:bg-white/5"
                title={u.email}
              >
                {u.name || u.email}
              </button>
            ))}
            {filtered.length === 0 && !loading && <span className="text-[11px] text-zinc-400">No users found.</span>}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold">{selected.name || selected.email}</span>
            {selected.role && <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/10">{selected.role}</span>}
            <button
              onClick={() => { setSelected(null); setQ(""); setShowEnrollment(false); setHodRaw(""); setHodId(null); }}
              className="ml-auto inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-xl border border-zinc-200 dark:border-white/10 p-3">
              <div className="text-[11px] font-semibold mb-2 flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> Roles</div>
              <UserRolesPanel userId={selected.id} />
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-white/10 p-3 space-y-3">
              <div>
                <div className="text-[11px] font-semibold mb-1.5">Enrollment Code</div>
                {!showEnrollment ? (
                  <button
                    onClick={() => setShowEnrollment(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg text-[11px] font-semibold text-white"
                    style={{ backgroundColor: "var(--accent)" }}
                  >
                    Issue / view enrollment code
                  </button>
                ) : (
                  <div>
                    <EnrollmentCodeModal userId={selected.id} userName={selected.name || selected.email} onClose={() => setShowEnrollment(false)} />
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] font-semibold mb-1.5">HoD Lookup</div>
                <HodIdInput value={hodRaw} onChange={setHodRaw} onResolved={(id) => setHodId(id)} />
                <div className="mt-2 text-[10px] text-zinc-500">
                  {hodId
                    ? <>Resolved HoD <code className="px-1 rounded bg-zinc-100 dark:bg-white/10">{hodId}</code> — assign via the Faculty Assignments module (role = HoD).</>
                    : "Type a HoD name to resolve their user id."}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
