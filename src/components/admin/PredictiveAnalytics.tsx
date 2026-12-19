"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { Brain, AlertTriangle, RefreshCw, Activity, TrendingUp, CheckCircle } from "lucide-react";

interface PredictionItem {
  type: string;
  target: string;
  predicted_value: number;
  confidence_interval_low: number;
  confidence_interval_high: number;
  timestamp: string;
  model_version: string;
}

interface AnomalyEvent {
  id: string;
  metric: string;
  actual_value: number;
  expected_value: number;
  z_score: number;
  severity: "low" | "medium" | "high" | "critical";
  timestamp: string;
  message: string;
}

export function PredictiveAnalytics() {
  const { token } = useAuthStore();
  const { addToast } = useUIStore();
  const [predictions, setPredictions] = useState<PredictionItem[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyEvent[]>([]);
  // Never invent accuracy figures — stay "unknown" until the API returns real values.
  const [metrics, setMetrics] = useState<{
    mape: string | null;
    rmse: number | null;
    model_version: string;
    samples?: number;
  }>({ mape: null, rmse: null, model_version: "—" });
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/analytics/predictions", { headers });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : result?.error?.message || `Request failed (${res.status})`,
        );
      }
      if (result.data) {
        setPredictions(result.data.predictions || []);
        setAnomalies(result.data.anomalies || []);
        if (result.data.metrics) setMetrics(result.data.metrics);
      }
    } catch (err) {
      addToast({
        variant: "error",
        title: "Error",
        message: err instanceof Error ? err.message : "Failed to fetch predictions data",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/analytics/predictions/retrain", { method: "POST", headers });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : result?.error?.message || `Retrain failed (${res.status})`,
        );
      }
      addToast({
        variant: "success",
        title: (Array.isArray(result.data) ? result.data.length : 0) > 0 ? "Retrained" : "No source data",
        message: String(result.message ?? "Forecast baseline regenerated from movement_logs."),
      });
      fetchData();
    } catch (err) {
      addToast({
        variant: "error",
        title: "Error",
        message: err instanceof Error ? err.message : "Failed to retrain models",
      });
    } finally {
      setRetraining(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-text-secondary">Loading AI Predictive Models...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <p className="text-xl font-bold flex items-center gap-2">
            <Brain className="h-6 w-6 text-unit-c" />
            AI Predictive Analytics & Anomaly Engine
          </p>
          <p className="text-xs text-text-secondary">
            Rolling exponential-smoothing baseline from movement_logs with Z-Score anomaly detection.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={handleRetrain} disabled={retraining} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${retraining ? "animate-spin" : ""}`} />
          {retraining ? "Retraining..." : "Retrain AI Models"}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center gap-3">
          <TrendingUp className="size-6 text-action-success" />
          <div>
            <div className="text-xs text-text-secondary">Model Accuracy (MAPE)</div>
            <div className="text-xl font-bold text-text-primary">
              {metrics.mape === null ? "Not computed" : metrics.mape}
            </div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <Activity className="size-6 text-action-primary" />
          <div>
            <div className="text-xs text-text-secondary">Root Mean Square Error (RMSE)</div>
            <div className="text-xl font-bold text-text-primary">
              {metrics.rmse === null ? "Not computed" : metrics.rmse}
            </div>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <CheckCircle className="size-6 text-unit-c" />
          <div>
            <div className="text-xs text-text-secondary">Active Model Version</div>
            <div className="text-base font-bold text-text-primary">{metrics.model_version}</div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-action-warning" />
            Real-Time Anomaly Detections (&gt;2.0σ Deviation)
            <span className="ml-auto flex items-center gap-3 text-xs font-medium">
              <Link href="/admin/anomalies" className="text-action-primary hover:underline">
                Anomaly queue ({anomalies.length}) →
              </Link>
              <Link href="/admin/alerts" className="text-action-primary hover:underline">
                Alerts →
              </Link>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {anomalies.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No statistical anomalies detected in completed movement-log days.
            </p>
          ) : (
            anomalies.map((anom) => (
              <div key={anom.id} className="surface-card p-3 bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={anom.severity === "critical" ? "error" : "offline"} className="text-xs">
                      {anom.severity.toUpperCase()} ({anom.z_score}σ)
                    </Badge>
                    <span className="font-semibold text-sm">{anom.metric}</span>
                  </div>
                  <p className="text-xs text-text-secondary">{anom.message}</p>
                </div>
                <div className="text-xs text-text-secondary font-mono whitespace-nowrap">
                  Expected: {anom.expected_value} | Actual: {anom.actual_value}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Predicted Operational Volume (Next 6 Hours)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary">
                  <th className="p-2">Metric / Target</th>
                  <th className="p-2">Forecast Timestamp</th>
                  <th className="p-2">Predicted Value</th>
                  <th className="p-2">Confidence Interval (95%)</th>
                  <th className="p-2">Model</th>
                </tr>
              </thead>
              <tbody>
                {predictions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-text-secondary">
                      No predictions recorded yet. Run a retrain once movement logs are available.
                    </td>
                  </tr>
                ) : (
                  predictions.map((p, idx) => (
                    <tr key={idx} className="border-b border-border hover:bg-[var(--bg-surface-elevated)]">
                      <td className="p-2 font-medium">{p.type.toUpperCase()} ({p.target})</td>
                      <td className="p-2 text-text-secondary">{new Date(p.timestamp).toLocaleTimeString()}</td>
                      <td className="p-2 font-bold text-action-success">{p.predicted_value}</td>
                      <td className="p-2 font-mono text-text-secondary">
                        [{p.confidence_interval_low} - {p.confidence_interval_high}]
                      </td>
                      <td className="p-2 text-text-secondary">{p.model_version}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}