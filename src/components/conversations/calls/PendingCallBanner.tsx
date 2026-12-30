import React, { useState, useEffect } from 'react';
import { Phone, Check, X, Clock, AlertCircle } from 'lucide-react';
import { TchatCall } from '../../../domains/calls/types';
import {
  formatCallReason,
  getRemainingCallRequestSeconds,
  isCallRequestExpired,
} from '../../../domains/calls/validation';
import { respondToCall, cancelCall } from '../../../domains/calls/callsService';

interface PendingCallBannerProps {
  call: TchatCall;
  currentUserId: string;
  partnerName: string;
  onCallUpdated: () => void;
}

export const PendingCallBanner: React.FC<PendingCallBannerProps> = ({
  call,
  currentUserId,
  partnerName,
  onCallUpdated,
}) => {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getRemainingCallRequestSeconds(call.request_expires_at)
  );

  const isRecipient = call.recipient_id === currentUserId;
  const isInitiator = call.initiator_id === currentUserId;

  useEffect(() => {
    if (call.status !== 'pending') return;

    const interval = setInterval(() => {
      const remaining = getRemainingCallRequestSeconds(call.request_expires_at);
      setRemainingSeconds(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        onCallUpdated();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [call.request_expires_at, call.status, onCallUpdated]);

  if (call.status !== 'pending') return null;

  const isExpired = call.status === 'pending' && isCallRequestExpired(call);
  if (isExpired) return null;

  const handleAccept = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await respondToCall(call.id, 'accept');
      if (res.error) {
        setActionError(res.error);
      } else {
        onCallUpdated();
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to accept call request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await respondToCall(call.id, 'decline');
      if (res.error) {
        setActionError(res.error);
      } else {
        onCallUpdated();
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to decline call request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await cancelCall(call.id);
      if (res.error) {
        setActionError(res.error);
      } else {
        onCallUpdated();
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to cancel call request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedReason = formatCallReason(call);

  return (
    <div
      id={`pending-call-banner-${call.id}`}
      className="mx-3.5 mt-2 p-3 rounded-2xl bg-white ring-[0.5px] ring-black/[0.07] shadow-[0_2px_10px_rgba(0,0,0,0.05)] z-10 animate-in fade-in duration-150 shrink-0"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-[#007AFF]/10 flex items-center justify-center text-[#007AFF] shrink-0">
            <Phone className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[13.5px] font-semibold text-neutral-900 truncate">
                Call request
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full tabular-nums shrink-0">
                <Clock className="w-2.5 h-2.5" />
                {remainingSeconds}s
              </span>
            </div>

            <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
              {isRecipient
                ? `${partnerName} · ${formattedReason}`
                : `Waiting on ${partnerName} · ${formattedReason}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isRecipient ? (
            <>
              <button
                id="btn-decline-call-request"
                type="button"
                onClick={handleDecline}
                disabled={isSubmitting}
                aria-label="Decline call request"
                className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                id="btn-accept-call-request"
                type="button"
                onClick={handleAccept}
                disabled={isSubmitting}
                aria-label="Accept call request"
                className="h-9 px-3.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[13px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Accept</span>
              </button>
            </>
          ) : isInitiator ? (
            <button
              id="btn-cancel-call-request"
              type="button"
              onClick={handleCancel}
              disabled={isSubmitting}
              aria-label="Cancel call request"
              className="h-8 px-3 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[12.5px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </div>

      {actionError && (
        <p className="text-[12px] text-[#FF3B30] flex items-center gap-1.5 mt-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{actionError}</span>
        </p>
      )}
    </div>
  );
};
