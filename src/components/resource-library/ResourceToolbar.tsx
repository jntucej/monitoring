"use client";
import React from "react";
import { Button, Chip } from "@heroui/react";
import { List, Grid, Search, Cpu } from "lucide-react";
import { Select } from "@/components/ui/select";

export interface ResourceToolbarProps {
  viewMode: "list" | "grid";
  onViewChange: (mode: "list" | "grid") => void;
  search: string;
  onSearchChange: (q: string) => void;
  categories: string[];
  activeCategory?: string | null;
  onCategoryChange: (category: string | null) => void;
  sort: string;
  onSortChange: (s: string) => void;
  onUpload: () => void;
  count?: number;
  canUpload?: boolean;
}

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name (A–Z)" },
  { value: "size", label: "Size" },
];

export function ResourceToolbar({
  viewMode,
  onViewChange,
  search,
  onSearchChange,
  categories,
  activeCategory,
  onCategoryChange,
  sort,
  onSortChange,
  onUpload,
  count,
  canUpload,
}: ResourceToolbarProps) {
  const categoryOptions = [
    { value: "all", label: "All" },
    ...categories.map((c) => ({ value: c, label: c })),
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap border-b border-border pb-3 mb-4">
      <div className="flex items-center gap-3">
        <div className="relative w-full sm:w-64 md:w-80">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search resources…"
            className="w-full min-h-9 pl-9 pr-8 text-sm rounded-lg border border-border bg-bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
          />
        </div>
        {canUpload !== false && (
          <Button
            size="sm"
            variant="primary"
            onPress={onUpload}
            className="flex items-center gap-1.5"
          >
            <Cpu className="size-3.5" aria-hidden="true" /> Upload Resource
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Select
          options={categoryOptions}
          value={activeCategory ?? "all"}
          onChange={(v) => onCategoryChange(v === "all" ? null : v)}
          placeholder="Category"
          aria-label="Category"
        />

        <Select
          options={SORT_OPTIONS}
          value={sort}
          onChange={onSortChange}
          placeholder="Sort"
          aria-label="Sort"
        />

        <div className="flex items-center gap-1 border border-border rounded-lg p-1 bg-bg-surface">
          <Button
            size="sm"
            variant={viewMode === "list" ? "primary" : "ghost"}
            className="size-6 p-0"
            onPress={() => onViewChange("list")}
            aria-label="List view"
          >
            <List className="size-4" aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant={viewMode === "grid" ? "primary" : "ghost"}
            className="size-6 p-0"
            onPress={() => onViewChange("grid")}
            aria-label="Grid view"
          >
            <Grid className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {count !== undefined && (
          <Chip size="sm" className="text-[11px]">
            {count} {count === 1 ? "resource" : "resources"}
          </Chip>
        )}
      </div>
    </div>
  );
}
