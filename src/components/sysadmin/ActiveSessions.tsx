"use client";

// ActiveSessions — the ?view=sessions workbench.
//
// Live roster from GET /api/admin/sessions (array + meta infographics), with:
//   - KPI strip and role/device/browser/OS/session-age charts
//   - 24-hour last-seen heat strip
//   - search + role/status filters
//   - "Locate" per session → GET /api/admin/sessions/geo raises a map modal
//   - force logout (DELETE /api/admin/sessions/:userId)
//   - fleet revoke request (POST /api/admin/sessions/revoke-all → quorum)

import { useMemo, useState } from "react";
import {
  Clock,
  Globe2,
  LogOut,
  MapPin,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders, getTimeAgo, cn } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { errMsg } from "@/lib/err-msg";
import { HeatStrip, HorizontalPillBarList, statusColor } from "@/components/sysadmin/kit/viz";
import type { HorizontalPillBar } from "@/components/sysadmin/kit/viz";
import { SessionLocationModal } from "@/components/sysadmin/SessionLocationModal";
import type {
  ActiveSession,
  SessionFootprintsResponse,
  SessionMeta,
  SessionsResponse,
} from "@/components/sysadmin/session-types";

const CHART_COLORS: Record<string, "ok" | "warn" | "error" | "info" | "neutral"> = {
  ACTIVE: "ok",
  student: "info",
  faculty: "ok",
  staff: "warn",
  admin: "warn",
  sysadmin: "error",
  principal: "info",
  Mobile: "info",
  Desktop: "ok",
  Tablet: "warn",
  Chrome: "info",
  Firefox: "warn",
  Safari: "ok",
  Edge: "neutral",
  "< 1h": "ok",
  "1–6h": "info",
  "6–24h": "warn",
  "1–7d": "neutral",
  "> 7d": "error",
};

function bars(map: Record<string, number> | undefined, order?: string[]): HorizontalPillBar[] {
  const entries = Object.entries(map ?? {});
  if (order) {
    entries.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  } else {
    entries.sort((a, b) => Number(b[1]) - Number(a[1]));
  }
  return entries.map(([label, value]) => ({
    label,
    value: Number(value),
    status: CHART_COLORS[label],
  }));
}

export function ActiveSessions() {
  const { data, loading, error, refresh } = useApiResource<SessionsResponse>("/api/admin/sessions", {
    ttlMs: 20_000,
  });
  const addToast = useUIStore((s) => s.addToast);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ActiveSession | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [showFootprints, setShowFootprints] = useState(false);

  const sessions = useMemo(() => Array.isArray(data?.data) ? data.data : [], [data]);
  const meta: SessionMeta | undefined = data?.meta;
  // Loaded lazily: the IP footprint scan is only worth running when the
  // operator actually wants the geographic breakdown.
  const footprints = useApiResource<SessionFootprintsResponse>(
    showFootprints ? "/api/admin/sessions/locations" : null,
    { ttlMs: 30_000 },
  );
  const footprintRows = footprints.data?.data.locations ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.email} ${s.role} ${s.ipAddress ?? ""} ${s.browser} ${s.os}`
        .toLowerCase()
        .includes(q);
    });
  }, [sessions, query, roleFilter, statusFilter]);

  const roles = useMemo(
    () => ["all", ...Object.keys(meta?.byRole ?? {}).sort((a, b) => a.localeCompare(b))],
    [meta?.byRole],
  );
  const statuses = useMemo(
    () => ["all", ...Object.keys(meta?.byStatus ?? {}).sort((a, b) => a.localeCompare(b))],
    [meta?.byStatus],
  );

  const handleRevokeSession = async (session: ActiveSession) => {
    if (!confirm(`Force logout ${session.name}? Every device on this account is revoked.`)) return;
    setRevokingId(session.sessionId);
    try {
      const res = await fetch(`/api/admin/sessions/${session.userId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json?.message ?? json.error?.message ?? `HTTP ${res.status}`);
      }
      addToast({ title: "Session revoked", message: `${session.name} was logged out.`, variant: "success" });
      await refresh();
    } catch (err) {
      addToast({ title: "Revocation failed", message: errMsg(err), variant: "error" });
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAll = async () => {
    const reason = window.prompt(
      "Request fleet-wide session revocation. A second sysadmin must approve it.\nReason:",
      "security review",
    );
    if (reason == null) return;
    setRevokingAll(true);
    try {
      const res = await fetch("/api/admin/sessions/revoke-all", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ reason: reason.trim() || "manual", keepSelf: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json?.message ?? json.error?.message ?? json.error?.code ?? `HTTP ${res.status}`);
      }
      addToast({
        title: "Approval requested",
        message: "A different sysadmin must approve the fleet revocation.",
        variant: "success",
      });
    } catch (err) {
      addToast({ title: "Request failed", message: errMsg(err), variant: "error" });
    } finally {
      setRevokingAll(false);
    }
  };

  const kpis = [
    { label: "Active sessions", value: meta?.total ?? sessions.length, icon: Monitor, color: "var(--action-info)" },
    { label: "Unique users", value: meta?.uniqueUsers ?? 0, icon: Users, color: "var(--action-success)" },
    { label: "Roles online", value: meta?.roles ?? 0, icon: ShieldAlert, color: "var(--action-warning)" },
    {
      label: "Expiring · 24h",
      value: meta?.expiringSoon ?? 0,
      icon: Clock,
      color: "var(--action-primary)",
    },
    {
      label: "Locations resolved",
      value: meta?.locationsResolved ?? 0,
      icon: MapPin,
      color: "var(--action-info)",
    },
    {
      label: "Unique IPs",
      value: meta?.topIps?.length ?? 0,
      icon: Globe2,
      color: "var(--action-success)",
    },
  ];

  const heatCells = (meta?.lastSeenLast24h ?? Array.from({ length: 24 }, () => 0)).map((value, i) => ({
    value,
    label: i === 23 ? "last hour" : `${23 - i}h ago`,
  }));

  const roleBars = bars(meta?.byRole);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-white">
            <Users className="size-5 text-sky-400" /> Active User Sessions
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Live authenticated sessions · device, browser, and sign-in location. Click <strong>Locate</strong> to
            open the map for that IP.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white transition hover:bg-sky-500 disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleRevokeAll()}
            disabled={revokingAll || sessions.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-40"
          >
            <ShieldAlert className="size-3.5" /> {revokingAll ? "Requesting…" : "Revoke all…"}
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error} — showing the last known roster.
        </div>
      ) : null}

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
            style={{ borderLeft: `3px solid ${k.color}` }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              <k.icon className="size-3.5" style={{ color: k.color }} /> {k.label}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-white">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Infographics */}
      <div className="grid gap-3 lg:grid-cols-3">
        {/* Role split as a single scrollable chip row rather than a tall bar
            list — a console with 20+ roles would otherwise stretch this card
            far past its neighbours. Chips double as role filters. */}
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Sessions by role
            </span>
            <span className="text-[10px] text-zinc-600">
              {roleBars.length} {roleBars.length === 1 ? "role" : "roles"} · scroll →
            </span>
          </div>
          {roleBars.length ? (
            <div
              className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]"
              role="group"
              aria-label="Filter sessions by role"
            >
              {roleBars.map((r) => {
                const active = roleFilter === r.label;
                return (
                  <button
                    key={r.label}
                    type="button"
                    aria-pressed={active}
                    title={`${roleFilter === r.label ? "Clear" : "Show only"} ${r.label}`}
                    onClick={() => setRoleFilter(active ? "all" : r.label)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors",
                      active
                        ? "border-sky-400/60 bg-sky-500/15 text-white"
                        : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]",
                    )}
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{ background: statusColor(r.status) }}
                      aria-hidden
                    />
                    {r.label}
                    <span className="font-mono font-bold tabular-nums text-white">{r.value}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">No sessions yet.</p>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <HorizontalPillBarList label="Device type" items={bars(meta?.byDevice, ["Desktop", "Mobile", "Tablet", "Unknown"])} />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <HorizontalPillBarList label="Browser" items={bars(meta?.byBrowser)} />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <HorizontalPillBarList label="Operating system" items={bars(meta?.byOs)} />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <HorizontalPillBarList label="Session age" items={bars(meta?.byAge, ["< 1h", "1–6h", "6–24h", "1–7d", "> 7d"])} />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <HorizontalPillBarList label="Expires in" items={bars(meta?.byExpiry, ["< 1h", "1–24h", "1–7d", "> 7d", "Expired"])} />
        </div>
      </div>

      {/* Last-seen strip + top IPs */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 lg:col-span-2">
          <HeatStrip label="Last activity — previous 24 hours" cells={heatCells} height={26} maxCells={24} />
          <div className="mt-1 flex justify-between text-[9px] text-zinc-600">
            <span>24h ago</span>
            <span>now</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Top client IPs</div>
          {meta?.topIps?.length ? (
            <div className="space-y-1">
              {meta.topIps.map((ip) => (
                <div key={ip.ip} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono text-zinc-300">{ip.ip}</span>
                  <span className="shrink-0 text-zinc-500">{ip.count} sess.</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">No client IPs captured yet.</p>
          )}
        </div>
      </div>

      {/* Sign-in footprints — grouped by client IP, lazily loaded. */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Sign-in footprints
            </div>
            <p className="text-[10px] text-zinc-600">
              Every live session grouped by client IP, with one-click maps search.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFootprints((v) => !v)}
            aria-expanded={showFootprints}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-[11px] font-semibold text-zinc-300 hover:bg-white/5"
          >
            <Globe2 className="size-3.5" />
            {showFootprints ? "Hide" : "Show"} footprints
          </button>
        </div>

        {showFootprints ? (
          footprints.loading && footprintRows.length === 0 ? (
            <p className="mt-3 text-[11px] text-zinc-500">Grouping sessions by IP…</p>
          ) : footprints.error ? (
            <p className="mt-3 text-[11px] text-rose-300">{footprints.error}</p>
          ) : footprintRows.length === 0 ? (
            <p className="mt-3 text-[11px] text-zinc-500">No client IPs captured yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-zinc-500">
                    <th className="py-1.5 pr-2">Client IP</th>
                    <th className="py-1.5 pr-2">Sessions / users</th>
                    <th className="py-1.5 pr-2">Place</th>
                    <th className="py-1.5 pr-2">Last seen</th>
                    <th className="py-1.5 text-right">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {footprintRows.map((row) => {
                    const geo = row.location;
                    const coords =
                      geo?.resolved && geo.lat != null && geo.lng != null
                        ? `${geo.lat},${geo.lng}`
                        : row.ip_address;
                    const place =
                      [geo?.city, geo?.region, geo?.country].filter(Boolean).join(", ") ||
                      (geo?.private ? "Private network" : "Unresolved");
                    return (
                      <tr key={row.ip_address}>
                        <td className="py-1.5 pr-2 font-mono text-[11px] text-zinc-300">{row.ip_address}</td>
                        <td className="py-1.5 pr-2 tabular-nums text-zinc-400">
                          {row.sessions} / {row.users}
                        </td>
                        <td className="py-1.5 pr-2">
                          <div className="truncate text-zinc-300">{place}</div>
                          {row.sample_users?.length ? (
                            <div className="truncate text-[10px] text-zinc-600">
                              {row.sample_users.join(", ")}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-1.5 pr-2 text-zinc-400">
                          {row.last_seen ? getTimeAgo(row.last_seen) : "—"}
                        </td>
                        <td className="py-1.5 text-right">
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/10"
                          >
                            <MapPin className="size-3" /> Maps
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name / email / IP / browser…"
            className="w-full rounded-lg border border-white/15 bg-white/[0.03] py-2 pl-8 pr-3 text-xs text-white sm:w-72"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#141418] px-2 py-2 text-xs text-white"
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {r === "all" ? "All roles" : r}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#141418] px-2 py-2 text-xs text-white"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All statuses" : s}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-zinc-500">
            {filtered.length}/{sessions.length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#101014]">
        {loading && sessions.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500">Fetching active session tokens…</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-500">
            {sessions.length === 0 ? "No active sessions detected." : "No sessions match the filters."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.03] text-[10px] uppercase tracking-wide text-zinc-500">
                  <th className="p-3">User</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Device</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Last activity</th>
                  <th className="p-3">Expires</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((s) => (
                  <tr key={s.sessionId} className="hover:bg-white/[0.03]">
                    <td className="p-3">
                      <div className="font-bold text-white">{s.name}</div>
                      <div className="text-[10px] text-zinc-500">{s.email}</div>
                    </td>
                    <td className="p-3">
                      <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                        {s.role}
                      </span>
                    </td>
                    <td className="p-3 text-zinc-300">
                      <div>{s.device}</div>
                      <div className="text-[10px] text-zinc-500">
                        {s.browser} · {s.os}
                      </div>
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => setSelected(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[11px] text-zinc-300 hover:border-sky-400/50 hover:bg-sky-500/10"
                        title={s.ipAddress ?? "No IP captured"}
                      >
                        <MapPin className="size-3 text-sky-400" />
                        {s.location?.resolved
                          ? [s.location.city, s.location.country].filter(Boolean).join(", ") || "Locate"
                          : "Locate"}
                      </button>
                      <div className="mt-0.5 font-mono text-[9px] text-zinc-600">{s.ipAddress ?? "IP not captured"}</div>
                    </td>
                    <td className="p-3 text-zinc-400">
                      <div>{getTimeAgo(s.lastActive)}</div>
                      <div className="font-mono text-[9px] text-zinc-600">
                        {new Date(s.lastActive).toLocaleString()}
                      </div>
                    </td>
                    <td className="p-3 text-zinc-400">
                      {s.expiresInMinutes > 0
                        ? s.expiresInMinutes >= 1440
                          ? `${Math.round(s.expiresInMinutes / 1440)}d`
                          : `${Math.round(s.expiresInMinutes / 60)}h`
                        : "expired"}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelected(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 px-2 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/10"
                        >
                          <MapPin className="size-3" /> Location
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s)}
                          disabled={revokingId === s.sessionId}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500 hover:text-white disabled:opacity-50"
                        >
                          <LogOut className="size-3" /> Logout
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-zinc-600">
        API: <code>/api/admin/sessions</code> (roster + meta) ·{" "}
        <code>/api/admin/sessions/geo?ip=</code> (location) ·{" "}
        <code>/api/admin/sessions/locations</code> (IP footprint) ·{" "}
        <code>/api/admin/sessions/revoke-all</code> (two-person approval).
      </p>

      {selected ? <SessionLocationModal session={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}
