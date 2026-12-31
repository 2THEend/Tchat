import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, X, Mic } from 'lucide-react';
import { FeedMediaType } from '../../domains/feed/types';
import { getFeedMediaSignedUrl } from '../../domains/feed/feedService';
import { formatFeedDuration } from '../../domains/feed/validation';

interface FeedMediaAttachmentProps {
  storagePath: string;
  mediaType: FeedMediaType;
  durationSeconds?: number | null;
  compact?: boolean;
  localPreviewUrl?: string | null;
}

export const FeedMediaAttachment: React.FC<FeedMediaAttachmentProps> = ({
  storagePath,
  mediaType,
  durationSeconds,
  compact = false,
  localPreviewUrl,
}) => {
  const [url, setUrl] = useState<string | null>(localPreviewUrl || null);
  const [isLoading, setIsLoading] = useState<boolean>(!localPreviewUrl && Boolean(storagePath));
  const [failed, setFailed] = useState<boolean>(false);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);

  // Audio playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(durationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    let active = true;
    if (localPreviewUrl) {
      setUrl(localPreviewUrl);
      setIsLoading(false);
      setFailed(false);
      return;
    }

    if (!storagePath) {
      setIsLoading(false);
      setFailed(true);
      return;
    }

    setIsLoading(true);
    setFailed(false);
    getFeedMediaSignedUrl(storagePath).then((signed) => {
      if (!active) return;
      if (signed) {
        setUrl(signed);
        setFailed(false);
      } else {
        setFailed(true);
      }
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [storagePath, localPreviewUrl]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (audio.paused) {
      audio.playbackRate = playbackRate;
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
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

  if (mediaType === 'audio') {
    const total = audioDuration || durationSeconds || 0;
    const progress = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex items-center gap-2.5 rounded-2xl border border-black/[0.06] bg-neutral-100/90 ${
          compact ? 'px-2.5 py-2 max-w-[230px]' : 'px-3 py-2.5 max-w-[280px]'
        }`}
      >
        {url && (
          <audio
            ref={audioRef}
            src={url}
            preload="metadata"
            onPlay={(e) => {
              e.currentTarget.playbackRate = playbackRate;
              setIsPlaying(true);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setAudioDuration(d);
              e.currentTarget.playbackRate = playbackRate;
            }}
          />
        )}

        <button
          type="button"
          onClick={togglePlay}
          disabled={!url || isLoading || failed}
          aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
          className={`rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-45 cursor-pointer ${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          }`}
        >
          {isLoading ? (
            <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="relative h-4 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#007AFF] transition-[width] duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={total || 1}
              step={0.1}
              value={Math.min(currentTime, total || 1)}
              disabled={!url || isLoading || failed || total <= 0}
              aria-label="Seek voice note"
              onChange={(e) => {
                const nextTime = Number(e.target.value);
                setCurrentTime(nextTime);
                if (audioRef.current) {
                  audioRef.current.currentTime = nextTime;
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-neutral-500 tabular-nums -mt-0.5">
            <span className="inline-flex items-center gap-1">
              <Mic className="w-3 h-3" />
              {failed ? 'Unavailable' : 'Voice note'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>
                {isPlaying
                  ? formatFeedDuration(currentTime)
                  : formatFeedDuration(total)}
              </span>
              <button
                type="button"
                onClick={cyclePlaybackRate}
                disabled={!url || isLoading || failed}
                aria-label={`Playback speed ${playbackRate}x`}
                className="px-1.5 py-0.5 rounded-full bg-black/[0.06] hover:bg-black/[0.11] text-neutral-700 text-[10px] font-semibold leading-none transition-colors cursor-pointer disabled:opacity-40"
              >
                {playbackRate}x
              </button>
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading || (!url && !failed)) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`rounded-2xl bg-neutral-100 border border-black/[0.05] flex items-center justify-center ${
          compact ? 'w-32 h-24' : 'w-full aspect-[4/3] max-h-72'
        }`}
      >
        <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (failed || !url) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`rounded-2xl bg-neutral-100 border border-black/[0.05] flex items-center justify-center text-xs text-neutral-400 ${
          compact ? 'px-3 py-2.5' : 'py-8'
        }`}
      >
        Attachment unavailable
      </div>
    );
  }

  if (mediaType === 'video') {
    return (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          className={`relative block overflow-hidden rounded-2xl border border-black/[0.06] bg-neutral-900 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40 ${
            compact ? 'w-[168px] h-28' : 'w-full max-h-80 aspect-video'
          }`}
          aria-label="Play video"
        >
          <video
            src={url}
            preload="metadata"
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-black/20 flex items-center justify-center">
            <span className="w-11 h-11 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </span>
          {durationSeconds ? (
            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[10px] font-semibold text-white tabular-nums">
              {formatFeedDuration(durationSeconds)}
            </span>
          ) : null}
        </button>

        {lightboxOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(false);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
              className="fixed inset-0 z-[120] bg-[#1C1C1E]/94 backdrop-blur-md flex flex-col items-center justify-center p-4"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(false);
                }}
                aria-label="Close video"
                className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-md cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <video
                src={url}
                controls
                controlsList="nodownload"
                autoPlay
                playsInline
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.preventDefault()}
                className="max-w-full max-h-[82vh] rounded-2xl shadow-2xl bg-black"
              />
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setLightboxOpen(true);
        }}
        className={`relative block overflow-hidden rounded-2xl border border-black/[0.06] bg-neutral-100 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40 ${
          compact ? 'max-w-[168px] max-h-40' : 'w-full max-h-80'
        }`}
        aria-label={mediaType === 'gif' ? 'Open GIF' : 'Open photo'}
      >
        <img
          src={url}
          alt={mediaType === 'gif' ? 'Shared GIF' : 'Shared photo'}
          loading="lazy"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          onError={() => setFailed(true)}
          className={`block object-cover select-none ${
            compact ? 'w-full h-full max-h-40' : 'w-full max-h-80'
          }`}
        />
        {mediaType === 'gif' && (
          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-sm text-[10px] font-semibold tracking-wide text-white">
            GIF
          </span>
        )}
      </button>

      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed inset-0 z-[120] bg-[#1C1C1E]/94 backdrop-blur-md flex flex-col items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(false);
              }}
              aria-label="Close viewer"
              className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center backdrop-blur-md cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={url}
              alt={mediaType === 'gif' ? 'Shared GIF' : 'Shared photo'}
              draggable={false}
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
              className="max-w-full max-h-[82vh] rounded-2xl object-contain shadow-2xl select-none"
            />
          </div>,
          document.body
        )}
    </>
  );
};
