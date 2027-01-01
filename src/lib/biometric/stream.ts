/**
 * Biometric live-monitor fan-out.
 *
 * Reuses CEJOS's existing in-process SSE ring buffer and stream registry, but
 * under its own key so the RFID / Gate Monitor `/api/gate/stream` channel is
 * untouched. Durable truth lives in biometric.events / decisions / health;
 * this ring is only the reconnect window for the current web replica.
 */

import { recordSseEvent, replaySince, highestSseId, sseWire } from "@/lib/sse-ring-buffer";
import {
  registerSse,
  unregisterSse,
  type SseCapacityError,
} from "@/lib/sse-registry";
import type { BiometricStreamEvent } from "./contracts/types";

export const BIOMETRIC_STREAM_KEY = "biometric-stream";

const encoder = new TextEncoder();
const sinks = new Set<ReadableStreamDefaultController<Uint8Array>>();

export function registerBiometricStream(
  controller: ReadableStreamDefaultController<Uint8Array>,
): void {
  // Reuses the replica-wide SSE cap from sse-registry; throws SseCapacityError.
  registerSse(BIOMETRIC_STREAM_KEY, controller as unknown as ReadableStreamDefaultController);
  sinks.add(controller);
}

export function unregisterBiometricStream(
  controller: ReadableStreamDefaultController<Uint8Array>,
): void {
  sinks.delete(controller);
  unregisterSse(BIOMETRIC_STREAM_KEY, controller as unknown as ReadableStreamDefaultController);
}

export function publishBiometricEvent(
  type: BiometricStreamEvent["type"],
  data: Record<string, unknown>,
): BiometricStreamEvent {
  const emitted_at = new Date().toISOString();
  const payload = { type, data, emitted_at };
  const id = recordSseEvent(BIOMETRIC_STREAM_KEY, payload, type);
  const event: BiometricStreamEvent = { id, type, data, emitted_at };
  const wire = sseWire({ id, event: type, data: payload });
  for (const controller of [...sinks]) {
    try {
      controller.enqueue(encoder.encode(wire));
    } catch {
      unregisterBiometricStream(controller);
    }
  }
  return event;
}

export function replayBiometricEvents(lastEventId: number) {
  return replaySince(BIOMETRIC_STREAM_KEY, lastEventId);
}

export function highestBiometricEventId(): number {
  return highestSseId(BIOMETRIC_STREAM_KEY);
}

export function encodeBiometricSse(event: {
  id: number;
  event?: string;
  data: unknown;
}): string {
  return sseWire(event);
}

export type { SseCapacityError };
