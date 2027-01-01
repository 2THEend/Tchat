import React, { useState, useEffect } from 'react';
import { Phone, Check, X, Clock, AlertCircle } from 'lucide-react';
import { TchatCall, TchatIncomingCall, TchatCallerProfile } from '../../../domains/calls/types';
import {
  formatCallReason,
  getRemainingCallRequestSeconds,
  isPendingIncomingCallForUser,
} from '../../../domains/calls/validation';
import { respondToCall } from '../../../domains/calls/callsService';
import {
  areCallHapticsEnabled,
  triggerBrowserAlert,
} from '../../../domains/settings/preferencesService';
import { shouldQuietCallForUser } from '../../../domains/focus/focusService';

interface GlobalIncomingCallBannerProps {
  call: TchatIncomingCall;
  currentUserId: string;
  onAccept: (acceptedCall: TchatCall, callerProfile?: TchatCallerProfile | null) => void;
  onDismiss: () => void;
}

export const GlobalIncomingCallBanner: React.FC<GlobalIncomingCallBannerProps> = ({
  call,
  currentUserId,
  onAccept,
  onDismiss,
}) => {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getRemainingCallRequestSeconds(call.request_expires_at)
  );

  useEffect(() => {
    setRemainingSeconds(getRemainingCallRequestSeconds(call.request_expires_at));
    if (call.status !== 'pending') return;

    const interval = setInterval(() => {
      const remaining = getRemainingCallRequestSeconds(call.request_expires_at);
      setRemainingSeconds(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        onDismiss();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [call.id, call.request_expires_at, call.status, onDismiss]);

  useEffect(() => {
    if (call.status !== 'pending' || !isPendingIncomingCallForUser(call, currentUserId)) return;
    if (shouldQuietCallForUser(call.initiator_id)) return;
    const name = call.caller_profile?.display_name || call.caller_profile?.username || 'Connection';
    triggerBrowserAlert('Incoming call', `${name} is calling on Tchat`, `call-${call.id}`, call.initiator_id);
    if (areCallHapticsEnabled() && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([120, 80, 120]);
      } catch {
        // Ignore on unsupported devices
      }
    }
  }, [call.id, call.status, call.initiator_id, call.caller_profile, currentUserId]);

  if (!isPendingIncomingCallForUser(call, currentUserId) || remainingSeconds <= 0) {
    return null;
  }

  const callerProfile = call.caller_profile;
  const callerName = callerProfile?.display_name || callerProfile?.username || 'Connection';
  const reasonDisplay = formatCallReason(call);

  const handleAccept = async () => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const res = await respondToCall(call.id, 'accept');
      if (res.error) {
        setActionError(res.error);
        if (
          res.error.toLowerCase().includes('expired') ||
          res.error.toLowerCase().includes('no longer pending')
        ) {
          onDismiss();
        }
      } else if (res.data) {
        onAccept(res.data, callerProfile);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to accept call.');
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
        if (
          res.error.toLowerCase().includes('expired') ||
          res.error.toLowerCase().includes('no longer pending')
        ) {
          onDismiss();
        }
      } else {
        onDismiss();
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to decline call.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="global-incoming-call-banner"
      role="region"
      aria-label="Incoming call request"
      className="mx-3 mt-2 p-3 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_6px_24px_rgba(0,0,0,0.08)] flex flex-col gap-2 shrink-0 z-40"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-[#007AFF]/10 flex items-center justify-center text-[#007AFF] shrink-0">
            <Phone className="w-4 h-4 animate-pulse" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-neutral-900 truncate">
                {callerName}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full tabular-nums shrink-0">
                <Clock className="w-2.5 h-2.5" />
                <span>{remainingSeconds}s</span>
              </span>
            </div>
            <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
              {reasonDisplay}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            id="btn-global-call-decline"
            type="button"
            disabled={isSubmitting}
            onClick={handleDecline}
            aria-label="Decline incoming call"
            className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            id="btn-global-call-accept"
            type="button"
            disabled={isSubmitting}
            onClick={handleAccept}
            aria-label="Accept incoming call"
            className="h-9 px-3.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[13px] font-semibold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Accept</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="flex items-center gap-1.5 text-[12px] text-[#FF3B30] bg-red-50 rounded-xl px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
    </div>
  );
};
