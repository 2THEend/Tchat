import React, { useState } from 'react';
import { Phone, Video, X } from 'lucide-react';
import { RoomCall, RoomCallMode } from '../../domains/calls/roomCallsService';
import { getFeedInitials } from '../../domains/feed/validation';

interface RoomCallBannerCardProps {
  call: RoomCall;
  currentUserId: string;
  onJoinOrOpen: () => void;
}

/**
 * Calm opt-in banner card rendered inside a Group or Circle when a Room Call is live.
 * No ringing, no flashing alarms — just a quiet invitation to join.
 */
export const RoomCallBannerCard: React.FC<RoomCallBannerCardProps> = ({
  call,
  currentUserId,
  onJoinOrOpen,
}) => {
  const isAlreadyIn = call.participants.some((p) => p.user_id === currentUserId);
  const count = call.participants.length;
  const label = call.title || (call.mode === 'video' ? 'Video call' : 'Voice call');

  return (
    <div className="shrink-0 px-3.5 pt-2.5 pb-1 z-10">
      <div className="w-full px-3.5 py-2.5 rounded-[18px] ios-tile border border-[#34C759]/25 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative flex items-center justify-center w-8 h-8 rounded-[11px] bg-[#34C759]/12 text-[#248A3D] shrink-0">
            {call.mode === 'video' ? (
              <Video className="w-4 h-4 stroke-[2.1]" />
            ) : (
              <Phone className="w-4 h-4 stroke-[2.1]" />
            )}
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#34C759] ring-2 ring-white" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-neutral-900 truncate leading-tight">
              {label}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="flex items-center -space-x-1.5 shrink-0">
                {call.participants.slice(0, 3).map((p) =>
                  p.avatar_url ? (
                    <img
                      key={p.user_id}
                      src={p.avatar_url}
                      alt={p.display_name || p.username}
                      referrerPolicy="no-referrer"
                      className="w-4.5 h-4.5 rounded-[5px] object-cover ring-1 ring-white"
                    />
                  ) : (
                    <span
                      key={p.user_id}
                      className="w-4.5 h-4.5 rounded-[5px] bg-neutral-200 text-neutral-600 text-[8.5px] font-semibold flex items-center justify-center ring-1 ring-white uppercase"
                    >
                      {getFeedInitials(p.display_name, p.username).slice(0, 1)}
                    </span>
                  )
                )}
              </div>
              <span className="text-[12px] text-neutral-500 tabular-nums truncate">
                {count === 0 ? 'Waiting…' : `${count} in call`}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onJoinOrOpen}
          className={`h-8.5 px-3.5 rounded-full text-[13px] font-semibold shrink-0 active:scale-95 transition-transform cursor-pointer ${
            isAlreadyIn
              ? 'bg-[#34C759] text-white'
              : 'bg-[#007AFF] text-white'
          }`}
        >
          {isAlreadyIn ? 'Open' : 'Join'}
        </button>
      </div>
    </div>
  );
};

interface StartRoomCallSheetProps {
  roomName: string;
  isStarting: boolean;
  error?: string | null;
  onClose: () => void;
  onStart: (mode: RoomCallMode, title: string) => void;
}

/**
 * Clean opt-in sheet for starting a Group or Circle Room Call.
 */
export const StartRoomCallSheet: React.FC<StartRoomCallSheetProps> = ({
  roomName,
  isStarting,
  error,
  onClose,
  onStart,
}) => {
  const [title, setTitle] = useState('');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isStarting) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-sm bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
              Start a room call
            </h2>
            <p className="text-[13px] text-neutral-500 mt-0.5 leading-snug">
              Posts a quiet card in <span className="font-medium text-neutral-700">{roomName}</span>.
              Members join when they&apos;re ready — no loud ringing.
            </p>
          </div>
          <button
            type="button"
            disabled={isStarting}
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-black/[0.06] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="text"
          maxLength={60}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional title (e.g. Quick catch-up)"
          className="w-full h-11 px-3.5 rounded-[14px] ios-tile text-[14.5px] text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
        />

        {error && (
          <p className="text-[12.5px] text-[#FF3B30] px-1">{error}</p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isStarting}
            onClick={() => onStart('audio', title)}
            className="h-12 rounded-[16px] bg-[#007AFF] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            <span>Voice</span>
          </button>
          <button
            type="button"
            disabled={isStarting}
            onClick={() => onStart('video', title)}
            className="h-12 rounded-[16px] ios-tile text-neutral-900 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Video className="w-4 h-4 text-[#007AFF]" />
            <span>Video</span>
          </button>
        </div>
      </div>
    </div>
  );
};
