
import type { Metadata } from "next";
import {
  buildPageMetadata,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo";
import { COLLEGE } from "@/lib/college-config";
import { OrchestratedHomepage } from "@/components/landing/OrchestratedHomepage";

export const metadata: Metadata = buildPageMetadata({
  title: `Official Campus Portal | ${COLLEGE.officialName}`,
  description: COLLEGE.portalPurpose,
  path: "/",
});

export const dynamic = "force-static";
export const revalidate = 3600;

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd()) }}
      />

      <OrchestratedHomepage />
    </>
  );
}
