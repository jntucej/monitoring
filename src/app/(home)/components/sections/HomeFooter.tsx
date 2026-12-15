import Image from "next/image";
import Link from "next/link";
import { COLLEGE } from "@/lib/college-config";
import { PHONE_DISPLAY, PHONE_HREF } from "./contact";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-elev-1)]";

/**
 * `inline-flex` + vertical padding keeps each footer link at ~28px tall, which
 * clears the WCAG 2.2 target-size minimum (24×24). Text-only links measure 16px
 * and fail it, since these sit in a list rather than inside a sentence.
 */
const LINK_CLASS = `inline-flex items-center rounded py-1.5 text-[13.5px] leading-relaxed text-[var(--home-text-muted)] transition-colors hover:text-[var(--home-text-primary)] ${FOCUS}`;

export function HomeFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--home-border-soft)] bg-[var(--home-bg-elev-1)]">
      <div className="mx-auto w-full max-w-[1240px] px-5 py-14 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.7fr_0.7fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Image
                src="/brand/logo.png"
                alt=""
                width={338}
                height={514}
                className="h-9 w-9 shrink-0 object-contain"
                loading="lazy"
              />
              <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--home-text-primary)]">
                JNTUH UCEJ
              </span>
            </div>

            <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-[var(--home-text-muted)]">
              {COLLEGE.officialName}
              <br />
              {COLLEGE.addressLine1}
              <br />
              {COLLEGE.addressLine2}, {COLLEGE.city}, {COLLEGE.state}{" "}
              {COLLEGE.pincode}
            </p>

            <p className="mt-4 max-w-sm text-[12px] leading-relaxed text-[var(--home-text-muted)]">
              {COLLEGE.affiliation}.
            </p>
          </div>

          <nav aria-labelledby="footer-portal">
            <h2
              id="footer-portal"
              className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-primary)]"
            >
              Portal
            </h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              <li>
                <Link href="/login" className={LINK_CLASS}>
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/help" className={LINK_CLASS}>
                  Help &amp; FAQ
                </Link>
              </li>
              <li>
                <Link href="/about" className={LINK_CLASS}>
                  About the portal
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-legal">
            <h2
              id="footer-legal"
              className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-primary)]"
            >
              Legal
            </h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              <li>
                <Link href="/privacy" className={LINK_CLASS}>
                  Privacy notice
                </Link>
              </li>
              <li>
                <Link href="/terms" className={LINK_CLASS}>
                  Terms of use
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--home-text-primary)]">
              Contact
            </h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              <li>
                <a href={`mailto:${COLLEGE.email}`} className={LINK_CLASS}>
                  {COLLEGE.email}
                </a>
              </li>
              <li>
                <a href={`mailto:${COLLEGE.emailAlt}`} className={LINK_CLASS}>
                  {COLLEGE.emailAlt}
                </a>
              </li>
              <li>
                <a href={PHONE_HREF} className={LINK_CLASS}>
                  {PHONE_DISPLAY}
                </a>
              </li>
            </ul>

            <p className="mt-4 max-w-[16rem] text-[12px] leading-relaxed text-[var(--home-text-muted)]">
              For a lost device or a locked account, contact your department
              office first — they own the account record.
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--home-border-soft)] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-[var(--home-text-muted)]">
            © {year} {COLLEGE.officialName}. All rights reserved.
          </p>
          <p className="text-[12px] text-[var(--home-text-muted)]">
            Operated in-house on institutional infrastructure.
          </p>
        </div>
      </div>
    </footer>
  );
}
