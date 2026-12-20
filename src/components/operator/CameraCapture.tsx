"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Circle, X } from "lucide-react";

interface CameraCaptureProps {
  onCapture: (file: File, dataUrl: string) => void;
  onCancel?: () => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}

export function CameraCapture({
  onCapture,
  onCancel,
  disabled = false,
  label = "Take photo",
  className,
}: CameraCaptureProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const openCamera = async () => {
    setError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: 1280, height: 720 },
      });
      setStream(mediaStream);
      setIsOpen(true);
    } catch (err) {
      setError("Camera access denied or camera unavailable");
    }
  };

  const closeCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    setStream(null);
    setIsOpen(false);
    setError(null);
  }, [stream]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `visitor-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        onCapture(file, dataUrl);
        closeCamera();
      },
      "image/jpeg",
      0.85,
    );
  }, [onCapture, closeCamera]);

  return (
    <>
      <button
        onClick={openCamera}
        disabled={disabled || isOpen}
        className={`inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-input bg-bg-input px-3 text-sm focus:outline-none focus:ring-1 focus:ring-action-primary disabled:opacity-50 disabled:pointer-events-none ${className ?? ""}`}
      >
        <Camera size={16} /> {label}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 flex flex-col items-center justify-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCamera();
          }}
        >
          <div className="relative w-full max-w-md max-h-[80vh] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover rounded-lg"
            />
            <canvas ref={canvasRef} className="hidden" />

            <button
              onClick={capturePhoto}
              className="absolute bottom-8 w-16 h-16 rounded-full bg-action-primary text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <Circle size={34} stroke="white" strokeWidth={3} fill="none" />
            </button>
          </div>

          <div className="absolute top-4 right-4">
            <button
              onClick={closeCamera}
              className="w-10 h-10 rounded-full bg-red-500/90 text-white flex items-center justify-center hover:bg-red-600"
            >
              <X size={20} stroke="white" strokeWidth={3} />
            </button>
          </div>

          {error && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-red-500/90 text-white text-sm">
              {error}
            </div>
          )}
        </div>
      )}
    </>
  );
}
