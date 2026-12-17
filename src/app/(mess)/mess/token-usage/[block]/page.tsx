"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { useApiResource } from "@/hooks/useApiResource";
import { useResolvedParams } from "@/hooks/useResolvedParams";
import {
  ALL_BLOCKS,
  BLOCK_LABELS,
  GENDER_BY_BLOCK,
  type GenderBlock,
} from "@/lib/mess/block-categorization";
import {
  Building2,
  Check,
  Circle,
  Timer,
  Ban,
  RefreshCw,
  User,
  Loader2,
} from "lucide-react";

interface TokenStudent {
  studentId: string;
  rollNo: string;
  name: string;
  gender: "male" | "female" | null;
  block: GenderBlock;
  blockLabel: string;
  tokenCode: string | null;
  status: "pending" | "consumed" | "revoked" | "expired";
  consumedAt: string | null;
  method: string;
  mealType: string | null;
  primaryItem: string | null;
}

interface BlockTokenData {
  block: GenderBlock;
  blockLabel: string;
  gender: "male" | "female" | null;
  messDayId: string;
  mealDate: string;
  mealType: string;
  totals: {
    declared: number;
    consumed: number;
    pending: number;
    revoked: number;
    expired: number;
    consumptionRate: number;
  };
  byMethod: Record<string, number>;
  students: TokenStudent[];
}

function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  return fallback;
}

const STATUS_META: Record<
  TokenStudent["status"],
  { icon: typeof Circle | typeof Check | typeof Ban | typeof Timer; label: string; cls: string; dot: string }
> = {
  consumed: {
    icon: Check,
    label: "Consumed",
    cls: "text-emerald-400",
    dot: "bg-emerald-400",
  },
  pending: {
    icon: Circle,
    label: "Pending",
    cls: "text-amber-400",
    dot: "bg-amber-400",
  },
  revoked: {
    icon: Ban,
    label: "Revoked",
    cls: "text-rose-400",
    dot: "bg-rose-400",
  },
  expired: {
    icon: Timer,
    label: "Expired",
    cls: "text-zinc-400",
    dot: "bg-zinc-400",
  },
};

function genderTone(g: "male" | "female" | null) {
  if (g === "female") return "bg-pink-500/15 border-pink-500/30 text-pink-400";
  if (g === "male") return "bg-blue-500/15 border-blue-500/30 text-blue-400";
  return "bg-zinc-500/15 border-zinc-500/30 text-zinc-400";
}

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function TokenDashboardInner({ block }: { block: GenderBlock }) {
  const { data, error, loading, refresh } = useApiResource<
    { data?: BlockTokenData } | BlockTokenData
  >(`/api/mess/tokens/${block}`, { ttlMs: 15_000 });

  const d = (
    data && typeof data === "object" && "data" in (data as { data?: unknown })
      ? (data as { data?: unknown }).data
      : data
  ) as BlockTokenData | undefined;

  const totals = d?.totals;
  const students = d?.students ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 space-y-5">
      {/* Header */}
      <div
        className={`surface-card border rounded-xl p-5 ${genderTone(d?.gender ?? GENDER_BY_BLOCK[block])}`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/10 shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-white truncate">
                {BLOCK_LABELS[block]}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${genderTone(d?.gender ?? GENDER_BY_BLOCK[block])}`}
              >
                {d?.gender === "female"
                  ? "Female hostel"
                  : d?.gender === "male"
                    ? "Boys hostel"
                    : "Unassigned"}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {d ? `${BLOCK_LABELS[block]} · ${d.mealType} · ${d.mealDate}` : "Token consumption overview"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md hover:bg-white/10 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {totals && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-[11px] uppercase tracking-wide text-text-muted">Declared</p>
              <p className="text-2xl font-bold text-white">{totals.declared}</p>
            </div>
            <div className="rounded-lg bg-emerald-500/15 p-3">
              <p className="text-[11px] uppercase tracking-wide text-emerald-300/80">Consumed</p>
              <p className="text-2xl font-bold text-emerald-400">{totals.consumed}</p>
            </div>
            <div className="rounded-lg bg-amber-500/15 p-3">
              <p className="text-[11px] uppercase tracking-wide text-amber-300/80">Still pending</p>
              <p className="text-2xl font-bold text-amber-400">{totals.pending}</p>
            </div>
            <div className="rounded-lg bg-rose-500/15 p-3">
              <p className="text-[11px] uppercase tracking-wide text-rose-300/80">Revoked</p>
              <p className="text-2xl font-bold text-rose-400">{totals.revoked}</p>
            </div>
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-[11px] uppercase tracking-wide text-text-muted">Rate</p>
              <p
                className={`text-2xl font-bold ${
                  totals.consumptionRate >= 80
                    ? "text-emerald-400"
                    : totals.consumptionRate >= 50
                      ? "text-amber-400"
                      : "text-rose-400"
                }`}
              >
                {totals.consumptionRate}%
              </p>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="surface-card bg-rose-500/10 border border-rose-500/30 rounded-lg p-4 text-sm">
          <p className="text-rose-300 font-semibold">Token consumption unavailable</p>
          <p className="text-text-muted mt-1">{apiMessage(error, "Failed to load")}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-rose-500/20 hover:bg-rose-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Student list */}
      <WidgetBoundary name="blockTokenList" title={`${BLOCK_LABELS[block]} — Token Records`}>
        {loading && !d ? (
          <div className="p-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-text-muted" />
            <p className="mt-2 text-xs text-text-muted">Loading token records…</p>
          </div>
        ) : students.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-muted">
            No token records for {BLOCK_LABELS[block]} on this day.
          </div>
        ) : (
          <div className="overflow-x-auto min-w-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wide">
                  <th className="text-left px-4 py-2.5">Student</th>
                  <th className="text-left px-4 py-2.5">Roll</th>
                  <th className="text-left px-4 py-2.5">Token</th>
                  <th className="text-left px-4 py-2.5">Item</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-left px-4 py-2.5">Consumed at</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {students.map((s) => {
                  const meta = STATUS_META[s.status];
                  return (
                    <tr key={s.studentId} className="hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 text-text">
                        <div className="flex items-center gap-2">
                          <User className="h-3.5 w-3.5 text-text-muted shrink-0" />
                          <span className="truncate">{s.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-text-muted">{s.rollNo}</td>
                      <td className="px-4 py-3 font-mono text-xs text-text-muted">
                        {s.tokenCode ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-text-muted">{s.primaryItem ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.cls}`}>
                          <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-muted">{fmtTime(s.consumedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </WidgetBoundary>

      <DrillDownNav
        title="All hostel blocks"
        links={[
          ...ALL_BLOCKS.map((b) => ({
            href: `/mess/token-usage/${b}`,
            label: BLOCK_LABELS[b],
            desc: `${GENDER_BY_BLOCK[b] === "female" ? "Girls" : GENDER_BY_BLOCK[b] === "male" ? "Boys" : "Unassigned"} block token records`,
          })),
          { href: "/mess/meal-attendance", label: "Attendance", desc: "Per-block attendance" },
          { href: "/mess/scan", label: "Token Scanner", desc: "Open the counter scanner" },
        ]}
      />
    </div>
  );
}

export default function TokenUsagePage({
  params,
}: {
  params: Promise<{ block: string | string[] }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const raw = Array.isArray(p.block) ? p.block[0] : p.block;
  const block = (ALL_BLOCKS as string[]).includes(raw ?? "")
    ? (raw as GenderBlock)
    : "UNASSIGNED";

  return (
    <Suspense fallback={<PageLoading />}>
      <AuthGuard allowedRoles={["mess_incharge", "admin", "sysadmin", "caretaker", "hostel_manager"]}>
        <TokenDashboardInner block={block} />
      </AuthGuard>
    </Suspense>
  );
}
