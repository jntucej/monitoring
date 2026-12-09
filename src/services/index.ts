// Frontend-independence (U2): public entry for the mock/service layer.
//
// Today the UI runs UI-only via the client fetch interceptor (fetchShim)
// installed from ClientProviders. This barrel exposes the same surface the
// roadmap's service contracts will grow out of, so a per-domain
// `services.*.list()` adapter can be added later without moving files.
//
// Usage:
//   import { isMockMode, getAppMode } from "@/services";

export {
  isMockMode,
  getAppMode,
  getRustApiBase,
  getBackendTarget,
  isIntegrationMode,
  type AppMode,
  type BackendTarget,
} from "@/lib/mock/mode";
export { installMockFetch, uninstallMockFetch } from "@/lib/mock/fetchShim";
export {
  installRustGatewayFetch,
  uninstallRustGatewayFetch,
  isRustGatewayEligible,
  resolveRustGatewayUrl,
  RUST_GATEWAY_PATHS,
} from "@/lib/integration/rust-gateway";
export {
  MOCK_USERS,
  MOCK_PASSWORD,
  MOCK_DATA,
  findMockUser,
  type MockUser,
} from "@/lib/mock/data";
