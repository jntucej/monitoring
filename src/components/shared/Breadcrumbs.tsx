"use client";

/**
 * Breadcrumbs — the shared context-preservation primitive for every
 * drill-down level.
 *
 * Every detail/sub-detail route renders this with the full ancestor chain so
 * the user can always see where they are and climb back up without the
 * browser Back button. The last item is the current page (rendered as
 * non-link text with `aria-current="page"`).
 *
 * Deliberately dependency-free and presentational: callers pass the chain,
 * which keeps the trail honest (it mirrors the real route tree, not a
 * hardcoded label list).
 */

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  /** Omit for the current (last) crumb. */
  href?: string;
}

export interface BreadcrumbsProps {
  items: Crumb[];
  className?: string;
  /** Optional visually-hidden prefix label. */
  label?: string;
}

export function Breadcrumbs({ items, className, label = "Breadcrumb" }: BreadcrumbsProps) {
  if (!items || items.length === 0) return null;

  return (
    <nav
      aria-label={label}
      className={cn(
        "flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-text-secondary",
        className,
      )}
    >
      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <span key={`${item.label}-${i}`} className="flex items-center gap-1">
            {item.href && !isLast ? (
              <Link
                href={item.href}
                className="rounded px-0.5 py-0.5 transition-colors hover:text-text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-primary"
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={isLast ? "page" : undefined}
                className={cn(
                  "px-0.5 py-0.5",
                  isLast && "font-medium text-text-primary",
                )}
              >
                {item.label}
              </span>
            )}
            {!isLast && (
              <ChevronRight className="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
            )}
          </span>
        );
      })}
    </nav>
  );
}