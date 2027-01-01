import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  AlertCircle,
  RotateCw,
  Volume2,
  VolumeX,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import { TchatCall, CALL_PRESET_LABELS, CallPresetReason } from '../../../domains/calls/types';
import {
  WebRTCCallManager,
  WebRTCConnectionStatus,
  WebRTCStateChange,
} from '../../../domains/calls/webrtcService';
import { endCallSession } from '../../../domains/calls/callsService';
import {
  publishActiveCallUI,
  resetActiveCallUI,
  formatCallDuration,
} from '../../../domains/calls/activeCallUi';
import { getFeedInitials } from '../../../domains/feed/validation';

interface ActiveCallSessionProps {
  call: TchatCall;
  currentUserId: string;
  partnerName: string;
  partnerAvatarUrl?: string | null;
  isViewingCallConversation?: boolean;
  onCallUpdated: () => void;
  onOpenConversation?: () => void;
}

function resolveCallReason(call: TchatCall): string | null {
  if (call.custom_reason && call.custom_reason.trim()) {
    return call.custom_reason.trim();
  }
  if (call.preset_reason && call.preset_reason in CALL_PRESET_LABELS) {
    return CALL_PRESET_LABELS[call.preset_reason as CallPresetReason];
  }
  return null;
}

export const ActiveCallSession: React.FC<ActiveCallSessionProps> = ({
  call,
  currentUserId,
  partnerName,
  partnerAvatarUrl = null,
  isViewingCallConversation = false,
  onCallUpdated,
  onOpenConversation,
}) => {
  const [webrtcStatus, setWebrtcStatus] = useState<WebRTCConnectionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState<boolean>(false);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isControlsOpen, setIsControlsOpen] = useState<boolean>(false);

  const managerRef = useRef<WebRTCCallManager | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isInitiator = call.initiator_id === currentUserId;
  const callReason = resolveCallReason(call);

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
      setIsControlsOpen(false);
      onCallUpdatedRef.current();
    }
  }, []);

  const handleRemoteStream = useCallback((stream: MediaStream) => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.muted = false;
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

  // Close controls sheet on Escape
  useEffect(() => {
    if (!isControlsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsControlsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isControlsOpen]);

  const handleToggleMute = useCallback(() => {
    if (managerRef.current) {
      const muted = managerRef.current.toggleMute();
      setIsMuted(muted);
    }
  }, []);

  const handleToggleSpeakerMute = useCallback(() => {
    setIsSpeakerMuted((prev) => {
      const next = !prev;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = next;
      }
      return next;
    });
  }, []);

  const handleEndCall = useCallback(async () => {
    setIsEnding(true);
    try {
      if (managerRef.current) {
        await managerRef.current.endCall();
        managerRef.current = null;
      } else {
        await endCallSession(call.id);
      }
      setIsControlsOpen(false);
      onCallUpdated();
    } catch (err: unknown) {
      console.error('[ActiveCallSession] Failed to end call:', err);
    } finally {
      setIsEnding(false);
    }
  }, [call.id, onCallUpdated]);

  const openControls = useCallback(() => setIsControlsOpen(true), []);
  const closeControls = useCallback(() => setIsControlsOpen(false), []);

  // Publish live state + actions so ConversationHeader expands smoothly with zero layout shift
  useEffect(() => {
    publishActiveCallUI(
      {
        isActive: true,
        callId: call.id,
        conversationId: call.conversation_id,
        partnerName,
        partnerAvatarUrl,
        callReason,
        webrtcStatus,
        errorMessage,
        durationSeconds,
        isMuted,
        isSpeakerMuted,
        isEnding,
        isControlsOpen,
      },
      {
        openControls,
        closeControls,
        toggleMute: handleToggleMute,
        toggleSpeakerMute: handleToggleSpeakerMute,
        retry: startCall,
        endCall: handleEndCall,
      }
    );
  }, [
    call.id,
    call.conversation_id,
    partnerName,
    partnerAvatarUrl,
    callReason,
    webrtcStatus,
    errorMessage,
    durationSeconds,
    isMuted,
    isSpeakerMuted,
    isEnding,
    isControlsOpen,
    openControls,
    closeControls,
    handleToggleMute,
    handleToggleSpeakerMute,
    startCall,
    handleEndCall,
  ]);

  useEffect(() => {
    return () => {
      resetActiveCallUI();
    };
  }, []);

  const formattedTime = formatCallDuration(durationSeconds);
  const statusLabel =
    webrtcStatus === 'connected'
      ? formattedTime
      : webrtcStatus === 'requesting_permissions'
      ? 'Allow mic...'
      : webrtcStatus === 'failed'
      ? 'Connection failed'
      : 'Connecting...';

  const pillShortLabel =
    webrtcStatus === 'connected'
      ? formattedTime
      : webrtcStatus === 'requesting_permissions'
      ? 'Allow mic'
      : webrtcStatus === 'failed'
      ? 'Retry'
      : 'Calling';

  const pillToneClass =
    webrtcStatus === 'connected'
      ? 'bg-[#34C759] text-white shadow-[0_6px_18px_rgba(52,199,89,0.32)]'
      : webrtcStatus === 'failed'
      ? 'bg-[#FF3B30] text-white shadow-[0_6px_18px_rgba(255,59,48,0.3)]'
      : 'bg-[#007AFF] text-white shadow-[0_6px_18px_rgba(0,122,255,0.3)]';

  const initials = getFeedInitials(partnerName, partnerName);

  return (
    <>
      {/* Hidden audio element stays mounted at AppShell level across navigation */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Compact floating rounded pill ONLY when outside the active call's 1:1 chat */}
      {!isViewingCallConversation && (
        <div
          id={`active-call-session-${call.id}`}
          className="fixed left-0 right-0 top-[calc(max(0.75rem,env(safe-area-inset-top,0px))+3.1rem)] z-[60] flex justify-center px-4 pointer-events-none"
        >
          <button
            type="button"
            id="btn-floating-call-pill"
            onClick={() => setIsControlsOpen(true)}
            aria-label={`Open call controls for ${partnerName}, ${statusLabel}`}
            className={`pointer-events-auto h-9 px-3.5 rounded-full inline-flex items-center gap-2 text-[13px] font-semibold transition-all cursor-pointer active:scale-95 animate-in fade-in zoom-in-95 duration-150 ${pillToneClass}`}
          >
            {webrtcStatus === 'connected' ? (
              <Phone className="w-3.5 h-3.5 fill-current shrink-0" />
            ) : webrtcStatus === 'failed' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            )}
            <span className="max-w-[120px] truncate">{partnerName}</span>
            <span className="tabular-nums opacity-95">{pillShortLabel}</span>
            {isMuted && webrtcStatus === 'connected' && (
              <MicOff className="w-3.5 h-3.5 opacity-90 shrink-0" />
            )}
          </button>
        </div>
      )}

      {/* Portaled Call Controls Sheet */}
      {isControlsOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="active-call-controls-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Call with ${partnerName}`}
            className="fixed inset-0 z-[120] bg-black/30 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setIsControlsOpen(false)}
          >
            <div
              className="w-full max-w-sm space-y-2.5 pb-[env(safe-area-inset-bottom,0px)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                id="active-call-controls-card"
                className="rounded-[26px] bg-white/95 backdrop-blur-2xl ring-[0.5px] ring-black/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.2)] p-5 space-y-5"
              >
                {/* Peer identity & live duration */}
                <div className="flex items-center gap-3.5">
                  <div className="relative w-14 h-14 rounded-2xl bg-neutral-200/80 ring-[0.5px] ring-black/[0.06] overflow-hidden shrink-0 flex items-center justify-center text-[17px] font-semibold text-neutral-700">
                    {partnerAvatarUrl ? (
                      <img
                        src={partnerAvatarUrl}
                        alt={partnerName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                    <span
                      className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                        webrtcStatus === 'connected'
                          ? 'bg-[#34C759]'
                          : webrtcStatus === 'failed'
                          ? 'bg-[#FF3B30]'
                          : 'bg-[#007AFF] animate-pulse'
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="text-[18px] font-semibold tracking-tight text-neutral-900 truncate leading-tight">
                      {partnerName}
                    </h2>
                    <p
                      className={`text-[14px] font-medium tabular-nums mt-0.5 ${
                        webrtcStatus === 'connected'
                          ? 'text-[#248A3D]'
                          : webrtcStatus === 'failed'
                          ? 'text-[#FF3B30]'
                          : 'text-[#007AFF]'
                      }`}
                    >
                      {statusLabel}
                    </p>
                    {callReason && (
                      <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
                        {callReason}
                      </p>
                    )}
                  </div>
                </div>

                {errorMessage && (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200/70 text-[12.5px] text-[#FF3B30] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="flex-1 leading-snug">{errorMessage}</span>
                  </div>
                )}

                {/* Real, working call controls */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    id="btn-call-control-mute"
                    onClick={handleToggleMute}
                    disabled={webrtcStatus !== 'connected'}
                    className={`py-3.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[12px] font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-default ${
                      isMuted
                        ? 'bg-neutral-900 text-white'
                        : 'bg-neutral-100 hover:bg-neutral-200/75 text-neutral-900'
                    }`}
                  >
                    {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    id="btn-call-control-audio"
                    onClick={handleToggleSpeakerMute}
                    disabled={webrtcStatus !== 'connected'}
                    className={`py-3.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[12px] font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-default ${
                      isSpeakerMuted
                        ? 'bg-neutral-900 text-white'
                        : 'bg-neutral-100 hover:bg-neutral-200/75 text-neutral-900'
                    }`}
                  >
                    {isSpeakerMuted ? (
                      <VolumeX className="w-5 h-5" />
                    ) : (
                      <Volume2 className="w-5 h-5" />
                    )}
                    <span>{isSpeakerMuted ? 'Sound off' : 'Sound'}</span>
                  </button>

                  {webrtcStatus === 'failed' ? (
                    <button
                      type="button"
                      id="btn-call-control-retry"
                      onClick={startCall}
                      className="py-3.5 px-2 rounded-2xl bg-[#007AFF]/10 hover:bg-[#007AFF]/15 text-[#007AFF] flex flex-col items-center justify-center gap-1.5 text-[12px] font-medium transition-all cursor-pointer active:scale-95"
                    >
                      <RotateCw className="w-5 h-5" />
                      <span>Retry</span>
                    </button>
                  ) : onOpenConversation && !isViewingCallConversation ? (
                    <button
                      type="button"
                      id="btn-call-control-open-chat"
                      onClick={() => {
                        setIsControlsOpen(false);
                        onOpenConversation();
                      }}
                      className="py-3.5 px-2 rounded-2xl bg-neutral-100 hover:bg-neutral-200/75 text-neutral-900 flex flex-col items-center justify-center gap-1.5 text-[12px] font-medium transition-all cursor-pointer active:scale-95"
                    >
                      <MessageSquare className="w-5 h-5" />
                      <span>Chat</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="btn-call-control-end-inline"
                      onClick={handleEndCall}
                      disabled={isEnding}
                      className="py-3.5 px-2 rounded-2xl bg-[#FF3B30] hover:bg-red-600 text-white flex flex-col items-center justify-center gap-1.5 text-[12px] font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      <PhoneOff className="w-5 h-5" />
                      <span>{isEnding ? 'Ending' : 'End'}</span>
                    </button>
                  )}
                </div>

                {/* Full-width End button when the 3rd grid slot is Chat or Retry */}
                {(webrtcStatus === 'failed' || (onOpenConversation && !isViewingCallConversation)) && (
                  <button
                    type="button"
                    id="btn-call-control-end"
                    onClick={handleEndCall}
                    disabled={isEnding}
                    className="w-full h-12 rounded-2xl bg-[#FF3B30] hover:bg-red-600 text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>{isEnding ? 'Ending call...' : 'End call'}</span>
                  </button>
                )}
              </div>

              {/* Detached blue Cancel/Done pill matching Tchat sheets */}
              <button
                type="button"
                id="btn-call-control-close"
                onClick={() => setIsControlsOpen(false)}
                className="w-full h-12 rounded-2xl bg-white/95 backdrop-blur-2xl ring-[0.5px] ring-black/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.12)] text-[16px] font-semibold text-[#007AFF] hover:bg-white transition-colors cursor-pointer active:scale-[0.99]"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
