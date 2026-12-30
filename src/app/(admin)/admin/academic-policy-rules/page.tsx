"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, FileText } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface PolicyRule {
  id: string;
  ruleName: string;
  ruleType: string;
  ruleValue: string;
  scope: string | null;
  departmentId: string | null;
  academicYearId: string | null;
  isActive: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export default function AdminAcademicPolicyRulesPage() {
  const { addToast } = useUIStore();
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/academic-policy-rules");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) setRules(body.rules ?? []);
      else setRules([]);
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load academic policy rules." });
      setRules([]);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Academic Policy Rules"
        subtitle="Configured academic policy rules with types, scopes, and activation status"
      />

      <WidgetBoundary title={`Rules (${rules.length})`}>
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : rules.length === 0 ? (
            <p className="text-sm text-text-muted">No policy rules configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 text-text-muted">Rule Name</th>
                    <th className="text-left pb-2 text-text-muted">Type</th>
                    <th className="text-left pb-2 text-text-muted">Scope</th>
                    <th className="text-left pb-2 text-text-muted">Department</th>
                    <th className="text-left pb-2 text-text-muted">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-bg-hover">
                      <td className="py-2 text-text-primary">{r.ruleName}</td>
                      <td className="py-2 text-text-muted">{r.ruleType}</td>
                      <td className="py-2 text-text-muted">{r.scope ?? "—"}</td>
                      <td className="py-2 text-text-muted">{r.departmentId ?? "—"}</td>
                      <td className="py-2">
                        <Badge variant={r.isActive ? "success" : "error"}>
                          {r.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={load} disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>
      </WidgetBoundary>
    </div>
  );
}
