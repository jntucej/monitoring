import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-base)]";

/**
 * The four audiences the portal actually provisions accounts for. Each row
 * links to the same real `/login` route — we do not deep-link `?role=` because
 * LoginForm resolves the console from the authenticated session, not a query
 * hint, and a fake pre-selection is worse than none.
 */
const AUDIENCES = [
  {
    title: "Students",
    body: "Attendance, marks, fees, outpass and SOS.",
  },
  {
    title: "Parents & guardians",
    body: "Your dependent's attendance, fees and leave.",
  },
  {
    title: "Faculty & staff",
    body: "Marking, approvals, timetable and department tasks.",
  },
  {
    title: "Wardens & administration",
    body: "Hostel blocks, gates, policy and escalation.",
  },
] as const;

/**
 * The facts row shows the headline clause of `COLLEGE.accreditation`
 * ("NAAC A+ (CGPA 3.29, 2022)") rather than a hand-copied "NAAC A+", so a
 * change to the configured accreditation cannot leave the landing page stale.
 */
const ACCREDITATION_HEADLINE = COLLEGE.accreditation.split(";")[0].trim();

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      {/* Single decorative layer: two soft radial washes. No blur filters, no
          glass panes — the depth comes from luminance, not translucency. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(760px 380px at 10% -10%, rgba(180,83,9,0.10), transparent 72%), radial-gradient(620px 340px at 92% 2%, rgba(4,120,87,0.07), transparent 70%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1240px] gap-14 px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:gap-20 lg:pb-28 lg:pt-24">
        <div>
          <p className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-muted)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--home-accent-gold)]"
            />
            {COLLEGE.officialName}
          </p>

          <h1
            id="hero-title"
            className="mt-6 text-[clamp(2.6rem,6.4vw,4.6rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-[var(--home-text-primary)] text-balance"
          >
            The whole campus,{" "}
            <span className="block text-[var(--home-accent-gold)]">on one system.</span>
          </h1>

          <p className="mt-7 max-w-xl text-[16px] leading-relaxed text-[var(--home-text-secondary)] sm:text-[17px]">
            Campus operations run on one database, one permission model and one
            audit trail. Students see their own records, parents see their
            child&apos;s, and every gate scan is logged for good.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/login"
              className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--home-accent-gold)] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--home-accent-gold-hover)] ${FOCUS}`}
            >
              {COLLEGE.primaryCTA}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              href="#capabilities"
              className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--home-border-hard)] px-6 py-3.5 text-[15px] font-semibold text-[var(--home-text-primary)] transition-colors hover:border-[var(--home-accent-gold)] hover:bg-[var(--home-bg-hover)] ${FOCUS}`}
            >
              See what&apos;s inside
            </Link>
          </div>

          <dl className="mt-10 flex flex-wrap items-baseline gap-x-8 gap-y-4 border-t border-[var(--home-border-soft)] pt-6">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--home-text-muted)]">
                Established
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-[var(--home-text-primary)]">
                {COLLEGE.establishedYear}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--home-text-muted)]">
                Status
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-[var(--home-text-primary)]">
                Autonomous · JNTUH
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--home-text-muted)]">
                Accreditation
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-[var(--home-text-primary)]">
                {ACCREDITATION_HEADLINE}
              </dd>
            </div>
          </dl>
        </div>

        <aside aria-label="Sign-in entry points" className="relative">
          <div className="rounded-3xl border border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)] p-3">
            <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-muted)]">
              Choose your console
            </p>

            <ul className="flex flex-col">
              {AUDIENCES.map((audience) => (
                <li key={audience.title}>
                  <Link
                    href="/login"
                    className={`group flex items-start justify-between gap-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-[var(--home-bg-hover)] ${FOCUS}`}
                  >
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold text-[var(--home-text-primary)]">
                        {audience.title}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[var(--home-text-muted)]">
                        {audience.body}
                      </span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--home-text-muted)] transition-colors group-hover:text-[var(--home-accent-gold)]"
                    />
                  </Link>
                </li>
              ))}
            </ul>

            <p className="mt-1 rounded-2xl bg-[var(--home-bg-base)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--home-text-muted)]">
              Visitors and contractors receive a QR-coded day pass issued by an
              authorized gate operator. Every entry is logged as a movement;
              no visitor account is created.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
