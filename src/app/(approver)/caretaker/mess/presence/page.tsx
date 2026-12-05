// src/app/(approver)/caretaker/mess/presence/page.tsx
//
// Caretaker — update meal presence for residents in their block.
// Mark each student present/absent for the active meal day (breakfast/lunch/dinner).

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Users, UtensilsCrossed } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface Resident {
  id: string;
  name: string;
  rollNo: string;
  present: boolean;
}
interface PresenceData {
  blockId: string;
  meal: { id: string; date: string; type: string };
  residents: Resident[];
  total: number;
  present: number;
  absent: number;
}

export default function CaretakerMealPresencePage() {
  const [data, setData] = useState<PresenceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/caretaker/mess/presence");
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load presence data");
    } catch {
      setError("Failed to load presence data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(studentId: string, present: boolean) {
    setSaving(studentId);
    try {
      await fetch("/api/caretaker/mess/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentId, present }),
      });
      // Update local state optimistically
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          residents: prev.residents.map((r) =>
            r.id === studentId ? { ...r, present } : r,
          ),
          present: prev.residents.filter((r) =>
            r.id === studentId ? present : r.present,
          ).length,
          absent: prev.residents.filter((r) =>
            r.id === studentId ? !present : !r.present,
          ).length,
        };
      });
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-text-muted" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-6 text-sm text-action-danger">
        {error}
        <button type="button" onClick={() => void load()} className="ml-3 text-action-primary underline">
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-text-primary">Meal presence — update</h1>
          <p className="text-xs text-text-muted">
            Mark residents present / absent for{" "}
            <span className="text-text-primary font-medium">
              {data.meal.type} · {new Date(data.meal.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
            </span>{" "}
            · Block {data.blockId}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant="entry" dot={false}>{data.present} present</Badge>
          <Badge variant="offline" dot={false}>{data.absent} absent</Badge>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Users className="w-4 h-4 text-action-primary" />
            Residents ({data.total})
          </CardTitle>
          <UtensilsCrossed className="w-4 h-4 text-text-muted" />
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {data.residents.map((r) => (
              <li key={r.id} className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">{r.name}</p>
                  <p className="text-xs text-text-muted">{r.rollNo}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={saving === r.id}
                    onClick={() => void toggle(r.id, true)}
                    className={
                      "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors " +
                      (r.present
                        ? "border-action-primary bg-action-primary/15 text-action-primary"
                        : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated")
                    }
                  >
                    {saving === r.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : r.present ? "✓ Present" : "Present"}
                  </button>
                  <button
                    type="button"
                    disabled={saving === r.id}
                    onClick={() => void toggle(r.id, false)}
                    className={
                      "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors " +
                      (!r.present
                        ? "border-action-danger bg-action-danger/15 text-action-danger"
                        : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated")
                    }
                  >
                    {saving === r.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : !r.present ? "✗ Absent" : "Absent"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <p className="text-[11px] text-text-muted">
        Marking a resident present inserts a <code className="text-[10px]">mess_meal_served</code> row for the active meal day.
        Marking absent removes it. Only caretakers of this block can update.
      </p>
    <DrillDownNav links={[
  { href: "/caretaker", label: "Approvals" },
  { href: "/caretaker/home", label: "Today" },
  { href: "/caretaker/maintenance", label: "Maintenance" },
  { href: "/caretaker/workers", label: "Workers" }
]} />
</div>
  );
}