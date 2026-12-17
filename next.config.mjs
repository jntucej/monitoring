/** @type {import('next').NextConfig} */
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const path = req("node:path");
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  compress: true,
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
  serverExternalPackages: ["bcryptjs", "pg", "pg-connection-string", "pgpass", "split2"],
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
    // HSTS is a production-only header. In development over a private
    // Tailscale HTTP endpoint (e.g. http://100.122.7.62:3002), the
    // browser receives no TLS handshake, so HSTS is irrelevant and can
    // cause Safari to cache a "this site is HTTPS" expectation that
    // poisons subsequent HTTP loads. Omit it entirely in development.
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
        source: "/_next/static/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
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

// Diagnostic (reversible) workaround for the Next 16 production build
// `RangeError: Invalid string length` during webpack persistent-cache
// serialization on a 1108-route app. Next sets `webpack5Config.cache`
// (type: 'filesystem') before invoking the user `webpack()` callback, so
// clearing it here is honored (verified in next/dist/build/webpack-config.js:
// cache is assigned at line 1997; the user callback runs at line 2099).
// Gated on BUILD_NO_PERSIST_CACHE so dev/normal builds keep their cache.
// Edge-target externals: keep the edge (middleware / instrumentation) webpack
// module graph from trying to resolve Node-only packages (pg + core modules).
// The instrumentation hook and any edge-traced code paths that touch
// `@/lib/postgres` (dynamic `import("crypto")`, top-level `pg` requires, etc.)
// must not have webpack trace/inline those packages — on the edge runtime
// they are external and the code path is guarded by an early return in
// register() so they are never executed there. The node-server target is
// unaffected: it resolves the same packages natively (external === native).
//
// `externalizeForEdge(name)` is a function-form external that applies to the
// edge target only; the node target's externals are untouched (it resolves
// pg/fs/path natively), so server bundles keep working unchanged.
const NODE_ONLY_EXTERNALS = [
  "pg",
  "pg-connection-string",
  "pgpass",
  "split2",
  "crypto",
  "fs",
  "fs/promises",
  "path",
  "url",
  "net",
  "tls",
  "dns",
  "module",
  "worker_threads",
];
function edgeExternalsFactory() {
  return (data, callback) => {
    // `data.request` is the module specifier being resolved; match exact
    // names from NODE_ONLY_EXTERNALS.
    if (data && typeof data.request === "string") {
      const req = data.request;
      if (NODE_ONLY_EXTERNALS.includes(req)) {
        // Emit as an external so webpack does not trace/resolve it.
        // Use the request as the external module name (works for both CJS
        // require and ESM import in the emitted bundle).
        return callback(null, req);
      }
      // Also handle subpath imports like "pg/lib/..." — match the top-level
      // package name when the request starts with a known extern.
      const top = req.split("/")[0];
      if (top && NODE_ONLY_EXTERNALS.includes(top)) {
        return callback(null, req);
      }
      // Handle node:-prefixed imports (e.g., "node:fs", "node:path").
      if (req.startsWith("node:")) {
        const bare = req.slice(5);
        if (NODE_ONLY_EXTERNALS.includes(bare)) {
          return callback(null, req);
        }
        const nodeTop = bare.split("/")[0];
        if (nodeTop && NODE_ONLY_EXTERNALS.includes(nodeTop)) {
          return callback(null, req);
        }
      }
    }
    callback();
  };
}

// Merge the edge-externals into the existing webpack callback so both the
// persistent-cache disable (when BUILD_NO_PERSIST_CACHE=1) and the edge
// externals apply in the same pass.
nextConfig.webpack = (config) => {
  if (process.env.BUILD_NO_PERSIST_CACHE === "1") {
    config.cache = false;
  }
  // Edge-target only: externalize Node-only packages so the edge module graph
  // never traces pg / core builtins. The node-server target is untouched —
  // it resolves these modules natively, so we must NOT externalize them
  // there (that would break legitimate node routes that import fs/path/etc).
  if (config.target === "edge") {
    const factory = edgeExternalsFactory();
    if (Array.isArray(config.externals)) {
      config.externals.push(factory);
    } else if (config.externals) {
      config.externals = [config.externals, factory];
    } else {
      config.externals = [factory];
    }
  }
  return config;
};

export default nextConfig;
