import React, { useState, useEffect } from 'react';
import { Bookmark, X } from 'lucide-react';

const STORAGE_KEY = 'tchat_media_save_tip_seen';

export const FirstUseMediaSaveTip: React.FC = () => {
  const [isVisible, setIsVisible] = useState<boolean>(false);

  useEffect(() => {
    try {
      const seen = localStorage.getItem(STORAGE_KEY);
      if (!seen) {
        setIsVisible(true);
      }
    } catch {
      // Ignore localStorage errors in sandbox
    }
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    try {
      localStorage.setItem(STORAGE_KEY, 'true');
    } catch {
      // Ignore
    }
  };

  if (!isVisible) return null;

  return (
    <div
      id="media-save-education-tip"
      className="mx-3.5 mt-2 p-3 rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] flex items-start gap-2.5 text-[12px] text-neutral-600 shadow-[0_1px_4px_rgba(0,0,0,0.03)] animate-in fade-in slide-in-from-top-2"
    >
      <div className="w-7 h-7 rounded-xl bg-black/[0.05] flex items-center justify-center text-[#007AFF] shrink-0 mt-0.5">
        <Bookmark className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="leading-snug text-neutral-900 font-semibold text-[13px]">
          24-hour media
        </p>
        <p className="text-[12px] text-neutral-500 mt-0.5 leading-relaxed">
          Photos, videos, and voice notes disappear after 24 hours. Tap the menu on any item to save it.
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss tip"
        className="w-7 h-7 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.05] flex items-center justify-center cursor-pointer transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
