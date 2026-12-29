"use client";

import { useMemo } from "react";
import { BadgeIndianRupee, HandCoins, ReceiptText, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import {
  DashSurface,
  EmptyLine,
  MiniProgress,
  MetaRow,
  Pill,
  type Tone,
} from "./DashboardSurface";
import { fmtShortDate, humanize, inr } from "./format";
import type { FeesData, InsightsData } from "./types";

interface FeesPanelProps {
  insights: InsightsData | null;
  fees: FeesData | null;
}

function feeTone(due: number): Tone {
  if (due <= 0) return "ok";
  if (due > 25_000) return "danger";
  return "warn";
}

export function FeesPanel({ insights, fees }: FeesPanelProps) {
  const derived = useMemo(() => {
    const feeInsight = insights?.fees;
    const items = fees?.items ?? [];
    const billed =
      feeInsight?.totalBilled ??
      items.reduce((sum, item) => sum + item.amount, 0);
    const paid =
      feeInsight?.totalPaid ?? items.reduce((sum, item) => sum + item.paid, 0);
    const due =
      feeInsight?.totalDue ?? fees?.totalDue ?? Math.max(0, billed - paid);
    const byType = feeInsight?.byType ?? [];
    const aid = fees?.aid ?? [];
    const aidTotal = fees?.totalAid ?? 0;
    const receipts = items
      .filter((item) => item.receiptNo || item.status === "PAID")
      .slice(0, 4);
    const progressPct = billed > 0 ? (paid / billed) * 100 : 0;
    const hasData =
      billed > 0 ||
      due > 0 ||
      byType.length > 0 ||
      items.length > 0 ||
      aid.length > 0;
    return {
      billed,
      paid,
      due,
      byType,
      aid,
      aidTotal,
      receipts,
      progressPct,
      hasData,
    };
  }, [fees, insights]);

  const tone = feeTone(derived.due);

  return (
    <DashSurface
      title="Fees & assistance"
      subtitle={
        derived.hasData
          ? `${inr(derived.paid)} settled of ${inr(derived.billed)} billed`
          : "Fee ledger, component mix and scholarships"
      }
      icon={Wallet}
      action={{ href: "/student/fees", label: "Fee ledger" }}
    >
      {!derived.hasData ? (
        <EmptyLine>
          No fee items have been published for your account yet. Once the
          accounts office posts components, your balance, receipts and aid will
          appear here.
        </EmptyLine>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-bg-elevated/40 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Outstanding
              </p>
              <p
                className={cn(
                  "mt-0.5 text-xl font-bold tabular-nums",
                  tone === "ok"
                    ? "text-action-success"
                    : tone === "danger"
                      ? "text-action-danger"
                      : "text-action-warning",
                )}
                aria-live="polite"
              >
                <AnimatedNumber value={derived.due} prefix="₹" />
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bg-elevated/40 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Paid so far
              </p>
              <p
                className="mt-0.5 text-xl font-bold tabular-nums text-text-primary"
                aria-live="polite"
              >
                <AnimatedNumber value={derived.paid} prefix="₹" />
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bg-elevated/40 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                Assistance
              </p>
              <p
                className="mt-0.5 text-xl font-bold tabular-nums text-action-info"
                aria-live="polite"
              >
                <AnimatedNumber value={derived.aidTotal} prefix="₹" />
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-text-muted">
              <span>Payment progress</span>
              <span className="font-semibold tabular-nums text-text-secondary">
                {derived.progressPct.toFixed(0)}% of {inr(derived.billed)}
              </span>
            </div>
            <MiniProgress
              pct={derived.progressPct}
              tone={derived.due <= 0 ? "ok" : "warn"}
            />
          </div>

          {derived.byType.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <BadgeIndianRupee className="size-3.5" aria-hidden />
                Component breakdown
              </h3>
              <ul className="space-y-2">
                {derived.byType.slice(0, 6).map((row) => {
                  const pct =
                    row.amount > 0 ? (row.paid / row.amount) * 100 : 0;
                  return (
                    <li
                      key={row.feeType}
                      className="rounded-xl border border-border bg-bg-surface px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-text-primary">
                          {humanize(row.feeType)}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-text-secondary">
                          {inr(row.paid)} / {inr(row.amount)}
                        </span>
                      </div>
                      <MiniProgress
                        pct={pct}
                        tone={row.due > 0 ? "warn" : "ok"}
                        className="mt-1.5"
                      />
                      {row.due > 0 && (
                        <p className="mt-1 text-[10px] font-medium text-action-warning">
                          {inr(row.due)} still due
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {derived.aid.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <HandCoins className="size-3.5" aria-hidden />
                Scholarships & aid
              </h3>
              <ul className="space-y-1.5">
                {derived.aid.map((award) => (
                  <li
                    key={award.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-action-info/20 bg-action-info/5 px-2.5 py-1.5 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium text-text-primary">
                      {award.scheme}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Pill tone="info">{humanize(award.status)}</Pill>
                      <span className="font-semibold tabular-nums text-text-primary">
                        {inr(award.amount)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {derived.receipts.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <ReceiptText className="size-3.5" aria-hidden />
                Recent receipts
              </h3>
              <dl className="grid grid-cols-1 gap-x-4 rounded-xl border border-border bg-bg-elevated/30 px-3 py-2 sm:grid-cols-2">
                {derived.receipts.map((item) => (
                  <MetaRow
                    key={item.id}
                    label={`${humanize(item.feeType)}${item.paidAt ? ` · ${fmtShortDate(item.paidAt)}` : ""}`}
                    value={inr(item.paid)}
                  />
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </DashSurface>
  );
}

export default FeesPanel;
