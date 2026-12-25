import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { COLLEGE } from "@/lib/college-config";
import { organizationJsonLd } from "@/lib/seo";
import { ClientProviders } from "./ClientProviders";
import { PwaInstallPrompt } from "@/components/shared/PwaInstallPrompt";

export const metadata: Metadata = {
  metadataBase: new URL(COLLEGE.baseUrl),
  title: {
    default: `${COLLEGE.officialName} Campus Access Portal`,
    template: `%s | ${COLLEGE.shortName}`,
  },
  description: COLLEGE.portalPurpose,
  applicationName: `${COLLEGE.shortName} Campus Portal`,
  keywords: [
    "JNTUH UCEJ",
    "JNTUCEJ",
    "JNTUH University College of Engineering Jagtial",
    "JNTUH UCEJ",
    "JNTUH College of Engineering Jagtial",
    "JNTU College of Engineering Jagtial",
    "campus portal Jagtial",
    "gate pass JNTUH UCEJ",
    "student portal JNTUH UCEJ",
    "parent portal JNTUH UCEJ",
  ],
  authors: [{ name: COLLEGE.officialName }],
  creator: COLLEGE.officialName,
  publisher: COLLEGE.officialName,
  alternates: { canonical: COLLEGE.baseUrl },
  openGraph: {
    type: "website",
    siteName: COLLEGE.shortName,
    url: COLLEGE.baseUrl,
    title: `${COLLEGE.officialName} Campus Access Portal`,
    description: COLLEGE.portalPurpose,
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: `${COLLEGE.officialName} Campus Access Portal`,
    description: COLLEGE.portalPurpose,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/brand/logo.png", sizes: "any", type: "image/png" },
    ],
    shortcut: "/brand/icon-192.png",
    apple: "/brand/apple-touch-icon.png",
  },
  verification: {
    google: "pUsD_GnlIE8aG5lekStc6zJ3BYyZ1iZNGLjQ2rWeRlU",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // L2: Force dynamic rendering so Next.js extracts the per-request CSP
  // nonce from the x-nonce request header set by the edge middleware.
  // Without this, static/prerendered pages ship a fixed nonce and
  // 'strict-dynamic' blocks every dynamically-imported chunk.
  await headers();
  // The edge middleware stamps a per-request CSP nonce on the x-nonce
  // request header. Next.js SSR reads it back here so any inline script
  // carries the matching nonce; 'strict-dynamic' in the CSP header then
  // permits it without 'unsafe-inline'.
  //
  // NOTE: the S:0 streaming-wrapper unhide script was removed here.
  // Next.js wraps the client tree in <div hidden id="S:0"> during SSR
  // and unhides it on client hydration. A head-side inline script was
  // the previous workaround, but headless Chromium measures NO_FCP
  // against it (LCP never lands), which is a real LCP regression on
  // real devices too: content only appears after JS execution.
  // The correct fix is to keep the Suspense boundary but ensure the
  // server-rendered HTML of the home page paints without waiting for
  // hydration — i.e. move the Suspense wrapper out of the critical
  // path for marketing pages (already done in ClientProviders for
  // effectivePath marketing routes).
  const h = await headers();
  const nonce = h.get("x-nonce") ?? "";
  return (
    <html lang="en-IN">
      <head>
        {/*
          S:0 unhide script removed.
          Next.js wraps the client tree in <div hidden id="S:0"> during
          SSR for force-static pages (home only). The S:0 wrapper is
          emitted by the React streaming runtime, not by our code, and
          the ClientProviders component already skips the Suspense
          boundary on marketing paths — the S:0 div is a streaming
          artifact, not a design choice. The unhide script was a
          workaround that made first paint JS-dependent; removing it
          is correct: the home page's CSP is the relaxed policy
          ('self' + 'unsafe-inline'), and React's own hydration will
          unhide S:0 naturally. If LCP ever regresses on home, the fix
          is to make home dynamic (force-dynamic) so Next.js SSR
          stamps the nonce and strict-dynamic works — not to add a
          head-side script back.
        */}
        {/*
          CSP is served as a response header by the edge middleware, not
          as a meta tag. The header carries a fresh per-request nonce +
          strict-dynamic. A meta tag would be a decoy: when both are
          present the browser enforces the header, and the header's nonce
          never matches the nonce baked into the static HTML's script
          tags, so strict-dynamic blocks every chunk load.
        */}
        {/* JSON-LD blocks are data islands, not executable scripts: they are
          not affected by script-src, so no nonce is required. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd()),
          }}
        />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-action-primary focus:text-white focus:rounded focus:text-sm focus:font-medium"
        >
          Skip to main content
        </a>
        <ClientProviders>{children}</ClientProviders>
        <PwaInstallPrompt />
{/*
  RUM beacon: measure Web Vitals and client errors, beacon to the
  existing dev contact endpoint (no new infra — read-only telemetry).
*/}
<script
  dangerouslySetInnerHTML={{
    __html: `
      (function(){
        function send(name, value){
          try{
            var b = new Blob([JSON.stringify({name:name, value:value, url:location.href, t:Date.now()})], {type:'application/json'});
            navigator.sendBeacon('/api/dev/contact', b);
          }catch(e){}
        }
        if (window.PerformanceObserver){
          var po = new PerformanceObserver(function(list){
            list.getEntries().forEach(function(e){
              if (e.entryType === 'largest-contentful-paint') send('LCP', Math.round(e.startTime));
              if (e.entryType === 'layout-shift' && !e.hadRecentInput) send('CLS', Math.round(e.value*1000));
              if (e.entryType === 'first-input') send('FID', Math.round(e.processingStart - e.startTime));
              if (e.entryType === 'navigation') send('TTFB', Math.round(e.responseStart - e.requestStart));
            });
          });
          po.observe({entryTypes:['largest-contentful-paint','layout-shift','first-input','navigation']});
        }
        window.addEventListener('error', function(e){ send('JS_ERROR', 1); });
      })();
    `,
  }}
/>
      </body>
    </html>
  );
}
