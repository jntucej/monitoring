"use client";

// DepartmentBranchView — the full branch inspector for ?view=departments.
//
// Opens as a right-side panel when a department card is clicked. It shows the
// import key an operator must reuse in the CSV, live member counts, branch
// infographics, classes, and the complete roster. Data comes from
// GET /api/admin/departments/:id.

import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Copy,
  Download,
  GraduationCap,
  MapPin,
  RefreshCw,
  Search,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { HorizontalPillBarList } from "@/components/sysadmin/kit/viz";
import { PersonProfileDrawer } from "@/components/sysadmin/PersonProfileDrawer";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/utils";

export interface DepartmentSummary {
  id: string;
  name: string;
  code: string;
  numeric_code: string | null;
  short_name: string | null;
  user_count: number;
  active_count: number;
  student_count?: number;
  faculty_count?: number;
  staff_count?: number;
  hod_name?: string | null;
  created_at?: string;
}

interface BranchMember {
  id: string;
  unique_id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  roll: string | null;
  year: number | null;
  section: string | null;
  batch: string | null;
  gender: string | null;
  hostel_block: string | null;
  room_number: string | null;
  student_type: string | null;
  employee_id: string | null;
  designation: string | null;
  is_hod: boolean | null;
}

interface BranchDetail {
  department: DepartmentSummary & { updated_at: string | null };
  stats: {
    total: number;
    active: number;
    inactive: number;
    students: number;
    faculty: number;
    staff: number;
    joinedLast30Days: number;
    byRole: Record<string, number>;
    byYear: Record<string, number>;
    byGender: Record<string, number>;
    byHostel: Record<string, number>;
    byStatus: Record<string, number>;
  };
  members: BranchMember[];
  truncated: boolean;
  classes: Array<{
    id: string;
    department_id: string;
    year: number | null;
    section: string | null;
    class_teacher_id: string | null;
  }>;
  academicBranches: Array<{ code: string; short_name: string; full_name: string; is_active: boolean }>;
  importConfig: {
    departmentId: string;
    departmentCode: string;
    shortName: string | null;
    numericCode: string | null;
    csvColumns: string[];
    acceptedValues: string[];
    note: string;
  };
  generatedAt: string;
}

interface Props {
  departmentId: string;
  fallback: DepartmentSummary;
  onClose: () => void;
}

const BAR_STATUS: Record<string, "ok" | "warn" | "error" | "info" | "neutral"> = {
  ACTIVE: "ok",
  student: "info",
  faculty: "ok",
  staff: "warn",
  LOCKED: "warn",
  SUSPENDED: "warn",
  DISABLED: "error",
  DEPROVISIONED: "error",
  Male: "info",
  Female: "ok",
  Hosteller: "info",
  "Day scholar": "warn",
};

function bars(map: Record<string, number> | undefined) {
  return Object.entries(map ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([label, value]) => ({
      label,
      value: Number(value),
      status: BAR_STATUS[label],
    }));
}

function yearBars(map: Record<string, number> | undefined) {
  const order: Record<string, number> = { "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6 };
  return Object.entries(map ?? {})
    .sort((a, b) => (order[a[0]] ?? 99) - (order[b[0]] ?? 99))
    .map(([label, value]) => ({
      label: label === "Unknown" ? "Unknown" : `Year ${label}`,
      value: Number(value),
    }));
}

function csvEscape(value: unknown): string {
  const s = value == null ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function DepartmentBranchView({ departmentId, fallback, onClose }: Props) {
  const { data, loading, error, refresh } = useDashboardData<BranchDetail>(
    `/api/admin/departments/${encodeURIComponent(departmentId)}`,
  );
  const addToast = useUIStore((s) => s.addToast);
  const [memberQuery, setMemberQuery] = useState("");
  const [roleTab, setRoleTab] = useState("all");
  const [profileId, setProfileId] = useState<string | null>(null);

  const dept = data?.department ?? fallback;
  const stats = data?.stats;
  const members = useMemo(() => data?.members ?? [], [data]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const roles = useMemo(
    () => ["all", ...Object.keys(stats?.byRole ?? {}).sort((a, b) => a.localeCompare(b))],
    [stats?.byRole],
  );

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleTab !== "all" && m.role !== roleTab) return false;
      if (!q) return true;
      return `${m.unique_id} ${m.name} ${m.email} ${m.roll ?? ""} ${m.designation ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [members, memberQuery, roleTab]);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      addToast({ message: `${label} copied`, variant: "success" });
    } catch {
      addToast({ message: "Clipboard unavailable — select and copy manually.", variant: "error" });
    }
  };

  const exportCsv = () => {
    const header = ["Unique ID", "Name", "Email", "Role", "Status", "Year", "Section", "Department"];
    const lines = [header.join(",")];
    for (const m of filteredMembers) {
      lines.push(
        [m.unique_id, m.name, m.email, m.role, m.status, m.year, m.section, dept.code]
          .map(csvEscape)
          .join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${dept.code}_branch_members.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const kpis = [
    { label: "Total", value: stats?.total ?? dept.user_count ?? 0, icon: Users, color: "var(--action-primary)" },
    { label: "Active", value: stats?.active ?? dept.active_count ?? 0, icon: UserCheck, color: "var(--action-success)" },
    { label: "Students", value: stats?.students ?? dept.student_count ?? 0, icon: GraduationCap, color: "var(--action-info)" },
    { label: "Faculty", value: stats?.faculty ?? dept.faculty_count ?? 0, icon: Briefcase, color: "var(--action-warning)" },
    { label: "Staff", value: stats?.staff ?? dept.staff_count ?? 0, icon: Users, color: "var(--action-info)" },
    { label: "New · 30d", value: stats?.joinedLast30Days ?? 0, icon: RefreshCw, color: "var(--action-success)" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${dept.name} branch details`}
        className="h-full w-full max-w-3xl overflow-y-auto border-l border-white/10 bg-[#101014] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 border-b border-white/10 bg-[#101014]/95 px-4 py-3 backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-white sm:text-lg">{dept.name}</h2>
                <span className="rounded border border-zinc-500/30 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  {dept.code}
                </span>
                {dept.short_name && dept.short_name !== dept.code ? (
                  <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                    {dept.short_name}
                  </span>
                ) : null}
                {dept.numeric_code ? (
                  <span className="rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                    #{dept.numeric_code}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {dept.hod_name ? `HOD: ${dept.hod_name} · ` : ""}
                {stats?.inactive ?? 0} inactive · {data?.truncated ? "roster capped at 1,000" : `${members.length} members loaded`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-zinc-500/30 px-2 text-[11px] text-zinc-300 hover:bg-zinc-500/10"
              >
                <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Refresh
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close branch details"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-500/30 text-zinc-300 hover:bg-zinc-500/10"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="space-y-4 p-4">
          {/* Import key — the contract with the CSV importer. */}
          <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
              <MapPin className="size-3.5" /> Import key — reuse this exact value
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <KeyChip label="DEPARTMENT ID" value={data?.importConfig.departmentId ?? dept.id} onCopy={copy} />
              <KeyChip label="DEPARTMENT" value={data?.importConfig.departmentCode ?? dept.code} onCopy={copy} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-emerald-200/80">
              {data?.importConfig.note ??
                "Use DEPARTMENT ID = departments.id or DEPARTMENT = department code. Imported students are linked to this branch."}
            </p>
            {data?.importConfig.acceptedValues?.length ? (
              <p className="mt-1 truncate text-[10px] text-emerald-200/50">
                Accepted aliases: {data.importConfig.acceptedValues.join(" · ")}
              </p>
            ) : null}
            <a
              href={`/sysadmin?view=data&deptCode=${encodeURIComponent(dept.code)}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow"
              style={{ backgroundColor: "var(--accent)" }}
              title="Open Data & Import with this branch's key pre-filled"
            >
              <Upload size={14} /> Import this branch
            </a>
          </section>

          {/* KPI strip */}
          <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {kpis.map((k) => (
              <div
                key={k.label}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"
                style={{ borderLeft: `3px solid ${k.color}` }}
              >
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                  <k.icon className="size-3" style={{ color: k.color }} /> {k.label}
                </div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-white">{k.value}</div>
              </div>
            ))}
          </section>

          {loading && !data ? (
            <p className="py-10 text-center text-xs text-zinc-500">Loading branch view…</p>
          ) : error && !data ? (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </p>
          ) : (
            <>
              {/* Infographics */}
              <section className="grid gap-3 sm:grid-cols-2">
                <ChartCard title="Students by year">
                  <HorizontalPillBarList items={yearBars(stats?.byYear)} />
                </ChartCard>
                <ChartCard title="Members by role">
                  <HorizontalPillBarList items={bars(stats?.byRole)} />
                </ChartCard>
                <ChartCard title="Gender split">
                  <HorizontalPillBarList items={bars(stats?.byGender)} />
                </ChartCard>
                <ChartCard title="Hostel vs day scholar">
                  <HorizontalPillBarList items={bars(stats?.byHostel)} />
                </ChartCard>
                {stats?.byStatus && Object.keys(stats.byStatus).length > 0 ? (
                  <ChartCard title="Account status">
                    <HorizontalPillBarList items={bars(stats.byStatus)} />
                  </ChartCard>
                ) : null}
                <ChartCard title="Classes">
                  {data?.classes?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.classes.map((c) => (
                        <span
                          key={c.id}
                          className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-300"
                        >
                          Y{c.year ?? "?"} · {c.section ?? "—"}
                          {c.class_teacher_id ? " · assigned" : ""}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">No classes configured for this branch.</p>
                  )}
                  {data?.academicBranches?.length ? (
                    <div className="mt-2 space-y-1">
                      {data.academicBranches.map((b) => (
                        <div key={b.code} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-zinc-300">{b.full_name}</span>
                          <span className="shrink-0 font-mono text-zinc-500">{b.code}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </ChartCard>
              </section>

              {/* Roster */}
              <section className="rounded-2xl border border-white/10">
                <div className="flex flex-col gap-2 border-b border-white/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {roles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoleTab(r)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] transition",
                          roleTab === r
                            ? "border-sky-400 bg-sky-500/20 text-sky-200"
                            : "border-white/15 text-zinc-400 hover:bg-white/5",
                        )}
                      >
                        {r === "all" ? "All" : r}
                        {r !== "all" ? ` (${stats?.byRole?.[r] ?? 0})` : ` (${stats?.total ?? members.length})`}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
                      <input
                        value={memberQuery}
                        onChange={(e) => setMemberQuery(e.target.value)}
                        placeholder="Search roll / name / email"
                        className="w-full rounded-lg border border-white/15 bg-white/[0.03] py-1.5 pl-7 pr-2 text-xs text-white sm:w-56"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={exportCsv}
                      disabled={filteredMembers.length === 0}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-zinc-500/30 px-2 text-[11px] text-zinc-300 hover:bg-zinc-500/10 disabled:opacity-40"
                    >
                      <Download className="size-3.5" /> CSV
                    </button>
                  </div>
                </div>
                <div className="max-h-[26rem] overflow-auto">
                  {filteredMembers.length === 0 ? (
                    <p className="p-6 text-center text-xs text-zinc-500">No members match.</p>
                  ) : (
                    <table className="w-full min-w-[620px] text-left text-xs">
                      <thead className="sticky top-0 bg-[#121216] text-[10px] uppercase tracking-wide text-zinc-500">
                        <tr>
                          <th className="px-3 py-2">Member</th>
                          <th className="px-3 py-2">Role</th>
                          <th className="px-3 py-2">Roll / Emp</th>
                          <th className="px-3 py-2">Year · Sec</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredMembers.map((m) => (
                          <tr
                            key={m.id}
                            onClick={() => setProfileId(m.id)}
                            className="cursor-pointer hover:bg-white/[0.06] transition-colors"
                            title={`Open ${m.name}'s full profile`}
                          >
                            <td className="px-3 py-2">
                              <div className="truncate font-semibold text-white flex items-center gap-1">
                                {m.name} <span className="text-[9px] text-zinc-500">▸</span>
                              </div>
                              <div className="truncate text-[10px] text-zinc-500">{m.email}</div>
                            </td>
                            <td className="px-3 py-2">
                              <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-sky-300">
                                {m.role}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-zinc-300">
                              {m.roll || m.employee_id || m.unique_id}
                              {m.is_hod ? <span className="ml-1 text-amber-300">HOD</span> : null}
                            </td>
                            <td className="px-3 py-2 text-zinc-400">
                              {m.role === "student" ? `${m.year ?? "?"} · ${m.section ?? "—"}` : m.designation || "—"}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={cn(
                                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                                  m.status === "ACTIVE"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-rose-500/15 text-rose-300",
                                )}
                              >
                                {m.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
      {profileId && <PersonProfileDrawer userId={profileId} onClose={() => setProfileId(null)} />}
    </div>
  );
}

function KeyChip({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: (value: string, label: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onCopy(value, label)}
      className="group flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-black/20 px-2 py-1.5 text-left hover:border-emerald-400/50"
      title={`Copy ${label}`}
    >
      <span className="min-w-0">
        <span className="block text-[9px] font-semibold uppercase tracking-wide text-emerald-300/70">{label}</span>
        <span className="block truncate font-mono text-[11px] text-white">{value}</span>
      </span>
      <Copy className="size-3.5 shrink-0 text-emerald-300/60 group-hover:text-emerald-200" />
    </button>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{title}</div>
      {children}
    </div>
  );
}
