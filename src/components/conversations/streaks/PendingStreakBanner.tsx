import React, { useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { TchatStreak } from '../../../domains/streaks/types';
import {
  acceptStreak,
  declineStreak,
  cancelStreak,
} from '../../../domains/streaks/streaksService';
import { formatStreakType, getStreakTypeIcon } from './StreakBadges';

interface PendingStreakBannerProps {
  streak: TchatStreak;
  currentUserId: string;
  partnerName: string;
  onStreakUpdated: () => void;
}

export const PendingStreakBanner: React.FC<PendingStreakBannerProps> = ({
  streak,
  currentUserId,
  partnerName,
  onStreakUpdated,
}) => {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isRecipient = streak.recipient_id === currentUserId;
  const isInitiator = streak.initiator_id === currentUserId;

  if (streak.state !== 'pending') return null;

  const handleAccept = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await acceptStreak(streak.id);
      if (res.error) {
        setActionError(res.error);
      } else {
        onStreakUpdated();
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to accept streak.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await declineStreak(streak.id);
      if (res.error) {
        setActionError(res.error);
      } else {
        onStreakUpdated();
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to decline streak.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await cancelStreak(streak.id);
      if (res.error) {
        setActionError(res.error);
      } else {
        onStreakUpdated();
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to cancel streak request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const typeName = formatStreakType(streak.type);

  return (
    <div
      id={`pending-streak-banner-${streak.id}`}
      className="mx-3.5 mt-2 p-3 rounded-2xl bg-white ring-[0.5px] ring-black/[0.07] shadow-[0_1px_6px_rgba(0,0,0,0.04)] z-10 shrink-0"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
            {getStreakTypeIcon(streak.type, 'w-4 h-4')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-neutral-900 truncate">
              {typeName} streak invite
            </p>
            <p className="text-[12px] text-neutral-500 mt-0.5 leading-snug">
              {isRecipient
                ? `${partnerName} invited you to start one.`
                : `Waiting for ${partnerName} to accept.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isRecipient && (
            <>
              <button
                id={`btn-decline-streak-${streak.id}`}
                type="button"
                onClick={handleDecline}
                disabled={isSubmitting}
                aria-label="Decline streak"
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-600 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                id={`btn-accept-streak-${streak.id}`}
                type="button"
                onClick={handleAccept}
                disabled={isSubmitting}
                className="h-8 px-3 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold text-[12.5px] flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Accept</span>
              </button>
            </>
          )}

          {isInitiator && (
            <button
              id={`btn-cancel-streak-${streak.id}`}
              type="button"
              onClick={handleCancel}
              disabled={isSubmitting}
              className="h-8 px-3 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[12.5px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="mt-2 flex items-center gap-1.5 text-[12px] text-[#FF3B30]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
    </div>
  );
};
