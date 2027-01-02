import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Loader2, Search, Sparkles, X } from 'lucide-react';
import {
  STICKER_CATEGORIES,
  StickerCategoryId,
  filterStickers,
  getRecentStickerEmojis,
  pushRecentStickerEmoji,
} from '../../domains/stickers/stickersData';
import {
  GifItem,
  fetchGifAsFile,
  getConfiguredGifProvider,
  searchGifs,
} from '../../domains/stickers/gifService';

type PickerTab = 'stickers' | 'gifs';

interface StickerGifPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSticker: (emoji: string) => void;
  onSelectGifFile: (file: File) => void;
}

export const StickerGifPicker: React.FC<StickerGifPickerProps> = ({
  isOpen,
  onClose,
  onSelectSticker,
  onSelectGifFile,
}) => {
  const [activeTab, setActiveTab] = useState<PickerTab>('stickers');
  const [query, setQuery] = useState<string>('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<StickerCategoryId>('all');

  // GIF search state
  const gifProvider = useMemo(() => getConfiguredGifProvider(), []);
  const isGifConfigured = gifProvider !== null;
  const [gifItems, setGifItems] = useState<GifItem[]>([]);
  const [isLoadingGifs, setIsLoadingGifs] = useState<boolean>(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [downloadingGifId, setDownloadingGifId] = useState<string | null>(null);

  const gifFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const loadedRecent = getRecentStickerEmojis();
    setRecentEmojis(loadedRecent);
    setSelectedCategory((prev) => {
      if (prev === 'recent' && loadedRecent.length === 0) return 'all';
      return prev;
    });
    setGifError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'gifs' || !isGifConfigured) return;
    let cancelled = false;
    setIsLoadingGifs(true);
    setGifError(null);
    const timer = window.setTimeout(() => {
      searchGifs(query, 24).then((res) => {
        if (cancelled) return;
        setGifItems(res.items);
        setGifError(res.error);
        setIsLoadingGifs(false);
      });
    }, query.trim() ? 320 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeTab, isGifConfigured, query]);

  const visibleCategories = useMemo(
    () =>
      recentEmojis.length > 0
        ? STICKER_CATEGORIES
        : STICKER_CATEGORIES.filter((c) => c.id !== 'recent'),
    [recentEmojis.length]
  );

  const filteredStickers = useMemo(
    () => filterStickers(query, selectedCategory, recentEmojis),
    [query, selectedCategory, recentEmojis]
  );

  const handlePickSticker = (emoji: string) => {
    const next = pushRecentStickerEmoji(emoji);
    setRecentEmojis(next);
    onSelectSticker(emoji);
    onClose();
  };

  const handlePickGif = async (gif: GifItem) => {
    if (downloadingGifId) return;
    setDownloadingGifId(gif.id);
    setGifError(null);
    const res = await fetchGifAsFile(gif);
    setDownloadingGifId(null);
    if (res.error || !res.file) {
      setGifError(res.error || 'Could not load that GIF.');
      return;
    }
    onSelectGifFile(res.file);
    onClose();
  };

  const handleDeviceGifChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onSelectGifFile(file);
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="sticker-gif-picker-backdrop"
      className="fixed inset-0 z-[105] bg-black/25 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="sticker-gif-picker-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Stickers and GIFs"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[400px] max-h-[76dvh] h-[440px] rounded-t-[28px] sm:rounded-[26px] bg-[#F2F2F5]/96 backdrop-blur-2xl ring-[0.5px] ring-black/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden text-neutral-900 animate-in slide-in-from-bottom-4 duration-200"
      >
        <input
          ref={gifFileInputRef}
          type="file"
          accept="image/gif"
          onChange={handleDeviceGifChange}
          className="hidden"
          id="picker-device-gif-input"
        />

        {/* Drag indicator on mobile */}
        <div className="w-9 h-1 rounded-full bg-neutral-300 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header: Segmented control + close */}
        <div className="px-3.5 pt-2.5 pb-2 flex items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Picker mode"
            className="flex-1 grid grid-cols-2 p-1 rounded-[12px] bg-black/[0.06]"
          >
            <button
              id="btn-picker-tab-stickers"
              type="button"
              role="tab"
              aria-selected={activeTab === 'stickers'}
              onClick={() => {
                setActiveTab('stickers');
                setQuery('');
              }}
              className={`h-8 rounded-[9px] text-[13px] font-semibold transition-all cursor-pointer ${
                activeTab === 'stickers'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Stickers
            </button>
            <button
              id="btn-picker-tab-gifs"
              type="button"
              role="tab"
              aria-selected={activeTab === 'gifs'}
              onClick={() => {
                setActiveTab('gifs');
                setQuery('');
              }}
              className={`h-8 rounded-[9px] text-[13px] font-semibold transition-all cursor-pointer ${
                activeTab === 'gifs'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              GIFs
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close picker"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-600 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search bar (shown on stickers, and on GIFs when live search is configured) */}
        {(activeTab === 'stickers' || isGifConfigured) && (
          <div className="px-3.5 pb-2 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sticker-gif-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={activeTab === 'stickers' ? 'Search stickers' : 'Search GIFs'}
                className="w-full h-9 pl-9 pr-8 rounded-[12px] bg-white ring-[0.5px] ring-black/[0.08] text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/35"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-black/[0.08] text-neutral-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sticker Category Tabs */}
        {activeTab === 'stickers' && !query.trim() && (
          <div className="px-3.5 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {visibleCategories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`h-7 px-3 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-black/[0.06] text-neutral-700 hover:bg-black/[0.1]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {activeTab === 'stickers' ? (
            filteredStickers.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 text-neutral-500">
                <Sparkles className="w-5 h-5 mb-2 text-neutral-400" />
                <p className="text-[13.5px] font-medium text-neutral-700">No matching stickers</p>
                <p className="text-[12px] text-neutral-400 mt-0.5">Try words like calm, wave, or party</p>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5 pt-1">
                {filteredStickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    title={sticker.label}
                    aria-label={sticker.label}
                    onClick={() => handlePickSticker(sticker.emoji)}
                    className="aspect-square rounded-[14px] hover:bg-black/[0.06] active:scale-90 flex items-center justify-center text-[34px] leading-none transition-transform cursor-pointer select-none"
                  >
                    {sticker.emoji}
                  </button>
                ))}
              </div>
            )
          ) : !isGifConfigured ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 space-y-3.5">
              <div className="w-12 h-12 rounded-[16px] bg-white ring-[0.5px] ring-black/[0.07] shadow-xs flex items-center justify-center text-neutral-500">
                <ImagePlus className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-[260px]">
                <p className="text-[15px] font-semibold text-neutral-900">
                  Share a GIF from your device
                </p>
                <p className="text-[12.5px] text-neutral-500 leading-relaxed">
                  Live GIF search activates once a Tenor or Giphy key is configured. You can still send any animated GIF right now.
                </p>
              </div>
              <button
                id="btn-pick-device-gif"
                type="button"
                onClick={() => gifFileInputRef.current?.click()}
                className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13.5px] font-semibold flex items-center gap-2 cursor-pointer transition-colors active:scale-95"
              >
                <ImagePlus className="w-4 h-4" />
                <span>Choose GIF</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11.5px] text-neutral-500">
                  {query.trim() ? 'Results' : 'Trending'} · powered by{' '}
                  {gifProvider === 'tenor' ? 'Tenor' : 'Giphy'}
                </span>
                <button
                  type="button"
                  onClick={() => gifFileInputRef.current?.click()}
                  className="text-[12px] font-medium text-[#007AFF] hover:opacity-80 flex items-center gap-1 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>From device</span>
                </button>
              </div>

              {gifError && (
                <div className="px-3 py-2 rounded-[12px] bg-rose-50 border border-rose-200/80 text-[12px] text-rose-700 text-center">
                  {gifError}
                </div>
              )}

              {isLoadingGifs ? (
                <div className="py-12 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
                </div>
              ) : gifItems.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-neutral-500">
                  No GIFs found for that search.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {gifItems.map((gif) => {
                    const isBusy = downloadingGifId === gif.id;
                    return (
                      <button
                        key={gif.id}
                        type="button"
                        disabled={Boolean(downloadingGifId)}
                        onClick={() => handlePickGif(gif)}
                        className="relative aspect-[4/3] rounded-[12px] overflow-hidden bg-black/[0.06] cursor-pointer active:scale-[0.98] transition-transform disabled:opacity-65"
                      >
                        <img
                          src={gif.previewUrl}
                          alt={gif.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {isBusy && (
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Loader2 className="w-5 h-5 animate-spin text-white" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
