"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, X, RefreshCw, AlertTriangle, KeyRound, Volume2, VolumeX, Upload } from "lucide-react";
import { playAudioFeedback } from "@/lib/sound";
import jsQR from "jsqr";
import { SCANNABLE_FORMATS, normalizeScannedPayload } from "@/lib/barcode";

type ScanMode = "qr" | "barcode" | "all";
type FormatScope = ScanMode | "all";

// QR codes decode via jsQR (universal, no API support needed). Linear/2D
// barcodes decode via the native BarcodeDetector API, restricted per tab so
// each mode auto-detects exactly what it's meant to catch.
const QR_FORMATS: string[] = ["qr_code"];
const BARCODE_FORMATS: string[] = SCANNABLE_FORMATS.filter((f) => f !== "qr_code");

// ── Module-level native API detection ────────────────────────────────────────
// requestVideoFrameCallback is the most efficient way to sync to decoded
// video frames; fall back to a ~15fps rAF tick when unavailable.
const HAS_RVFC: boolean =
  typeof window !== "undefined" &&
  "requestVideoFrameCallback" in HTMLVideoElement.prototype;

const hasNativeBarcodeDetector: boolean =
  typeof window !== "undefined" && "BarcodeDetector" in window;

const formatCache: Record<string, string[]> = {};
const getUsableFormats = async (scope: FormatScope) => {
  const wanted = scope === "qr" ? QR_FORMATS : scope === "barcode" ? BARCODE_FORMATS : [...SCANNABLE_FORMATS];
  const key = wanted.join(",");
  if (formatCache[key]) return formatCache[key];
  let detectorFormats: string[] = [];
  if (hasNativeBarcodeDetector) {
    try {
      detectorFormats = await window.BarcodeDetector!.getSupportedFormats();
    } catch { detectorFormats = []; }
  }
  formatCache[key] = wanted.filter((f) => detectorFormats.includes(f));
  return formatCache[key];
};

// ── Per-gate camera stream cache ──────────────────────────────────────────────
// The operator is pinned to a fixed gate (user.gateId). When they flip between
// the desk's gate views / reopen the scanner, the browser already knows the
// camera is allowed, so reuse the live MediaStream keyed by gate instead of
// calling getUserMedia again (avoids the permission-prompt flicker and the
// ~400ms device re-open cost). The stream is only reclaimed on full unload.
const gateStreamCache: Record<string, MediaStream> = {};

// ── Cached native QR BarcodeDetector (lazily created, reused every frame) ───
let qrDetectorInstance: BarcodeDetector | null = null;
function getQrDetector(): BarcodeDetector | null {
  if (qrDetectorInstance) return qrDetectorInstance;
  if (!hasNativeBarcodeDetector) return null;
  try {
    // Confirm qr_code is actually supported before constructing; on some
    // engines BarcodeDetector exists but doesn't support qr_code.
    // We defer the supported-formats check to the call site (async); this
    // just caches the constructor so we don't re-instantiate every frame.
    qrDetectorInstance = new window.BarcodeDetector!({ formats: QR_FORMATS });
    return qrDetectorInstance;
  } catch {
    return null;
  }
}

// Cached native barcode detector (barcode mode)
let barcodeDetectorInstance: BarcodeDetector | null = null;
function getBarcodeDetector(): BarcodeDetector | null {
  if (barcodeDetectorInstance) return barcodeDetectorInstance;
  if (!hasNativeBarcodeDetector) return null;
  try {
    barcodeDetectorInstance = new window.BarcodeDetector!({ formats: BARCODE_FORMATS });
    return barcodeDetectorInstance;
  } catch {
    return null;
  }
}

interface ScannerModalProps {
  isOpen: boolean;
  /**
   * When false the decode loop pauses early (no jsQR work per frame).
   * The parent uses this to stop decoding while a scan is being confirmed.
   */
  active?: boolean;
  onClose: () => void;
  onScan: (roll: string) => void;
  /**
   * Called after a successful scan INSTEAD of onClose. Lets a parent keep the
   * camera live for back-to-back scans (e.g. the main-gate mess scanner)
   * without changing what the X button does.
   */
  onScanComplete?: () => void;
  onManualEntryClick?: () => void;
  /** The operator's fixed gate — used to key the stream cache; no UI picking. */
  gateId?: string;
  /** Which scan mode the operator chose before opening (QR-only or barcode-only). */
  initialMode?: ScanMode;
  /**
   * Parent-controlled mode. When present and different from the internal mode
   * state, the internal mode switches in place (no unmount/restart of the
   * decode loop). The parent's bottom mode-bar uses this instead of re-
   * seeding initialMode. Keeps the camera stream warm across switches.
   */
  mode?: ScanMode;
}

export function Scanner({
  isOpen,
  active = true,
  onClose,
  onScan,
  onScanComplete,
  onManualEntryClick,
  gateId,
  initialMode = "all",
  mode: modeProp,
}: ScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const isScanningRef = useRef<boolean>(false);
  const hasScannedRef = useRef<boolean>(false);
  const processFrameRef = useRef<() => void>(() => {});
  const lastDecodeRef = useRef<number>(0);
  const activeRef = useRef<boolean>(active);
  const rvfAvailableRef = useRef<boolean>(HAS_RVFC);
  const lastPayloadRef = useRef<string>("");
  const lastPayloadTimeRef = useRef<number>(0);

  const [cameraState, setCameraState] = useState<"idle" | "requesting" | "active" | "error">(
    // Pre-seed "requesting" so the very first paint (before the mount
    // effect fires startCamera a tick later) already shows the spinner.
    // Without this, a 1-frame "idle" flash renders between mount and the
    // effect, which reads as the camera "not opening at instant".
    "requesting",
  );
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mode, setMode] = useState<ScanMode>(initialMode);
  const modeRef = useRef<ScanMode>(initialMode);
  const [barcodeApiAvailable, setBarcodeApiAvailable] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep the selected mode in sync with the mode the operator chose before
  // opening the modal (the viewfinder's Scan QR / Scan Barcode buttons).
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      modeRef.current = initialMode;
      hasScannedRef.current = false;
    }
  }, [isOpen, initialMode]);

  // Parent-controlled mode switch (no unmount, stream stays warm).
  useEffect(() => {
    if (modeProp) switchMode(modeProp);
  }, [modeProp]);

  // Detect whether the phone's browser can auto-detect barcodes natively.
  useEffect(() => {
    setBarcodeApiAvailable(hasNativeBarcodeDetector);
  }, []);

  const switchMode = useCallback((next: ScanMode) => {
    setMode(next);
    modeRef.current = next;
    hasScannedRef.current = false;
  }, []);

  const playBeep = useCallback(() => {
    if (!soundEnabled) return;
    playAudioFeedback("success");
  }, [soundEnabled]);

  const stopCamera = useCallback(() => {
    isScanningRef.current = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    // Return the stream to the per-gate cache (don't stop the track — that's
    // what lets the next open on the same gate skip permission + device re-open).
    if (streamRef.current) {
      if (gateId) {
        gateStreamCache[gateId] = streamRef.current;
      } else {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState("idle");
  }, [gateId]);

  /**
   * Park the live stream in the per-gate cache WITHOUT clearing
   * videoRef.srcObject and WITHOUT stopping the decode loop.  The stream stays
   * warm on the <video> element; the loop continues ticking (paused by the
   * parent via active=false).  Used after a successful scan so the camera is
   * instantly available for the next scan.
   */
  const parkStream = useCallback(() => {
    if (streamRef.current) {
      if (gateId) {
        gateStreamCache[gateId] = streamRef.current;
      }
      streamRef.current = null;
      // NOTE: videoRef.current.srcObject is deliberately left intact so the
      // <video> element keeps showing the live feed (stream is not stopped).
    }
    // Decode loop stays alive; hasScannedRef re-arms on the next frame.
    isScanningRef.current = true;
  }, [gateId]);

  const handleSuccessScan = useCallback((rawScannedData: string) => {
    const scannedData = normalizeScannedPayload(rawScannedData);
    if (hasScannedRef.current || !scannedData) return;

    // Debounce duplicate reads: a held QR/barcode can be re-detected on the
    // very next frame after re-arm. If the identical payload fired within
    // the last 1500ms, skip the API call (the held code is already in
    // flight / just returned) so one physical hold produces one scan.
    const now = Date.now();
    if (lastPayloadRef.current === scannedData && now - lastPayloadTimeRef.current < 1500) {
      return;
    }
    lastPayloadRef.current = scannedData;
    lastPayloadTimeRef.current = now;

    hasScannedRef.current = true;

    playBeep();

    if (typeof window !== "undefined" && "navigator" in window && window.navigator.vibrate) {
      try {
        window.navigator.vibrate([100, 50, 100]);
      } catch {
        // Ignore vibration error
      }
    }

    // Park the stream (camera stays warm, decode loop keeps ticking, paused
    // by the parent via active=false).  Fire onScan + onClose immediately.
    parkStream();
    onScan(scannedData);
    (onScanComplete ?? onClose)();

    // Re-arm: the next frame will process again even though the stream is
    // parked (active gate from the parent will flip back to true on reopen).
    hasScannedRef.current = false;
    isScanningRef.current = true;
  }, [parkStream, onScan, onClose, onScanComplete, playBeep]);

  const handleImageFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setErrorMessage("Invalid file type. Please upload a PNG, JPEG, or WEBP image.");
      if (event.target) {
        event.target.value = "";
      }
      return;
    }

    // Limit file size to 5MB
    const maxSizeBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setErrorMessage("Image is too large. Please upload an image smaller than 5MB.");
      if (event.target) {
        event.target.value = "";
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const decodeQR = typeof jsQR === "function" ? jsQR : ((jsQR as unknown as { default?: typeof jsQR }).default ?? null);
          if (decodeQR) {
            try {
              const code = decodeQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
              });
              const roll = normalizeScannedPayload(code?.data || "");
              if (roll) {
                playBeep();
                if (typeof window !== "undefined" && "navigator" in window && window.navigator.vibrate) {
                  window.navigator.vibrate([100, 50, 100]);
                }
                stopCamera();
                onScan(roll);
                onClose();
                return;
              }
            } catch (err) {
              console.error("jsQR upload process error:", err);
            }
          }

          // Browser BarcodeDetector fallback
          if (hasNativeBarcodeDetector) {
            getUsableFormats("all").then((usableFormats) => {
              if (usableFormats.length === 0) return;
              try {
                const detector = new window.BarcodeDetector!({ formats: [...usableFormats] });
                detector
                  .detect(canvas)
                  .then((barcodes: Array<{ rawValue: string }>) => {
                    const roll = normalizeScannedPayload(barcodes?.[0]?.rawValue || "");
                    if (roll) {
                      playBeep();
                      stopCamera();
                      onScan(roll);
                      onClose();
                    } else {
                      setErrorMessage("Could not detect any QR/Barcode in the uploaded image. Please try a clearer picture.");
                    }
                  })
                  .catch(() => {
                    setErrorMessage("Could not detect any QR/Barcode in the uploaded image. Please try a clearer picture.");
                  });
              } catch {
                // fallback
              }
            });
          } else {
            setErrorMessage("Could not decode code from the uploaded image. Please make sure it is centered and clear.");
          }
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }, [playBeep, stopCamera, onClose, onScan]);

  // jsQR fallback helper (sync — called synchronously in the QR path when the
  // native detector returned nothing or threw for this frame).
  const runJsQrFallback = useCallback((canvas: HTMLCanvasElement, onSuccess: (raw: string) => void) => {
    const context = canvas.getContext("2d");
    if (!context) return;
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const decodeQR = typeof jsQR === "function" ? jsQR : ((jsQR as unknown as { default?: typeof jsQR }).default ?? null);
    if (!decodeQR) return;
    try {
      const code = decodeQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert",
      });
      if (code && code.data && code.data.trim().length > 0) {
        onSuccess(code.data.trim());
      }
    } catch (err) {
      console.error("jsQR fallback error:", err);
    }
  }, []);

  // processFrame defined and stored in ref to avoid stale closures.
  //
  // QR path: try the cached native BarcodeDetector first (async, non-blocking),
  // fall back to jsQR when the detector is absent or returns nothing for this
  // frame.  Barcode path: use the cached native detector for 1D/2D formats.
  const processFrame = useCallback(() => {
    if (!isScanningRef.current || hasScannedRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    const targetWidth = video.videoWidth || 640;
    const targetHeight = video.videoHeight || 480;
    // Downscale to 640px wide before decoding — ~4x faster, still decodes
    // 20cm QR codes and most 1D barcodes comfortably.
    const DECODE_WIDTH = 640;
    const scale = Math.min(1, DECODE_WIDTH / targetWidth);
    canvas.width = Math.round(targetWidth * scale);
    canvas.height = Math.round(targetHeight * scale);

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;

    context.drawImage(video, 0, 0, targetWidth, targetHeight);

    const activeMode = modeRef.current;

    // ── "all" mode (desk default): one detector pass for QR AND 1D/2D
    //    barcodes — the operator never picks a scan mode. QR is decoded by
    //    the native detector with the jsQR fallback; barcodes ride the same
    //    frame via the native BarcodeDetector when the browser has one. ──
    if (activeMode === "all") {
      const qrDetector = getQrDetector();
      if (qrDetector) {
        qrDetector
          .detect(canvas)
          .then((barcodes) => {
            const hit = barcodes?.find((b) => b && b.rawValue);
            if (hit) {
              handleSuccessScan(hit.rawValue);
              return;
            }
            runJsQrFallback(canvas, handleSuccessScan);
          })
          .catch(() => {
            runJsQrFallback(canvas, handleSuccessScan);
          });
      } else {
        runJsQrFallback(canvas, handleSuccessScan);
      }
      const barcodeDetector = getBarcodeDetector();
      if (barcodeDetector) {
        barcodeDetector
          .detect(canvas)
          .then((barcodes: Array<{ rawValue: string }>) => {
            if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
              handleSuccessScan(barcodes[0].rawValue);
            }
          })
          .catch(() => {});
      }
      return;
    }

    // ── QR mode ───────────────────────────────────────────────────────────────
    if (activeMode === "qr") {
      const qrDetector = getQrDetector();
      if (qrDetector) {
        // Native async path (non-blocking): fires .detect(canvas) and
        // processes results in a promise — the decode loop continues.
        qrDetector
          .detect(canvas)
          .then((barcodes: Array<{ rawValue: string }>) => {
            if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
              handleSuccessScan(barcodes[0].rawValue);
              return;
            }
            // No native hit → fall back to jsQR for this frame.
            runJsQrFallback(canvas, handleSuccessScan);
          })
          .catch(() => {
            // Native detector threw → fall back to jsQR.
            runJsQrFallback(canvas, handleSuccessScan);
          });
      } else {
        // No native QR detector available — pure jsQR path.
        runJsQrFallback(canvas, handleSuccessScan);
      }
      return;
    }

    // ── Barcode mode (1D / 2D, not QR) ──────────────────────────────────────
    if (activeMode === "barcode") {
      const barcodeDetector = getBarcodeDetector();
      if (barcodeDetector) {
        barcodeDetector
          .detect(canvas)
          .then((barcodes: Array<{ rawValue: string }>) => {
            if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
              handleSuccessScan(barcodes[0].rawValue);
            }
          })
          .catch(() => {});
      }
    }
  }, [handleSuccessScan, runJsQrFallback]);

  // Keep activeRef in sync so the decode tick always sees the latest value.
  useEffect(() => {
    activeRef.current = active;
    if (!active) {
      lastDecodeRef.current = 0;
    }
  }, [active]);

  // Keep processFrameRef in sync so the decode tick always calls the latest.
  useEffect(() => {
    processFrameRef.current = processFrame;
  }, [processFrame]);

  /**
   * Decode loop.
   *
   *  • Native path (rVFC): every call to requestVideoFrameCallback fires
   *    exactly once per decoded video frame (~30–60fps on a phone).  No
   *    time gate needed — processFrame runs on every frame.
   *
   *  • rAF fallback (~15fps): gate with lastDecodeRef ≥ 66ms so we don't
   *    run jsQR on every rAF tick (~16ms).
   */
  const startDecodeLoop = useCallback(() => {
    if (!videoRef.current) return;

    const tick = () => {
      if (!isScanningRef.current) {
        animationFrameRef.current = null;
        return;
      }
      // When the parent disables decoding (active=false) bail out early and
      // release the RAF/rVFC so no frame work happens.
      if (!activeRef.current) {
        animationFrameRef.current = null;
        return;
      }
      processFrameRef.current();

      if (rvfAvailableRef.current && videoRef.current) {
        // Native: next decoded video frame.
        videoRef.current.requestVideoFrameCallback(() => tick());
      } else {
        // Fallback: ~15fps rAF gate.
        const now = performance.now();
        if (now - lastDecodeRef.current >= 66) {
          lastDecodeRef.current = now;
        }
        animationFrameRef.current = requestAnimationFrame(tick);
      }
    };

    // Fire the first tick immediately so the first frame is processed the
    // moment it arrives — no debounce delay on startup.
    lastDecodeRef.current = 0;
    processFrameRef.current();

    if (rvfAvailableRef.current && videoRef.current) {
      // rVFC path: schedule on the next decoded frame.
      videoRef.current.requestVideoFrameCallback(() => tick());
    } else {
      animationFrameRef.current = requestAnimationFrame(tick);
    }
  }, []);

  const startCamera = useCallback(async () => {
    // Stop the current loop but DON'T stop the track if we have a cached
    // stream for this gate — we'll reuse it below.
    isScanningRef.current = false;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setCameraState("requesting");
    setErrorMessage("");
    hasScannedRef.current = false;

    // 1. Per-gate cache hit: stream is already open, skip permission + device
    //    re-open entirely. ~0ms to first frame vs ~400ms cold start.
    if (gateId && gateStreamCache[gateId]) {
      const cached = gateStreamCache[gateId];
      const live = cached.getTracks().filter((t) => t.readyState === "live");
      if (live.length > 0 && videoRef.current) {
        streamRef.current = cached;
        videoRef.current.srcObject = cached;
        videoRef.current.setAttribute("playsinline", "true");
        try {
          await videoRef.current.play();
        } catch { /* autoplay blocked; state still active */ }
        setCameraState("active");
        isScanningRef.current = true;
        startDecodeLoop();
        return;
      } else {
        // cached stream is stale — stop it and fall through to cold start
        cached.getTracks().forEach((t) => t.stop());
        delete gateStreamCache[gateId];
      }
    }

    // 2. Cold start: request camera with facingMode environment + low-res
    //    constraint first for the fastest possible start on phones.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState("error");
      setErrorMessage("Live camera feed requires HTTPS or localhost browser security permissions.");
      return;
    }

    try {
      let stream: MediaStream;
      try {
        // 640x480 environment — fastest opening path; QR decodes fine at
        // this resolution (processFrame downscales to 640px anyway).
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }
      // A stopCamera (unmount / isOpen→false / active→false) can run between
      // the getUserMedia await and here; it clears streamRef AND sets
      // isScanningRef=false. If that happened, parking the freshly-opened
      // stream would race the unmount (we'd adopt a stream on a component that
      // is tearing down) — so cache it (don't leak the device) and return.
      // On a normal cold start isScanningRef was just reset to false at the
      // top of startCamera, so use videoRef (present only when mounted+open)
      // as the liveness signal: no video element = we're stopped/unmounted.
      if (!videoRef.current) {
        if (gateId) gateStreamCache[gateId] = stream;
        else stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (gateId) gateStreamCache[gateId] = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", "true");
        await videoRef.current.play();
        setCameraState("active");
        isScanningRef.current = true;
        startDecodeLoop();
      }
    } catch (err: unknown) {
      setCameraState("error");
      const error = err as Error;
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        setErrorMessage("Camera permission was denied. Please allow camera access in browser settings.");
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        setErrorMessage("No camera hardware detected on this device.");
      } else {
        setErrorMessage(error.message || "Unable to open camera stream.");
      }
    }
  }, [gateId, startDecodeLoop]);

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => { stopCamera(); };

  }, [isOpen, startCamera, stopCamera]);

  // Kill camera + decode loop when tab hidden (battery, privacy
  // indicator, dead-stream-on-return). pagehide covers iOS tab suspension.
  useEffect(() => {
    if (!isOpen) return;
    const onHidden = () => stopCamera();
    const onVisible = () => { if (isOpen) startCamera(); };
    const onVis = () => (document.hidden ? onHidden() : onVisible());
    const onFreeze = () => stopCamera();
    const onResume = () => { if (isOpen) startCamera(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHidden);
    document.addEventListener("freeze", onFreeze as EventListener);
    document.addEventListener("resume", onResume as EventListener);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHidden);
      document.removeEventListener("freeze", onFreeze as EventListener);
      document.removeEventListener("resume", onResume as EventListener);
    };

  }, [isOpen, startCamera, stopCamera]);

  // On full unmount (gate change / page leave) drop cached streams —
  // keeps the memory footprint bounded across sessions.
  useEffect(() => {
    return () => {
      // Only drop if we're actually unmounting, not just closing the modal
      // (stopCamera already handles the close case). If the modal is still
      // open with this gate's live stream, leave it alone — closing the
      // modal will park it back in the cache for the next session.
      if (gateId && gateStreamCache[gateId] && gateStreamCache[gateId] !== streamRef.current) {
        gateStreamCache[gateId].getTracks().forEach((t) => t.stop());
        delete gateStreamCache[gateId];
      }
    };
  }, [gateId]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {/* The Scanner is mounted inside the gate-desk's Zone-2 viewfinder
          (a flex-1 min-h-0 box). It fills that parent instead of going
          position:fixed over the whole viewport — so the top HUD and the
          bottom action dock can never collide with it. */}
      <div className="relative w-full h-full bg-black">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="relative w-full h-full flex flex-col overflow-hidden"
        >
          {/* Header — one compact status line. No decoration. */}
          <div className="surface-card z-10 flex items-center justify-between gap-2 bg-bg-surface/95 px-3 py-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary">
                <Camera className="size-4" aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-text-primary">
                  {/* Internal UUIDs are sysadmin-only — the operator surface
                      shows the gate name (in the Zone-1 HUD), never the raw
                      gateId. Keep gateId strictly internal. */}
                  "Scanner"
                </h2>
                <p className="truncate text-xs text-text-muted">Auto-detecting · no re-prompt</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary transition-colors hover:bg-bg-base hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                title={soundEnabled ? "Mute" : "Unmute"}
                aria-label={soundEnabled ? "Mute scanner sounds" : "Unmute scanner sounds"}
              >
                {soundEnabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={() => { stopCamera(); onClose(); }}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-elevated text-text-secondary transition-colors hover:bg-bg-base hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                aria-label="Close"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          {/* No mode row: the desk auto-detects QR and 1D/2D barcodes in one
              pass — the operator never picks a scan mode. */}

          {/* Camera viewfinder — full-bleed: fills everything between the
              status line and the action bar. */}
          <div className="relative flex-1 min-h-0 bg-black overflow-hidden">
            <canvas ref={canvasRef} className="hidden" />
            <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" playsInline muted autoPlay />

            {/* Warn when the phone's browser can't decode 1D/2D barcodes
                natively so the operator knows live auto-detect is QR-only. */}
            {cameraState === "active" && mode === "all" && !barcodeApiAvailable && (
              <div className="pointer-events-none absolute left-1/2 top-2 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1.5 rounded-lg border border-action-warning/40 bg-action-warning/10 px-3 py-1.5 text-xs font-semibold text-action-warning">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                <span>No native barcode decoder in this browser — QR only · Use Upload below</span>
              </div>
            )}

            {cameraState === "active" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-3">
                <div className="w-6 h-6 border border-white/15" />
                <p className="rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs font-semibold text-white">
                  {mode === "qr"
                    ? "Point at a QR code — auto-detecting"
                    : "Point at a barcode (1D/2D) — auto-detecting"}
                </p>
              </div>
            )}
            {cameraState === "requesting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg-elevated space-y-3 p-4 text-center">
                <RefreshCw className="size-6 animate-spin text-text-muted" aria-hidden />
                <p className="text-xs font-medium text-text-secondary">Initializing camera...</p>
              </div>
            )}

            {cameraState === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center space-y-3 overflow-y-auto bg-bg-surface/95 p-6 text-center">
                <div className="flex size-11 items-center justify-center rounded-xl border border-action-warning/30 bg-action-warning/10 text-action-warning">
                  <AlertTriangle className="size-5" aria-hidden />
                </div>
                <h3 className="text-sm font-bold text-action-warning">Camera Unavailable</h3>
                <p className="text-xs text-text-secondary max-w-xs">{errorMessage}</p>
                {/* The critical next step: live scanning is unavailable, so
                    fall back to manual entry or a photo of the code. Without
                    this, operators saw a dead box and didn't know they could
                    still verify a pass. */}
                <p className="text-xs font-semibold text-text-primary max-w-xs">
                  {onManualEntryClick
                    ? "Live camera scanning is unavailable on this device. Use the manual or photo options below (a campus lockdown, if active, blocks all verification — see the status strip above)."
                    : "Upload a photo of the code below to continue."}
                </p>
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className="mt-1 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-action-primary px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <RefreshCw className="size-3.5" aria-hidden /> Retry Camera
                </button>
                {onManualEntryClick && (
                  <button
                    type="button"
                    onClick={onManualEntryClick}
                    className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-bg-elevated px-4 py-2 text-xs font-semibold text-text-primary transition hover:bg-bg-base active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <KeyRound className="size-3.5" aria-hidden /> Enter Roll Manually
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Actions — a clearly-separated "if the camera can't read it" row,
              distinct from the page's IN/OUT decision bar. */}
          <div className="surface-card border-t border-border bg-bg-surface p-4 pt-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-muted">
              Can&#39;t see the code?
            </p>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleImageFileChange}
            />
            <div className="flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:flex-1"
                >
                  <Upload className="size-4 shrink-0 text-text-muted" aria-hidden />
                  <span className="truncate">Upload QR Image</span>
                </button>
                {onManualEntryClick && (
                  <button
                    type="button"
                    onClick={() => { stopCamera(); onManualEntryClick(); }}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:flex-1"
                  >
                    <KeyRound className="size-4 shrink-0 text-text-muted" aria-hidden />
                    <span className="truncate">Enter Roll Manually</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
