import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";
import { PHONE_DISPLAY, PHONE_HREF } from "./contact";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-elev-1)]";

export function ClosingCta() {
  return (
    <section aria-labelledby="closing-title" className="pb-20 sm:pb-24">
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)] px-6 py-14 text-center sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(620px 260px at 50% -25%, rgba(180,83,9,0.12), transparent 70%)",
            }}
          />

          <div className="relative">
            <h2
              id="closing-title"
              className="text-[clamp(1.8rem,3.6vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-[var(--home-text-primary)] text-balance"
            >
              Ready when you are.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--home-text-muted)]">
              Sign in with the credentials issued by your department. If
              something is locked, the help desk can see exactly where it
              stopped.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--home-accent-gold)] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--home-accent-gold-hover)] sm:w-auto ${FOCUS}`}
              >
                {COLLEGE.primaryCTA}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
              <Link
                href="/help"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--home-border-hard)] px-6 py-3.5 text-[15px] font-semibold text-[var(--home-text-primary)] transition-colors hover:border-[var(--home-accent-gold)] hover:bg-[var(--home-bg-hover)] sm:w-auto ${FOCUS}`}
              >
                {COLLEGE.secondaryCTA}
              </Link>
            </div>

            <p className="mt-7 text-[12.5px] text-[var(--home-text-muted)]">
              Something urgent?{" "}
              <a
                href={PHONE_HREF}
                className={`rounded font-semibold text-[var(--home-text-primary)] underline decoration-[rgba(180,83,9,0.5)] underline-offset-4 transition-colors hover:decoration-[var(--home-accent-gold)] ${FOCUS}`}
              >
                {PHONE_DISPLAY}
              </a>{" "}
              reaches the campus office.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
