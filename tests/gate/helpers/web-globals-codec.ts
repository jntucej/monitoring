// tests/gate/helpers/web-globals-codec.ts
// FIRST-stage shim: install the codec + stream + structured-clone globals that
// `undici`'s fetch internals require AT IMPORT TIME (they do `new TextEncoder()`
// and reference `ReadableStream` at module load, before our fetch shim runs).
// Runs before web-globals.ts in jest.setup.* order. All from zero-dep Node builtins.
import { TextEncoder, TextDecoder } from 'node:util';
import { webcrypto, randomUUID as nodeRandomUUID } from 'node:crypto';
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
// structuredClone — jsdom strips it and Node's real global is unreachable in
// the jsdom sandbox (globalThis/global/window all undefined). jose's SignJWT
// calls it on plain-object JWT claims, so a JSON deep-clone polyfill suffices.
try {
  if (typeof g.structuredClone !== 'function') {
    g.structuredClone = (value: unknown) =>
      value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }
} catch {
  /* leave absent */
}

// WebCrypto (jsdom lacks crypto.subtle + crypto.randomUUID).
const cryptoAny = g.crypto as { subtle?: unknown; randomUUID?: unknown } | undefined;
if (typeof g.crypto === 'undefined') {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
} else if (typeof cryptoAny?.subtle === 'undefined') {
  try {
    Object.defineProperty(g.crypto as object, 'subtle', { value: webcrypto.subtle, configurable: true });
  } catch {
    /* frozen crypto — only subtle missing; rare */
  }
}
// jsdom's crypto object has no randomUUID; the gate-scan route calls
// crypto.randomUUID() unguarded, so install Node's on the jsdom crypto.
try {
  const cObj = g.crypto as Record<string, unknown> | undefined;
  if (cObj && typeof cObj.randomUUID !== 'function') {
    Object.defineProperty(cObj, 'randomUUID', {
      value: () => nodeRandomUUID(),
      configurable: true,
      writable: true,
    });
  }
} catch {
  /* frozen crypto object — leave as-is */
}

export {};
