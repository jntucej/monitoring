import {
  Building2,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Capability {
  icon: LucideIcon;
  title: string;
  summary: string;
  points: readonly string[];
}

/**
 * Copy is drawn from the shipped workflow set in PRODUCT.md — no aspirational
 * features, no invented metrics.
 */
const CAPABILITIES: readonly Capability[] = [
  {
    icon: ScanLine,
    title: "Gates & movement",
    summary: "Scan-based in/out tracking with live presence.",
    points: [
      "A pass is verified at the gate in seconds",
      "Live presence for every block and gate",
      "Movement logs that stay searchable",
    ],
  },
  {
    icon: ClipboardCheck,
    title: "Attendance",
    summary: "Marked by faculty, locked, and auditable.",
    points: [
      "Subject-wise percentage at a glance",
      "Prefilled from the last marked session",
      "Lock, condonation and audit trail",
    ],
  },
  {
    icon: GraduationCap,
    title: "Academics",
    summary: "Marks, exams, assignments and timetable.",
    points: [
      "Internal marks and exam records",
      "Timetable and class session records",
      "File a dispute with the evidence attached",
    ],
  },
  {
    icon: Building2,
    title: "Hostel & mess",
    summary: "Occupancy, curfew, menu, stock and handover.",
    points: [
      "Block occupancy and curfew state",
      "Mess menu, stock and consumption",
      "Staff handover records between shifts",
    ],
  },
  {
    icon: FileCheck2,
    title: "Fees & requests",
    summary: "Dues, receipts, outpass and leave in one place.",
    points: [
      "Fee dues and paid receipts",
      "Outpass and leave requests",
      "SOS and notifications when it matters",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Governance & audit",
    summary: "Policy versioning, quorum co-sign, rollback.",
    points: [
      "Two-person sign-off on policy changes",
      "Dry-run and rollback pointer before apply",
      "An audit trail that cannot be edited",
    ],
  },
];

export function Capabilities() {
  return (
    <section
      id="capabilities"
      aria-labelledby="capabilities-title"
      className="scroll-mt-8 py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--home-accent-gold)]">
            What you can do
          </p>
          <h2
            id="capabilities-title"
            className="mt-4 text-[clamp(1.85rem,3.4vw,2.8rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[var(--home-text-primary)] text-balance"
          >
            Six things that used to need a phone call.
          </h2>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-[var(--home-text-muted)] sm:text-base">
            Every module below writes to the same records. A pass approved by a
            warden is the same pass the operator scans, and the same pass the
            student sees on their phone.
          </p>
        </div>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability) => {
            const Icon = capability.icon;
            return (
              <li key={capability.title}>
                <div className="flex h-full flex-col rounded-2xl border border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)] p-6 transition-colors hover:border-[rgba(251,191,36,0.35)]">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(251,191,36,0.28)] bg-[rgba(251,191,36,0.10)]">
                    <Icon aria-hidden="true" className="h-[18px] w-[18px] text-[var(--home-accent-gold)]" />
                  </span>

                  <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.01em] text-[var(--home-text-primary)]">
                    {capability.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--home-text-muted)]">
                    {capability.summary}
                  </p>

                  <ul className="mt-5 flex flex-col gap-2.5 border-t border-[var(--home-border-soft)] pt-5">
                    {capability.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--home-accent-gold)]"
                        />
                        <span className="text-[13px] leading-relaxed text-[var(--home-text-secondary)]">
                          {point}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
