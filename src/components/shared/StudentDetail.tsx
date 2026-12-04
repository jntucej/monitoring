"use client";

import { useState, useEffect } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  Users, BookOpen, Star, TrendingUp, Home, GraduationCap,
  Shield, AlertTriangle, FileText, Phone, Mail,
} from "lucide-react";

interface StudentDetail {
  id: string;
  name: string;
  roll: string;
  email: string;
  phone?: string;
  uniqueId?: string;
  department: string | null;
  year?: number | null;
  section?: string | null;
  hostelBlock?: string | null;
  roomNumber?: string | null;
  gender?: string | null;
  studentDetails?: {
    studentType?: string;
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
  } | null;
  status: string;
}

export function StudentDetail({ studentId, backHref = "/" }: { studentId: string; backHref?: string }) {
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/students?search=${encodeURIComponent(studentId)}`, {
          headers: { ...getAuthHeaders() },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json?.error?.message ?? "Failed to load student");
          return;
        }
        const data = json.data ?? json;
        const rows: StudentDetail[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.students)
              ? data.students
              : [];
        const match = rows.find((r) => r.id === studentId) ?? rows[0];
        setStudent(match ?? null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load student");
      } finally {
        setLoading(false);
      }
    })();
  }, [studentId]);

  if (loading) {
    return <div className="text-sm text-text-muted p-4">Loading student record…</div>;
  }

  if (error || !student) {
    return (
      <div className="space-y-3">
        <a href={backHref} className="text-sm text-indigo-600 hover:underline">← Back</a>
        <div className="text-sm text-text-muted p-4">{error ?? "Student not found."}</div>
      </div>
    );
  }

  const s = student;

  return (
    <div className="space-y-4">
      <a href={backHref} className="text-sm text-indigo-600 hover:underline">← Back</a>

      {/* Header */}
      <div className="rounded-xl border border-border bg-surface p-6 flex items-start gap-4">
        <div className="h-14 w-14 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-700 shrink-0">
          {s.name?.charAt(0) ?? "?"}
        </div>
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-bold text-text-primary truncate">{s.name}</h1>
          <p className="text-sm text-text-muted">
            {s.roll} · {s.department ?? "—"} · Year {s.year ?? "—"} · {s.section ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <GraduationCap className="h-3 w-3" /> {s.studentDetails?.studentType ?? "Student"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <Home className="h-3 w-3" /> {s.hostelBlock ? `${s.hostelBlock} · ${s.roomNumber ?? ""}` : "Day Scholar"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              <Shield className="h-3 w-3" /> <span className="capitalize">{s.status}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Detail cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card title="Contact" icon={<Users className="h-4 w-4" />}>
          <Row label="Email" value={s.email} icon={<Mail className="h-3.5 w-3.5" />} />
          <Row label="Phone" value={s.phone} icon={<Phone className="h-3.5 w-3.5" />} />
          <Row label="Guardian" value={s.studentDetails?.guardianName} />
          <Row label="Guardian Phone" value={s.studentDetails?.guardianPhone} />
        </Card>

        <Card title="Hostel" icon={<Home className="h-4 w-4" />}>
          <Row label="Block" value={s.hostelBlock ?? "Day Scholar"} />
          <Row label="Room" value={s.roomNumber} />
          <Row label="Type" value={s.studentDetails?.studentType} />
        </Card>

        <Card title="Academic" icon={<BookOpen className="h-4 w-4" />}>
          <Row label="Year" value={String(s.year ?? "—")} />
          <Row label="Section" value={s.section} />
          <Row label="Department" value={s.department} />
          <Row label="Roll" value={s.roll} />
        </Card>

        <Card title="Status" icon={<Shield className="h-4 w-4" />}>
          <Row label="Status" value={s.status} />
          <Row label="Gender" value={s.gender} />
          <Row label="Unique ID" value={s.uniqueId} />
        </Card>
      </div>
    </div>
  );
}

function Card({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
        <span className="text-indigo-600">{icon}</span>
        {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value, icon }: { label: string; value?: string | null; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm gap-2">
      <span className="text-text-muted flex items-center gap-1">
        {icon}
        {label}
      </span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
