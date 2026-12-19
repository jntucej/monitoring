"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { RefreshCw, Save } from "lucide-react";

export function AdvancedAnalytics() {
  const { user, token } = useAuthStore();
  const currentSessionToken = user?.currentSessionToken || token;
  const { addToast } = useUIStore();

  const [groupBy, setGroupBy] = useState("hourly");
  const [personType, setPersonType] = useState("all");
  const [data, setData] = useState<any>(null);
  const [savedReports, setSavedReports] = useState<any[]>([]);
  const [reportName, setReportName] = useState("");
  const [showSave, setShowSave] = useState(false);

  const getHeaders = () => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = `Bearer ${token}`;
    if (currentSessionToken) h["X-Session-Token"] = currentSessionToken;
    return h;
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch(`/api/analytics/advanced?groupBy=${groupBy}&personType=${personType}`, { headers: getHeaders() });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(typeof result?.error === "string" ? result.error : result?.error?.message || `Request failed (${res.status})`);
      }
      setData(result.data);
    } catch (e) {
      addToast({ variant: "error", title: "Analytics request failed", message: e instanceof Error ? e.message : "Unable to load advanced analytics" });
    }
  };

  const fetchSavedReports = async () => {
    try {
      const res = await fetch("/api/analytics/reports", { headers: getHeaders() });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(typeof result?.error === "string" ? result.error : result?.error?.message || `Request failed (${res.status})`);
      }
      const r = Array.isArray(result?.data) ? result.data : Array.isArray(result?.data?.items) ? result.data.items : [];
      setSavedReports(r);
    } catch (e) {
      addToast({ variant: "error", title: "Saved reports unavailable", message: e instanceof Error ? e.message : "Unable to load saved reports" });
    }
  };

  useEffect(() => { fetchAnalytics(); fetchSavedReports(); }, [groupBy, personType]);

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName) return;
    try {
      const res = await fetch("/api/analytics/reports", { method: "POST", headers: getHeaders(), body: JSON.stringify({ name: reportName, queryJson: { groupBy, personType } }) });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(typeof result?.error === "string" ? result.error : result?.error?.message || `Save failed (${res.status})`);
      }
      addToast({ variant: "success", title: "Saved", message: `Report “${reportName}” saved.` });
      setReportName("");
      setShowSave(false);
      fetchSavedReports();
    } catch (e) {
      addToast({ variant: "error", title: "Save failed", message: e instanceof Error ? e.message : "Unable to save report" });
    }
  };

  const handleRunReport = async (id: string) => {
    try {
      const res = await fetch(`/api/analytics/reports/${id}/run`, { method: "POST", headers: getHeaders() });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(typeof result?.error === "string" ? result.error : result?.error?.message || `Run failed (${res.status})`);
      }
      const csv: string | undefined = result.data?.csv;
      const reportName: string = result.data?.reportName ?? "report";
      if (csv) {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${reportName.replace(/[^a-z0-9_-]+/gi, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      addToast({ variant: "success", title: "Report downloaded", message: result.data?.message ?? "Report executed." });
    } catch (e) {
      addToast({ variant: "error", title: "Run failed", message: e instanceof Error ? e.message : "Unable to run report" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-2xl font-bold tracking-tight">Advanced Analytics</p>
          <p className="text-sm text-text-muted">Build queries and custom reports.</p>
        </div>
        <Button onClick={() => setShowSave(!showSave)} variant="secondary" size="sm" className="gap-2">
          <Save className="w-4 h-4" /> {showSave ? "Cancel" : "Save Definition"}
        </Button>
      </div>

      {showSave && (
        <Card className="surface-card p-4">
          <form onSubmit={handleSaveReport} className="flex gap-3">
            <input value={reportName} onChange={(e) => setReportName(e.target.value)} required placeholder="Report Name" className="surface-card flex-1 p-2 text-sm" />
            <Button type="submit" size="sm">Save</Button>
          </form>
        </Card>
      )}

      <Card className="surface-card p-4 flex gap-4 items-center">
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="surface-card p-2 text-sm">
          <option value="hourly">Hourly</option>
          <option value="daily">Daily</option>
        </select>
        <select value={personType} onChange={(e) => setPersonType(e.target.value)} className="surface-card p-2 text-sm">
          <option value="all">All Types</option>
          <option value="student">Students</option>
          <option value="faculty">Faculty</option>
        </select>
        <Button onClick={fetchAnalytics} size="sm" className="gap-1"><RefreshCw className="w-3.5 h-3.5" /> Run</Button>
      </Card>

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {data.model === "unavailable" && (
            <div className="surface-card lg:col-span-3 bg-amber-500/10 p-3 text-sm text-action-warning">
              No prediction model available. Showing raw historical movement data only
              ({data.dataPoints} samples). {data.reason}
            </div>
          )}
          <Card className={data.model === "unavailable" ? "lg:col-span-3 border p-4" : "lg:col-span-2 border p-4"}>
            {data.model === "historical-ma" && (
              <p className="text-xs text-text-muted mb-2">Historical trend (moving average of recorded movement logs). Not a forecast.</p>
            )}
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="time" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" fill="var(--action-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          {data.model === "historical-ma" && (
            <Card className="surface-card p-4 space-y-3">
              {Array.isArray(data.breakdown) && data.breakdown.length > 0
                ? data.breakdown.map((b: any) => (
                    <div key={b.category} className="surface-card flex justify-between text-sm pb-2">
                      <span>{b.category}</span>
                      <Badge variant="entry">{b.count}</Badge>
                    </div>
                  ))
                : <p className="text-xs text-text-muted">No breakdown available.</p>}
            </Card>
          )}
        </div>
      )}

      <Card className="surface-card p-4">
        <h3 className="font-semibold text-base mb-2">Saved Reports</h3>
        {savedReports.length === 0 ? (
          <p className="text-xs text-text-muted">
            No saved reports yet. Choose filters above and use “Save Definition” to keep them here.
          </p>
        ) : (
          savedReports.map((r) => (
            <div key={r.id} className="surface-card flex justify-between items-center py-2 text-sm">
              <span>{r.name}</span>
              <Button onClick={() => handleRunReport(r.id)} size="sm" variant="secondary" className="text-xs">Run Report</Button>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

