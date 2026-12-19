import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-accent-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--home-bg-base)]";

/**
 * HomeHeader — the only navigation on `/`.
 *
 * The app shell suppresses the console sidebar and DynamicHeader on the home
 * page, so this is the page's single nav landmark. Every target is a real
 * route; nothing here opens a modal or scrolls to a section that does not
 * exist.
 */
export function HomeHeader() {
  return (
    <header className="relative z-30 border-b border-[var(--home-border-soft)]">
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-4 px-5 sm:h-[72px] sm:px-8">
        <Link
          href="/"
          className={`-m-1 flex items-center gap-3 rounded-lg p-1 ${FOCUS}`}
        >
          <Image
            src="/brand/logo.png"
            alt=""
            width={338}
            height={514}
            priority
            className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
          />
          <span className="flex flex-col">
            <span className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--home-text-primary)]">
              JNTUH UCEJ
            </span>
            <span className="mt-0.5 hidden text-[10px] uppercase tracking-[0.18em] text-[var(--home-text-muted)] sm:block">
              Campus Access Portal
            </span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/about"
            className={`hidden rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--home-text-muted)] transition-colors hover:text-[var(--home-text-primary)] sm:inline-flex ${FOCUS}`}
          >
            About
          </Link>
          <Link
            href="/help"
            className={`rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--home-text-muted)] transition-colors hover:text-[var(--home-text-primary)] ${FOCUS}`}
          >
            Help
          </Link>
          <Link
            href="/login"
            className={`inline-flex items-center gap-1.5 rounded-lg bg-[var(--home-accent-gold)] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--home-accent-gold-hover)] ${FOCUS}`}
          >
            Sign in
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
