"use client";
import { useState, useEffect } from "react";
import { useAuthStore } from "@/stores/authStore";
import StudentPreMadeRegistrationView from "@/components/student/StudentPreMadeRegistrationView";
import { BookOpen, Loader2 } from "lucide-react";

/**
 * /student/register — the student's pre-made course registration workbench.
 * The student picks from pre-made subjects inside their open allocation
 * window; core-mandatory subjects are locked; credit bounds are enforced;
 * submission auto-maps and routes Advisor → HoD → Academic Section.
 */
export default function StudentRegisterPage() {
  const user = useAuthStore((s) => s.user);
  const [windowId, setWindowId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/config/catalog")
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        const currs: Array<{ id: string; windowStatus: string; regulationCode: string }> =
          j?.data?.curricula ?? [];
        // Prefer the open window for the student's active regulation; else first open.
        const activeReg = j?.data?.activeRegulation as string | undefined;
        const target =
          currs.find((c) => c.windowStatus === "OPEN" && c.regulationCode === activeReg) ??
          currs.find((c) => c.windowStatus === "OPEN") ??
          currs[0];
        setWindowId(target?.id ?? "");
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-10 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Finding your open registration window…
      </div>
    );
  }

  if (!user || !windowId) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        No open allocation window is currently available for registration.
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-indigo-600" />
        <h1 className="text-base font-bold">Course Registration</h1>
      </div>
      <StudentPreMadeRegistrationView
        studentId={user.id}
        htNo={user.uniqueId ?? user.id}
        name={user.name ?? "Student"}
        section={user.studentDetails?.section}
        windowId={windowId}
      />
    </div>
  );
}
