"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, Home, School } from "lucide-react";

interface AcademicDayStatusProps {
  /** Small label text shown inside the pill */
  label?: string;
  /** Tone override: "neutral" | "ok" | "warn" | "danger" */
  tone?: "neutral" | "ok" | "warn" | "danger";
  className?: string;
}

export function AcademicDayStatus({ label, tone, className }: AcademicDayStatusProps = {}) {
  const [status, setStatus] = useState<"holiday" | "working_day" | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [phase, setPhase] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/calendar/today", { cache: "no-store" });
        if (!res.ok) throw new Error("failed");
        const json = await res.json();
        if (!cancelled) {
          setStatus(json.status ?? null);
          setReason(json.reason ?? null);
          setPhase(json.phase ?? null);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${className ?? ""}`}>
        <Clock className="w-2.5 h-2.5 animate-pulse" />
        <span className="text-text-muted animate-pulse">loading…</span>
      </span>
    );
  }

  if (error) {
    return null; // silent fallback — never block the page
  }

  const isHoliday = status === "holiday";

  const toneStyles: Record<"holiday" | "working_day", { bg: string; border: string; text: string; icon: React.ElementType }> = {
    holiday: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-800",
      icon: Home,
    },
    working_day: {
      bg: "bg-green-50",
      border: "border-green-200",
      text: "text-green-800",
      icon: School,
    },
  };

  const style = toneStyles[status ?? "working_day"];
  const displayLabel = label ?? (isHoliday ? "Holiday" : "College working day");
  const displayReason = isHoliday ? reason : phase;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${style.bg} ${style.border} ${style.text} ${className ?? ""}`}>
      <style.icon className="w-2.5 h-2.5" />
      <span>{displayLabel}</span>
      {displayReason && (
        <span className="text-[10px] opacity-70">· {displayReason}</span>
      )}
    </span>
  );
}

export default AcademicDayStatus;