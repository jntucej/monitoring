// src/app/(approver)/caretaker/students/page.tsx
//
// Caretaker — student profiles + gate pass (IN/OUT) overview.
// Caretaker sees residents of their assigned block, their current IN/OUT
// status, active passes, and can approve/reject pending passes.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Clock, Loader2, XCircle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface Student {
  id: string;
  name: string;
  rollNo: string;
  status: string;
  inOut: "IN" | "OUT";
  passes: Array<{ id: string; status: string; fromDate: string | null; toDate: string | null; reason: string | null }>;
}
interface CaretakerStudentsData {
  blockId: string;
  residents: Student[];
  total: number;
}

export default function CaretakerStudentsPage() {
  const [data, setData] = useState<CaretakerStudentsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/caretaker/students");
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load students");
    } catch {
      setError("Failed to load students");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (passId: string, action: "approve" | "reject") => {
    const comment = action === "reject" ? (window.prompt("Reason for rejection (required):") ?? "") : "";
    if (action === "reject" && !comment.trim()) return;

    setApproving(passId);
    try {
      const res = await fetch(`/api/passes/${passId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comment: comment.trim() }),
      });
      if (res.ok) {
        await load();
      } else {
        const json = await res.json().catch(() => ({}));
        alert(json?.error?.message ?? "Failed to update pass");
      }
    } finally {
      setApproving(null);
    }
  };

  const passStatusVariant = (s: string) => {
    switch (s) {
      case "APPROVED": return "entry";
      case "PENDING": return "offline";
      case "REJECTED": return "error";
      default: return "offline";
    }
  };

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
        <button type="button" onClick={() => void load()} className="ml-3 text-action-primary underline">Retry</button>
      </div>
    );
  }
  if (!data) return null;

  const pendingCount = data.residents.flatMap((s) => s.passes).filter((p) => p.status === "PENDING").length;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-text-primary">Students — {data.blockId}</h1>
          <p className="text-xs text-text-muted">
            Residents with gate-pass status. Approve / reject pending passes from here.
          </p>
        </div>
        <Badge variant="offline" dot={false}>{pendingCount} pending passes</Badge>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <ChevronRight className="w-4 h-4 text-action-primary" />
            Student profiles ({data.total})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {data.residents.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text-primary truncate">{s.name}</p>
                  <p className="text-xs text-text-muted">{s.rollNo} · {s.status}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Badge variant={s.inOut === "IN" ? "success" : "error"} dot={false}>
                    {s.inOut}
                  </Badge>
                  {s.passes.length > 0 ? (
                    <div className="flex gap-1">
                      {s.passes.map((p) => (
                        <Badge key={p.id} variant={passStatusVariant(p.status)} dot={false} className="text-[10px] px-2 py-1">
                          {p.status}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-text-muted">No passes</span>
                  )}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {s.passes.some((p) => p.status === "PENDING") && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={approving === s.id}
                      onClick={() => handleAction(s.passes.find((p) => p.status === "PENDING")?.id ?? "", "approve")}
                    >
                      {approving === s.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : "Approve"}
                    </Button>
                  )}
                  {s.passes.some((p) => p.status === "PENDING") && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={approving === s.id}
                      onClick={() => handleAction(s.passes.find((p) => p.status === "PENDING")?.id ?? "", "reject")}
                    >
                      Reject
                    </Button>
                  )}
                  <a
                    href={`/caretaker/students/${s.id}`}
                    className="inline-flex h-8 items-center justify-center rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:bg-bg-elevated hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    View
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

    <DrillDownNav links={[
  { href: "/caretaker", label: "Approvals" },
  { href: "/caretaker/home", label: "Today" },
  { href: "/caretaker/maintenance", label: "Maintenance" },
  { href: "/caretaker/workers", label: "Workers" }
]} />
</div>
  );
}