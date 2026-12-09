// Frontend service layer. The UI reads the real backend: the Rust core serves
// the read allow-list (GET /api/gates, /api/admin/presence) via the
// integration gateway, and everything else stays on the Next.js BFF.
// Mock mode has been removed; no in-memory fetch shim is installed.
//
// Usage:
//   import { getBackendTarget, isIntegrationMode } from "@/services";

export {
  getRustApiBase,
  getBackendTarget,
  isIntegrationMode,
  type BackendTarget,
} from "@/lib/mock/mode";
export {
  installRustGatewayFetch,
  uninstallRustGatewayFetch,
  isRustGatewayEligible,
  resolveRustGatewayUrl,
  RUST_GATEWAY_PATHS,
} from "@/lib/integration/rust-gateway";
