import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  Bookmark,
  Download,
  ExternalLink,
  FileText,
  Pause,
  Play,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  LibraryFilter,
  LibraryItem,
  getMyLibraryItems,
} from '../../domains/library/libraryService';
import { getSignedMediaUrl } from '../../domains/media/mediaService';
import { formatFileSize } from '../../domains/media/validation';
import { VoiceWaveform } from '../shared/VoiceWaveform';

interface LibraryViewProps {
  currentUserId: string;
  onBack: () => void;
  onOpenSource?: (item: LibraryItem) => void;
}

const FILTER_OPTIONS: Array<{ id: LibraryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'visual', label: 'Media' },
  { id: 'audio', label: 'Voice' },
  { id: 'file', label: 'Files' },
];

function formatSavedDate(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    if (d.getFullYear() === now.getFullYear()) {
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatSourceLabel(item: LibraryItem): string {
  if (item.source_kind === 'circle') {
    return item.parent_group_name
      ? `${item.source_name} · ${item.parent_group_name}`
      : item.source_name;
  }
  return item.source_name;
}

function formatAudioSeconds(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const total = Math.floor(secs);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface SignedUrlState {
  url: string | null;
  loading: boolean;
}

function useLibrarySignedUrl(item: LibraryItem): SignedUrlState {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getSignedMediaUrl(item.storage_path, item.id, true, item.created_at)
      .then((signed) => {
        if (active) {
          setUrl(signed);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setUrl(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [item.id, item.storage_path, item.created_at]);

  return { url, loading };
}

const LibraryGridTile: React.FC<{
  item: LibraryItem;
  onSelect: (item: LibraryItem, url: string) => void;
}> = ({ item, onSelect }) => {
  const { url, loading } = useLibrarySignedUrl(item);

  return (
    <button
      id={`library-item-${item.id}`}
      type="button"
      disabled={!url}
      onClick={() => {
        if (url) onSelect(item, url);
      }}
      className="relative aspect-square rounded-[14px] overflow-hidden bg-neutral-200 ring-[0.5px] ring-black/[0.06] cursor-pointer disabled:cursor-default active:scale-[0.98] transition-transform"
    >
      {loading ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
        </div>
      ) : url && item.media_type === 'video' ? (
        <>
          <video
            src={url}
            preload="metadata"
            muted
            playsInline
            controlsList="nodownload"
            disablePictureInPicture
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full object-cover bg-black select-none"
          />
          <span className="absolute inset-0 bg-black/15 flex items-center justify-center">
            <span className="w-8 h-8 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow">
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </span>
          </span>
        </>
      ) : url ? (
        <img
          src={url}
          alt={item.original_filename || 'Saved media'}
          loading="lazy"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[11px] text-neutral-400">
          Unavailable
        </div>
      )}
    </button>
  );
};

const LibraryVoiceRow: React.FC<{
  item: LibraryItem;
  currentUserId: string;
  onOpenSource?: (item: LibraryItem) => void;
}> = ({ item, currentUserId, onOpenSource }) => {
  const { url, loading } = useLibrarySignedUrl(item);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  const canDownload = item.allow_recipient_save || item.uploader_id === currentUserId;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !url) return;
    if (el.paused) {
      el.playbackRate = rate;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div
      id={`library-voice-${item.id}`}
      className="px-4 py-3 space-y-2"
    >
      {url && (
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration || 0);
            e.currentTarget.playbackRate = rate;
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
          className="hidden"
        />
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!url || loading}
          aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
          className="w-9 h-9 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 active:scale-95 transition-transform"
        >
          {loading ? (
            <div className="w-3.5 h-3.5 border-2 border-white/35 border-t-white rounded-full animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <VoiceWaveform
            seed={item.id}
            progressPct={progressPct}
            isPlaying={isPlaying}
            tone="on-light"
            duration={duration}
            currentTime={currentTime}
            disabled={!url}
            ariaLabel="Seek voice note"
            onSeek={(nextVal) => {
              if (!audioRef.current || !Number.isFinite(nextVal)) return;
              audioRef.current.currentTime = nextVal;
              setCurrentTime(nextVal);
            }}
          />
          <div className="flex items-center justify-between text-[11px] text-neutral-500 tabular-nums">
            <span className="truncate pr-2">
              {isPlaying || currentTime > 0
                ? formatAudioSeconds(currentTime)
                : duration > 0
                ? formatAudioSeconds(duration)
                : 'Voice note'}
              {' · '}
              {formatSourceLabel(item)}
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={cycleRate}
                disabled={!url}
                className="px-1.5 py-0.5 rounded-full bg-black/[0.06] text-neutral-700 text-[10px] font-semibold leading-none cursor-pointer disabled:opacity-40"
              >
                {rate}x
              </button>
              <span>{formatSavedDate(item.saved_at)}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canDownload && url && (
            <a
              href={url}
              download={item.original_filename || 'voice-note'}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Download voice note"
              className="w-8 h-8 rounded-full hover:bg-black/[0.06] text-neutral-500 flex items-center justify-center"
            >
              <Download className="w-4 h-4" />
            </a>
          )}
          {onOpenSource && (
            <button
              type="button"
              onClick={() => onOpenSource(item)}
              aria-label="Open conversation"
              className="w-8 h-8 rounded-full hover:bg-black/[0.06] text-neutral-500 flex items-center justify-center cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const LibraryFileRow: React.FC<{
  item: LibraryItem;
  currentUserId: string;
  onOpenSource?: (item: LibraryItem) => void;
}> = ({ item, currentUserId, onOpenSource }) => {
  const { url } = useLibrarySignedUrl(item);
  const canDownload = item.allow_recipient_save || item.uploader_id === currentUserId;

  return (
    <div
      id={`library-file-${item.id}`}
      className="px-4 py-3 flex items-center gap-3"
    >
      <div className="w-9 h-9 rounded-[11px] bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
        <FileText className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[14.5px] font-medium text-neutral-900 truncate">
          {item.original_filename || 'Saved file'}
        </p>
        <p className="text-[12px] text-neutral-500 truncate tabular-nums">
          {item.file_size_bytes ? `${formatFileSize(item.file_size_bytes)} · ` : ''}
          {formatSourceLabel(item)} · {formatSavedDate(item.saved_at)}
        </p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {canDownload && url && (
          <a
            href={url}
            download={item.original_filename || 'file'}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Download file"
            className="w-8 h-8 rounded-full hover:bg-black/[0.06] text-neutral-500 flex items-center justify-center"
          >
            <Download className="w-4 h-4" />
          </a>
        )}
        {onOpenSource && (
          <button
            type="button"
            onClick={() => onOpenSource(item)}
            aria-label="Open conversation"
            className="w-8 h-8 rounded-full hover:bg-black/[0.06] text-neutral-500 flex items-center justify-center cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  currentUserId,
  onBack,
  onOpenSource,
}) => {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ item: LibraryItem; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    getMyLibraryItems(filter, 120).then((res) => {
      if (!active) return;
      if (res.error) {
        setError(res.error);
        setItems([]);
      } else {
        setItems(res.data || []);
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [filter]);

  useEffect(() => {
    if (!viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewer]);

  const visualItems = useMemo(
    () => items.filter((i) => i.media_type === 'image' || i.media_type === 'video'),
    [items]
  );
  const audioItems = useMemo(
    () => items.filter((i) => i.media_type === 'audio'),
    [items]
  );
  const fileItems = useMemo(
    () => items.filter((i) => i.media_type === 'file'),
    [items]
  );

  const showVisual = filter === 'all' || filter === 'visual';
  const showAudio = filter === 'all' || filter === 'audio';
  const showFiles = filter === 'all' || filter === 'file';

  const canDownloadViewer = viewer
    ? viewer.item.allow_recipient_save || viewer.item.uploader_id === currentUserId
    : false;

  return (
    <div
      id="library-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900"
    >
      {/* Floating Header */}
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 flex items-center justify-between shrink-0">
        <button
          id="btn-library-back"
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          Library
        </h1>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Filter Segmented Control */}
      <div className="px-4 pb-3 shrink-0">
        <div
          role="tablist"
          aria-label="Library media type"
          className="grid grid-cols-4 p-1 rounded-[14px] bg-black/[0.06]"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                id={`btn-library-filter-${opt.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.id)}
                className={`h-8 rounded-[10px] text-[13px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-5">
        {error && (
          <div className="px-3.5 py-2.5 rounded-[14px] bg-rose-50 border border-rose-200/80 text-[12.5px] text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="py-16 flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-700 rounded-full animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div
            id="library-empty-state"
            className="mt-8 p-7 rounded-[24px] ios-tile text-center space-y-2.5"
          >
            <div className="w-12 h-12 mx-auto rounded-[14px] bg-black/[0.05] flex items-center justify-center text-neutral-500">
              <Bookmark className="w-5 h-5" />
            </div>
            <p className="text-[15.5px] font-semibold text-neutral-900">
              Nothing saved here yet
            </p>
            <p className="text-[13px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
              Save any photo, video, voice note, or file in a chat, group, or circle to keep it in your Library.
            </p>
          </div>
        ) : (
          <>
            {showVisual && visualItems.length > 0 && (
              <section className="space-y-2">
                {filter === 'all' && (
                  <h2 className="px-1 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Photos &amp; Videos
                  </h2>
                )}
                <div className="grid grid-cols-3 gap-1.5">
                  {visualItems.map((item) => (
                    <LibraryGridTile
                      key={item.id}
                      item={item}
                      onSelect={(selected, url) => setViewer({ item: selected, url })}
                    />
                  ))}
                </div>
              </section>
            )}

            {showAudio && audioItems.length > 0 && (
              <section className="space-y-2">
                {filter === 'all' && (
                  <h2 className="px-1 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Voice Notes
                  </h2>
                )}
                <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                  {audioItems.map((item) => (
                    <LibraryVoiceRow
                      key={item.id}
                      item={item}
                      currentUserId={currentUserId}
                      onOpenSource={onOpenSource}
                    />
                  ))}
                </div>
              </section>
            )}

            {showFiles && fileItems.length > 0 && (
              <section className="space-y-2">
                {filter === 'all' && (
                  <h2 className="px-1 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Files
                  </h2>
                )}
                <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                  {fileItems.map((item) => (
                    <LibraryFileRow
                      key={item.id}
                      item={item}
                      currentUserId={currentUserId}
                      onOpenSource={onOpenSource}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Fullscreen Media Viewer */}
      {viewer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="library-lightbox-modal"
            className="fixed inset-0 z-[110] bg-black/96 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-150"
            onClick={() => setViewer(null)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="absolute top-0 left-0 right-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-6 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-center justify-between gap-2 z-10"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setViewer(null)}
                aria-label="Close viewer"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="min-w-0 text-center">
                <p className="text-[13.5px] font-semibold text-white truncate">
                  {formatSourceLabel(viewer.item)}
                </p>
                <p className="text-[11px] text-white/70 truncate">
                  {viewer.item.uploader_name} · {formatSavedDate(viewer.item.saved_at)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {canDownloadViewer && (
                  <a
                    href={viewer.url}
                    download={viewer.item.original_filename || 'media'}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Download"
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                )}
                {onOpenSource && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewer.item;
                      setViewer(null);
                      onOpenSource(target);
                    }}
                    aria-label="Open conversation"
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div
              className="w-full h-full p-0 sm:p-6 flex items-center justify-center overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {viewer.item.media_type === 'video' ? (
                <video
                  src={viewer.url}
                  controls
                  controlsList="nodownload"
                  disablePictureInPicture={!canDownloadViewer}
                  autoPlay
                  playsInline
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-full h-full max-w-[100vw] max-h-[100dvh] sm:max-w-[92vw] sm:max-h-[90vh] object-contain sm:rounded-2xl shadow-2xl bg-black select-none"
                />
              ) : (
                <img
                  src={viewer.url}
                  alt={viewer.item.original_filename || 'Saved photo'}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-w-[100vw] max-h-[100dvh] sm:max-w-[92vw] sm:max-h-[90vh] object-contain sm:rounded-2xl shadow-2xl select-none"
                />
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
