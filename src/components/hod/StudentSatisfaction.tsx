"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Star, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface ReviewSummary {
  averageRating: number | null;
  totalReviews: number;
}

export function StudentSatisfaction() {
  const { data, loading } = useApiResource<{ data: ReviewSummary }>(
    "/api/class-sessions/reviews/summary?dept=me",
    { ttlMs: 60_000 },
  );

  const summary = data?.data;
  const avg = summary?.averageRating;
  const total = summary?.totalReviews ?? 0;

  const trend = avg != null && avg >= 4 ? "up" : avg != null && avg < 3 ? "down" : "stable";

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Student Satisfaction</CardTitle>
        </CardHeader>
        <CardContent><p className="text-xs text-text-muted">Loading reviews…</p></CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Star className="h-4 w-4 text-amber-500" /> Student Satisfaction
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <div>
            <div className="text-3xl font-bold text-amber-600">
              {avg != null ? avg.toFixed(1) : "—"}
              <span className="text-base text-text-muted">/5</span>
            </div>
            <p className="text-xs text-text-muted">{total} reviews this term</p>
          </div>
          <div className="flex-1">
            <div className="flex gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={`h-4 w-4 ${avg != null && n <= Math.round(avg) ? "fill-amber-400 text-amber-400" : "text-text-muted"}`} />
              ))}
            </div>
            <div className="mt-2">
              {trend === "up" && (
                <span className="flex items-center gap-1 text-xs text-emerald-600">
                  <TrendingUp className="h-3 w-3" /> Positive trend
                </span>
              )}
              {trend === "down" && (
                <span className="flex items-center gap-1 text-xs text-rose-600">
                  <TrendingDown className="h-3 w-3" /> Needs attention
                </span>
              )}
              {trend === "stable" && (
                <span className="flex items-center gap-1 text-xs text-text-muted">
                  <Minus className="h-3 w-3" /> Stable
                </span>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs text-text-muted mt-3">
          Avg rating across all student reviews of your department's class sessions.
        </p>
      </CardContent>
    </Card>
  );
}
