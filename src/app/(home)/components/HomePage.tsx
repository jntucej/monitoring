import { HomeHeader } from "./sections/HomeHeader";
import { Hero } from "./sections/Hero";
import { LivePulse } from "./sections/LivePulse";
import { Capabilities } from "./sections/Capabilities";
import { AccessFlow } from "./sections/AccessFlow";
import { TrustBand } from "./sections/TrustBand";
import { ClosingCta } from "./sections/ClosingCta";
import { HomeFooter } from "./sections/HomeFooter";

/**
 * HomePage — the public landing surface for `/`.
 *
 * Server-rendered and static. Only `LivePulse` ships JavaScript (it is the one
 * section whose content genuinely comes from a live API). Everything else is
 * real, non-fabricated institutional copy that renders in the cached HTML.
 *
 * No `<main>` here: `SafeAreaAppShell` already owns the page landmark
 * (`<main id="main-content">`). A second one would split the landmark tree.
 */
export function HomePage() {
  return (
    <>
      <HomeHeader />
      <Hero />
      <LivePulse />
      <Capabilities />
      <AccessFlow />
      <TrustBand />
      <ClosingCta />
      <HomeFooter />
    </>
  );
}
