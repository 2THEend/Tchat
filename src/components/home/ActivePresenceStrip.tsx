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
    <div id="home-active-presence-strip" className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Active Now
          </h2>
          <span className="px-1.5 py-0.2 rounded-full bg-stone-850 text-stone-400 text-[10px] font-mono">
            {activeUsers.length}
          </span>
        </div>
        <span className="text-[10px] text-stone-500 font-mono">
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
              className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer focus:outline-none"
              title={`${displayName} is currently active on Tchat`}
            >
              <div className="relative w-14 h-14 rounded-2xl bg-stone-850 border border-stone-800/90 group-hover:border-stone-600 transition-all p-0.5 shadow-sm overflow-hidden flex items-center justify-center">
                {u.avatarUrl ? (
                  <img
                    src={u.avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover rounded-[14px]"
                  />
                ) : (
                  <div className="w-full h-full rounded-[14px] bg-stone-800 flex items-center justify-center text-stone-400">
                    <User className="w-6 h-6" />
                  </div>
                )}
                {/* Subtle live indicator badge */}
                <span 
                  className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-stone-900 shadow-xs" 
                  aria-hidden="true"
                />
              </div>

              <span className="text-[11px] font-medium text-stone-300 group-hover:text-stone-100 truncate max-w-[64px] text-center">
                {displayName}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
