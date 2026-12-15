import type { Metadata } from "next";
import { buildPageMetadata, organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import { HomeRoot } from "./components/HomeRoot";
import { HomePage } from "./components/HomePage";

/**
 * `absoluteTitle` matters here: the root layout sets
 * `title.template: "%s | JNTUH UCEJ"`, and `buildPageMetadata` also appends the
 * brand. Composing both produced the served
 * "Official Campus Portal | JNTUH University College of Engineering Jagtial |
 * JNTUH UCEJ | JNTUH UCEJ". The home page is the one place where the title is
 * authored end-to-end, so it opts out of the template.
 */
export const metadata: Metadata = buildPageMetadata({
  title: `JNTUH UCEJ Campus Portal — Attendance, Gate Passes & Fees`,
  description:
    "One portal for JNTUH UCEJ students, parents, faculty and wardens: attendance, gate passes, hostel, fees and circulars — with an audited trail.",
  path: "/",
  absoluteTitle: true,
});

export const dynamic = "force-static";
export const revalidate = 3600;

export default function HomeRoute() {
  return (
    <HomeRoot>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd()) }}
      />

      <HomePage />
    </HomeRoot>
  );
}
