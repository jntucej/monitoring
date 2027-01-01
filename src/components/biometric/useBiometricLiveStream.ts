"use client";

/**
 * Browser live-monitor connection for `/api/biometric/stream`.
 *
 * Reconnects with exponential backoff and resumes from the last applied event
 * id (passed as `lastEventId` because EventSource cannot set custom request
 * headers from script). Duplicate and out-of-order frames are dropped by the
 * pure reducer in `src/lib/biometric/live-state.ts`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyBiometricStreamMessage,
  createInitialBiometricLiveState,
  decodeBiometricSseFrame,
  type BiometricLiveState,
} from "@/lib/biometric/live-state";

const EVENT_NAMES = [
  "event",
  "decision",
  "command",
  "health",
  "ready",
  "resubscribe",
  "replayed",
] as const;

export type BiometricConnectionStatus = "connecting" | "connected" | "reconnecting";

export function useBiometricLiveStream() {
  const [state, setState] = useState<BiometricLiveState>(createInitialBiometricLiveState);
  const [status, setStatus] = useState<BiometricConnectionStatus>("connecting");
  const stateRef = useRef(state);
  const [reconnectCount, setReconnectCount] = useState(0);

  const applyFrame = useCallback(
    (eventName: string, rawData: string, lastEventId: string) => {
      const message = decodeBiometricSseFrame(eventName, rawData, lastEventId);
      if (!message) return;
      setState((prev) => {
        const next = applyBiometricStreamMessage(prev, message);
        stateRef.current = next;
        return next;
      });
    },
    [],
  );

  const manualReconnect = useCallback(() => {
    setReconnectCount((count) => count + 1);
  }, []);

  useEffect(() => {
    let disposed = false;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const scheduleRetry = () => {
      if (disposed) return;
      attempt += 1;
      setStatus("reconnecting");
      const delay = Math.min(1000 * 2 ** Math.min(attempt - 1, 5), 15_000);
      retryTimer = setTimeout(connect, delay);
    };

    const connect = () => {
      if (disposed) return;
      if (typeof EventSource === "undefined") return;
      const lastId = stateRef.current.lastEventId;
      const url =
        lastId > 0
          ? `/api/biometric/stream?lastEventId=${encodeURIComponent(String(lastId))}`
          : "/api/biometric/stream";
      const es = new EventSource(url, { withCredentials: true });
      source = es;

      es.onopen = () => {
        attempt = 0;
        setStatus("connected");
      };
      es.onerror = () => {
        if (source === es) source = null;
        try {
          es.close();
        } catch {
          /* already closed */
        }
        scheduleRetry();
      };

      for (const name of EVENT_NAMES) {
        es.addEventListener(name, (event) => {
          const messageEvent = event as MessageEvent<string>;
          applyFrame(name, messageEvent.data, messageEvent.lastEventId);
        });
      }
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      try {
        source?.close();
      } catch {
        /* already closed */
      }
    };
  }, [applyFrame, reconnectCount]);

  return { state, status, manualReconnect };
}
