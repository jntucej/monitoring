"use client";

/**
 * StudentCapabilitiesGrid — capabilities and entitlements available to you.
 * Consumes GET /api/student/capabilities.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ShieldCheck,
  UserRound,
  Building2,
  CalendarDays,
  CreditCard,
  Bus,
  Mail,
} from "lucide-react";

interface Capability {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  category: string;
}

interface CapabilitiesPayload {
  capabilities: Capability[];
}

const ICONS: Record<string, typeof ShieldCheck> = {
  hostel_leave: ShieldCheck,
  gate_pass: CreditCard,
  mess: Building2,
  library: Bus,
  complaints: Mail,
  fees: UserRound,
  attendance: CalendarDays,
  scholarship: ShieldCheck,
  default: UserRound,
};

export function StudentCapabilitiesGrid() {
  const [data, setData] = useState<CapabilitiesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/capabilities", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load capabilities");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <WidgetBoundary name="capabilities">
      {loading && <PageLoading />}
      {error && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-action-danger">{error}</p>
          </CardContent>
        </Card>
      )}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold text-text-primary">
              Your Capabilities
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(data.capabilities ?? []).length === 0 ? (
              <p className="text-xs text-text-muted text-center py-4">
                No capabilities found.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {data.capabilities.map((cap) => {
                  const Icon = ICONS[cap.id] || ICONS.default;
                  return (
                    <div
                      key={cap.id}
                      className="border border-border rounded-xl p-3"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <p className="text-sm font-semibold text-text-primary">
                          {cap.name}
                        </p>
                        <Badge
                          variant={cap.enabled ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {cap.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-text-muted mb-2">
                        <Icon className="h-3 w-3" aria-hidden />
                        <span>{cap.category}</span>
                      </div>
                      <p className="text-[11px] text-text-secondary leading-snug">
                        {cap.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
