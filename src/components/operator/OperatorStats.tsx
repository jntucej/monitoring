"use client";

import { useRouter } from "next/navigation";
import { CountUp } from "@/components/shared/CountUp";
import { ArrowDownLeft, ArrowUpRight, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface OperatorStatsProps {
  entries: number;
  exits: number;
  onCampus: number;
}

interface StatCard {
  id: string;
  label: string;
  icon: LucideIcon;
  value: number;
  tone: string;
  iconTone: string;
  href: string;
}

export function OperatorStats({ entries, exits, onCampus }: OperatorStatsProps) {
  const router = useRouter();

  const cards: StatCard[] = [
    {
      id: "ENTRIES",
      label: "Entries",
      icon: ArrowDownLeft,
      value: entries,
      tone: "text-action-success",
      iconTone: "bg-action-success/10 text-action-success border-action-success/20",
      href: "/operator/transactions",
    },
    {
      id: "EXITS",
      label: "Exits",
      icon: ArrowUpRight,
      value: exits,
      tone: "text-action-danger",
      iconTone: "bg-action-danger/10 text-action-danger border-action-danger/20",
      href: "/operator/transactions",
    },
    {
      id: "ON CAMPUS",
      label: "On Campus",
      icon: Users,
      value: onCampus,
      tone: "text-action-info",
      iconTone: "bg-action-info/10 text-action-info border-action-info/20",
      href: "/operator/transactions",
    },
  ];

  return (
    <>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.id}
            type="button"
            aria-label={`View full ${card.label} page`}
            onClick={() => router.push(card.href)}
            className="surface-card group min-h-24 min-w-0 rounded-xl bg-bg-surface p-4 text-left transition-colors hover:border-action-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                {card.label}
              </p>
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                  card.iconTone
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
            </div>
            <p className={cn("kpi-number mt-2 text-2xl font-bold tabular-nums", card.tone)}>
              <CountUp value={card.value} />
            </p>
            <p className="mt-1 hidden items-center gap-1 text-xs text-text-muted group-hover:text-text-secondary sm:flex">
              View transactions
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </p>
          </button>
        );
      })}
    </>
  );
}

export default OperatorStats;
