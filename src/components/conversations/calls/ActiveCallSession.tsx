import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  PhoneOff,
  Mic,
  MicOff,
  AlertCircle,
  RotateCw,
  Volume2,
  Loader2,
} from 'lucide-react';
import { TchatCall } from '../../../domains/calls/types';
import {
  WebRTCCallManager,
  WebRTCConnectionStatus,
  WebRTCStateChange,
} from '../../../domains/calls/webrtcService';
import { endCallSession } from '../../../domains/calls/callsService';

interface ActiveCallSessionProps {
  call: TchatCall;
  currentUserId: string;
  partnerName: string;
  onCallUpdated: () => void;
  onOpenConversation?: () => void;
}

export const ActiveCallSession: React.FC<ActiveCallSessionProps> = ({
  call,
  currentUserId,
  partnerName,
  onCallUpdated,
  onOpenConversation,
}) => {
  const [webrtcStatus, setWebrtcStatus] = useState<WebRTCConnectionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [isEnding, setIsEnding] = useState<boolean>(false);

  const managerRef = useRef<WebRTCCallManager | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isInitiator = call.initiator_id === currentUserId;

  const onCallUpdatedRef = useRef(onCallUpdated);
  useEffect(() => {
    onCallUpdatedRef.current = onCallUpdated;
  }, [onCallUpdated]);

  const handleStateChange = useCallback((state: WebRTCStateChange) => {
    console.info(`[ActiveCallSession] WebRTC state change: ${state.status}`, state.errorMessage || '');
    setWebrtcStatus(state.status);
    setIsMuted(!!state.isMuted);

    if (state.errorMessage) {
      setErrorMessage(state.errorMessage);
    }

    if (state.status === 'connected') {
      setErrorMessage(null);
    }

    if (state.status === 'ended') {
      onCallUpdatedRef.current();
    }
  }, []);

  const handleRemoteStream = useCallback((stream: MediaStream) => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.play().catch((err) => {
        console.warn('[ActiveCallSession] Audio autoplay prevented:', err);
      });
    }
  }, []);

  const startCall = useCallback(() => {
    if (managerRef.current) {
      managerRef.current.cleanup();
      managerRef.current = null;
    }

    setErrorMessage(null);
    setWebrtcStatus('connecting');

    const manager = new WebRTCCallManager({
      callId: call.id,
      currentUserId,
      isInitiator,
      onStateChange: handleStateChange,
      onRemoteStream: handleRemoteStream,
    });

    managerRef.current = manager;
    manager.start();
  }, [call.id, currentUserId, isInitiator, handleStateChange, handleRemoteStream]);

  // Depend strictly on call.id so status transitions never tear down the live RTCPeerConnection
  useEffect(() => {
    if (call.status === 'accepted' || call.status === 'connecting' || call.status === 'connected') {
      if (!managerRef.current) {
        startCall();
      }
    }

    return () => {
      if (managerRef.current) {
        managerRef.current.cleanup();
        managerRef.current = null;
      }
    };
  }, [call.id, startCall]);

  useEffect(() => {
    if (webrtcStatus === 'connected') {
      const interval = setInterval(() => {
        setDurationSeconds((prev) => prev + 1);
      }, 1000);
      durationTimerRef.current = interval;
      return () => clearInterval(interval);
    } else {
      setDurationSeconds(0);
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
      }
    }
  }, [webrtcStatus]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (managerRef.current) {
        managerRef.current.cleanup();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const handleToggleMute = () => {
    if (managerRef.current) {
      const muted = managerRef.current.toggleMute();
      setIsMuted(muted);
    }
  };

  const handleEndCall = async () => {
    setIsEnding(true);
    try {
      if (managerRef.current) {
        await managerRef.current.endCall();
        managerRef.current = null;
      } else {
        await endCallSession(call.id);
      }
      onCallUpdated();
    } catch (err: unknown) {
      console.error('[ActiveCallSession] Failed to end call:', err);
    } finally {
      setIsEnding(false);
    }
  };

  const formatDuration = (totalSeconds: number): string => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const statusText =
    webrtcStatus === 'connected'
      ? formatDuration(durationSeconds)
      : webrtcStatus === 'requesting_permissions'
      ? 'Allow mic...'
      : webrtcStatus === 'failed'
      ? 'Connection failed'
      : 'Connecting...';

  return (
    <div
      id={`active-call-session-${call.id}`}
      className="mx-3 mt-2 mb-1 px-3 py-2.5 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_6px_24px_rgba(0,0,0,0.08)] z-40 shrink-0 animate-in fade-in duration-150"
    >
      {/* Hidden audio element stays mounted at AppShell level across navigation */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onOpenConversation}
          disabled={!onOpenConversation}
          className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
            onOpenConversation ? 'cursor-pointer active:opacity-75' : 'cursor-default'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              webrtcStatus === 'connected'
                ? 'bg-emerald-500 text-white'
                : webrtcStatus === 'failed'
                ? 'bg-red-50 text-[#FF3B30]'
                : 'bg-[#007AFF]/10 text-[#007AFF]'
            }`}
          >
            {webrtcStatus === 'connected' ? (
              <Volume2 className="w-4 h-4" />
            ) : webrtcStatus === 'failed' ? (
              <AlertCircle className="w-4 h-4" />
            ) : (
              <Loader2 className="w-4 h-4 animate-spin" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-neutral-900 truncate">
                {partnerName}
              </span>
              <span
                className={`text-[12px] font-medium tabular-nums shrink-0 ${
                  webrtcStatus === 'connected'
                    ? 'text-emerald-600'
                    : webrtcStatus === 'failed'
                    ? 'text-[#FF3B30]'
                    : 'text-neutral-500'
                }`}
              >
                {statusText}
              </span>
            </div>
            {errorMessage && (
              <p className="text-[11.5px] text-[#FF3B30] truncate mt-0.5">
                {errorMessage}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {webrtcStatus === 'connected' && (
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                isMuted
                  ? 'bg-red-50 text-[#FF3B30] ring-[0.5px] ring-red-200'
                  : 'bg-neutral-100 hover:bg-neutral-200/80 text-neutral-800'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          {webrtcStatus === 'failed' && (
            <button
              type="button"
              onClick={startCall}
              aria-label="Retry call"
              className="h-9 px-3 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-800 text-[12.5px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleEndCall}
            disabled={isEnding}
            aria-label="End call"
            className="h-9 px-3.5 rounded-full bg-[#FF3B30] hover:bg-red-600 text-white text-[13px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>End</span>
          </button>
        </div>
      </div>
    </div>
  );
};
