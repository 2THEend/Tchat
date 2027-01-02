import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, RefreshCw, RotateCcw, Upload, X } from 'lucide-react';

interface InAppCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  initialFacingMode?: 'user' | 'environment';
}

/**
 * Calm, full-screen in-app camera capture modal.
 * - Stops the active video track BEFORE acquiring the opposite camera so
 *   front/back flip works reliably on Android & iOS hardware.
 * - Provides a graceful native camera file-input fallback if getUserMedia
 *   is blocked or unavailable.
 */
export const InAppCameraModal: React.FC<InAppCameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  initialFacingMode = 'environment',
}) => {
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(initialFacingMode);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const requestIdRef = useRef(0);

  const stopStream = useCallback(() => {
    const active = streamRef.current;
    if (active) {
      active.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment', waitForHardwareRelease = false) => {
      const reqId = ++requestIdRef.current;
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError('Live camera is unavailable here. Use your device camera below.');
        setIsStarting(false);
        setIsSwitching(false);
        return;
      }

      setCameraError(null);
      setIsStarting(true);

      if (waitForHardwareRelease) {
        await new Promise((r) => window.setTimeout(r, 110));
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
        });

        if (reqId !== requestIdRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (reqId !== requestIdRef.current) return;
        setCameraError('Camera access was blocked or unavailable. You can still open your device camera.');
      } finally {
        if (reqId === requestIdRef.current) {
          setIsStarting(false);
          setIsSwitching(false);
        }
      }
    },
    [stopStream]
  );

  // Start / teardown on open
  useEffect(() => {
    if (!isOpen) {
      requestIdRef.current += 1;
      stopStream();
      setCapturedBlob(null);
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
        setCapturedPreviewUrl(null);
      }
      setCameraError(null);
      return;
    }

    setFacingMode(initialFacingMode);
    setCapturedBlob(null);
    void startCamera(initialFacingMode, false);

    return () => {
      requestIdRef.current += 1;
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialFacingMode]);

  useEffect(() => {
    return () => {
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
    };
  }, [capturedPreviewUrl]);

  if (!isOpen) return null;

  const handleFlipCamera = () => {
    if (isSwitching || isStarting || capturedBlob) return;
    const nextMode: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    setIsSwitching(true);
    void startCamera(nextMode, true);
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1080;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopStream();
        if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
        setCapturedBlob(blob);
        setCapturedPreviewUrl(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.92
    );
  };

  const handleRetake = () => {
    if (capturedPreviewUrl) {
      URL.revokeObjectURL(capturedPreviewUrl);
      setCapturedPreviewUrl(null);
    }
    setCapturedBlob(null);
    void startCamera(facingMode, true);
  };

  const handleUsePhoto = () => {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `tchat-photo-${Date.now()}.jpg`, {
      type: 'image/jpeg',
    });
    onCapture(file);
    onClose();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onCapture(file);
    onClose();
  };

  const modal = (
    <div
      id="in-app-camera-modal"
      className="fixed inset-0 z-[120] bg-black text-white flex flex-col select-none animate-in fade-in duration-150"
    >
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFallbackFile}
        className="hidden"
      />

      {/* Top Controls */}
      <header className="shrink-0 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-3 z-10">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <span className="text-[14px] font-semibold text-white/85">
          {capturedBlob ? 'Preview' : 'Camera'}
        </span>

        {!capturedBlob && !cameraError ? (
          <button
            type="button"
            onClick={handleFlipCamera}
            disabled={isSwitching || isStarting}
            aria-label="Flip camera"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white disabled:opacity-45 active:scale-95 transition-transform cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSwitching ? 'animate-spin' : ''}`} />
          </button>
        ) : (
          <div className="w-10" />
        )}
      </header>

      {/* Live Viewfinder / Preview */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden">
        {capturedPreviewUrl ? (
          <img
            src={capturedPreviewUrl}
            alt="Captured preview"
            className="w-full h-full object-contain"
          />
        ) : cameraError ? (
          <div className="max-w-xs px-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto text-white/75">
              <Camera className="w-7 h-7" />
            </div>
            <p className="text-[14px] text-white/80 leading-relaxed">{cameraError}</p>
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="h-11 px-5 rounded-full bg-[#007AFF] text-white text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
            >
              <Upload className="w-4 h-4" />
              <span>Open device camera</span>
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
        )}

        {isStarting && !cameraError && !capturedBlob && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}
      </div>

      {/* Bottom Shutter / Confirm Bar */}
      <footer className="shrink-0 px-6 pt-5 pb-[max(2rem,env(safe-area-inset-bottom,0px))] flex items-center justify-center gap-5 bg-black">
        {capturedBlob ? (
          <>
            <button
              type="button"
              onClick={handleRetake}
              className="h-12 px-5 rounded-full bg-white/14 hover:bg-white/22 text-white text-[15px] font-medium inline-flex items-center gap-2 active:scale-95 transition-transform cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retake</span>
            </button>
            <button
              type="button"
              onClick={handleUsePhoto}
              className="h-12 px-6 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[15px] font-semibold inline-flex items-center gap-2 active:scale-95 transition-transform cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Use photo</span>
            </button>
          </>
        ) : !cameraError ? (
          <button
            type="button"
            onClick={handleSnapPhoto}
            disabled={isStarting || isSwitching}
            aria-label="Take photo"
            className="w-[74px] h-[74px] rounded-full border-[4px] border-white p-1 flex items-center justify-center disabled:opacity-45 active:scale-92 transition-transform cursor-pointer"
          >
            <span className="w-full h-full rounded-full bg-white block" />
          </button>
        ) : null}
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
