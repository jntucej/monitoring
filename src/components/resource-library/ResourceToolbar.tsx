"use client";
import React from "react";
import { Button, Select, Chip } from "@heroui/react";
import { List, Grid, Search, Cpu } from "lucide-react";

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
            color="primary"
            onPress={onUpload}
            className="flex items-center gap-1.5"
          >
            <Cpu className="size-3.5" aria-hidden="true" /> Upload Resource
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-xs">
          <span className="text-text-muted">Category</span>
          <select
            value={activeCategory ?? ""}
            onChange={(e) => onCategoryChange(e.target.value || null)}
            className="h-9 rounded-lg border border-border bg-bg-surface px-2 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
          >
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs">
          <span className="text-text-muted">Sort</span>
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value)}
            className="h-9 rounded-lg border border-border bg-bg-surface px-2 text-sm focus:outline-none focus:ring-2 focus:ring-focus-ring"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name (A–Z)</option>
            <option value="size">Size</option>
          </select>
        </label>

        <div className="flex items-center gap-1 border border-border rounded-lg p-1 bg-bg-surface">
          <Button
            size="sm"
            variant={viewMode === "list" ? "solid" : "flat"}
            className="size-6 p-0"
            onPress={() => onViewChange("list")}
            aria-label="List view"
          >
            <List className="size-4" aria-hidden="true" />
          </Button>
          <Button
            size="sm"
            variant={viewMode === "grid" ? "solid" : "flat"}
            className="size-6 p-0"
            onPress={() => onViewChange("grid")}
            aria-label="Grid view"
          >
            <Grid className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {count !== undefined && (
          <Chip size="sm" variant="flat" className="text-[11px]">
            {count} {count === 1 ? "resource" : "resources"}
          </Chip>
        )}
      </div>
    </div>
  );
}
