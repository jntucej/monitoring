import Link from "next/link";
import { ArrowUpRight, Lock, ScrollText, Server, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-base)]";

const GUARANTEES: readonly { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: UserCheck,
    title: "Role-scoped by default",
    body: "Row-level security is enforced in the database, not just the interface. You read your own records and nothing else.",
  },
  {
    icon: ScrollText,
    title: "Audit that stays put",
    body: "Scans, approvals and edits are appended and attributed. Nothing is silently rewritten after the fact.",
  },
  {
    icon: Lock,
    title: "Location used narrowly",
    body: "Precise location is requested only to verify a gate scan, and only within the accuracy bound this deployment publishes.",
  },
  {
    icon: Server,
    title: "Self-hosted infrastructure",
    body: "Records live on institutional servers. There is no third-party SaaS in the path of campus data.",
  },
];

export function TrustBand() {
  return (
    <section
      id="trust"
      aria-labelledby="trust-title"
      className="scroll-mt-8 py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto grid w-full max-w-[1240px] gap-12 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--home-accent-gold)]">
            Trust & privacy
          </p>
          <h2
            id="trust-title"
            className="mt-4 text-[clamp(1.85rem,3.4vw,2.8rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[var(--home-text-primary)] text-balance"
          >
            Built for accountability, not just convenience.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-[var(--home-text-muted)]">
            A campus record is evidence. It has to survive a dispute, a review
            and a change of staff, so the defaults are deliberately strict.
          </p>

          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href="/privacy"
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--home-border-hard)] px-5 py-3 text-[14px] font-semibold text-[var(--home-text-primary)] transition-colors hover:border-[var(--home-accent-gold)] hover:bg-[var(--home-bg-hover)] ${FOCUS}`}
            >
              Privacy notice
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/terms"
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--home-border-hard)] px-5 py-3 text-[14px] font-semibold text-[var(--home-text-primary)] transition-colors hover:border-[var(--home-accent-gold)] hover:bg-[var(--home-bg-hover)] ${FOCUS}`}
            >
              Terms of use
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {GUARANTEES.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title}>
                <Icon
                  aria-hidden="true"
                  className="h-[18px] w-[18px] text-[var(--home-accent-mint)]"
                />
                <h3 className="mt-3.5 text-[15.5px] font-semibold text-[var(--home-text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--home-text-muted)]">{item.body}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
