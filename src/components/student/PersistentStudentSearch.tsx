"use client";

import React, { useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Modal as HeroModal, Chip, ListBox, ListBoxItem } from "@heroui/react";
import { Search, Sparkles, Clock, ArrowUpRight, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { usePersona } from "@/hooks/usePersona";
import { useStudentState } from "@/hooks/useStudentState";
import { cn } from "@/lib/utils";
import {
  useStudentSearchContextStore,
  type StudentSearchCategory,
} from "@/stores/studentSearchContextStore";
import {
  STUDENT_SEARCH_ITEMS,
  rankStudentSearchItems,
  type StudentSearchItem,
} from "@/lib/studentSearchCatalog";

const CATEGORIES: Array<{ key: StudentSearchCategory; label: string }> = [
  { key: "all", label: "All" },
  { key: "actions", label: "Quick Actions" },
  { key: "passes", label: "Passes & ID" },
  { key: "mess", label: "Mess" },
  { key: "academics", label: "Academics" },
  { key: "campus", label: "Campus & Alerts" },
];

type HeroChipColor = "accent" | "danger" | "default" | "success" | "warning";

// The catalog uses v2-ish badge colors; map them onto HeroUI v3's Chip palette.
const BADGE_COLORS: Record<NonNullable<StudentSearchItem["badgeColor"]>, HeroChipColor> = {
  default: "default",
  primary: "accent",
  secondary: "default",
  success: "success",
  warning: "warning",
  danger: "danger",
};

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    Boolean(el.isContentEditable)
  );
}

/**
 * StudentSearchContextSync — keeps the search layer's live context in sync
 * with real, already-fetched student state. No new endpoints:
 *  - residenceMode from usePersona (auth store)
 *  - campusPresence / activePassTicket from useStudentState (/api/student/state)
 *  - activeRoute from the current pathname
 * It also records page views as recent "signals" so search reflects what the
 * student was just looking at.
 */
export function StudentSearchContextSync() {
  const pathname = usePathname();
  const persona = usePersona();
  const { state } = useStudentState();
  const setLiveContext = useStudentSearchContextStore((s) => s.setLiveContext);
  const recordAction = useStudentSearchContextStore((s) => s.recordAction);

  const campusStatus = state?.gate?.campusStatus ?? null;
  const activePassId = state?.gate?.activePass?.id ?? null;

  useEffect(() => {
    setLiveContext({
      activeRoute: pathname,
      residenceMode: persona === "both" ? null : persona,
      campusPresence:
        campusStatus === "INSIDE" ? "IN" : campusStatus === "OUTSIDE" ? "OUT" : null,
      activePassTicket: activePassId,
    });
  }, [pathname, persona, campusStatus, activePassId, setLiveContext]);

  useEffect(() => {
    const match = STUDENT_SEARCH_ITEMS.find(
      (item) =>
        item.href === pathname ||
        (item.href !== "/student" && pathname.startsWith(`${item.href}/`)),
    );
    if (match) {
      recordAction({
        category: match.category,
        label: match.title,
        route: match.href,
        entityId: match.id,
      });
    }
  }, [pathname, recordAction]);

  return null;
}

export function StudentSearchTrigger({ className = "" }: { className?: string }) {
  const openSearch = useStudentSearchContextStore((s) => s.openSearch);
  const liveContext = useStudentSearchContextStore((s) => s.liveContext);

  const placeholder =
    liveContext.campusPresence === "OUT"
      ? "Search pass QR, mess, attendance..."
      : "Search passes, mess, classes, actions...";

  return (
    <Button
      variant="secondary"
      onPress={() => openSearch("all")}
      aria-label="Search student passes, mess, attendance, or actions"
      className={cn(
        "w-full justify-start gap-2 text-xs font-normal text-text-muted hover:text-text-primary",
        className,
      )}
    >
      <Search className="size-3.5 shrink-0" />
      <span className="truncate">{placeholder}</span>
      <span className="ml-auto hidden rounded border border-border px-1.5 py-0.5 text-[10px] font-medium text-text-muted sm:inline">
        ⌘K
      </span>
    </Button>
  );
}

export function PersistentStudentSearchModal() {
  const router = useRouter();
  const isMobile = useBreakpoint({ mobile: "(max-width: 767px)" }).mobile;

  const isOpen = useStudentSearchContextStore((s) => s.isOpen);
  const query = useStudentSearchContextStore((s) => s.query);
  const selectedCategory = useStudentSearchContextStore((s) => s.selectedCategory);
  const recentSignals = useStudentSearchContextStore((s) => s.recentSignals);
  const liveContext = useStudentSearchContextStore((s) => s.liveContext);
  const openSearch = useStudentSearchContextStore((s) => s.openSearch);
  const closeSearch = useStudentSearchContextStore((s) => s.closeSearch);
  const setQuery = useStudentSearchContextStore((s) => s.setQuery);
  const setCategory = useStudentSearchContextStore((s) => s.setCategory);
  const recordAction = useStudentSearchContextStore((s) => s.recordAction);

  // Global keyboard shortcut (Cmd/Ctrl+K, or "/" outside form fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isOpen) closeSearch();
        else openSearch("all");
      } else if (!isOpen && !isEditableTarget(e.target) && e.key === "/") {
        e.preventDefault();
        openSearch("all");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, openSearch, closeSearch]);

  const rankedItems = useMemo(
    () =>
      rankStudentSearchItems({
        items: STUDENT_SEARCH_ITEMS,
        query,
        category: selectedCategory,
        recentSignals,
        liveContext,
      }),
    [query, selectedCategory, recentSignals, liveContext],
  );

  const handleSelectItem = (item: StudentSearchItem) => {
    recordAction({
      category: item.category,
      label: item.title,
      detail: item.subtitle,
      route: item.href,
      entityId: item.id,
    });
    closeSearch();
    router.push(item.href);
  };

  const contextSummaryParts = [
    liveContext.residenceMode
      ? liveContext.residenceMode === "hosteller"
        ? "Hosteller"
        : "Day Scholar"
      : null,
    liveContext.campusPresence ? `Status: ${liveContext.campusPresence}` : null,
    liveContext.activeMealWindow || null,
    liveContext.activeSubjectCode ? `Subject: ${liveContext.activeSubjectCode}` : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <HeroModal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) closeSearch();
      }}
    >
      <HeroModal.Backdrop
        isDismissable
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
      >
        <HeroModal.Container
          placement="center"
          scroll="inside"
          className={cn(
            "z-50 flex items-center justify-center",
            isMobile ? "p-0" : "p-4",
          )}
        >
          <HeroModal.Dialog
            aria-label="Student search"
            className={cn(
              "relative w-full overflow-hidden border border-border bg-bg-surface shadow-2xl",
              isMobile
                ? "h-dvh max-w-none rounded-none"
                : "max-w-2xl rounded-[var(--radius-lg)]",
            )}
          >
            <HeroModal.Header className="flex flex-col gap-2.5 border-b border-border px-4 py-3 sm:px-5">
              <HeroModal.Heading className="sr-only">Student search</HeroModal.Heading>

              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="What do you need? (pass QR, mess token, attendance, fees...)"
                    icon={<Search className="size-4" />}
                    aria-label="Search student items and actions"
                    className="pr-10"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search query"
                      className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-bg-elevated hover:text-text-primary"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
                <Button
                  variant="ghost"
                  onPress={closeSearch}
                  className="shrink-0 font-medium"
                >
                  Done
                </Button>
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.key;
                  return (
                    <Chip
                      key={cat.key}
                      role="button"
                      tabIndex={0}
                      aria-pressed={active}
                      size="sm"
                      variant={active ? "primary" : "secondary"}
                      color={active ? "accent" : "default"}
                      onClick={() => setCategory(cat.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setCategory(cat.key);
                        }
                      }}
                      className={cn(
                        "shrink-0 cursor-pointer select-none",
                        active && "font-semibold",
                      )}
                    >
                      <Chip.Label>{cat.label}</Chip.Label>
                    </Chip>
                  );
                })}
              </div>

              {contextSummaryParts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                  <Sparkles className="size-3.5 text-action-primary" />
                  <span className="font-medium text-text-secondary">
                    Prioritized for your context:
                  </span>
                  {contextSummaryParts.map((part) => (
                    <span
                      key={part}
                      className="rounded border border-action-primary/20 bg-action-primary/10 px-2 py-0.5 font-medium text-action-primary"
                    >
                      {part}
                    </span>
                  ))}
                </div>
              )}
            </HeroModal.Header>

            <HeroModal.Body className="space-y-4 p-4 sm:p-5">
              {!query.trim() && recentSignals.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                    <Clock className="size-3.5" />
                    <span>Recent Actions &amp; Views</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSignals.slice(0, 5).map((sig) => (
                      <Button
                        key={sig.id}
                        size="sm"
                        variant="secondary"
                        onPress={() => {
                          if (sig.route) {
                            closeSearch();
                            router.push(sig.route);
                          } else {
                            setQuery(sig.label);
                          }
                        }}
                        className="text-xs font-medium"
                      >
                        {sig.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {rankedItems.length === 0 ? (
                <div className="space-y-3 rounded-xl border border-border bg-bg-surface p-6 text-center">
                  <p className="text-sm font-medium text-text-primary">
                    No matching student items or actions found
                  </p>
                  <p className="text-xs text-text-muted">
                    Try searching for a pass, meal QR, attendance, marks, fees, or complaint.
                  </p>
                  <div className="flex justify-center gap-2">
                    {query && (
                      <Button size="sm" variant="ghost" onPress={() => setQuery("")}>
                        Clear Query
                      </Button>
                    )}
                    {selectedCategory !== "all" && (
                      <Button size="sm" variant="ghost" onPress={() => setCategory("all")}>
                        Show All Categories
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <ListBox
                  aria-label="Student search results"
                  selectionMode="none"
                  onAction={(key) => {
                    const item = rankedItems.find((i) => i.id === String(key));
                    if (item) handleSelectItem(item);
                  }}
                  className="flex flex-col gap-2"
                >
                  {rankedItems.map((item) => (
                    <ListBoxItem
                      key={item.id}
                      id={item.id}
                      textValue={`${item.title} ${item.subtitle}`}
                      className="group flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-bg-surface px-3.5 py-2.5 outline-none transition-colors hover:border-action-primary/40 hover:bg-bg-elevated focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-text-primary">
                            {item.title}
                          </span>
                          {item.badge && (
                            <Chip
                              size="sm"
                              variant="soft"
                              color={BADGE_COLORS[item.badgeColor ?? "default"]}
                              className="h-5"
                            >
                              <Chip.Label>{item.badge}</Chip.Label>
                            </Chip>
                          )}
                        </div>
                        <span className="line-clamp-2 text-xs text-text-muted">
                          {item.subtitle}
                        </span>
                      </div>
                      <ArrowUpRight className="size-4 shrink-0 text-text-muted" />
                    </ListBoxItem>
                  ))}
                </ListBox>
              )}
            </HeroModal.Body>
          </HeroModal.Dialog>
        </HeroModal.Container>
      </HeroModal.Backdrop>
    </HeroModal>
  );
}

/**
 * StudentSearchBar — the student-role search experience: live context sync,
 * a persistent trigger, and the modal. Mounted once by the shell so it stays
 * available across every student sub-page.
 */
export function StudentSearchBar() {
  return (
    <>
      <StudentSearchContextSync />
      <StudentSearchTrigger />
      <PersistentStudentSearchModal />
    </>
  );
}
