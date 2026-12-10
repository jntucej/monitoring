// tests/gate/jest.setup.ui.ts
import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';

process.env.NODE_ENV = 'test';
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
// Gate-pass / QR signing must use one shared secret across the route
// (requireSecret) and the tests that mint signed 2-part tokens. Pin it so the
// signatures match; ≥32 chars to satisfy requireSecret's min.
process.env.QR_TOKEN_SECRET = process.env.QR_TOKEN_SECRET || 'gate-test-secret-not-for-production-use-0000';
// Cron-auth (tests/gate/policy/cron-auth.test.ts) runs under this UI setup,
// so pin CRON_SECRET here too — requireCronAuth reads it at module init and
// 500s if unset, breaking the "rejects/accepts" assertions.
process.env.CRON_SECRET = process.env.CRON_SECRET || 'jest-cron-secret';

// In jsdom environment, Request/Response/Headers/FormData/TextEncoder are NOT
// available (jsdom has no fetch / codecs). Jest's global doesn't inherit Node's,
// so the "copy from globalThis" trick is a no-op. Load the shared shims in order
// (codecs first so undici can load, then fetch). Installs each global only if
// missing. Test-env shim, not prod.
import './helpers/web-globals-codec';
import './helpers/web-globals';

afterEach(() => cleanup());

// Silence noisy React act warnings from framer-motion's mocked children.
const origError = console.error;
console.error = (...args: any[]) => {
  const msg = String(args[0] ?? '');
  if (msg.includes('not wrapped in act')) return;
  origError(...args);
};

// matchMedia is used by useBreakpoint / useMediaQuery.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation((q: string) => ({
    matches: false, media: q, onchange: null,
    addListener(){}, removeListener(){},
    addEventListener(){}, removeEventListener(){},
    dispatchEvent: jest.fn(),
  })),
});

// ResizeObserver used by some chart / layout components.
class ResizeObserverStub {
  observe(){} unobserve(){} disconnect(){}
}
(global as any).ResizeObserver = ResizeObserverStub;

// structuredClone — jsdom strips it and Node's real global is unreachable in
// the jsdom sandbox (globalThis/global/window all undefined). jose's SignJWT
// calls it on plain-object JWT claims, so a deep-clone polyfill suffices:
// structured-clone semantics for JSON-able objects/arrays/primitives (what
// claims are). Falls back to JSON round-trip, the exact behavior jose needs.
try {
  const gObj = globalThis as Record<string, unknown>;
  if (typeof gObj.structuredClone !== 'function') {
    gObj.structuredClone = (value: unknown, _opts?: unknown) =>
      value === undefined ? undefined : (JSON.parse(JSON.stringify(value)));
    const w = window as unknown as Record<string, unknown>;
    if (typeof w.structuredClone !== 'function') w.structuredClone = gObj.structuredClone;
  }
} catch {
  /* leave absent */
}
