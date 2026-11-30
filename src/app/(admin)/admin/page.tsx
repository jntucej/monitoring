"use client";

import { useState } from "react";
import AdminControlPlane from "@/components/admin/AdminControlPlane";
import {
  AdminCompositeModules,
  ADMIN_MODULE_DEFS,
} from "@/components/admin/composite/AdminCompositeModules";
import { LayoutDashboard, Layers } from "lucide-react";

/**
 * Admin Control Plane — the unified steward dashboard.
 *
 * Two layers:
 *   • Legacy high-context Control Plane (the 6-domain composite workbench).
 *   • NEW "Composite Modules" layer — the 5 high-context modules (Command,
 *     Steward, People, Gates, Telemetry) with 4-tone chips + lazy API fan-out
 *     + press-for-details dry-run drawer.
 *
 * The toggle swaps the active layer. All /api/admin/** routes + server-side
 * guards are unchanged.
 */
export default function AdminDashboardPage() {
  const [layer, setLayer] = useState<"plane" | "composite">("plane");
  const [activeModule, setActiveModule] = useState<string>("command");

  return (
    <div className="w-full space-y-4">
      {/* layer switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold flex items-center gap-1.5"><LayoutDashboard className="w-4 h-4" /> Admin Control Plane</span>
        <div className="inline-flex rounded-lg border border-zinc-200 dark:border-white/10 overflow-hidden text-[11px]">
          <button
            onClick={() => setLayer("plane")}
            className={`px-3 py-1.5 font-medium ${layer === "plane" ? "bg-white dark:bg-white/10 text-zinc-900 dark:text-white" : "text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}
          >
            Control Plane
          </button>
          <button
            onClick={() => setLayer("composite")}
            className={`px-3 py-1.5 font-medium flex items-center gap-1.5 ${layer === "composite" ? "bg-white dark:bg-white/10 text-zinc-900 dark:text-white" : "text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}
          >
            <Layers className="w-3.5 h-3.5" /> Composite Modules
          </button>
        </div>
      </div>

      {layer === "plane" ? (
        <AdminControlPlane />
      ) : (
        <div className="space-y-4">
          {/* 5-module switcher */}
          <div className="flex flex-wrap gap-1.5">
            {ADMIN_MODULE_DEFS.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setActiveModule(m.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                    activeModule === m.id
                      ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white"
                      : "border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>
          <AdminCompositeModules active={activeModule} />
        </div>
      )}
    </div>
  );
}
