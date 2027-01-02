import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  PowerOff,
  RefreshCw,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  endRoomCallForAll,
  heartbeatRoomCallParticipant,
  leaveRoomCall,
  RoomCall,
  updateRoomCallParticipantState,
} from '../../domains/calls/roomCallsService';
import { RoomCallMeshManager } from '../../domains/calls/roomCallWebrtc';
import { getFeedInitials } from '../../domains/feed/validation';

interface VideoTileProps {
  stream: MediaStream | null;
  muted: boolean;
  mirrored?: boolean;
}

const StreamVideo: React.FC<VideoTileProps> = ({ stream, muted, mirrored }) => {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream || null;
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full object-cover ${mirrored ? 'scale-x-[-1]' : ''}`}
    />
  );
};

const RemoteAudio: React.FC<{ stream: MediaStream }> = ({ stream }) => {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {});
  }, [stream]);

  return <audio ref={ref} autoPlay playsInline className="hidden" />;
};

interface RoomCallModalProps {
  call: RoomCall;
  roomName: string;
  currentUserId: string;
  initialVideo: boolean;
  isMinimized: boolean;
  canEndForAll: boolean;
  onMinimize: () => void;
  onLeft: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const RoomCallModal: React.FC<RoomCallModalProps> = ({
  call,
  roomName,
  currentUserId,
  initialVideo,
  isMinimized,
  canEndForAll,
  onMinimize,
  onLeft,
}) => {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(initialVideo);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isFlippingCamera, setIsFlippingCamera] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [speakingIds, setSpeakingIds] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [confirmEndAll, setConfirmEndAll] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  const meshRef = useRef<RoomCallMeshManager | null>(null);
  const hasLeftRef = useRef(false);

  // Elapsed timer
  useEffect(() => {
    const started = new Date(call.created_at).getTime();
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [call.created_at]);

  // Initialize WebRTC mesh & periodic heartbeat
  useEffect(() => {
    hasLeftRef.current = false;
    const manager = new RoomCallMeshManager(call.id, currentUserId, {
      onLocalStream: setLocalStream,
      onRemoteStreamsChange: setRemoteStreams,
      onSpeakingChange: setSpeakingIds,
      onStatusChange: (nextStatus, err) => {
        setStatus(nextStatus);
        if (err) setErrorMsg(err);
      },
      onFacingModeChange: setFacingMode,
    });
    meshRef.current = manager;

    void manager.start(initialVideo).then((res) => {
      setIsCameraOn(res.isCameraOn);
      if (res.error) setErrorMsg(res.error);
      void updateRoomCallParticipantState(call.id, false, res.isCameraOn);
    });

    const hb = window.setInterval(() => {
      void heartbeatRoomCallParticipant(call.id);
    }, 25000);

    const handlePageHide = () => {
      if (!hasLeftRef.current) {
        hasLeftRef.current = true;
        void leaveRoomCall(call.id);
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.clearInterval(hb);
      manager.destroy();
      meshRef.current = null;
      if (!hasLeftRef.current) {
        hasLeftRef.current = true;
        void leaveRoomCall(call.id);
      }
    };
  }, [call.id, currentUserId, initialVideo]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    meshRef.current?.setMuted(next);
    void updateRoomCallParticipantState(call.id, next, isCameraOn);
  };

  const handleToggleCamera = async () => {
    if (!meshRef.current) return;
    const next = await meshRef.current.setCameraEnabled(!isCameraOn);
    setIsCameraOn(next);
    void updateRoomCallParticipantState(call.id, isMuted, next);
  };

  const handleFlipCamera = async () => {
    if (!meshRef.current || isFlippingCamera) return;
    setIsFlippingCamera(true);
    try {
      const nextMode = await meshRef.current.flipCamera();
      setFacingMode(nextMode);
    } finally {
      setIsFlippingCamera(false);
    }
  };

  const handleLeave = async () => {
    if (hasLeftRef.current) return;
    hasLeftRef.current = true;
    meshRef.current?.destroy();
    meshRef.current = null;
    await leaveRoomCall(call.id);
    onLeft();
  };

  const handleEndForAll = async () => {
    setIsEnding(true);
    hasLeftRef.current = true;
    meshRef.current?.destroy();
    meshRef.current = null;
    await endRoomCallForAll(call.id);
    setIsEnding(false);
    onLeft();
  };

  const participants = useMemo(() => {
    const list = call.participants.length > 0
      ? call.participants
      : [
          {
            user_id: currentUserId,
            username: 'you',
            display_name: 'You',
            avatar_url: null,
            is_muted: isMuted,
            is_camera_on: isCameraOn,
            joined_at: call.created_at,
            last_seen_at: call.created_at,
          },
        ];
    // Keep self visible even if participant snapshot lags a moment
    const hasMe = list.some((p) => p.user_id === currentUserId);
    if (!hasMe) {
      return [
        {
          user_id: currentUserId,
          username: 'you',
          display_name: 'You',
          avatar_url: null,
          is_muted: isMuted,
          is_camera_on: isCameraOn,
          joined_at: call.created_at,
          last_seen_at: call.created_at,
        },
        ...list,
      ];
    }
    return list;
  }, [call.participants, call.created_at, currentUserId, isMuted, isCameraOn]);

  const gridClass =
    participants.length <= 1
      ? 'grid-cols-1'
      : participants.length <= 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : participants.length <= 4
          ? 'grid-cols-2'
          : 'grid-cols-2 sm:grid-cols-3';

  const remoteAudioElements = Object.entries(remoteStreams).map(([peerId, stream]) => (
    <RemoteAudio key={peerId} stream={stream} />
  ));

  // Keep WebRTC + remote audio alive while minimized!
  if (isMinimized) {
    return <>{remoteAudioElements}</>;
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-[#0B0B0F] text-white flex flex-col">
      {remoteAudioElements}

      {/* Top Bar */}
      <header className="shrink-0 px-4 pt-[max(0.85rem,env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize call"
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer shrink-0"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="min-w-0 text-center flex-1">
          <h2 className="text-[16px] font-semibold tracking-[-0.02em] truncate">
            {call.title || roomName}
          </h2>
          <p className="text-[12px] text-white/55 tabular-nums truncate">
            {status === 'connecting'
              ? 'Connecting…'
              : status === 'error'
                ? 'Audio issue'
                : `${participants.length} in call · ${formatDuration(elapsedSeconds)}`}
          </p>
        </div>

        {canEndForAll ? (
          confirmEndAll ? (
            <button
              type="button"
              disabled={isEnding}
              onClick={() => void handleEndForAll()}
              className="h-9 px-3 rounded-full bg-[#FF3B30] text-white text-[12.5px] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
            >
              {isEnding ? 'Ending…' : 'Confirm'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmEndAll(true)}
              aria-label="End call for everyone"
              title="End for everyone"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-[#FF3B30]/25 flex items-center justify-center text-white/80 hover:text-[#FF3B30] active:scale-95 transition-colors cursor-pointer shrink-0"
            >
              <PowerOff className="w-4 h-4" />
            </button>
          )
        ) : (
          <div className="w-10 shrink-0" />
        )}
      </header>

      {errorMsg && (
        <div className="mx-4 mb-2 px-3.5 py-2 rounded-[14px] bg-[#FF3B30]/15 border border-[#FF3B30]/25 text-[12.5px] text-rose-200 text-center">
          {errorMsg}
        </div>
      )}

      {/* Participant Grid */}
      <main className="flex-1 min-h-0 px-4 py-2 flex items-center justify-center overflow-y-auto">
        <div className={`w-full max-w-2xl h-full max-h-[680px] grid gap-3 ${gridClass}`}>
          {participants.map((p) => {
            const isMe = p.user_id === currentUserId;
            const stream = isMe ? localStream : remoteStreams[p.user_id] || null;
            const hasLiveVideo =
              (isMe ? isCameraOn : p.is_camera_on) &&
              Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live'));
            const isSpeaking = Boolean(speakingIds[p.user_id]);
            const mutedState = isMe ? isMuted : p.is_muted;
            const displayName = isMe ? 'You' : p.display_name || p.username || 'Member';

            return (
              <div
                key={p.user_id}
                className={`relative rounded-[24px] overflow-hidden bg-[#18181F] flex items-center justify-center transition-all duration-150 ${
                  isSpeaking
                    ? 'ring-2 ring-[#34C759] shadow-[0_0_24px_rgba(52,199,89,0.22)]'
                    : 'ring-1 ring-white/[0.08]'
                }`}
              >
                {hasLiveVideo ? (
                  <StreamVideo
                    stream={stream}
                    muted={isMe}
                    mirrored={isMe && facingMode === 'user'}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 p-4">
                    {p.avatar_url ? (
                      <img
                        src={p.avatar_url}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-[22px] object-cover ring-1 ring-white/15"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-[22px] bg-white/10 text-white text-[24px] font-semibold flex items-center justify-center uppercase">
                        {getFeedInitials(p.display_name, p.username)}
                      </div>
                    )}
                    {!isMe && !remoteStreams[p.user_id] && status === 'connecting' && (
                      <Loader2 className="w-4 h-4 animate-spin text-white/40" />
                    )}
                  </div>
                )}

                {/* Name + Mute Pill */}
                <div className="absolute left-3 bottom-3 max-w-[85%] px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md flex items-center gap-1.5">
                  {mutedState && <MicOff className="w-3 h-3 text-[#FF3B30] shrink-0" />}
                  <span className="text-[12.5px] font-medium text-white truncate">
                    {displayName}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Bottom Frosted Controls */}
      <footer className="shrink-0 px-4 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
            isMuted
              ? 'bg-white text-neutral-900'
              : 'bg-white/14 hover:bg-white/20 text-white'
          }`}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={() => void handleToggleCamera()}
          aria-label={isCameraOn ? 'Turn camera off' : 'Turn camera on'}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
            isCameraOn
              ? 'bg-white text-neutral-900'
              : 'bg-white/14 hover:bg-white/20 text-white'
          }`}
        >
          {isCameraOn ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
        </button>

        {isCameraOn && (
          <button
            type="button"
            disabled={isFlippingCamera}
            onClick={() => void handleFlipCamera()}
            aria-label="Switch camera"
            className="w-14 h-14 rounded-full bg-white/14 hover:bg-white/20 text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-5 h-5 ${isFlippingCamera ? 'animate-spin' : ''}`} />
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleLeave()}
          aria-label="Leave call"
          className="h-14 px-6 rounded-full bg-[#FF3B30] hover:bg-[#E03227] text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 active:scale-95 transition-transform cursor-pointer"
        >
          <PhoneOff className="w-5 h-5" />
          <span>Leave</span>
        </button>
      </footer>
    </div>,
    document.body
  );
};
