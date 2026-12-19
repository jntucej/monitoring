"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { Moon } from "lucide-react";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { assetInspection, useRoleInspectorHost } from "@/components/shared/roleInspectors";
import { ListSkeleton } from "./ListSkeleton";

export function TeamCurfewView() {
  const { data, loading } = useApiResource<{
    data: {
      workers: Array<{
        id: string;
        name: string;
        staffCategory: string;
        locationName: string | null;
        status: string;
      }>;
    };
  }>("/api/supervisor/team-roster");
  const { inspection, inspect, closeInspection } = useRoleInspectorHost();

  const workers = data?.data?.workers ?? [];
  const inside = workers.filter((w) => w.status === "INSIDE");

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-text-primary">Curfew Oversight</h1>
        <p className="text-xs text-text-muted">Worker and resident night presence verification</p>
      </header>

      <div className="surface-card bg-bg-surface p-5">
        <div className="flex items-center gap-3">
          <Moon className="size-5 text-action-info" />
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Night Shift Coverage</h2>
            <p className="text-xs text-text-muted">
              {inside.length} worker{inside.length === 1 ? "" : "s"} currently accounted inside campus gates.
            </p>
          </div>
        </div>
      </div>

      {loading && workers.length === 0 ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
          <ul className="divide-y divide-border">
            {inside.map((w) => (
              <li
                key={w.id}
                className="flex cursor-pointer items-center justify-between p-3 text-xs transition hover:bg-bg-elevated"
                onClick={() =>
                  inspect(
                    assetInspection({
                      id: w.id,
                      name: w.name,
                      category: w.staffCategory,
                      status: w.status,
                      location: w.locationName ?? undefined,
                    }),
                  )
                }
              >
                <div>
                  <p className="font-semibold text-text-primary">{w.name}</p>
                  <p className="text-xs text-text-muted">{w.staffCategory}</p>
                </div>
                <span className="surface-card bg-bg-elevated px-2 py-0.5 text-xs text-text-secondary">
                  {w.locationName ?? "Unassigned"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <EntityInspector inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
