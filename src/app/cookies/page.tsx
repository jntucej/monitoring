import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Cookie, ShieldCheck } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";
import { buildPageMetadata, organizationJsonLd, breadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Cookie Policy",
  description: `How the ${COLLEGE.shortName} campus portal uses cookies to keep you signed in and remember your preferences.`,
  path: "/cookies",
});

export default function CookiesPage() {
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Cookie Policy", path: "/cookies" },
  ]);

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 text-text-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-action-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to home
      </Link>

      <h1 className="mt-6 text-3xl font-bold md:text-4xl">Cookie Policy</h1>
      <p className="mt-3 text-text-secondary">
        This portal uses a small number of strictly necessary cookies. We do
        not use advertising, analytics, or third-party tracking cookies.
      </p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Cookie className="h-5 w-5 text-action-primary" aria-hidden /> What a cookie is
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          A cookie is a small text file the browser stores and sends back with
          each request to the same site. It is how the portal remembers you are
          signed in between page loads without asking for your password again.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-action-primary" aria-hidden /> Cookies we set
        </h2>
        <div className="surface-card mt-4 bg-bg-surface overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-bg-elevated text-left text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="px-4 py-2.5">Cookie</th>
                <th className="px-4 py-2.5">Purpose</th>
                <th className="px-4 py-2.5">Lifetime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-text-secondary">
              <tr>
                <td className="px-4 py-2.5 font-mono text-xs">Session</td>
                <td className="px-4 py-2.5">Keeps you signed in to your console.</td>
                <td className="px-4 py-2.5">Until you sign out or the session expires.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-xs">Preferences</td>
                <td className="px-4 py-2.5">Remembers theme and language choices.</td>
                <td className="px-4 py-2.5">Up to 1 year.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-text-secondary">
          No cookies are set by advertising networks, analytics platforms, or
          any third party. The portal is self-hosted on institutional
          infrastructure; there is no external SaaS in the data path.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Managing cookies</h2>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          You can clear or block cookies in your browser settings at any time.
          Blocking the session cookie will prevent you from staying signed in
          between visits — the portal will ask you to sign in each time.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Changes to this policy</h2>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          If we add any new cookie type, this page is updated before the change
          goes live. See the{" "}
          <Link href="/privacy" className="text-action-primary underline">
            Privacy Policy
          </Link>{" "}
          for the full data-handling notice.
        </p>
      </section>
    </main>
  );
}
