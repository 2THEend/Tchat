import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, AlertCircle } from 'lucide-react';
import { TchatStreak, StreakType } from '../../../domains/streaks/types';
import { initiateStreak, endStreak } from '../../../domains/streaks/streaksService';
import { canEndStreak } from '../../../domains/streaks/validation';
import { StreakMark } from '../../streaks/StreakMark';
import { formatStreakType, formatStreakDays, getStreakTypeIcon } from './StreakBadges';

interface StreaksModalProps {
  isOpen: boolean;
  onClose: () => void;
  streaks: TchatStreak[];
  conversationId: string;
  partnerName: string;
  currentUserId: string;
  onStreakUpdated: () => void;
}

export const StreaksModal: React.FC<StreaksModalProps> = ({
  isOpen,
  onClose,
  streaks,
  conversationId,
  partnerName,
  currentUserId,
  onStreakUpdated,
}) => {
  const [selectedType, setSelectedType] = useState<StreakType | null>(null);
  const [isInitiating, setIsInitiating] = useState<boolean>(false);
  const [confirmingEndStreakId, setConfirmingEndStreakId] = useState<string | null>(null);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedType(null);
    setConfirmingEndStreakId(null);
    setErrorMessage(null);
    setSuccessMessage(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, conversationId, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeOrDormant = streaks.filter(
    (s) => s.state === 'active' || s.state === 'dormant'
  );
  const pendingStreaks = streaks.filter((s) => s.state === 'pending');
  const endedStreaks = streaks.filter(
    (s) => s.state === 'ended' && s.progress_count > 0
  );

  const occupiedTypes = new Set(
    streaks.filter((s) => s.state !== 'ended').map((s) => s.type)
  );

  const allTypes: StreakType[] = ['chat', 'photo', 'video'];
  const availableTypes = allTypes.filter((t) => !occupiedTypes.has(t));

  const handleInitiate = async (type: StreakType) => {
    setSelectedType(type);
    setIsInitiating(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await initiateStreak(conversationId, type);
      if (res.error) {
        setErrorMessage(res.error);
      } else {
        setSuccessMessage(`Sent ${formatStreakType(type)} streak invite to ${partnerName}.`);
        setSelectedType(null);
        onStreakUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send streak invite.');
    } finally {
      setIsInitiating(false);
    }
  };

  const handleEndStreak = async (streak: TchatStreak) => {
    setIsEnding(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await endStreak(streak.id, streak);
      if (res.error) {
        setErrorMessage(res.error);
      } else {
        setSuccessMessage(`Ended ${formatStreakType(streak.type)} streak.`);
        setConfirmingEndStreakId(null);
        onStreakUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to end streak.');
    } finally {
      setIsEnding(false);
    }
  };

  const getTypeDescription = (type: StreakType) => {
    switch (type) {
      case 'chat':
        return 'Both send a message each day.';
      case 'photo':
        return 'Both share a photo each day.';
      case 'video':
        return 'Both share a video each day.';
    }
  };

  return createPortal(
    <div
      id="streaks-modal-backdrop"
      className="fixed inset-0 bg-black/35 backdrop-blur-xs z-[105] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="streaks-modal-sheet"
        className="w-full sm:max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] flex flex-col max-h-[85vh] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
      >
        <div className="pt-2.5 flex justify-center sm:hidden">
          <div className="w-9 h-1 rounded-full bg-neutral-300" />
        </div>

        {/* Header */}
        <div className="relative flex items-center justify-between px-4 py-3 border-b border-black/[0.06] shrink-0">
          <div className="w-12" aria-hidden="true" />
          <h2 className="text-[16px] font-semibold text-neutral-900 tracking-tight flex items-center gap-1.5">
            <StreakMark className="w-4 h-3 text-amber-600" />
            <span>Streaks</span>
          </h2>
          <button
            id="btn-close-streaks-modal"
            type="button"
            onClick={onClose}
            className="text-[15px] font-semibold text-[#007AFF] hover:opacity-75 transition-opacity cursor-pointer py-1 px-1"
          >
            Done
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-5">
          {errorMessage && (
            <div className="p-3 bg-red-50 ring-[0.5px] ring-red-200 rounded-2xl text-red-700 text-[13px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
              <span className="flex-1">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 ring-[0.5px] ring-emerald-200 rounded-2xl text-emerald-800 text-[13px] flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="flex-1">{successMessage}</span>
            </div>
          )}

          {/* Current streaks */}
          <div className="space-y-1.5">
            <h3 className="px-2 text-[12px] font-medium text-neutral-500">
              With {partnerName}
            </h3>

            {activeOrDormant.length === 0 && pendingStreaks.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] text-center shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                <p className="text-[14px] font-medium text-neutral-800">
                  No streaks yet
                </p>
                <p className="text-[12.5px] text-neutral-500 mt-0.5">
                  Start one below. Both of you agree before it begins.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                {activeOrDormant.map((streak) => {
                  const isDormant = streak.state === 'dormant';
                  const isConfirmingEnd = confirmingEndStreakId === streak.id;

                  return (
                    <div
                      key={streak.id}
                      id={`streak-card-${streak.type}`}
                      className="p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isDormant
                                ? 'bg-neutral-100 text-neutral-400'
                                : 'bg-amber-50 text-amber-600'
                            }`}
                          >
                            {getStreakTypeIcon(streak.type, 'w-4 h-4')}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[15px] font-semibold text-neutral-900">
                                {formatStreakType(streak.type)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[12px] font-semibold tabular-nums ${
                                  isDormant ? 'text-neutral-400' : 'text-amber-600'
                                }`}
                              >
                                {isDormant ? (
                                  <Clock className="w-3 h-3" />
                                ) : (
                                  <StreakMark className="w-3.5 h-2.5 text-amber-600" />
                                )}
                                {formatStreakDays(streak.progress_count)}
                              </span>
                            </div>
                            <p className="text-[12px] text-neutral-500 mt-0.5">
                              {isDormant
                                ? 'Paused — send again to continue'
                                : streak.has_qualifying_today
                                ? `Done for today`
                                : `Send a ${streak.type} today`}
                            </p>
                          </div>
                        </div>

                        {canEndStreak(streak.state) && !isConfirmingEnd && (
                          <button
                            id={`btn-end-streak-${streak.type}`}
                            type="button"
                            onClick={() => setConfirmingEndStreakId(streak.id)}
                            className="h-8 px-3 rounded-full bg-neutral-100 hover:bg-red-50 text-neutral-600 hover:text-[#FF3B30] text-[12px] font-medium transition-colors cursor-pointer shrink-0"
                          >
                            End
                          </button>
                        )}
                      </div>

                      {isConfirmingEnd && (
                        <div
                          id={`confirm-end-streak-${streak.type}`}
                          className="p-3 rounded-xl bg-neutral-50 ring-[0.5px] ring-black/[0.06] space-y-2.5"
                        >
                          <p className="text-[12.5px] text-neutral-700 leading-snug">
                            End this {formatStreakType(streak.type).toLowerCase()} streak? Your{' '}
                            <span className="font-semibold">{formatStreakDays(streak.progress_count)}</span>{' '}
                            history will be kept.
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              id={`btn-confirm-end-streak-${streak.type}`}
                              type="button"
                              onClick={() => handleEndStreak(streak)}
                              disabled={isEnding}
                              className="h-8 px-3.5 rounded-full bg-[#FF3B30] hover:bg-red-600 text-white text-[12.5px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {isEnding ? 'Ending...' : 'End streak'}
                            </button>
                            <button
                              id={`btn-cancel-end-streak-${streak.type}`}
                              type="button"
                              onClick={() => setConfirmingEndStreakId(null)}
                              disabled={isEnding}
                              className="h-8 px-3.5 rounded-full bg-neutral-200/80 hover:bg-neutral-200 text-neutral-800 text-[12.5px] font-medium transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {pendingStreaks.map((streak) => {
                  const isInitiator = streak.initiator_id === currentUserId;
                  return (
                    <div
                      key={streak.id}
                      className="p-3.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-500 shrink-0">
                          {getStreakTypeIcon(streak.type, 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-medium text-neutral-900">
                            {formatStreakType(streak.type)}
                          </p>
                          <p className="text-[12px] text-neutral-500">
                            {isInitiator ? 'Waiting for response' : `${partnerName} invited you`}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11.5px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full shrink-0">
                        Pending
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Start a Streak */}
          {availableTypes.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="px-2 text-[12px] font-medium text-neutral-500">
                Start a streak
              </h3>
              <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                {availableTypes.map((type) => (
                  <div
                    key={type}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-black/[0.05] flex items-center justify-center text-neutral-700 shrink-0">
                        {getStreakTypeIcon(type, 'w-4 h-4')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-semibold text-neutral-900">
                          {formatStreakType(type)}
                        </div>
                        <div className="text-[12px] text-neutral-500 leading-snug">
                          {getTypeDescription(type)}
                        </div>
                      </div>
                    </div>

                    <button
                      id={`btn-request-streak-${type}`}
                      type="button"
                      onClick={() => handleInitiate(type)}
                      disabled={isInitiating}
                      className="h-8 px-3.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[12.5px] font-semibold transition-colors shrink-0 disabled:opacity-50 cursor-pointer active:scale-95"
                    >
                      {isInitiating && selectedType === type ? 'Sending...' : 'Invite'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="px-2 text-[12px] text-neutral-500 leading-relaxed text-center">
            Missing a day pauses your streak instead of resetting it.
          </p>

          {/* Past / Ended Streaks */}
          {endedStreaks.length > 0 && (
            <div id="ended-streaks-section" className="space-y-1.5">
              <h3 className="px-2 text-[12px] font-medium text-neutral-500">
                Past streaks
              </h3>
              <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05]">
                {endedStreaks.map((streak) => (
                  <div
                    key={streak.id}
                    id={`streak-card-ended-${streak.type}`}
                    className="px-3.5 py-2.5 flex items-center justify-between text-[13px]"
                  >
                    <div className="flex items-center gap-2.5 text-neutral-600">
                      {getStreakTypeIcon(streak.type, 'w-3.5 h-3.5 text-neutral-400')}
                      <span className="font-medium">{formatStreakType(streak.type)}</span>
                    </div>
                    <span className="text-neutral-500 tabular-nums">
                      {formatStreakDays(streak.progress_count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
