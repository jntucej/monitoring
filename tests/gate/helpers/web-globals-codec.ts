// tests/gate/helpers/web-globals-codec.ts
// FIRST-stage shim: install the codec + stream + structured-clone globals that
// `undici`'s fetch internals require AT IMPORT TIME (they do `new TextEncoder()`
// and reference `ReadableStream` at module load, before our fetch shim runs).
// Runs before web-globals.ts in jest.setup.* order. All from zero-dep Node builtins.
import { TextEncoder, TextDecoder } from 'node:util';
import { webcrypto } from 'node:crypto';
import { ReadableStream, WritableStream, TransformStream } from 'node:stream/web';
import { Blob, File } from 'node:buffer';

const g = globalThis as Record<string, unknown>;
// TextEncoder: install Node's, but re-type its Uint8Array output into the
// CURRENT global realm (jsdom's window) so `key instanceof Uint8Array` in
// jose (loaded in the jsdom env) succeeds. A plain Node TextEncoder yields a
// Node-realm Uint8Array that fails the cross-realm instanceof check.
if (typeof g.TextEncoder !== 'function') {
  const nodeEnc = new TextEncoder();
  g.TextEncoder = class TextEncoderShim {
    encode(input: string): Uint8Array {
      const out = nodeEnc.encode(input);
      const RealmUint8Array = (globalThis as Record<string, unknown>).Uint8Array as
        | (new (...args: unknown[]) => Uint8Array)
        | undefined;
      return RealmUint8Array ? new RealmUint8Array(out) : out;
    }
  };
}
if (typeof g.TextDecoder !== 'function') g.TextDecoder = TextDecoder;
if (typeof g.ReadableStream === 'undefined') g.ReadableStream = ReadableStream;
if (typeof g.WritableStream === 'undefined') g.WritableStream = WritableStream;
if (typeof g.TransformStream === 'undefined') g.TransformStream = TransformStream;
if (typeof g.Blob === 'undefined') g.Blob = Blob;
if (typeof g.File === 'undefined') g.File = File;
// structuredClone (jsdom lacks it; jose's SignJWT calls the bare global).
// The SWC transformer keeps the outer Node `global` reachable, which HAS
// structuredClone on Node 17+. Install it on every scope jsdom dropped it from.
try {
  const real: ((v: unknown) => unknown) | undefined =
    (global as unknown as { structuredClone?: (v: unknown) => unknown }).structuredClone;
  if (typeof real === 'function') {
    if (typeof g.structuredClone !== 'function') g.structuredClone = real;
    if (typeof (globalThis as Record<string, unknown>).structuredClone !== 'function') {
      (globalThis as Record<string, unknown>).structuredClone = real;
    }
  }
} catch {
  /* leave absent — tests that need it will surface it explicitly */
}

// WebCrypto (jsdom lacks crypto.subtle).
const cryptoAny = g.crypto as { subtle?: unknown } | undefined;
if (typeof g.crypto === 'undefined') {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
} else if (typeof cryptoAny?.subtle === 'undefined') {
  try {
    Object.defineProperty(g.crypto as object, 'subtle', { value: webcrypto.subtle, configurable: true });
  } catch {
    /* frozen crypto — only subtle missing; rare */
  }
}

export {};
