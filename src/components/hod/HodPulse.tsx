"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, Users, BarChart3, Trophy, ArrowUp, ArrowDown } from "lucide-react";

interface Pulse {
  myDept: string;
  myRate: string;
  collegeAvg: string;
  myRank: string;
  totalDepts: string;
}

export function HodPulse() {
  const [period, setPeriod] = useState<"today"|"week">("today");
  const { data, loading } = useApiResource<Pulse>("/api/hod/pulse", { ttlMs: 30_000 });

  const pulse = data ?? { myDept: "—", myRate: "0", collegeAvg: "0", myRank: "0", totalDepts: "0" };
  const ahead = Number(pulse.myRank) > 0 && Number(pulse.myRank) <= Math.floor(Number(pulse.totalDepts) / 2);

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-text-primary">Department Pulse</h2>
        <div className="flex gap-2">
          <button onClick={() => setPeriod("today")} className={`rounded px-2 py-1 text-xs ${period==="today"?"bg-indigo-600 text-white":"bg-bg-elevated text-text-secondary"}`}>Today</button>
          <button onClick={() => setPeriod("week")} className={`rounded px-2 py-1 text-xs ${period==="week"?"bg-indigo-600 text-white":"bg-bg-elevated text-text-secondary"}`}>This week</button>
        </div>
      </div>
      {loading && <div className="text-sm text-text-muted p-4">Loading pulse…</div>}
      {!loading && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card>
            <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><Clock className="h-3 w-3" /> My Dept Rate</CardTitle></CardHeader>
            <CardContent><span className="text-2xl font-bold text-indigo-600">{pulse.myRate}%</span><p className="text-xs text-text-muted">Attendance rate ({pulse.myDept})</p></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><Users className="h-3 w-3" /> College Avg</CardTitle></CardHeader>
            <CardContent><span className="text-2xl font-bold text-slate-600">{pulse.collegeAvg}%</span><p className="text-xs text-text-muted">Across {pulse.totalDepts} departments</p></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><Trophy className="h-3 w-3" /> Department Rank</CardTitle></CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${ahead ? "text-emerald-600" : "text-rose-600"}`}><strong>#{pulse.myRank}</strong> of {pulse.totalDepts}</div>
              <p className="text-xs text-text-muted">{ahead ? "Above median" : "Below median"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-xs font-medium flex items-center gap-2"><BarChart3 className="h-3 w-3" /> Trend</CardTitle></CardHeader>
            <CardContent><span className={`text-xl font-bold ${ahead ? "text-emerald-600" : "text-rose-600"}`}>{ahead ? <><ArrowUp className="h-4 w-4 inline" /> Steady</> : <><ArrowDown className="h-4 w-4 inline" /> Needs focus</>}</span><p className="text-xs text-text-muted">{period === "today" ? "Today vs college" : "This week vs last"}</p></CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
