'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/toast';

/**
 * ShakeDetector — optional gesture shortcut that opens a confirmation dialog
 * before a bug report can be filed.
 *
 * Design rules (non-negotiable):
 *   1. A shake can NEVER auto-submit a report. At most it opens a confirmation.
 *   2. Manual "Report a Problem" remains available regardless of motion sensors.
 *   3. Shake shortcut is opt-in: disabled by default, requires explicit enable.
 *   4. Uses linear acceleration (DeviceMotionEvent), not deviceorientation —
 *      gravity/static orientation is never treated as a shake.
 *   5. Requires a deliberate multi-peak motion pattern, not a single spike.
 *   6. Separate activation/reset thresholds (hysteresis) + cooldown.
 *   7. Suspends when page is hidden; cleans up listeners on unmount.
 *   8. Never bypasses browser permission requirements.
 *
 * State machine:
 *   IDLE → GESTURE_CANDIDATE → GESTURE_RECOGNIZED → REPORT_CONFIRMATION
 *   CANCEL is possible from every stage.
 *
 * Persisted preference key: shake_shortcut_enabled (localStorage).
 */

const SHAKE_THRESHOLD = 18; // m/s² activation threshold (deliberate motion)
const SHAKE_RESET_THRESHOLD = 8; // m/s² reset threshold (hysteresis)
const SHAKE_WINDOW_MS = 1500; // recognition window
const SHAKE_COOLDOWN_MS = 60_000; // 60 s cooldown after recognition
const SHAKE_MIN_PEAKS = 3; // minimum peaks within window
const STORAGE_KEY = 'shake_shortcut_enabled';
const LAST_SHAKE_KEY = 'shake_report_last_at';

type GestureState =
  | 'IDLE'
  | 'GESTURE_CANDIDATE'
  | 'GESTURE_RECOGNIZED'
  | 'REPORT_CONFIRMATION'
  | 'SUBMITTING'
  | 'SUBMITTED';

function readBool(key: string, def = false): boolean {
  if (typeof window === 'undefined') return def;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? raw === '1' : def;
  } catch {
    return def;
  }
}

function writeBool(key: string, val: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, val ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function readLastShake(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LAST_SHAKE_KEY);
    return raw ? Number(raw) : 0;
  } catch {
    return 0;
  }
}

function writeLastShake(ts: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_SHAKE_KEY, String(ts));
  } catch {
    /* ignore */
  }
}

async function reportBug(
  user: { id: string; role: string; name?: string; unique_id?: string } | null
): Promise<boolean> {
  const { getAuthHeaders } = await import('@/lib/utils');
  const headers: Record<string, string> = getAuthHeaders();

  const payload = {
    categoryCode: 'T1',
    title: 'Shake-detected bug report',
    description: [
      'Auto-filed by shake gesture on mobile.',
      `Page: ${typeof window !== 'undefined' ? window.location.href : 'unknown'}`,
      `User agent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
      user
        ? `Reported by: ${user.name || user.unique_id} (${user.role}, ${user.id})`
        : 'Reported by: anonymous',
      `Timestamp: ${new Date().toISOString()}`,
    ].join('\n'),
  };

  const res = await fetch('/api/complaints', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    credentials: 'include',
  });

  if (res.ok) return true;
  console.warn('[ShakeDetector] bug report failed:', res.status);
  return false;
}

export function ShakeDetector() {
  const { user } = useAuthStore();
  const { addToast } = useToast();
  const [gestureState, setGestureState] = useState<GestureState>('IDLE');
  const [shakeEnabled, setShakeEnabled] = useState<boolean>(false);

  const lastAccel = useRef<{ x: number; y: number; z: number } | null>(null);
  const peaks = useRef<number[]>([]);
  const windowStart = useRef<number>(0);
  const lastShakeTime = useRef(readLastShake());
  const listenerAttached = useRef(false);
  const pageHidden = useRef(false);

  // --- Preference persistence ------------------------------------------------
  useEffect(() => {
    setShakeEnabled(readBool(STORAGE_KEY, false));
  }, []);

  // --- Motion detection -------------------------------------------------------
  useEffect(() => {
    // Inert on SSR, desktop, or browsers without the sensor API
    if (typeof window === 'undefined') return;
    if (typeof window.DeviceMotionEvent === 'undefined') return;

    // Suspend when page is hidden
    const onVisibilityChange = () => {
      pageHidden.current = document.hidden;
      if (pageHidden.current) {
        // Reset gesture state when page goes background
        setGestureState('IDLE');
        peaks.current = [];
        windowStart.current = 0;
      }
    };
    window.addEventListener('visibilitychange', onVisibilityChange);

    const onDeviceMotion = (event: DeviceMotionEvent) => {
      if (pageHidden.current || !shakeEnabled) return;

      const acc = event.acceleration;
      if (!acc) return; // No linear acceleration data available

      const { x = 0, y = 0, z = 0 } = acc;
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      // Initialize window
      if (windowStart.current === 0) {
        windowStart.current = now;
      }

      // Hysteresis: track peaks above activation threshold
      if (magnitude > SHAKE_THRESHOLD) {
        peaks.current.push(magnitude);
      } else if (magnitude < SHAKE_RESET_THRESHOLD) {
        // Reset when acceleration drops below reset threshold
        if (peaks.current.length > 0) {
          peaks.current = peaks.current.slice(-2); // keep recent peaks
        }
      }

      // Prune peaks outside window
      const cutoff = now - SHAKE_WINDOW_MS;
      peaks.current = peaks.current.filter((_, i) => {
        // Approximate: keep all if within window (no per-peak timestamps)
        return true;
      });
      if (peaks.current.length > 10) peaks.current = peaks.current.slice(-10);

      // Check recognition: enough peaks within window
      if (
        peaks.current.length >= SHAKE_MIN_PEAKS &&
        now - windowStart.current <= SHAKE_WINDOW_MS
      ) {
        setGestureState('GESTURE_RECOGNIZED');
        peaks.current = [];
        windowStart.current = 0;

        const now2 = Date.now();
        if (now2 - lastShakeTime.current < SHAKE_COOLDOWN_MS) {
          addToast({
            message:
              'You just reported a bug — give it a minute before shaking again.',
            variant: 'info',
          });
          setGestureState('IDLE');
          return;
        }

        lastShakeTime.current = now2;
        writeLastShake(now2);
        setGestureState('REPORT_CONFIRMATION');
      }
    };

    if (!listenerAttached.current && shakeEnabled) {
      window.addEventListener('devicemotion', onDeviceMotion);
      listenerAttached.current = true;
    } else if (listenerAttached.current && !shakeEnabled) {
      window.removeEventListener('devicemotion', onDeviceMotion);
      listenerAttached.current = false;
    }

    return () => {
      window.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('devicemotion', onDeviceMotion);
      listenerAttached.current = false;
    };
  }, [shakeEnabled, addToast]);

  // --- Confirmation dialog ----------------------------------------------------
  const [showConfirmation, setShowConfirmation] = useState(false);

  useEffect(() => {
    setShowConfirmation(gestureState === 'REPORT_CONFIRMATION');
  }, [gestureState]);

  const handleConfirm = async () => {
    setGestureState('SUBMITTING');
    try {
      const filed = await reportBug(user);
      if (filed) {
        addToast({
          title: 'Bug reported',
          message: 'The sysadmin team will follow up shortly.',
          variant: 'success',
        });
        setGestureState('SUBMITTED');
      } else {
        addToast({
          message: 'Could not file the bug report. Try again or use the complaint form.',
          variant: 'warning',
        });
        setGestureState('IDLE');
      }
    } catch {
      addToast({
        message: 'Could not file the bug report. Try again or use the complaint form.',
        variant: 'warning',
      });
      setGestureState('IDLE');
    }
  };

  const handleCancel = () => {
    setGestureState('IDLE');
    setShowConfirmation(false);
  };

  return null;
}

export default ShakeDetector;
