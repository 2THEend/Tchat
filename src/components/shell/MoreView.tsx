import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { TchatConnection } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface MoreViewProps {
  incomingRequestsCount: number;
  libraryCount?: number;
  streakSetsCount?: number;
  conversations: TchatConversation[];
  connections: TchatConnection[];
  userAvatarUrl?: string | null;
  userName?: string;
  onOpenProfile: () => void;
  onOpenConnections: () => void;
  onOpenRequests: () => void;
  onFindPeople: () => void;
  onOpenLibrary: () => void;
  onOpenStreakSets: () => void;
  onSelectConversation: (conversation: TchatConversation) => void;
  onOpenConnectionChat: (userId: string, partnerProfile?: TchatConnection['other_user']) => void;
}

/* Solid, unboxed SF-Symbol-inspired tile marks (~36-38px optical weight) */
function ProfileTileGlyph({ avatarUrl, name }: { avatarUrl?: string | null; name?: string }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Profile'}
        referrerPolicy="no-referrer"
        className="w-[38px] h-[38px] rounded-[11px] object-cover ring-[0.5px] ring-black/10"
      />
    );
  }
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="#1C1C1E" aria-hidden="true">
      <circle cx="12" cy="8.25" r="4.25" />
      <path d="M4.5 19.25c0-3.5 3.35-5.75 7.5-5.75s7.5 2.25 7.5 5.75a1.25 1.25 0 0 1-1.25 1.25H5.75A1.25 1.25 0 0 1 4.5 19.25Z" />
    </svg>
  );
}

function ConnectionsTileGlyph() {
  return (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="#007AFF" aria-hidden="true">
      <circle cx="8.75" cy="8.5" r="3.5" />
      <path d="M2.5 18.75c0-2.95 2.75-4.85 6.25-4.85s6.25 1.9 6.25 4.85a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1Z" />
      <circle cx="16.5" cy="9.25" r="2.75" opacity="0.52" />
      <path d="M16.25 13.75c2.75 0 5.25 1.5 5.25 4.1a.9.9 0 0 1-.9.9h-4.1c-.13-1.93-.95-3.44-2.16-4.54a7.7 7.7 0 0 1 1.91-.46Z" opacity="0.52" />
    </svg>
  );
}

function RequestsTileGlyph() {
  // Clean solid envelope mark — reads as connection request/invite, not download or alert bell
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.25" y="5" width="19.5" height="14" rx="3.2" fill="#EA580C" />
      <path
        d="M3.6 6.8 11.15 12.2a1.45 1.45 0 0 0 1.7 0l7.55-5.4"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FindPeopleTileGlyph() {
  return (
    <svg width="37" height="37" viewBox="0 0 24 24" fill="#189E68" aria-hidden="true">
      <circle cx="9.75" cy="8.25" r="3.75" />
      <path d="M3 19c0-3.15 3.02-5.25 6.75-5.25S16.5 15.85 16.5 19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path
        d="M19.25 7.5a.9.9 0 0 1 .9.9v1.85H22a.9.9 0 0 1 0 1.8h-1.85v1.85a.9.9 0 0 1-1.8 0v-1.85H16.5a.9.9 0 0 1 0-1.8h1.85V8.4a.9.9 0 0 1 .9-.9Z"
        opacity="0.92"
      />
    </svg>
  );
}

function LibraryTileGlyph() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="3.4" fill="#5856D6" />
      <path
        d="M8.25 4.5h7.5v8.2l-3.75-2.35L8.25 12.7V4.5Z"
        fill="#FFFFFF"
        fillOpacity="0.95"
      />
    </svg>
  );
}

function StreakSetsTileGlyph() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.6 2.8c.2 2.4-.9 4.2-2.2 5.6C9 9.9 7.6 11.4 7.6 13.7a4.6 4.6 0 0 0 9.2 0c0-1.9-.9-3.4-2.1-4.6-.1 1.1-.6 2-1.4 2.5.4-2.8-.1-6.1-.7-8.8Z"
        fill="#FF9500"
      />
      <path
        d="M12.1 18.3a2.1 2.1 0 0 1-2.1-2.1c0-1.1.7-1.9 1.6-2.7.2-.2.6-.1.7.2.2.7.6 1.2 1.1 1.6.4.4.8.8.8 1.5 0 .8-.9 1.5-2.1 1.5Z"
        fill="#FFFFFF"
        fillOpacity="0.9"
      />
    </svg>
  );
}

function triggerTapHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(18);
    }
  } catch {
    // Ignore browsers that disallow programmatic vibration
  }
}

export const MoreView: React.FC<MoreViewProps> = ({
  incomingRequestsCount,
  libraryCount = 0,
  streakSetsCount = 0,
  conversations,
  connections,
  userAvatarUrl,
  userName,
  onOpenProfile,
  onOpenConnections,
  onOpenRequests,
  onFindPeople,
  onOpenLibrary,
  onOpenStreakSets,
  onSelectConversation,
  onOpenConnectionChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingConnections = useMemo(() => {
    if (!normalizedQuery) return [];
    return connections.filter((conn) => {
      const other = conn.other_user;
      if (!other) return false;
      return (
        other.display_name?.toLowerCase().includes(normalizedQuery) ||
        other.username?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [connections, normalizedQuery]);

  const hasSearch = normalizedQuery.length > 0;
  const showCenteredPlaceholder = !isSearchFocused && !searchQuery;

  const tiles = [
    {
      id: 'more-tile-profile',
      title: 'Profile',
      badgeCount: 0,
      glyph: <ProfileTileGlyph avatarUrl={userAvatarUrl} name={userName} />,
      onClick: onOpenProfile,
    },
    {
      id: 'more-tile-connections',
      title: 'Connections',
      badgeCount: 0,
      glyph: <ConnectionsTileGlyph />,
      onClick: onOpenConnections,
    },
    {
      id: 'more-tile-requests',
      title: 'Requests',
      badgeCount: incomingRequestsCount,
      glyph: <RequestsTileGlyph />,
      onClick: onOpenRequests,
    },
    {
      id: 'more-tile-find-people',
      title: 'Find People',
      badgeCount: 0,
      glyph: <FindPeopleTileGlyph />,
      onClick: onFindPeople,
    },
  ];

  return (
    <div
      id="more-view"
      className="flex-1 flex flex-col min-h-0 bg-[#F2F2F5] text-neutral-900 relative"
    >
      {/* Clean Symmetrical 2×3 Flat Tile Grid or Search Results */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-36">
        {hasSearch ? (
          <div id="more-search-results" className="space-y-3">
            <div className="flex items-center px-1 text-xs text-neutral-500">
              <span className="font-medium text-neutral-700">Connections</span>
            </div>

            <div className="space-y-2">
              {matchingConnections.map((conn) => {
                const other = conn.other_user;
                if (!other) return null;
                const name = other.display_name || other.username;
                const existingConv = conversations.find(
                  (c) => c.other_participant?.id === other.id
                );
                return (
                  <button
                    key={`conn-${conn.id}`}
                    type="button"
                    onClick={() =>
                      existingConv
                        ? onSelectConversation(existingConv)
                        : onOpenConnectionChat(other.id, other)
                    }
                    className="w-full p-3 rounded-[18px] ios-tile hover:bg-neutral-50 flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
                      {other.avatar_url ? (
                        <img
                          src={other.avatar_url}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[12px] font-semibold uppercase text-neutral-600">
                          {getFeedInitials(other.display_name, other.username)}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-900 truncate">
                        {name}
                      </p>
                      <p className="text-xs text-neutral-500 truncate">
                        @{other.username}
                      </p>
                    </div>
                  </button>
                );
              })}

              {matchingConnections.length === 0 && (
                <div className="p-6 rounded-[20px] ios-tile text-center space-y-1">
                  <p className="text-sm font-medium text-neutral-800">Not in your connections</p>
                  <p className="text-xs text-neutral-500">
                    Search all of Tchat to find someone new.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onFindPeople}
                className="w-full p-3 rounded-[18px] ios-tile hover:bg-neutral-50 flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#189E68]/10 text-[#189E68] flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-neutral-900 truncate">
                    Find “{searchQuery.trim()}” in Find People
                  </p>
                  <p className="text-xs text-neutral-500 truncate">
                    Look up users by username
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5">
            {tiles.map((tile) => (
              <button
                key={tile.id}
                id={tile.id}
                type="button"
                onClick={() => {
                  triggerTapHaptic();
                  tile.onClick();
                }}
                className="p-5 rounded-[24px] ios-tile hover:bg-[#FAFAFC] flex flex-col items-start justify-between aspect-[1.08/1] min-h-[144px] text-left transition-[transform,opacity,background-color] duration-[120ms] ease-out cursor-pointer active:scale-[0.97] active:opacity-85 active:bg-neutral-100"
              >
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="text-[16px] font-semibold tracking-[-0.02em] text-neutral-900 leading-tight truncate">
                    {tile.title}
                  </span>
                  {tile.badgeCount > 0 && (
                    <span
                      aria-label={`${tile.badgeCount} pending`}
                      className="min-w-[21px] h-[21px] px-1.5 rounded-full bg-[#FF3B30] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums"
                    >
                      {tile.badgeCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center">
                  {tile.glyph}
                </div>
              </button>
            ))}

            {/* Symmetrical bottom row: Library + Streak Sets */}
            <button
              id="more-tile-library"
              type="button"
              onClick={() => {
                triggerTapHaptic();
                onOpenLibrary();
              }}
              className="p-5 rounded-[24px] ios-tile hover:bg-[#FAFAFC] flex flex-col items-start justify-between aspect-[1.08/1] min-h-[144px] text-left transition-[transform,opacity,background-color] duration-[120ms] ease-out cursor-pointer active:scale-[0.97] active:opacity-85 active:bg-neutral-100"
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-[16px] font-semibold tracking-[-0.02em] text-neutral-900 leading-tight truncate">
                  Library
                </span>
                {libraryCount > 0 && (
                  <span className="text-[13px] font-medium text-neutral-400 tabular-nums shrink-0">
                    {libraryCount}
                  </span>
                )}
              </div>
              <div className="flex items-center">
                <LibraryTileGlyph />
              </div>
            </button>

            <button
              id="more-tile-streak-sets"
              type="button"
              onClick={() => {
                triggerTapHaptic();
                onOpenStreakSets();
              }}
              className="p-5 rounded-[24px] ios-tile hover:bg-[#FAFAFC] flex flex-col items-start justify-between aspect-[1.08/1] min-h-[144px] text-left transition-[transform,opacity,background-color] duration-[120ms] ease-out cursor-pointer active:scale-[0.97] active:opacity-85 active:bg-neutral-100"
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-[16px] font-semibold tracking-[-0.02em] text-neutral-900 leading-tight truncate">
                  Streak Sets
                </span>
                {streakSetsCount > 0 && (
                  <span className="text-[13px] font-medium text-neutral-400 tabular-nums shrink-0">
                    {streakSetsCount}
                  </span>
                )}
              </div>
              <div className="flex items-center">
                <StreakSetsTileGlyph />
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Liquid Glass Floating Search Pill with balanced horizontal margins */}
      <div className="absolute left-0 right-0 bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] px-5 z-20 pointer-events-none">
        <div className="pointer-events-auto">
          <div className="relative flex items-center gap-2 h-12 px-4 rounded-full ios-glass">
            <Search className="w-[18px] h-[18px] text-neutral-500 shrink-0 stroke-[2]" />
            <input
              id="more-search-input"
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={showCenteredPlaceholder ? '' : 'Find a connection'}
              aria-label="Search connections"
              className="flex-1 bg-transparent text-[15px] text-neutral-900 placeholder-neutral-500 focus:outline-none min-w-0"
            />
            {showCenteredPlaceholder && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-[15px] font-normal text-neutral-500 whitespace-nowrap"
              >
                Connections
              </span>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
