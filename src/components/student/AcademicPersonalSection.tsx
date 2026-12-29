"use client";

import { useAuthStore } from "@/stores/authStore";
import { GraduationCap, User, Phone, MapPin, IdCard } from "lucide-react";

/**
 * "Academic & Personal" detail section for the student profile.
 *
 * Fields are read from the joined `student_details` row (available on
 * `user.studentDetails` after /api/profile or /api/students/:roll). All 32
 * extended fields are nullable — anything still unset renders "—".
 */
export function AcademicPersonalSection() {
  const { user } = useAuthStore();
  const sd: Record<string, any> | null | undefined = (user as any)
    ?.studentDetails;

  if (!sd) return null;

  // The store carries the DB row as-is (snake_case keys); some callers hand us
  // a camelCase view. Resolve each field from whichever casing is present.
  const value = (k: string): string => {
    const camel = k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
    const raw = sd?.[k] ?? sd?.[camel];
    if (raw === null || raw === undefined || raw === "") return "—";
    return String(raw);
  };

  const academic: Array<{ key: string; label: string }> = [
    { key: "department", label: "Department" },
    { key: "branch", label: "Branch" },
    { key: "semester", label: "Semester" },
    { key: "regulation", label: "Regulation" },
    { key: "admissionDate", label: "Admission Date" },
    { key: "admissionCategory", label: "Admission Category" },
    { key: "eamcetHtNo", label: "EAMCET HT No." },
    { key: "eamcetEcetRank", label: "EAMCET/ECET Rank" },
    { key: "htNo", label: "HT No." },
  ];

  const personal: Array<{ key: string; label: string }> = [
    { key: "studentName", label: "Student Name" },
    { key: "identificationMarks1", label: "Identification Mark 1" },
    { key: "identificationMarks2", label: "Identification Mark 2" },
    { key: "mobile", label: "Mobile" },
    { key: "email", label: "Email" },
    { key: "bloodGroup", label: "Blood Group" },
    { key: "nationality", label: "Nationality" },
    { key: "religion", label: "Religion" },
    { key: "caste", label: "Caste" },
    { key: "subcaste", label: "Sub-caste" },
    { key: "phStatus", label: "PH Status" },
    { key: "dob", label: "Date of Birth" },
  ];

  const family: Array<{
    key: string;
    label: string;
    action?: "tel" | "mailto";
  }> = [
    { key: "fatherGuardianName", label: "Father / Guardian" },
    { key: "motherName", label: "Mother" },
    { key: "parentMobile", label: "Parent Mobile", action: "tel" },
    { key: "parentEmail", label: "Parent Email", action: "mailto" },
    { key: "fatherOccupation", label: "Father Occupation" },
    { key: "incomePerAnnum", label: "Income / Annum" },
  ];

  const address: Array<{ key: string; label: string }> = [
    { key: "address", label: "Address" },
    { key: "city", label: "City" },
    { key: "district", label: "District" },
    { key: "state", label: "State" },
    { key: "pincode", label: "Pincode" },
  ];

  // Tap-to-contact + tap-to-locate: parent_mobile → tel:, parent_email →
  // mailto:, address → Google Maps query (one-click open on mobile).
  const linkFor = (r: {
    key: string;
    label: string;
    action?: "tel" | "mailto";
  }): string | null => {
    const v = value(r.key);
    if (v === "—") return null;
    if (r.action === "tel") return `tel:${v.replace(/[^\d+]/g, "")}`;
    if (r.action === "mailto") return `mailto:${v}`;
    if (r.key === "address") {
      const parts = [
        value("address"),
        value("city") !== "—" ? value("city") : null,
        value("pincode") !== "—" ? value("pincode") : null,
      ].filter((p) => p && p !== "—");
      const q = parts.join(", ");
      return q
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
        : null;
    }
    return null;
  };

  const group = (
    title: string,
    icon: React.ReactNode,
    rows: Array<{ key: string; label: string; action?: "tel" | "mailto" }>,
    id: string,
  ) => {
    const filled = rows.filter((r) => value(r.key) !== "—");
    if (filled.length === 0) return null;
    return (
      <div key={id} className="surface-card bg-bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-action-primary">{icon}</span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            {title}
          </h3>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
          {filled.map((r) => {
            const href = linkFor(r);
            const content = (
              <dd className="text-xs sm:text-xs font-semibold text-text-primary text-right break-words">
                {value(r.key)}
              </dd>
            );
            return (
              <div
                key={r.key}
                className="surface-card flex items-baseline justify-between gap-3 py-1 last:"
              >
                <dt className="text-xs sm:text-xs font-medium text-text-muted">
                  {r.label}
                </dt>
                {href ? (
                  <a
                    href={href}
                    target={r.key === "address" ? "_blank" : undefined}
                    rel={
                      r.key === "address" ? "noopener noreferrer" : undefined
                    }
                    className="text-xs sm:text-xs font-semibold text-action-primary underline decoration-action-primary/40 underline-offset-2 hover:decoration-action-primary text-right break-words"
                  >
                    {content}
                  </a>
                ) : (
                  content
                )}
              </div>
            );
          })}
        </dl>
      </div>
    );
  };

  return (
    <div className="space-y-4 w-full">
      <div className="flex items-center gap-2">
        <IdCard className="w-4 h-4 text-action-primary" />
        <p className="text-sm font-semibold text-text-primary">
          Academic &amp; Personal Details
        </p>
      </div>
      {group(
        "Academic",
        <GraduationCap className="w-4 h-4" />,
        academic,
        "academic",
      )}
      {group("Personal", <User className="w-4 h-4" />, personal, "personal")}
      {group(
        "Family & Guardian",
        <Phone className="w-4 h-4" />,
        family,
        "family",
      )}
      {group("Address", <MapPin className="w-4 h-4" />, address, "address")}
    </div>
  );
}
