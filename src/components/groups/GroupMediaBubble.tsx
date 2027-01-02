import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText,
  Clock,
  Bookmark,
  BookmarkCheck,
  MoreHorizontal,
  Download,
  Lock,
  X,
  RotateCw,
  Play,
  Pause,
} from 'lucide-react';
import { GroupMessageMedia } from '../../domains/groups/types';
import {
  isMediaExpired,
  formatMediaTimeRemaining,
  formatFileSize,
} from '../../domains/media/validation';
import { getSignedMediaUrl } from '../../domains/media/mediaService';
import { saveGroupMediaAsset } from '../../domains/groups/groupsService';
import { VoiceWaveform } from '../shared/VoiceWaveform';

interface GroupMediaBubbleProps {
  media: GroupMessageMedia;
  currentUserId: string;
  groupId: string;
  isMine: boolean;
  context?: 'group' | 'circle';
  onMediaSaved?: (updatedAsset: GroupMessageMedia) => void;
}

export const GroupMediaBubble: React.FC<GroupMediaBubbleProps> = ({
  media,
  currentUserId,
  groupId,
  isMine,
  context = 'group',
  onMediaSaved,
}) => {
  const [assetState, setAssetState] = useState<GroupMessageMedia>(media);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(() =>
    Boolean(media.storage_path && !isMediaExpired(media.expires_at, media.is_saved))
  );
  const [urlFailed, setUrlFailed] = useState<boolean>(false);
  const [isFileMenuOpen, setIsFileMenuOpen] = useState<boolean>(false);
  const [isViewerMenuOpen, setIsViewerMenuOpen] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isRotated, setIsRotated] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const formatAudioSeconds = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const whole = Math.floor(seconds);
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const toggleVoiceNote = () => {
    const el = audioRef.current;
    if (!el || !signedUrl) return;
    if (el.paused) {
      el.playbackRate = playbackRate;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const cyclePlaybackRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  useEffect(() => {
    setAssetState(media);
  }, [media]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsViewerMenuOpen(false);
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  const isExpired = isMediaExpired(assetState.expires_at, assetState.is_saved);
  const canSave = assetState.allow_recipient_save && !assetState.is_saved;
  const canDownload = assetState.allow_recipient_save || isMine;

  const isCircle = context === 'circle';
  const saveLabel = isCircle ? 'Save Media' : 'Save to group';
  const savedToast = isCircle ? 'Saved to circle' : 'Saved to group';
  const statusLabel = assetState.is_saved
    ? 'Saved'
    : formatMediaTimeRemaining(assetState.expires_at, assetState.is_saved);
  const isVisualMedia = assetState.media_type === 'image' || assetState.media_type === 'video';

  useEffect(() => {
    let isCancelled = false;

    if (isExpired) {
      setSignedUrl(null);
      setIsLoadingUrl(false);
      setUrlFailed(false);
      return;
    }

    if (!signedUrl && assetState.storage_path) {
      setIsLoadingUrl(true);
      setUrlFailed(false);
      getSignedMediaUrl(
        assetState.storage_path,
        assetState.id,
        assetState.is_saved,
        assetState.expires_at
      )
        .then((url) => {
          if (!isCancelled) {
            if (url) {
              setSignedUrl(url);
              setUrlFailed(false);
            } else {
              setUrlFailed(true);
            }
            setIsLoadingUrl(false);
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setUrlFailed(true);
            setIsLoadingUrl(false);
          }
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [assetState.id, assetState.storage_path, assetState.is_saved, assetState.expires_at, isExpired, signedUrl]);

  const handleSave = async () => {
    if (isSaving || !canSave) return;

    setIsSaving(true);
    setFeedbackMessage(null);

    const res = await saveGroupMediaAsset(assetState.id, groupId, currentUserId);

    setIsSaving(false);
    if (res.error) {
      setFeedbackMessage(res.error);
    } else if (res.data) {
      setAssetState(res.data);
      setFeedbackMessage(savedToast);
      if (onMediaSaved) onMediaSaved(res.data);
      setTimeout(() => {
        setIsFileMenuOpen(false);
        setIsViewerMenuOpen(false);
        setFeedbackMessage(null);
      }, 1000);
    }
  };

  const closeViewer = () => {
    setIsViewerMenuOpen(false);
    setIsModalOpen(false);
  };

  const showSpinner = isLoadingUrl || (!signedUrl && !urlFailed && Boolean(assetState.storage_path));

  // 1. Expired state
  if (isExpired) {
    return (
      <div
        id={`group-media-expired-${assetState.id}`}
        className="px-3.5 py-2.5 rounded-[18px] ios-tile flex items-center gap-2.5 text-neutral-500 max-w-sm select-none"
      >
        <div className="w-8 h-8 rounded-full bg-black/[0.05] flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4 text-neutral-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-neutral-700">
            Media expired
          </p>
        </div>
      </div>
    );
  }

  // 2. Visual media (Image / Video) — clean frameless bubble + portaled full-screen viewer
  if (isVisualMedia) {
    const viewerModal =
      isModalOpen && signedUrl && typeof document !== 'undefined'
        ? createPortal(
            <div
              id={`group-media-modal-${assetState.id}`}
              className="fixed inset-0 z-[100] bg-black/96 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-150"
              onClick={(e) => {
                e.stopPropagation();
                closeViewer();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* Safe-area Top Bar: × · status · ••• */}
              <div
                className="absolute top-0 left-0 right-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-6 bg-gradient-to-b from-black/70 via-black/30 to-transparent flex items-center justify-between z-[110]"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeViewer();
                  }}
                  aria-label="Close"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  <X className="w-5 h-5 stroke-[2]" />
                </button>

                <span className="px-2 truncate text-[13px] font-medium text-white/90 tabular-nums select-none">
                  {statusLabel}
                </span>

                <div className="relative">
                  <button
                    type="button"
                    id={`btn-viewer-menu-${assetState.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsViewerMenuOpen((prev) => !prev);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label="Media options"
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                  >
                    <MoreHorizontal className="w-5 h-5 stroke-[2]" />
                  </button>

                  {isViewerMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[115]"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsViewerMenuOpen(false);
                        }}
                      />
                      <div
                        id={`group-media-viewer-menu-${assetState.id}`}
                        className="absolute right-0 top-full mt-2 w-48 rounded-[18px] bg-neutral-900/95 backdrop-blur-xl ring-[0.5px] ring-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.5)] py-1.5 z-[120] animate-in fade-in zoom-in-95 duration-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canSave && (
                          <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                          >
                            <Bookmark className="w-4 h-4 text-white/75 shrink-0" />
                            <span className="truncate">{isSaving ? 'Saving...' : saveLabel}</span>
                          </button>
                        )}

                        {canDownload && (
                          <a
                            href={signedUrl}
                            download={assetState.original_filename || 'media'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setIsViewerMenuOpen(false)}
                            className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                          >
                            <Download className="w-4 h-4 text-white/75 shrink-0" />
                            <span>Download</span>
                          </a>
                        )}

                        {assetState.media_type === 'image' && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsRotated((prev) => !prev);
                              setIsViewerMenuOpen(false);
                            }}
                            className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                          >
                            <RotateCw className="w-4 h-4 text-white/75 shrink-0" />
                            <span>Rotate</span>
                          </button>
                        )}

                        {feedbackMessage && (
                          <div className="mx-2 mt-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-[12px] text-white/90 text-center">
                            {feedbackMessage}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Centered Media */}
              <div
                className="w-full h-full p-0 sm:p-6 flex items-center justify-center overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {assetState.media_type === 'video' ? (
                  <video
                    src={signedUrl}
                    controls
                    controlsList="nodownload"
                    disablePictureInPicture={!canDownload}
                    autoPlay
                    playsInline
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`object-contain sm:rounded-2xl shadow-2xl bg-black transition-transform duration-200 select-none ${
                      isRotated
                        ? 'rotate-90 max-w-[100dvh] max-h-[100vw] w-auto h-auto'
                        : 'w-full h-full max-w-[100vw] max-h-[100dvh] sm:max-w-[92vw] sm:max-h-[90vh]'
                    }`}
                  />
                ) : (
                  <img
                    src={signedUrl}
                    alt="Media preview"
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`object-contain sm:rounded-2xl transition-transform duration-200 select-none shadow-2xl ${
                      isRotated
                        ? 'rotate-90 max-w-[100dvh] max-h-[100vw] w-auto h-auto'
                        : 'w-full h-full max-w-[100vw] max-h-[100dvh] sm:max-w-[92vw] sm:max-h-[90vh]'
                    }`}
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            </div>,
            document.body
          )
        : null;

    return (
      <>
        <div
          id={`group-media-asset-${assetState.id}`}
          className="relative rounded-[20px] overflow-hidden max-w-[260px] sm:max-w-[300px] bg-neutral-200 ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
        >
          {showSpinner ? (
            <div className="w-56 h-44 bg-neutral-100 flex items-center justify-center">
              <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
            </div>
          ) : signedUrl && assetState.media_type === 'image' ? (
            <img
              src={signedUrl}
              alt="Shared photo"
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => setIsModalOpen(true)}
              className="max-h-72 w-auto min-w-[120px] object-cover cursor-pointer select-none block"
              referrerPolicy="no-referrer"
              loading="lazy"
            />
          ) : signedUrl && assetState.media_type === 'video' ? (
            <video
              src={signedUrl}
              playsInline
              preload="metadata"
              controlsList="nodownload"
              disablePictureInPicture={!canDownload}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => setIsModalOpen(true)}
              className="w-60 sm:w-64 max-h-64 object-cover bg-black cursor-pointer block select-none"
            />
          ) : (
            <div className="w-56 h-40 bg-neutral-100 flex items-center justify-center text-neutral-400 text-[12px]">
              Unavailable
            </div>
          )}

          {/* Subtle frosted corner status pill */}
          <div className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[10.5px] font-medium text-white/95 tabular-nums">
            {assetState.is_saved ? (
              <>
                <BookmarkCheck className="w-2.5 h-2.5" />
                <span>Saved</span>
              </>
            ) : (
              <span>{statusLabel}</span>
            )}
            {!assetState.allow_recipient_save && !assetState.is_saved && (
              <Lock className="w-2.5 h-2.5 opacity-80 ml-0.5" />
            )}
          </div>
        </div>

        {viewerModal}
      </>
    );
  }

  // 3. Inline voice note pill for audio messages
  if (assetState.media_type === 'audio') {
    const progressPct = audioDuration > 0 ? Math.min(100, (audioCurrentTime / audioDuration) * 100) : 0;

    return (
      <div
        id={`group-media-asset-${assetState.id}`}
        className={`relative w-[248px] sm:w-[272px] px-3 py-2.5 rounded-[20px] select-none shadow-[0_1px_3px_rgba(0,0,0,0.06)] ${
          isMine
            ? 'bg-[#007AFF] text-white rounded-br-[6px]'
            : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-[6px]'
        }`}
      >
        {signedUrl && (
          <audio
            ref={audioRef}
            src={signedUrl}
            preload="metadata"
            onLoadedMetadata={(e) => {
              setAudioDuration(e.currentTarget.duration || 0);
              e.currentTarget.playbackRate = playbackRate;
            }}
            onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime || 0)}
            onPlay={(e) => {
              e.currentTarget.playbackRate = playbackRate;
              setIsPlaying(true);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setAudioCurrentTime(0);
            }}
            className="hidden"
          />
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleVoiceNote}
            disabled={!signedUrl || showSpinner}
            aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 disabled:opacity-50 ${
              isMine ? 'bg-white text-[#007AFF]' : 'bg-[#007AFF] text-white'
            }`}
          >
            {showSpinner ? (
              <div
                className={`w-4 h-4 border-2 rounded-full animate-spin ${
                  isMine
                    ? 'border-[#007AFF]/30 border-t-[#007AFF]'
                    : 'border-white/30 border-t-white'
                }`}
              />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[1px]" />
            )}
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <VoiceWaveform
              seed={assetState.id}
              progressPct={progressPct}
              isPlaying={isPlaying}
              tone={isMine ? 'on-blue' : 'on-light'}
              duration={audioDuration}
              currentTime={audioCurrentTime}
              disabled={!signedUrl}
              ariaLabel="Seek voice note"
              onSeek={(nextVal) => {
                if (!audioRef.current || !Number.isFinite(nextVal)) return;
                audioRef.current.currentTime = nextVal;
                setAudioCurrentTime(nextVal);
              }}
            />

            <div
              className={`flex items-center justify-between text-[10.5px] tabular-nums ${
                isMine ? 'text-white/80' : 'text-neutral-500'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span>
                  {isPlaying || audioCurrentTime > 0
                    ? formatAudioSeconds(audioCurrentTime)
                    : audioDuration > 0
                    ? formatAudioSeconds(audioDuration)
                    : 'Voice note'}
                </span>
                <button
                  type="button"
                  onClick={cyclePlaybackRate}
                  disabled={!signedUrl}
                  aria-label={`Playback speed ${playbackRate}x`}
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none transition-colors cursor-pointer disabled:opacity-40 ${
                    isMine
                      ? 'bg-white/20 hover:bg-white/30 text-white'
                      : 'bg-black/[0.06] hover:bg-black/[0.1] text-neutral-700'
                  }`}
                >
                  {playbackRate}x
                </button>
              </span>
              <span className="inline-flex items-center gap-1">
                {assetState.is_saved ? (
                  <>
                    <BookmarkCheck className="w-2.5 h-2.5" />
                    <span>Saved</span>
                  </>
                ) : (
                  <span>{statusLabel}</span>
                )}
                {!assetState.allow_recipient_save && !assetState.is_saved && (
                  <Lock className="w-2.5 h-2.5 opacity-80" />
                )}
              </span>
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              id={`btn-media-menu-${assetState.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsFileMenuOpen((prev) => !prev);
              }}
              aria-label="More options"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isMine
                  ? 'text-white/80 hover:text-white hover:bg-white/15'
                  : 'text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06]'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {isFileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFileMenuOpen(false);
                  }}
                />
                <div
                  id={`group-media-menu-${assetState.id}`}
                  className="absolute right-0 bottom-full mb-1.5 w-44 rounded-2xl bg-white ring-[0.5px] ring-black/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.14)] py-1 z-40 text-neutral-900"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canSave && (
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving}
                      className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-neutral-500" />
                      <span>{isSaving ? 'Saving...' : saveLabel}</span>
                    </button>
                  )}
                  {signedUrl && canDownload && (
                    <a
                      href={signedUrl}
                      download={assetState.original_filename || 'voice-note'}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setIsFileMenuOpen(false)}
                      className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Download</span>
                    </a>
                  )}
                  {feedbackMessage && (
                    <div className="px-3.5 py-1.5 text-[11px] text-[#007AFF] bg-[#007AFF]/[0.06] border-t border-black/[0.05]">
                      {feedbackMessage}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Generic File card
  return (
    <div
      id={`group-media-asset-${assetState.id}`}
      className="relative rounded-[18px] ios-tile p-3 w-64 space-y-2"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-[11px] bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
          <FileText className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-medium text-neutral-900 truncate">
            {assetState.original_filename || 'File'}
          </p>
          <p className="text-[11px] text-neutral-500 tabular-nums">
            {assetState.file_size_bytes ? `${formatFileSize(assetState.file_size_bytes)} · ` : ''}
            {statusLabel}
          </p>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            id={`btn-media-menu-${assetState.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsFileMenuOpen((prev) => !prev);
            }}
            className="w-7 h-7 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="More options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {isFileMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFileMenuOpen(false);
                }}
              />
              <div
                id={`group-media-menu-${assetState.id}`}
                className="absolute right-0 bottom-full mb-1.5 w-44 rounded-2xl bg-white ring-[0.5px] ring-black/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.14)] py-1 z-40"
                onClick={(e) => e.stopPropagation()}
              >
                {canSave && (
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-neutral-500" />
                    <span>{isSaving ? 'Saving...' : saveLabel}</span>
                  </button>
                )}
                {signedUrl && canDownload && (
                  <a
                    href={signedUrl}
                    download={assetState.original_filename || 'download'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsFileMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Download</span>
                  </a>
                )}
                {feedbackMessage && (
                  <div className="px-3.5 py-1.5 text-[11px] text-[#007AFF] bg-[#007AFF]/[0.06] border-t border-black/[0.05]">
                    {feedbackMessage}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
