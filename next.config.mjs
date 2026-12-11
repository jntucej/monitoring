/** @type {import('next').NextConfig} */
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const path = req("node:path");
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  compress: true,
  // Dev-only: Next 16 blocks HMR/font dev resources from these origins unless
  // allowlisted. Without this, the client never hydrates (buttons dead, page
  // looks static). No production effect — dev servers only.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "framer-motion",
      "date-fns",
      "@simplewebauthn/browser",
      "qrcode.react",
      "react-qrcode-logo",
      "remotion",
      "@remotion/player",
    ],
  },
  transpilePackages: [
    "ai-scheduler-kit",
    "human-pulse-kit",
    "sysadmin-console-kit",
    "admin-console-kit",
  ],
  output: "standalone",
  // `pg` MUST be externalized (native bindings). `bcryptjs` stays externalized so
  // the dev server and any external seeding tooling (tsx) share the SAME module
  // instance (a single CJS load) — bundling it inline creates a separate instance
  // whose hashes don't cross-verify with the external ones. The D-P2-07 HMR
  // flake is instead neutralized at the source: `verifyPassword` in
  // @/server/lib/crypto cross-checks any false-negative with `compareSync`
  // (independent code path), so a degraded HMR instance can't reject valid creds.
  serverExternalPackages: ["bcryptjs", "pg"],
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 414, 640, 768, 1024, 1280, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    minimumCacheTTL: 86400,
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.monitor.ucej.in" }],
        destination: "https://monitor.ucej.in/:path*",
        permanent: true,
      },
      {
        source: "/home",
        destination: "/",
        permanent: true,
      },
      // Parent console is consolidated into the guardian portal (single source
      // of truth). The /parent/* slugs still redirect so deep links work.
      {
        source: "/parent/:path*",
        destination: "/guardian/:path*",
        permanent: true,
      },
      {
        source: "/parent",
        destination: "/guardian",
        permanent: true,
      },
    ];
  },
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)",
          },
          // HSTS forces browsers to always use HTTPS. In development over a
          // private Tailscale HTTP endpoint (e.g. http://100.122.7.62:3002)
          // that makes Safari auto-upgrade every request to https:// (no cert
          // on the raw IP → TLS error on all assets/HMR). Emit HSTS in
          // production only; drop it in dev so the plain-HTTP path works.
          ...(isDev
            ? []
            : [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
              ]),
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Cross-Origin-Embedder-Policy",
            value: "credentialless",
          },
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-origin",
          },
          // L2: CSP is set per-request by the edge middleware (src/middleware.ts),
          // which stamps a per-request nonce so 'strict-dynamic' can unlock
          // dynamically-imported chunks without 'unsafe-inline'. A static CSP
          // header here would arrive alongside the middleware's nonce-bearing
          // header; the browser enforces the UNION of both, and the nonce-less
          // static policy's 'strict-dynamic' without a matching nonce blocks
          // every chunk load. The middleware is the single CSP source of
          // truth — do not add a second static CSP header here.
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Turbopack reuses module-graph chunk URLs across rebuilds in dev, so
        // an immutable cache lets the browser keep serving stale code after a
        // restart/edit (the classic "my change didn't apply"). Cache forever in
        // production where chunk names are content-hashed; never in dev.
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: isDev
              ? "no-store, must-revalidate"
              : "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/opengraph-image",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, s-maxage=604800",
          },
        ],
      },
      {
        source: "/icon",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, s-maxage=604800" },
        ],
      },
    ];
  },
};

export default nextConfig;