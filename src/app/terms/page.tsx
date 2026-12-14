import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ScrollText, ShieldCheck, Scale, Clock, Ban, HelpCircle, Mail } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";
import { EmailLink, PhoneLink } from "@/components/shared/ContactLink";
import {
  buildPageMetadata,
  breadcrumbJsonLd,
  organizationJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Service",
  description: `Terms of use for the ${COLLEGE.officialName} campus portal — account rules, acceptable use, data, and service limits.`,
  path: "/terms",
});

export default function TermsPage() {
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Terms of Service", path: "/terms" },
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
        <ArrowLeft className="h-4 w-4" /> Back to home
      </Link>

      <div className="mt-4 mb-6">
        <div className="surface-card bg-bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-bg-elevated text-text-secondary">
                All Users &amp; Visitors
              </span>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-action-primary">
                Legal &amp; Policy
              </p>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-action-success/10 text-action-success">
                Effective 14 Dec 2026
              </span>
            </div>
            <p className="text-xs text-text-secondary">
              Binding terms for using the campus portal, gate services, and related accounts.
            </p>
            <p className="text-sm font-medium text-text-primary">
              Read the full Terms of Service, or jump to a section below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/privacy"
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Privacy Policy
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors shrink-0"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden /> About the Portal
            </Link>
          </div>
        </div>
      </div>

      <h1 className="mt-6 text-3xl font-bold md:text-4xl">Terms of Service</h1>
      <p className="mt-3 text-text-secondary">
        These terms govern use of the {COLLEGE.officialName} campus portal
        ({COLLEGE.shortName} Gate Monitor), including gate passes, attendance,
        mess services, notifications, and role-based dashboards. By creating an
        account or signing in, you agree to these terms. The portal is operated
        by {COLLEGE.officialName}, an autonomous constituent college of
        Jawaharlal Nehru Technological University Hyderabad.
      </p>

      <div className="surface-card mt-8 bg-bg-surface p-4 text-sm">
        <strong className="block">Last updated</strong>
        <p className="mt-1 text-text-secondary">14 December 2026. Changes take effect when published
        here; material changes are announced through the portal.</p>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-action-primary" /> 1. Who may use the portal
        </h2>
        <p className="mt-3 text-sm text-text-secondary leading-relaxed">
          The portal is available to students, faculty, staff, parents and
          guardians, hostels, and authorised campus operators. Accounts are
          provisioned by the college — there is no public self-registration.
          You must be at least 13 years old to use the portal. Where a student
          is under 18, a parent or guardian&apos;s verified consent is required
          at enrolment, and the guardian can view movement, passes, and
          curfew summaries for their child through the linked account.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-action-primary" /> 2. Your account
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li>You are responsible for keeping your credentials private and for every action taken with your account.</li>
          <li>Notify your administrator immediately if you suspect unauthorised access; you can also end all of your sessions from your profile security page.</li>
          <li>Do not share your roll number, ID, QR pass, PIN, or biometric credentials with anyone, including other students.</li>
          <li>Each role (student, parent, faculty, operator, admin, and others) can see only the data its role is authorised for. Using the portal to access data outside your role is a violation of these terms and college policy.</li>
          <li>Admin-set credentials must be changed on first use; temporary credentials are rotated before access is granted.</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Scale className="h-5 w-5 text-action-primary" /> 3. Acceptable use
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li>Use the portal only for its intended campus services: gate entry, passes, attendance, mess, complaints, and approved role functions.</li>
          <li>You must not attempt to access another person&apos;s account, data, or dashboards; probe the system for vulnerabilities, or bypass approval workflows or rate limits.</li>
          <li>You must not upload malicious content, attempt to disrupt the service, or use the portal to harass, defame, or violate the rights of others.</li>
          <li>Falsifying attendance, gate scans, pass requests, or complaints — including proxy scanning or fabricated roll numbers — is a disciplinary matter and may be reported to the college.</li>
          <li>Visitors use the visitor flow only for the visit they were issued; gate passes are time-limited and non-transferable.</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-action-primary" /> 4. Complaints &amp; grievance redressal
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          File complaints from your dashboard. Routine complaints are triaged
          within one academic working day; safety-related complaints
          (including anti-ragging filings) are escalated to immediate executive
          review. Raising a complaint does not disclose your identity to the
          respondent. The college also operates the standard academic
          grievance channels under JNTUH regulations.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Clock className="h-5 w-5 text-action-primary" /> 5. Service, availability &amp; changes
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          The portal is operated during campus hours with best-efforts
          availability; planned maintenance windows may be announced in-app. We
          may update features, change this policy, or discontinue services with
          notice. All actions are audit-logged, and you can review who accessed
          your records from your profile privacy page.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Ban className="h-5 w-5 text-action-primary" /> 6. Limitation of liability
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          The portal is provided as an institutional service. To the maximum
          extent permitted by applicable law, {COLLEGE.officialName} is not
          liable for indirect or consequential loss arising from service
          interruptions, system errors, or data inaccuracies. Nothing in these
          terms limits liability that cannot be limited under applicable law,
          including the Data Protection (Protection of Personal Data) Act,
          2023.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Mail className="h-5 w-5 text-action-primary" /> 7. Contact
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          Questions about these terms, or requests to correct or delete your
          data, can be sent to the Data Protection Officer at{" "}
          <a className="underline" href="mailto:dpo@jntuhcej.ac.in">dpo@jntuhcej.ac.in</a>{" "}
          or through the in-app{" "}
          <Link href="/support" className="text-action-primary underline">
            Support
          </Link>{" "}
          page. General enquiries: <EmailLink email={COLLEGE.email} /> ·{" "}
          <PhoneLink phone={`+91${COLLEGE.phone}`} label={`+91 ${COLLEGE.phone}`} />
        </p>
      </section>
    </main>
  );
}
