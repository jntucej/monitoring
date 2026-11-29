"use client";

import { create } from "zustand";

export type StudentSearchCategory =
  | "all"
  | "passes"
  | "mess"
  | "academics"
  | "campus"
  | "actions";

export interface StudentActionSignal {
  id: string;
  category: Exclude<StudentSearchCategory, "all">;
  label: string;
  detail?: string;
  route?: string;
  entityId?: string;
  timestamp: number;
}

export interface StudentLiveContext {
  roleLabel: string;
  residenceMode?: "hosteller" | "day_scholar" | null;
  campusPresence?: "IN" | "OUT" | null;
  activeMealWindow?: string | null;
  activeSubjectCode?: string | null;
  activePassTicket?: string | null;
  activeRoute?: string;
}

interface StudentSearchContextState {
  isOpen: boolean;
  query: string;
  selectedCategory: StudentSearchCategory;
  recentSignals: StudentActionSignal[];
  liveContext: StudentLiveContext;
  openSearch: (initialCategory?: StudentSearchCategory, initialQuery?: string) => void;
  closeSearch: () => void;
  setQuery: (q: string) => void;
  setCategory: (cat: StudentSearchCategory) => void;
  recordAction: (signal: Omit<StudentActionSignal, "id" | "timestamp">) => void;
  setLiveContext: (patch: Partial<StudentLiveContext>) => void;
  clearHistory: () => void;
}

export const useStudentSearchContextStore = create<StudentSearchContextState>((set) => ({
  isOpen: false,
  query: "",
  selectedCategory: "all",
  recentSignals: [],
  liveContext: {
    roleLabel: "Student",
    residenceMode: null,
    campusPresence: null,
    activeMealWindow: null,
    activeSubjectCode: null,
    activePassTicket: null,
    activeRoute: "/student",
  },
  openSearch: (initialCategory = "all", initialQuery = "") =>
    set((state) => ({
      isOpen: true,
      selectedCategory: initialCategory,
      query: initialQuery || state.query,
    })),
  closeSearch: () => set({ isOpen: false }),
  setQuery: (query) => set({ query }),
  setCategory: (selectedCategory) => set({ selectedCategory }),
  recordAction: (signal) =>
    set((state) => {
      const next: StudentActionSignal = {
        ...signal,
        id: `${signal.category}:${signal.route ?? ""}:${signal.entityId ?? ""}:${signal.label}`,
        timestamp: Date.now(),
      };
      const deduped = [next, ...state.recentSignals.filter((s) => s.id !== next.id)];
      return { recentSignals: deduped.slice(0, 12) };
    }),
  setLiveContext: (patch) =>
    set((state) => ({
      liveContext: { ...state.liveContext, ...patch },
    })),
  clearHistory: () => set({ recentSignals: [] }),
}));
