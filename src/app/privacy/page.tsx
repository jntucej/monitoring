import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, FileText, Database, Clock, Scale, Ban, Eye, Lock, Mail, Phone, MapPin } from "lucide-react";
import { COLLEGE } from "@/lib/college-config";
import { EmailLink, PhoneLink } from "@/components/shared/ContactLink";
import {
  buildPageMetadata,
  breadcrumbJsonLd,
  organizationJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description: `Privacy notice for the ${COLLEGE.officialName} campus portal — what we collect, how it is used, consent, retention, and your data rights under the DPDP Act, 2023.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Privacy Policy", path: "/privacy" },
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
              Plain-language privacy notice — what the portal collects, why, and the controls you have.
            </p>
            <p className="text-sm font-medium text-text-primary">
              Read the full Privacy Policy, or jump to a section below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/terms"
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors shrink-0"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden /> Terms of Service
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors shrink-0"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden /> About the Portal
            </Link>
          </div>
        </div>
      </div>

      <h1 className="mt-6 text-3xl font-bold md:text-4xl">Privacy Policy</h1>
      <p className="mt-3 text-text-secondary">
        This notice describes how {COLLEGE.officialName} ({COLLEGE.shortName}),
        through its campus portal and Gate Monitor system, collects, uses,
        protects, and retains personal data. It is written for students,
        parents and guardians, faculty, staff, and visitors. The college is the
        Data Fiduciary under the Data Protection (Protection of Personal Data)
        Act, 2023; you are the Data Principal.
      </p>

      <div className="surface-card mt-8 bg-bg-surface p-4 text-sm">
        <strong className="block">Last updated</strong>
        <p className="mt-1 text-text-secondary">14 December 2026. A Telugu
        translation of this notice is available on request; the English version
        is the authoritative text.</p>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Database className="h-5 w-5 text-action-primary" /> 1. Data we collect
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li><strong>Identity:</strong> name, roll/employee number, email, phone, department, and role.</li>
          <li><strong>Gate movement:</strong> entry/exit events (timestamp, gate, direction, pass reason), recorded by QR scan, ID card, or manual operator entry.</li>
          <li><strong>Biometrics (opt-in):</strong> fingerprint or face templates, only if you consent at enrolment. You can always use your ID card instead.</li>
          <li><strong>Passes &amp; permissions:</strong> request type, reason, approval chain, and status.</li>
          <li><strong>Hostel &amp; curfew:</strong> hostel block/room (for hostellers), curfew rules, and leave requests.</li>
          <li><strong>Mess:</strong> meal preferences, tokens, and consumption (only if you use mess services).</li>
          <li><strong>Sessions &amp; device:</strong> login timestamps, IP address, and approximate location (city/ISP level), used to show where your account is active.</li>
          <li><strong>Support &amp; complaints:</strong> messages and attachments you submit.</li>
        </ul>
        <p className="mt-3 text-sm text-text-secondary">
          We do not sell or share your personal data with third parties for
          advertising, and we do not use it for behavioural profiling or
          targeting.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-action-primary" /> 2. How we use it
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li>To operate the services: gate access, attendance, pass approvals, mess tokens, curfew checks, and notifications.</li>
          <li>To keep students safe: curfew enforcement, emergency and lockdown alerts, and guardian notifications.</li>
          <li>To maintain audit and institutional records required by the college and JNTUH regulations.</li>
          <li>To improve the portal: aggregated, de-identified statistics (never your individual movement patterns).</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Lock className="h-5 w-5 text-action-primary" /> 3. Consent &amp; your choices
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          Required data is collected only to provide campus services. Optional
          processing — guardian notifications, biometric verification, mess
          tracking, and anonymous usage analytics — runs only with your
          consent. You can grant or withdraw each optional consent at any time
          from your profile privacy page; withdrawal takes effect immediately
          and does not affect required services.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Eye className="h-5 w-5 text-action-primary" /> 4. Who can see your data
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li>Students see their own records only; other users are never shown your details unless your role requires it.</li>
          <li>Parents and guardians see only their linked child&apos;s movement, passes, and curfew status, after their identity is verified by the college.</li>
          <li>Wardens and hostel officers see records for the hostel block they manage; operators see the gate they are assigned to.</li>
          <li>Faculty and administrators see data only for the scope their role authorises. Every access is audit-logged, and you can view who has accessed your records from your profile.</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Clock className="h-5 w-5 text-action-primary" /> 5. Retention &amp; deletion
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          Gate and movement records are retained for one year; audit records
          are retained for five years to meet institutional requirements;
          notification data is retained for up to ninety days. Where the law
          requires longer retention (for example, academic records), data is
          kept confidentially for the statutory period, then securely
          deleted. You can request deletion of data that is no longer required
          for these purposes by contacting the Data Protection Officer.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Scale className="h-5 w-5 text-action-primary" /> 6. Security &amp; children&apos;s data
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-text-secondary">
          <li>Data is encrypted in transit; access is restricted by role; all administrative and security events are logged and reviewed.</li>
          <li>Students under 18: parental consent is verified at enrolment, and guardians can review their child&apos;s records. No behavioural targeting of any kind is performed.</li>
          <li>Security incidents are investigated and, where personal data is affected, reported to the Data Protection Board of India and to affected individuals as required by law.</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Ban className="h-5 w-5 text-action-primary" /> 7. Your rights (DPDP Act, 2023)
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          You may access, correct, or delete your personal data, withdraw
          consent, and nominate another person to exercise these rights. Use
          the in-app <Link href="/support" className="text-action-primary underline">Support</Link>{" "}
          page, or contact the Data Protection Officer. Requests are handled
          within the statutory period; you will be informed of the outcome.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Mail className="h-5 w-5 text-action-primary" /> 8. Contact
        </h2>
        <p className="mt-3 text-sm text-text-secondary">
          Data Protection Officer — <a className="underline" href="mailto:dpo@jntuhcej.ac.in">dpo@jntuhcej.ac.in</a>.
          College address: {COLLEGE.addressLine1}, {COLLEGE.addressLine2},{" "}
          {COLLEGE.city}, {COLLEGE.state} – {COLLEGE.pincode}, India. General
          enquiries: <EmailLink email={COLLEGE.email} /> ·{" "}
          <PhoneLink phone={`+91${COLLEGE.phone}`} label={`+91 ${COLLEGE.phone}`} />
        </p>
      </section>
    </main>
  );
}
