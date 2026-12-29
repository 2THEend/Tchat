import React from 'react';
import { User } from 'lucide-react';
import { TchatPresenceUser } from '../../domains/presence/types';

interface ActivePresenceStripProps {
  activeUsers: TchatPresenceUser[];
  onSelectUser: (user: TchatPresenceUser) => void;
}

export const ActivePresenceStrip: React.FC<ActivePresenceStripProps> = ({
  activeUsers,
  onSelectUser,
}) => {
  // Never show the strip if no mutual connections are active
  if (!activeUsers || activeUsers.length === 0) {
    return null;
  }

  return (
    <div id="home-active-presence-strip" className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5 text-xs">
        <div className="flex items-center gap-1.5">
          <h2 className="font-medium text-stone-700">
            Active now
          </h2>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-stone-500 tabular-nums">
            {activeUsers.length}
          </span>
        </div>
        <span className="text-[11px] text-stone-400">
          Mutual connections
        </span>
      </div>

      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 -mx-1 px-1">
        {activeUsers.map((u) => {
          const displayName = u.displayName || u.username;
          return (
            <button
              key={u.userId}
              id={`presence-card-${u.userId}`}
              type="button"
              onClick={() => onSelectUser(u)}
              className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer focus:outline-none active:scale-95 transition-transform"
              title={`${displayName} is currently active on Tchat`}
            >
              <div className="relative w-14 h-14 rounded-2xl bg-white border border-black/[0.06] group-hover:border-black/[0.15] transition-all p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden flex items-center justify-center">
                {u.avatarUrl ? (
                  <img
                    src={u.avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover rounded-[13px]"
                  />
                ) : (
                  <div className="w-full h-full rounded-[13px] bg-stone-100 flex items-center justify-center text-stone-500">
                    <User className="w-6 h-6" />
                  </div>
                )}
                {/* Real Realtime Presence indicator */}
                <span
                  className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white shadow-xs"
                  aria-hidden="true"
                />
              </div>

              <span className="text-[11px] font-medium text-stone-700 group-hover:text-stone-900 truncate max-w-[64px] text-center">
                {displayName}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
