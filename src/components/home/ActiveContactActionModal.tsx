import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, MessageSquare, Phone, User } from 'lucide-react';
import {
  TchatPresenceUser,
  SignalColor,
  TchatSignal,
} from '../../domains/presence/types';
import { sendSignal } from '../../domains/presence/presenceService';
import { getFeedInitials } from '../../domains/feed/validation';

interface ActiveContactActionModalProps {
  contact: TchatPresenceUser | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenMessage: (contact: TchatPresenceUser) => void;
  onInitiateCall: (contact: TchatPresenceUser) => void;
  onViewProfile: (userId: string) => void;
  activeSignal?: { direction: 'incoming' | 'outgoing'; signal: TchatSignal } | null;
}

const SIGNAL_BUTTONS: Array<{
  color: SignalColor;
  label: string;
  dotClass: string;
  activeClass: string;
}> = [
  {
    color: 'yellow',
    label: 'Nudge',
    dotClass: 'bg-amber-400',
    activeClass: 'bg-amber-50 ring-amber-400/70 text-amber-800',
  },
  {
    color: 'green',
    label: 'Free',
    dotClass: 'bg-emerald-500',
    activeClass: 'bg-emerald-50 ring-emerald-500/70 text-emerald-800',
  },
  {
    color: 'red',
    label: 'Not now',
    dotClass: 'bg-red-400',
    activeClass: 'bg-red-50 ring-red-400/70 text-red-700',
  },
];

export const ActiveContactActionModal: React.FC<ActiveContactActionModalProps> = ({
  contact,
  isOpen,
  onClose,
  onOpenMessage,
  onInitiateCall,
  onViewProfile,
  activeSignal = null,
}) => {
  const [sendingColor, setSendingColor] = useState<SignalColor | null>(null);
  const [signalFeedback, setSignalFeedback] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSignalFeedback(null);
    setSendingColor(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, contact?.userId, onClose]);

  if (!isOpen || !contact || typeof document === 'undefined') return null;

  const displayName = contact.displayName || contact.username;
  const initials = getFeedInitials(contact.displayName, contact.username);

  const incomingSignal = activeSignal?.direction === 'incoming' ? activeSignal.signal : null;
  const outgoingSignal = activeSignal?.direction === 'outgoing' ? activeSignal.signal : null;

  const statusMeta = incomingSignal
    ? incomingSignal.color === 'yellow'
      ? { dot: 'bg-amber-400', text: 'text-amber-700', label: 'Sent you a nudge' }
      : incomingSignal.color === 'green'
      ? { dot: 'bg-emerald-500', text: 'text-emerald-700', label: 'Free to chat' }
      : { dot: 'bg-red-400', text: 'text-red-600', label: 'Not free right now' }
    : { dot: 'bg-emerald-500', text: 'text-emerald-700', label: 'Active now' };

  const avatarRingClass = incomingSignal
    ? incomingSignal.color === 'yellow'
      ? 'ring-2 ring-amber-400'
      : incomingSignal.color === 'green'
      ? 'ring-2 ring-emerald-500'
      : 'ring-2 ring-red-400'
    : 'ring-[0.5px] ring-black/[0.06]';

  const handleSendSignal = async (color: SignalColor) => {
    if (sendingColor) return;
    setSendingColor(color);
    setSignalFeedback(null);
    const res = await sendSignal(contact.userId, color);
    setSendingColor(null);
    if (!res.ok) {
      setSignalFeedback({ tone: 'error', text: res.error || 'Could not send signal.' });
      return;
    }
    const label =
      color === 'yellow'
        ? 'Nudge sent · lasts 5 min'
        : color === 'green'
        ? 'Shared that you’re free · 5 min'
        : 'Shared not right now · 5 min';
    setSignalFeedback({ tone: 'ok', text: label });
  };

  return createPortal(
    <div
      id="active-contact-action-backdrop"
      className="fixed inset-0 z-[105] bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="active-contact-action-sheet"
        className="w-full sm:max-w-sm bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-2xl text-neutral-900 animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-neutral-300 mx-auto -mt-1 sm:hidden" />

        {/* Contact Identity Header */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl bg-neutral-200/80 flex items-center justify-center text-[14px] font-semibold text-neutral-700 overflow-hidden shrink-0 ${avatarRingClass}`}
            >
              {contact.avatarUrl ? (
                <img
                  src={contact.avatarUrl}
                  alt={displayName}
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-neutral-900 truncate leading-tight">
                {displayName}
              </h3>
              <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
                @{contact.username}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                <span className={`text-[11.5px] font-medium ${statusMeta.text}`}>
                  {statusMeta.label}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Transient 3-Colour Signal Controls */}
        <div className="space-y-2">
          {incomingSignal?.color === 'yellow' ? (
            <div className="p-3 rounded-2xl ios-tile space-y-2.5">
              <p className="text-[12.5px] font-medium text-neutral-700 text-center">
                Respond to {displayName}’s nudge
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-signal-reply-green"
                  type="button"
                  disabled={sendingColor !== null}
                  onClick={() => handleSendSignal('green')}
                  className="h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 ring-[0.5px] ring-emerald-300 text-emerald-800 text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Free now</span>
                </button>
                <button
                  id="btn-signal-reply-red"
                  type="button"
                  disabled={sendingColor !== null}
                  onClick={() => handleSendSignal('red')}
                  className="h-10 rounded-xl bg-red-50 hover:bg-red-100 ring-[0.5px] ring-red-300 text-red-700 text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="w-2 h-2 rounded-full bg-red-400" />
                  <span>Not now</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[12px] font-medium text-neutral-500">
                  Quick signal
                </span>
                <span className="text-[11px] text-neutral-400">
                  Lasts 5 min · no notification
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SIGNAL_BUTTONS.map((btn) => {
                  const isActive = outgoingSignal?.color === btn.color;
                  return (
                    <button
                      key={btn.color}
                      id={`btn-signal-${btn.color}`}
                      type="button"
                      disabled={sendingColor !== null}
                      onClick={() => handleSendSignal(btn.color)}
                      className={`h-10 rounded-xl ring-[0.5px] text-[13px] font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.97] disabled:opacity-50 ${
                        isActive
                          ? btn.activeClass
                          : 'bg-white hover:bg-neutral-50 ring-black/[0.06] text-neutral-800 shadow-[0_1px_3px_rgba(0,0,0,0.03)]'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${btn.dotClass}`} />
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {signalFeedback && (
            <p
              role="status"
              className={`px-1 text-[12px] text-center ${
                signalFeedback.tone === 'error' ? 'text-[#FF3B30]' : 'text-neutral-600'
              }`}
            >
              {signalFeedback.text}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2">
          <button
            id="btn-active-contact-message"
            type="button"
            onClick={() => {
              onClose();
              onOpenMessage(contact);
            }}
            className="w-full h-12 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Message</span>
          </button>

          <div className="rounded-2xl ios-tile overflow-hidden divide-y divide-black/[0.05]">
            <button
              id="btn-active-contact-call"
              type="button"
              onClick={() => {
                onClose();
                onInitiateCall(contact);
              }}
              className="w-full px-4 py-3 text-left text-[15px] font-medium text-neutral-900 hover:bg-black/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Phone className="w-4 h-4 text-[#007AFF]" />
              <span>Request call</span>
            </button>

            <button
              id="btn-active-contact-profile"
              type="button"
              onClick={() => {
                onClose();
                onViewProfile(contact.userId);
              }}
              className="w-full px-4 py-3 text-left text-[15px] font-medium text-neutral-900 hover:bg-black/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
            >
              <User className="w-4 h-4 text-neutral-500" />
              <span>View profile</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
