"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, CheckCircle2, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

interface Rules {
  minAttendancePct: number;
  requireFeesPaid: boolean;
  requireAcademicActive: boolean;
  updatedAt?: string;
}

export default function AdminAttendancePolicyPage() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  // Editable form
  const [pct, setPct] = useState(75);
  const [fees, setFees] = useState(true);
  const [active, setActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/exam/eligibility-rules", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      const r = body.data.rules as Rules;
      setRules(r);
      setPct(r.minAttendancePct ?? 75);
      setFees(r.requireFeesPaid ?? true);
      setActive(r.requireAcademicActive ?? true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load policy");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = useCallback(async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/exam/eligibility-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ minAttendancePct: pct, requireFeesPaid: fees, requireAcademicActive: active }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      const r = body.data.rules as Rules;
      setRules(r);
      setToast({ kind: "ok", msg: "Attendance policy saved." });
    } catch (e) {
      setToast({ kind: "err", msg: e instanceof Error ? e.message : "Failed to save policy" });
    } finally {
      setSaving(false);
    }
  }, [pct, fees, active]);

  const dirty =
    rules != null &&
    (pct !== (rules.minAttendancePct ?? 75) ||
      fees !== (rules.requireFeesPaid ?? true) ||
      active !== (rules.requireAcademicActive ?? true));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/admin/attendance" className="text-text-muted hover:text-text-primary">
            <BookOpen className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Attendance policy</h1>
            <p className="text-xs text-text-muted">Eligibility thresholds and rules</p>
          </div>
        </div>
        <Badge className="text-[10px] uppercase">Admin</Badge>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Eligibility rules</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading && rules == null ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs text-text-muted block mb-1">Minimum attendance % for exam eligibility</label>
                <Input
                  type="number"
                  value={pct}
                  onChange={(e) => setPct(Number(e.target.value))}
                  min={0}
                  max={100}
                  className="text-xs w-32"
                />
                <p className="text-[10px] text-text-muted mt-1">Applied to all students; subject-specific rules override when configured.</p>
              </div>

              <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                <input type="checkbox" checked={fees} onChange={(e) => setFees(e.target.checked)} className="accent-action-primary" />
                Require fee dues cleared before exam eligibility.
              </label>

              <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-action-primary" />
                Require academic status ACTIVE before exam eligibility.
              </label>

              {rules?.updatedAt && (
                <p className="text-[10px] text-text-muted">Last updated: {new Date(rules.updatedAt).toLocaleString()}</p>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button size="sm" onClick={() => void save()} disabled={saving || !dirty}>
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save policy
                </Button>
                {!dirty && rules != null && (
                  <span className="text-[10px] text-text-muted flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-action-success" /> Up to date
                  </span>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {toast && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            toast.kind === "ok"
              ? "border-action-success/30 bg-action-success/5 text-action-success"
              : "border-action-danger/30 bg-action-danger/5 text-action-danger"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
