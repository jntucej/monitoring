"use client";

import { useState, useEffect } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

interface Offering {
  id: string;
  course_code: string;
  course_name: string;
  credits: number;
  category: string;
  max_capacity: number;
  current_enrolled: number;
  status: string;
}

interface Registration {
  id: string;
  course_offering_id: string;
  status: string;
}

export function CourseRegistrationWidget() {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [registered, setRegistered] = useState<Registration[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/student/registration?semesterNo=3&regulationId=JJR23", {
          headers: getAuthHeaders(),
        });
        const j = await res.json();
        if (j.success && j.data) {
          setOfferings(j.data.offerings ?? []);
          setRegistered(j.data.registered ?? []);
          setSelectedIds((j.data.registered ?? []).map((r: Registration) => r.course_offering_id));
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const totalCredits = selectedIds.reduce((sum, id) => {
    const o = offerings.find((x) => x.id === id);
    return sum + (o?.credits ?? 0);
  }, 0);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const handleRegister = async () => {
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/student/registration", {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
          "x-csrf-token": "csrf",
        },
        body: JSON.stringify({
          semesterNo: 3,
          regulationId: "JJR23",
          courseOfferingIds: selectedIds,
        }),
      });
      const j = await res.json();
      if (res.ok && j.success) {
        setMessage(j.data.message);
      } else {
        setMessage(j.error?.message ?? "Registration verification failed.");
      }
    } catch {
      setMessage("Network error during registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-xs text-text-muted">Loading course registration catalog…</div>;
  }

  return (
    <Card className="border border-border bg-bg-surface">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-sm font-bold text-text-primary flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-action-primary" /> Semester Course Registration (JJR23)
          </CardTitle>
          <p className="text-xs text-text-muted">Select your courses for the upcoming semester. Enforces credit caps & prerequisites.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="entry" className="text-xs font-mono border border-border">
            {totalCredits} / 26 Credits
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {message && (
          <div className="p-3 rounded-lg bg-bg-elevated text-xs text-text-primary border border-border">
            {message}
          </div>
        )}
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {offerings.map((o) => {
            const isSelected = selectedIds.includes(o.id);
            return (
              <div key={o.id} className="flex items-center justify-between p-3 bg-bg-base hover:bg-bg-elevated transition-colors">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-text-primary font-mono">{o.course_code}</span>
                    <span className="text-xs font-medium text-text-secondary">{o.course_name}</span>
                  <Badge
                    variant="entry"
                    className="text-[10px]"
                  >
                    {o.category}
                  </Badge>
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {o.credits} Credits · Seats: {o.current_enrolled}/{o.max_capacity}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={isSelected ? "primary" : "secondary"}
                  onClick={() => toggleSelect(o.id)}
                  className="h-7 text-xs"
                >
                  {isSelected ? "Selected" : "Select"}
                </Button>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button size="sm" onClick={handleRegister} disabled={submitting}>
            {submitting && <Loader2 className="h-3 w-3 animate-spin mr-1.5" />}
            Submit Course Registration
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
