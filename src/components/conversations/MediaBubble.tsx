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
  CheckCircle2,
} from 'lucide-react';
import { TchatMediaAsset } from '../../domains/media/types';
import {
  isMediaExpired,
  canRecipientSave,
  formatMediaTimeRemaining,
  formatFileSize,
} from '../../domains/media/validation';
import {
  getSignedMediaUrl,
  saveMediaAsset,
} from '../../domains/media/mediaService';

interface MediaBubbleProps {
  media: TchatMediaAsset;
  currentUserId: string;
  conversationId: string;
  isMine: boolean;
  onMediaSaved?: (updatedAsset: TchatMediaAsset) => void;
}

function formatAudioSeconds(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const total = Math.floor(secs);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const MediaBubble: React.FC<MediaBubbleProps> = ({
  media,
  currentUserId,
  conversationId,
  isMine,
  onMediaSaved,
}) => {
  const [assetState, setAssetState] = useState<TchatMediaAsset>(media);
  const [signedUrl, setSignedUrl] = useState<string | null>(media.signed_url || null);
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(() =>
    Boolean(
      !media.signed_url &&
        media.storage_path &&
        !isMediaExpired(media.expires_at, media.is_saved)
    )
  );
  const [urlFailed, setUrlFailed] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isViewerMenuOpen, setIsViewerMenuOpen] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isHorizontalRotated, setIsHorizontalRotated] = useState<boolean>(false);

  // Voice note inline playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    setAssetState(media);
  }, [media]);

  useEffect(() => {
    if (!isModalOpen && !isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
        setIsViewerMenuOpen(false);
        setIsModalOpen(false);
        setIsHorizontalRotated(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isMenuOpen]);

  const isExpired = isMediaExpired(assetState.expires_at, assetState.is_saved);
  const canSave = canRecipientSave(assetState, currentUserId);
  const remainingText = formatMediaTimeRemaining(assetState.expires_at, assetState.is_saved);
  const statusLabel = assetState.is_saved ? 'Saved' : remainingText;

  // Fetch short-lived signed URL if media is not expired and url is not yet available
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

    const res = await saveMediaAsset(assetState.id, conversationId, currentUserId);

    setIsSaving(false);
    if (res.error) {
      setFeedbackMessage(res.error);
    } else if (res.data) {
      setAssetState(res.data);
      setFeedbackMessage('Saved to conversation');
      if (onMediaSaved) onMediaSaved(res.data);
      setTimeout(() => {
        setIsMenuOpen(false);
        setIsViewerMenuOpen(false);
        setFeedbackMessage(null);
      }, 1000);
    }
  };

  const canDownload = Boolean(assetState.allow_recipient_save || isMine);

  const toggleVoiceNote = () => {
    const el = audioRef.current;
    if (!el || !signedUrl) return;
    if (isPlaying) {
      el.pause();
    } else {
      el.playbackRate = playbackRate;
      el.play().catch(() => {});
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

  const handleSeekAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    const val = Number(e.target.value);
    if (!el || !Number.isFinite(val)) return;
    el.currentTime = val;
    setAudioCurrentTime(val);
  };

  const closeViewer = () => {
    setIsViewerMenuOpen(false);
    setIsModalOpen(false);
    setIsHorizontalRotated(false);
  };

  const showSpinner = isLoadingUrl || (!signedUrl && !urlFailed && Boolean(assetState.storage_path));

  // 1. Expired state
  if (isExpired) {
    return (
      <div
        id={`media-expired-${assetState.id}`}
        className="px-3.5 py-2.5 rounded-[18px] bg-white ring-[0.5px] ring-black/[0.06] flex items-center gap-2.5 text-neutral-500 max-w-[240px] select-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="w-8 h-8 rounded-full bg-black/[0.05] flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4 text-neutral-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-neutral-700 leading-tight">
            Media expired
          </p>
          <p className="text-[11px] text-neutral-400 mt-0.5">24-hour limit reached</p>
        </div>
      </div>
    );
  }

  // Portaled action sheet for non-viewer contexts (audio, files, or quick options)
  const actionSheet =
    isMenuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            id={`media-action-sheet-${assetState.id}`}
            className="fixed inset-0 z-[105] bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen(false);
            }}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-[#F2F2F5] p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] text-neutral-900 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-9 h-1 rounded-full bg-neutral-300 mx-auto -mt-1 sm:hidden" />

              <div className="flex items-center justify-between px-1">
                <div className="min-w-0 pr-2">
                  <div className="text-[14px] font-semibold text-neutral-900 truncate">
                    {assetState.original_filename || (assetState.media_type === 'audio' ? 'Voice note' : 'Media')}
                  </div>
                  <div className="text-[11.5px] text-neutral-500 mt-0.5 tabular-nums">
                    {assetState.file_size_bytes ? `${formatFileSize(assetState.file_size_bytes)} · ` : ''}
                    {statusLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {feedbackMessage && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] text-[13px] text-neutral-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#007AFF] shrink-0" />
                  <span>{feedbackMessage}</span>
                </div>
              )}

              <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05]">
                {canSave ? (
                  <button
                    type="button"
                    id={`btn-save-media-${assetState.id}`}
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full px-4 py-3 text-left text-[14px] font-medium text-[#007AFF] hover:bg-black/[0.03] flex items-center gap-3 cursor-pointer disabled:opacity-50"
                  >
                    <Bookmark className="w-4 h-4 shrink-0" />
                    <span>{isSaving ? 'Saving...' : 'Save to conversation'}</span>
                  </button>
                ) : assetState.is_saved ? (
                  <div className="px-4 py-3 text-[13px] text-emerald-700 flex items-center gap-2.5">
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                    <span>Saved permanently in this chat</span>
                  </div>
                ) : !assetState.allow_recipient_save ? (
                  <div className="px-4 py-3 text-[13px] text-neutral-500 flex items-center gap-2.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Saving turned off by sender</span>
                  </div>
                ) : null}

                {signedUrl && canDownload && (
                  <a
                    href={signedUrl}
                    download={assetState.original_filename || 'media'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsMenuOpen(false)}
                    className="w-full px-4 py-3 text-left text-[14px] text-neutral-900 hover:bg-black/[0.03] flex items-center gap-3 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span>Download</span>
                  </a>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  // Portaled full-screen lightbox for image/video
  const viewerModal =
    isModalOpen && signedUrl && typeof document !== 'undefined'
      ? createPortal(
          <div
            id="media-lightbox-modal"
            className="fixed inset-0 z-[100] bg-[#1C1C1E]/94 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-150"
            onClick={(e) => {
              e.stopPropagation();
              closeViewer();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="absolute top-0 left-0 right-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between z-[110]"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                id="btn-close-fullview"
                onClick={(e) => {
                  e.stopPropagation();
                  closeViewer();
                }}
                aria-label="Close full view"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5 stroke-[2]" />
              </button>

              <span className="text-[13px] font-medium text-white/85 tabular-nums select-none">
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
                  aria-label="Media options"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer active:scale-95"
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
                      className="absolute right-0 top-full mt-2 w-48 rounded-[18px] bg-neutral-900/95 backdrop-blur-xl ring-[0.5px] ring-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.5)] py-1.5 z-[120]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canSave && (
                        <button
                          type="button"
                          onClick={handleSave}
                          disabled={isSaving}
                          className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Bookmark className="w-4 h-4 text-white/75 shrink-0" />
                          <span>{isSaving ? 'Saving...' : 'Save to chat'}</span>
                        </button>
                      )}

                      {canDownload && (
                        <a
                          href={signedUrl}
                          download={assetState.original_filename || 'media'}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setIsViewerMenuOpen(false)}
                          className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-white/75 shrink-0" />
                          <span>Download</span>
                        </a>
                      )}

                      <button
                        type="button"
                        id="btn-toggle-horizontal-view"
                        onClick={() => {
                          setIsHorizontalRotated((prev) => !prev);
                          setIsViewerMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left text-[14px] text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4 text-white/75 shrink-0" />
                        <span>{isHorizontalRotated ? 'Portrait' : 'Rotate'}</span>
                      </button>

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

            <div
              className="max-w-full max-h-full px-4 flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              {assetState.media_type === 'video' ? (
                <video
                  src={signedUrl}
                  controls
                  controlsList="nodownload"
                  autoPlay
                  playsInline
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`max-h-[82vh] max-w-[94vw] object-contain rounded-xl shadow-2xl transition-transform duration-200 bg-black select-none ${
                    isHorizontalRotated ? 'rotate-90' : ''
                  }`}
                />
              ) : (
                <img
                  src={signedUrl}
                  alt={assetState.original_filename || 'Media'}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`max-h-[82vh] max-w-[94vw] object-contain rounded-xl shadow-2xl transition-transform duration-200 select-none ${
                    isHorizontalRotated ? 'rotate-90' : ''
                  }`}
                  referrerPolicy="no-referrer"
                />
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  // 2. Visual media (Image / Video) — clean frameless bubble
  if (assetState.media_type === 'image' || assetState.media_type === 'video') {
    return (
      <>
        <div
          id={`media-asset-${assetState.id}`}
          className="relative rounded-[20px] overflow-hidden max-w-[260px] sm:max-w-[300px] bg-neutral-200 ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.06)] select-none"
        >
          {showSpinner ? (
            <div className="w-56 h-44 bg-neutral-100 flex items-center justify-center">
              <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
            </div>
          ) : signedUrl && assetState.media_type === 'image' ? (
            <img
              src={signedUrl}
              alt={assetState.original_filename || 'Photo'}
              onClick={() => setIsModalOpen(true)}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="max-h-72 w-auto min-w-[120px] object-cover cursor-pointer block select-none"
              referrerPolicy="no-referrer"
              loading="lazy"
            />
          ) : signedUrl && assetState.media_type === 'video' ? (
            <video
              src={signedUrl}
              playsInline
              preload="metadata"
              controlsList="nodownload"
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

          <button
            type="button"
            id={`btn-media-menu-${assetState.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen(true);
            }}
            aria-label="Media options"
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/40 hover:bg-black/55 backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {viewerModal}
        {actionSheet}
      </>
    );
  }

  // 3. Inline voice note pill for audio messages
  if (assetState.media_type === 'audio') {
    const progressPct = audioDuration > 0 ? Math.min(100, (audioCurrentTime / audioDuration) * 100) : 0;

    return (
      <>
        <div
          id={`media-asset-${assetState.id}`}
          className={`w-[248px] sm:w-[272px] px-3 py-2.5 rounded-[20px] select-none shadow-[0_1px_3px_rgba(0,0,0,0.06)] ${
            isMine
              ? 'bg-[#007AFF] text-white rounded-br-md'
              : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-md'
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
                isMine
                  ? 'bg-white text-[#007AFF]'
                  : 'bg-[#007AFF] text-white'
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
              <div className="relative h-4 flex items-center">
                <div
                  className={`w-full h-1 rounded-full overflow-hidden ${
                    isMine ? 'bg-white/30' : 'bg-black/[0.1]'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-100 ${
                      isMine ? 'bg-white' : 'bg-[#007AFF]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={audioDuration || 1}
                  step={0.1}
                  value={Math.min(audioCurrentTime, audioDuration || 1)}
                  onChange={handleSeekAudio}
                  disabled={!signedUrl}
                  aria-label="Seek voice note"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>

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

            <button
              type="button"
              id={`btn-media-menu-${assetState.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(true);
              }}
              aria-label="Voice note options"
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                isMine
                  ? 'text-white/80 hover:bg-white/15'
                  : 'text-neutral-400 hover:bg-black/[0.06]'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
        {actionSheet}
      </>
    );
  }

  // 4. File attachment card
  return (
    <>
      <div
        id={`media-asset-${assetState.id}`}
        className="w-64 p-3 rounded-[18px] bg-white ring-[0.5px] ring-black/[0.07] shadow-[0_1px_3px_rgba(0,0,0,0.05)] flex items-center gap-2.5 select-none"
      >
        <div className="w-9 h-9 rounded-[11px] bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
          <FileText className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13.5px] font-medium text-neutral-900 truncate">
            {assetState.original_filename || 'File'}
          </p>
          <p className="text-[11px] text-neutral-500 tabular-nums inline-flex items-center gap-1">
            {assetState.file_size_bytes ? `${formatFileSize(assetState.file_size_bytes)} · ` : ''}
            {statusLabel}
            {!assetState.allow_recipient_save && !assetState.is_saved && (
              <Lock className="w-2.5 h-2.5 text-neutral-400" />
            )}
          </p>
        </div>

        <button
          type="button"
          id={`btn-media-menu-${assetState.id}`}
          onClick={(e) => {
            e.stopPropagation();
            setIsMenuOpen(true);
          }}
          aria-label="File options"
          className="w-7 h-7 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06] flex items-center justify-center cursor-pointer shrink-0"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
      {actionSheet}
    </>
  );
};
