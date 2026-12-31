import React from 'react';
import {
  TchatPresenceUser,
  SignalsState,
  SignalColor,
} from '../../domains/presence/types';
import { getActiveSignalForContact } from '../../domains/presence/presenceService';
import { getFeedInitials } from '../../domains/feed/validation';

interface ActivePresenceStripProps {
  activeUsers: TchatPresenceUser[];
  onSelectUser: (user: TchatPresenceUser) => void;
  signalsState?: SignalsState;
  connectionIds?: Set<string>;
}

const INCOMING_STYLES: Record<
  SignalColor,
  { ring: string; dot: string; label: string; text: string }
> = {
  yellow: {
    ring: 'ring-[2.5px] ring-amber-400 border-amber-400',
    dot: 'bg-amber-400',
    label: 'Nudge',
    text: 'text-amber-600',
  },
  green: {
    ring: 'ring-[2.5px] ring-emerald-500 border-emerald-500',
    dot: 'bg-emerald-500',
    label: 'Free',
    text: 'text-emerald-600',
  },
  red: {
    ring: 'ring-[2.5px] ring-red-400 border-red-400',
    dot: 'bg-red-400',
    label: 'Not now',
    text: 'text-red-500',
  },
};

const OUTGOING_STYLES: Record<
  SignalColor,
  { ring: string; label: string; text: string }
> = {
  yellow: {
    ring: 'ring-[2px] ring-amber-300/90 border-amber-300',
    label: 'Nudged',
    text: 'text-amber-600/90',
  },
  green: {
    ring: 'ring-[2px] ring-emerald-300/90 border-emerald-300',
    label: 'Sent free',
    text: 'text-emerald-600/90',
  },
  red: {
    ring: 'ring-[2px] ring-red-300/90 border-red-300',
    label: 'Sent busy',
    text: 'text-red-500/90',
  },
};

export const ActivePresenceStrip: React.FC<ActivePresenceStripProps> = ({
  activeUsers,
  onSelectUser,
  signalsState,
  connectionIds,
}) => {
  // Never show the strip if no mutual connections are active
  if (!activeUsers || activeUsers.length === 0) {
    return null;
  }

  return (
    <div id="home-active-presence-strip" className="space-y-2">
      <div className="flex items-center px-1 text-[12px]">
        <h2 className="font-medium text-neutral-500">Active now</h2>
      </div>

      <div className="flex items-start gap-3 overflow-x-auto no-scrollbar py-1 -mx-1 px-1">
        {activeUsers.map((u) => {
          const displayName = u.displayName || u.username;
          const initials = getFeedInitials(u.displayName, u.username);

          const activeSignal =
            signalsState && connectionIds
              ? getActiveSignalForContact(u.userId, signalsState, connectionIds)
              : null;

          const isIncoming = activeSignal?.direction === 'incoming';
          const incomingStyle =
            activeSignal && isIncoming ? INCOMING_STYLES[activeSignal.signal.color] : null;
          const outgoingStyle =
            activeSignal && !isIncoming ? OUTGOING_STYLES[activeSignal.signal.color] : null;

          const ringClass = incomingStyle
            ? incomingStyle.ring
            : outgoingStyle
            ? outgoingStyle.ring
            : 'border-black/[0.06] group-hover:border-black/[0.14]';

          const dotClass = incomingStyle ? incomingStyle.dot : 'bg-emerald-500';
          const statusSublabel = incomingStyle
            ? { text: incomingStyle.label, className: incomingStyle.text }
            : outgoingStyle
            ? { text: outgoingStyle.label, className: outgoingStyle.text }
            : null;

          const titleText = incomingStyle
            ? `${displayName} · ${incomingStyle.label}`
            : outgoingStyle
            ? `${displayName} · ${outgoingStyle.label}`
            : `${displayName} is online`;

          return (
            <button
              key={u.userId}
              id={`presence-card-${u.userId}`}
              type="button"
              onClick={() => onSelectUser(u)}
              className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer focus:outline-none active:scale-95 transition-transform"
              title={titleText}
            >
              <div
                className={`relative w-14 h-14 rounded-2xl bg-white border transition-all p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden flex items-center justify-center ${ringClass}`}
              >
                {u.avatarUrl ? (
                  <img
                    src={u.avatarUrl}
                    alt={displayName}
                    draggable={false}
                    className="w-full h-full object-cover rounded-[13px]"
                  />
                ) : (
                  <div className="w-full h-full rounded-[13px] bg-neutral-200/80 flex items-center justify-center text-[15px] font-semibold text-neutral-700">
                    {initials}
                  </div>
                )}
                {/* Real Realtime Presence / Signal dot */}
                <span
                  className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full border-2 border-white shadow-xs ${dotClass}`}
                  aria-hidden="true"
                />
              </div>

              <span className="text-[12px] font-medium text-neutral-700 group-hover:text-neutral-900 truncate max-w-[64px] text-center leading-tight">
                {displayName}
              </span>
              {statusSublabel && (
                <span
                  className={`text-[10px] font-semibold leading-none truncate max-w-[64px] ${statusSublabel.className}`}
                >
                  {statusSublabel.text}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
