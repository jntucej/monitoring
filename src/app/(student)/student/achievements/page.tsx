"use client";

import { useEffect, useState } from "react";
import { Award, Trophy } from "lucide-react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { Spinner } from "@/components/shared/LoadingStates";
import { getAuthHeaders } from "@/lib/utils";

interface Achievement {
  id: string;
  achievement_code: string;
  scope: string;
  note: string | null;
  awarded_by_role: string | null;
  created_at: string;
  title: string | null;
  category: string | null;
  description: string | null;
}

export default function StudentAchievementsPage() {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/achievements/me", { headers: getAuthHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setAchievements(data.achievements ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <SakugaPageShell>
      <div className="space-y-6 p-4 md:p-6">
        <PageHeader title="My Achievements" />
        {loading && <Spinner />}
        {error && <p className="text-red-500">{error}</p>}
        {!loading && !error && achievements.length === 0 && (
          <p className="text-muted-foreground">No achievements yet.</p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {achievements.map((a) => (
            <div key={a.id} className="rounded-lg border p-4">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-500" />
                <h3 className="font-semibold">{a.title ?? a.achievement_code}</h3>
              </div>
              {a.description && <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>}
              {a.category && <span className="mt-2 inline-block rounded bg-muted px-2 py-0.5 text-xs">{a.category}</span>}
              <p className="mt-2 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</p>
            </div>
          ))}
        </div>
      </div>
    </SakugaPageShell>
  );
}
