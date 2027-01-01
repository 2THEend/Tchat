import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Pin, Clock } from 'lucide-react';
import {
  SLOW_MODE_OPTIONS,
  SlowModeSeconds,
  formatSlowModeLabel,
} from '../../domains/groups/roomSettingsService';

interface RoomSettingsSheetProps {
  isOpen: boolean;
  roomName: string;
  initialNote: string | null;
  initialSlowMode: SlowModeSeconds;
  isSaving?: boolean;
  error?: string | null;
  onSave: (note: string | null, slowModeSeconds: SlowModeSeconds) => void;
  onClose: () => void;
}

export const RoomSettingsSheet: React.FC<RoomSettingsSheetProps> = ({
  isOpen,
  roomName,
  initialNote,
  initialSlowMode,
  isSaving = false,
  error = null,
  onSave,
  onClose,
}) => {
  const [noteDraft, setNoteDraft] = useState(initialNote || '');
  const [slowMode, setSlowMode] = useState<SlowModeSeconds>(initialSlowMode);

  useEffect(() => {
    if (!isOpen) return;
    setNoteDraft(initialNote || '');
    setSlowMode(initialSlowMode);
  }, [isOpen, initialNote, initialSlowMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      id="room-settings-sheet-overlay"
      className="fixed inset-0 z-[110] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] animate-in fade-in duration-150"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        id="room-settings-sheet-container"
        className="w-full max-w-md space-y-2.5 animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-[24px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.18)] p-4 space-y-4">
          <div className="text-center space-y-0.5 px-2">
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-neutral-900">
              Room note & slow mode
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate">{roomName}</p>
          </div>

          {/* Pinned Note */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-neutral-700">
                <Pin className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>Pinned note</span>
              </span>
              {noteDraft.length > 0 && (
                <button
                  type="button"
                  onClick={() => setNoteDraft('')}
                  className="text-[12px] font-medium text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              rows={3}
              maxLength={280}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Share a quick reminder, plan, or link..."
              className="w-full rounded-[16px] bg-[#F2F2F5] px-3.5 py-2.5 text-[14.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/35 resize-none"
            />
            <div className="text-right text-[11.5px] text-neutral-400 tabular-nums px-1">
              {noteDraft.length}/280
            </div>
          </div>

          {/* Slow Mode */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-neutral-700">
              <Clock className="w-3.5 h-3.5 text-[#007AFF]" />
              <span>Slow mode</span>
            </div>
            <div className="grid grid-cols-5 p-[3px] rounded-full bg-black/[0.06]">
              {SLOW_MODE_OPTIONS.map((secs) => {
                const active = slowMode === secs;
                return (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => setSlowMode(secs)}
                    className={`h-[34px] rounded-full text-[12.5px] font-semibold transition-all cursor-pointer tabular-nums ${
                      active
                        ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {formatSlowModeLabel(secs)}
                  </button>
                );
              })}
            </div>
            <p className="text-[11.5px] text-neutral-500 px-1">
              Members wait between messages. Admins and mods are exempt.
            </p>
          </div>

          {error && (
            <p className="text-[12.5px] text-[#FF3B30] text-center bg-red-50 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            id="btn-save-room-settings"
            type="button"
            disabled={isSaving}
            onClick={() => onSave(noteDraft.trim() || null, slowMode)}
            className="w-full h-12 rounded-[14px] bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save</span>
          </button>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="w-full h-[52px] rounded-[20px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.12)] text-[#007AFF] text-[16.5px] font-semibold hover:bg-white transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
};
