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
const NODE_ONLY_EXTERNALS = new Set([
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
  "node:fs",
  "node:path",
  "node:crypto",
  "node:url",
  "node:net",
  "node:tls",
  "node:dns",
  "node:module",
  "node:worker_threads",
]);

function isNodeOnlyExternal(request) {
  if (!request || typeof request !== "string") return false;
  if (NODE_ONLY_EXTERNALS.has(request)) return true;
  if (request.startsWith("node:")) {
    const bare = request.slice(5);
    if (NODE_ONLY_EXTERNALS.has(bare)) return true;
    const nodeTop = bare.split("/")[0];
    if (nodeTop && NODE_ONLY_EXTERNALS.has(nodeTop)) return true;
  }
  const top = request.split("/")[0];
  if (top && NODE_ONLY_EXTERNALS.has(top)) return true;
  return false;
}

// On the edge (middleware / instrumentation) build target, stub out every
// Node-only package and core builtin so webpack does not try to resolve
// them (the edge runtime is WASM-isolated and has no Node.js filesystem
// access). The code paths that would actually use these modules are all
// guarded by an early return in register() (NEXT_RUNTIME === "edge"), so
// the stubs are never executed at edge runtime — we only need webpack to
// stop tracing/parsing their real source at build time.
//
// The stub is a Proxy that silently no-ops any property access or call,
// so top-level destructuring like `const { randomUUID } = require("crypto")`
// never throws even in (dead) edge code paths.
class EdgeNodeExternalsPlugin {
  apply(compiler) {
    const { webpack } = compiler;
    const { RawModule } = webpack.sources;

    compiler.hooks.normalModuleFactory.tap("EdgeNodeExternals", (factory) => {
      // Intercept every module resolution. If the request is a Node-only
      // external and we are building the edge target, return an empty stub
      // module so webpack does not trace/parse the real source.
      factory.hooks.factorizeModule.tapAsync(
        "EdgeNodeExternals",
        async (result, data, callback) => {
          const target = compiler.options.target;
          // Next.js sets target to "node", "edge", or an array of both for
          // the server build. Only stub for the edge target.
          const isEdge = Array.isArray(target)
            ? target.includes("edge")
            : target === "edge";
          if (!isEdge) {
            return callback();
          }
          const req = data.request || data.rawRequest || "";
          if (isNodeOnlyExternal(req)) {
            result.module = new RawModule(
              'module.exports = new Proxy(function(){}, { get: (t, p) => p === Symbol.toStringTag ? "EdgeNodeExternalStub" : arguments, apply: () => undefined, construct: () => ({}) });',
              false,
              `edge-node-external-stub:${req}`
            );
            result.module.userRequest = req;
            result.module.type = "javascript/auto";
            return callback();
          }
          callback();
        }
      );
    });
  }
}

nextConfig.webpack = (config) => {
  if (process.env.BUILD_NO_PERSIST_CACHE === "1") {
    config.cache = false;
  }
  // Edge-target only: stub out Node-only packages so the edge module graph
  // never tries to resolve/trace pg / core builtins. The node-server target
  // is untouched — it resolves these modules natively.
  if (config.target === "edge" || (Array.isArray(config.target) && config.target.includes("edge"))) {
    config.plugins = config.plugins || [];
    config.plugins.push(new EdgeNodeExternalsPlugin());
  }
  return config;
};

export default nextConfig;
