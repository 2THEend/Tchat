import React from 'react';
import { MessageSquare, Camera, Video, Plus } from 'lucide-react';
import { TchatStreak, StreakType } from '../../../domains/streaks/types';
import { StreakMark } from '../../streaks/StreakMark';

interface StreakBadgesProps {
  streaks: TchatStreak[];
  onOpenModal: () => void;
  hasPending: boolean;
}

export function getStreakTypeIcon(type: StreakType, className = 'w-3.5 h-3.5') {
  switch (type) {
    case 'chat':
      return <MessageSquare className={className} />;
    case 'photo':
      return <Camera className={className} />;
    case 'video':
      return <Video className={className} />;
  }
}

export function formatStreakType(type: StreakType): string {
  switch (type) {
    case 'chat':
      return 'Chat';
    case 'photo':
      return 'Photo';
    case 'video':
      return 'Video';
  }
}

export function formatStreakDays(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`;
}

export const StreakBadges: React.FC<StreakBadgesProps> = ({
  streaks,
  onOpenModal,
  hasPending,
}) => {
  const activeOrDormant = streaks.filter(
    (s) => s.state === 'active' || s.state === 'dormant'
  );

  return (
    <div
      id="streak-badges-bar"
      className="flex items-center gap-1.5 px-3.5 py-2 bg-[#F2F2F5] border-b border-black/[0.06] overflow-x-auto no-scrollbar text-[12px]"
    >
      {activeOrDormant.length === 0 ? (
        <button
          id="btn-start-streak-inline"
          type="button"
          onClick={onOpenModal}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white ring-[0.5px] ring-black/[0.07] hover:bg-neutral-50 text-neutral-600 transition-colors cursor-pointer shrink-0"
        >
          <StreakMark className="w-3.5 h-2.5 text-neutral-400" />
          <span>Start a streak</span>
          {hasPending && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 ml-0.5" title="Pending request" />
          )}
        </button>
      ) : (
        <>
          {activeOrDormant.map((streak) => {
            const isDormant = streak.state === 'dormant';
            return (
              <button
                key={streak.id}
                id={`btn-streak-badge-${streak.type}`}
                type="button"
                onClick={onOpenModal}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full ring-[0.5px] transition-colors cursor-pointer shrink-0 tabular-nums ${
                  isDormant
                    ? 'bg-white/70 ring-black/[0.06] text-neutral-500'
                    : 'bg-white ring-black/[0.08] text-neutral-900'
                }`}
              >
                <StreakMark
                  className={`w-3.5 h-2.5 shrink-0 ${isDormant ? 'text-neutral-400' : 'text-amber-600'}`}
                />
                <span className="font-medium">{formatStreakType(streak.type)}</span>
                <span className="text-neutral-300">·</span>
                <span>{streak.progress_count}</span>
              </button>
            );
          })}

          {activeOrDormant.length < 3 && (
            <button
              id="btn-more-streaks"
              type="button"
              onClick={onOpenModal}
              title="Manage streaks"
              className="w-7 h-7 rounded-full text-neutral-500 hover:bg-black/[0.05] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}

          {hasPending && (
            <button
              id="btn-pending-indicator"
              type="button"
              onClick={onOpenModal}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium cursor-pointer shrink-0 ml-auto"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>Pending</span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
