import Link from "next/link";
import { ArrowRight } from "lucide-react";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-elev-1)]";

const STEPS = [
  {
    title: "Get your credentials",
    body: "Student, faculty and staff accounts are created by the department office. Hostel and mess staff are provisioned by the caretaker's desk. Nobody signs up on this page.",
  },
  {
    title: "Sign in to your console",
    body: "You land on the console for your role — not a shared dashboard with hidden tabs. Students see their own records; guardians see their dependent's.",
  },
  {
    title: "Every action keeps its trail",
    body: "Approvals, scans and edits are attributed, timestamped and immutable. That is what makes a disputed attendance entry resolvable in one sitting.",
  },
] as const;

export function AccessFlow() {
  return (
    <section
      id="access"
      aria-labelledby="access-title"
      className="scroll-mt-8 border-y border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)] py-20 sm:py-24"
    >
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--home-accent-gold)]">
              How access works
            </p>
            <h2
              id="access-title"
              className="mt-4 text-[clamp(1.85rem,3.4vw,2.8rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[var(--home-text-primary)] text-balance"
            >
              Three steps, and no queue at the counter.
            </h2>
          </div>
          <Link
            href="/help"
            className={`inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-[var(--home-border-hard)] px-5 py-3 text-[14px] font-semibold text-[var(--home-text-primary)] transition-colors hover:border-[var(--home-accent-gold)] hover:bg-[var(--home-bg-hover)] ${FOCUS}`}
          >
            Account help
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-[var(--home-border-soft)] bg-[var(--home-border-soft)] md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="bg-[var(--home-bg-elev-1)] p-6 sm:p-7">
              <span
                aria-hidden="true"
                className="block text-[11px] font-semibold tabular-nums tracking-[0.2em] text-[var(--home-accent-gold)]"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.01em] text-[var(--home-text-primary)]">
                {step.title}
              </h3>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-[var(--home-text-muted)]">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
