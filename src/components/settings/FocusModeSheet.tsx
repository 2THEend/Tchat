import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Moon, Check, Search, Loader2 } from 'lucide-react';
import {
  formatFocusUntilLabel,
  getTomorrowMorningTimestamp,
  useFocusMode,
} from '../../domains/focus/focusService';
import { getConnections } from '../../domains/connections/connectionsService';
import { TchatConnection } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface FocusModeSheetProps {
  isOpen: boolean;
  currentUserId: string;
  onClose: () => void;
}

type DurationPreset = 'indefinite' | '30m' | '1h' | '2h' | 'morning';

const DURATION_OPTIONS: Array<{ id: DurationPreset; label: string }> = [
  { id: 'indefinite', label: 'Until off' },
  { id: '30m', label: '30m' },
  { id: '1h', label: '1h' },
  { id: '2h', label: '2h' },
  { id: 'morning', label: '8 AM' },
];

function computeUntil(preset: DurationPreset): number | null {
  if (preset === 'indefinite') return null;
  if (preset === '30m') return Date.now() + 30 * 60 * 1000;
  if (preset === '1h') return Date.now() + 60 * 60 * 1000;
  if (preset === '2h') return Date.now() + 2 * 60 * 60 * 1000;
  return getTomorrowMorningTimestamp();
}

export function FocusModeSheet({
  isOpen,
  currentUserId,
  onClose,
}: FocusModeSheetProps) {
  const { focus, updateFocus, toggleAllowedUser } = useFocusMode();
  const [connections, setConnections] = useState<TchatConnection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setIsLoading(true);
    getConnections(currentUserId).then((res) => {
      setConnections(res.data || []);
      setIsLoading(false);
    });
  }, [isOpen, currentUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredConnections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return connections.filter((conn) => {
      const other = conn.other_user;
      if (!other) return false;
      if (!q) return true;
      return (
        (other.display_name || '').toLowerCase().includes(q) ||
        (other.username || '').toLowerCase().includes(q)
      );
    });
  }, [connections, search]);

  if (!isOpen) return null;

  const sheet = (
    <div
      id="focus-mode-sheet-backdrop"
      className="fixed inset-0 z-[75] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="focus-mode-sheet"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        <header className="px-5 pt-3 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-indigo-500/12 text-indigo-500 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 stroke-[2.1]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
                Focus Mode
              </h2>
              <p className="text-[12.5px] text-neutral-500 truncate">
                {focus.enabled
                  ? formatFocusUntilLabel(focus.untilTimestamp)
                  : 'Selective quiet delivery'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0"
            aria-label="Close Focus Mode"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {/* Master Toggle & Duration */}
          <div className="p-4 rounded-[22px] ios-tile space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[15.5px] font-semibold text-neutral-900">
                  Focus Mode
                </div>
                <div className="text-[12.5px] text-neutral-500">
                  Quiet alerts except people you allow
                </div>
              </div>
              <button
                id="toggle-focus-mode-master"
                type="button"
                role="switch"
                aria-checked={focus.enabled}
                aria-label="Toggle Focus Mode"
                onClick={() =>
                  updateFocus({
                    enabled: !focus.enabled,
                    untilTimestamp: focus.enabled ? null : focus.untilTimestamp,
                  })
                }
                className={`relative w-[51px] h-[31px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
                  focus.enabled ? 'bg-[#34C759]' : 'bg-black/[0.14]'
                }`}
              >
                <span
                  className={`block w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.18)] transition-transform duration-200 ${
                    focus.enabled ? 'translate-x-[22px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                Quick start
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateFocus({
                        enabled: true,
                        untilTimestamp: computeUntil(opt.id),
                      })
                    }
                    className="h-9 rounded-[11px] bg-black/[0.05] hover:bg-black/[0.09] text-[12px] font-semibold text-neutral-800 transition-colors cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quiet Rules */}
          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-neutral-900">
                  Quiet incoming calls
                </div>
                <div className="text-[12.5px] text-neutral-500">
                  No alerts or vibration from others
                </div>
              </div>
              <button
                id="toggle-focus-silence-calls"
                type="button"
                role="switch"
                aria-checked={focus.silenceCalls}
                aria-label="Quiet incoming calls"
                onClick={() => updateFocus({ silenceCalls: !focus.silenceCalls })}
                className={`relative w-[51px] h-[31px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
                  focus.silenceCalls ? 'bg-[#34C759]' : 'bg-black/[0.14]'
                }`}
              >
                <span
                  className={`block w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.18)] transition-transform duration-200 ${
                    focus.silenceCalls ? 'translate-x-[22px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-neutral-900">
                  Calm unread badges
                </div>
                <div className="text-[12.5px] text-neutral-500">
                  Hide counts for quieted chats
                </div>
              </div>
              <button
                id="toggle-focus-mute-badges"
                type="button"
                role="switch"
                aria-checked={focus.muteBadges}
                aria-label="Calm unread badges"
                onClick={() => updateFocus({ muteBadges: !focus.muteBadges })}
                className={`relative w-[51px] h-[31px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
                  focus.muteBadges ? 'bg-[#34C759]' : 'bg-black/[0.14]'
                }`}
              >
                <span
                  className={`block w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.18)] transition-transform duration-200 ${
                    focus.muteBadges ? 'translate-x-[22px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Allow Breakthrough People */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                Always allow
              </h3>
              <span className="text-[12px] text-neutral-400 tabular-nums">
                {focus.allowedUserIds.length} selected
              </span>
            </div>

            <div className="flex items-center gap-2 h-10 px-3.5 rounded-full bg-white ring-[0.5px] ring-black/[0.08]">
              <Search className="w-4 h-4 text-neutral-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search connections"
                className="flex-1 bg-transparent text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none min-w-0"
              />
            </div>

            {isLoading ? (
              <div className="py-8 flex justify-center text-neutral-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : filteredConnections.length === 0 ? (
              <div className="p-5 rounded-[22px] ios-tile text-center text-[13.5px] text-neutral-500">
                {search.trim() ? 'No matching connections.' : 'No connections yet.'}
              </div>
            ) : (
              <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                {filteredConnections.map((conn) => {
                  const other = conn.other_user;
                  if (!other) return null;
                  const allowed = focus.allowedUserIds.includes(other.id);
                  const name = other.display_name || other.username || 'Connection';
                  const initials = getFeedInitials(other.display_name, other.username);
                  return (
                    <button
                      key={other.id}
                      id={`focus-allow-${other.id}`}
                      type="button"
                      onClick={() => toggleAllowedUser(other.id)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {other.avatar_url ? (
                          <img
                            src={other.avatar_url}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-[11px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-[11px] bg-black/[0.06] flex items-center justify-center text-[12.5px] font-semibold uppercase text-neutral-600 shrink-0">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] font-semibold text-neutral-900 truncate">
                            {name}
                          </p>
                          <p className="text-[12px] text-neutral-500 truncate">
                            @{other.username}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          allowed
                            ? 'bg-[#007AFF] text-white'
                            : 'border-[1.5px] border-black/[0.2]'
                        }`}
                      >
                        {allowed && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
