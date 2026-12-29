import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { TchatConnection } from '../../domains/connections/types';

interface MoreViewProps {
  connectionsCount: number;
  incomingRequestsCount: number;
  blockedCount?: number;
  conversations: TchatConversation[];
  connections: TchatConnection[];
  userAvatarUrl?: string | null;
  userName?: string;
  onOpenProfile: () => void;
  onOpenConnections: () => void;
  onOpenRequests: () => void;
  onFindPeople: () => void;
  onOpenBlocked: () => void;
  onSelectConversation: (conversation: TchatConversation) => void;
  onOpenConnectionChat: (userId: string, partnerProfile?: TchatConnection['other_user']) => void;
}

/* Solid, unboxed SF-Symbol-inspired tile marks matched optically to ~26-28px */
function ProfileTileGlyph({ avatarUrl, name }: { avatarUrl?: string | null; name?: string }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Profile'}
        referrerPolicy="no-referrer"
        className="w-[28px] h-[28px] rounded-[8px] object-cover ring-[0.5px] ring-black/10"
      />
    );
  }
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="#1C1C1E" aria-hidden="true">
      <circle cx="12" cy="8.25" r="4.25" />
      <path d="M4.5 19.25c0-3.5 3.35-5.75 7.5-5.75s7.5 2.25 7.5 5.75a1.25 1.25 0 0 1-1.25 1.25H5.75A1.25 1.25 0 0 1 4.5 19.25Z" />
    </svg>
  );
}

function ConnectionsTileGlyph() {
  return (
    <svg width="27" height="27" viewBox="0 0 24 24" fill="#007AFF" aria-hidden="true">
      <circle cx="8.75" cy="8.5" r="3.5" />
      <path d="M2.5 18.75c0-2.95 2.75-4.85 6.25-4.85s6.25 1.9 6.25 4.85a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1Z" />
      <circle cx="16.5" cy="9.25" r="2.75" opacity="0.52" />
      <path d="M16.25 13.75c2.75 0 5.25 1.5 5.25 4.1a.9.9 0 0 1-.9.9h-4.1c-.13-1.93-.95-3.44-2.16-4.54a7.7 7.7 0 0 1 1.91-.46Z" opacity="0.52" />
    </svg>
  );
}

function RequestsTileGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="#EA580C" aria-hidden="true">
      <path d="M5.4 4h13.2a2.5 2.5 0 0 1 2.42 1.88L22 12.1v6.4a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18.5v-6.4l.98-6.22A2.5 2.5 0 0 1 5.4 4Z" opacity="0.92" />
      <path d="M3.2 12.5h4.3a1.5 1.5 0 0 1 1.38.91l.42.98a1.5 1.5 0 0 0 1.38.91h2.64a1.5 1.5 0 0 0 1.38-.91l.42-.98a1.5 1.5 0 0 1 1.38-.91h4.3v5.9a1.2 1.2 0 0 1-1.2 1.2H4.4a1.2 1.2 0 0 1-1.2-1.2v-5.9Z" fill="#FFFFFF" opacity="0.28" />
      <path d="M12 6.8a.9.9 0 0 1 .9.9v2.8l1.15-1.15a.85.85 0 1 1 1.2 1.2l-2.6 2.6a.9.9 0 0 1-1.3 0l-2.6-2.6a.85.85 0 1 1 1.2-1.2l1.15 1.15V7.7a.9.9 0 0 1 .9-.9Z" fill="#FFFFFF" />
    </svg>
  );
}

function FindPeopleTileGlyph() {
  return (
    <svg width="27" height="27" viewBox="0 0 24 24" fill="#189E68" aria-hidden="true">
      <circle cx="9.75" cy="8.25" r="3.75" />
      <path d="M3 19c0-3.15 3.02-5.25 6.75-5.25S16.5 15.85 16.5 19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path
        d="M19.25 7.5a.9.9 0 0 1 .9.9v1.85H22a.9.9 0 0 1 0 1.8h-1.85v1.85a.9.9 0 0 1-1.8 0v-1.85H16.5a.9.9 0 0 1 0-1.8h1.85V8.4a.9.9 0 0 1 .9-.9Z"
        opacity="0.92"
      />
    </svg>
  );
}

function BlockedRowGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="m5.7 5.7 12.6 12.6" />
    </svg>
  );
}

export const MoreView: React.FC<MoreViewProps> = ({
  connectionsCount,
  incomingRequestsCount,
  blockedCount = 0,
  conversations,
  connections,
  userAvatarUrl,
  userName,
  onOpenProfile,
  onOpenConnections,
  onOpenRequests,
  onFindPeople,
  onOpenBlocked,
  onSelectConversation,
  onOpenConnectionChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingConversations = useMemo(() => {
    if (!normalizedQuery) return [];
    return conversations.filter((c) => {
      const p = c.other_participant;
      return (
        p?.display_name?.toLowerCase().includes(normalizedQuery) ||
        p?.username?.toLowerCase().includes(normalizedQuery) ||
        c.last_message_preview?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [conversations, normalizedQuery]);

  const matchingConnections = useMemo(() => {
    if (!normalizedQuery) return [];
    const convPartnerIds = new Set(
      matchingConversations.map((c) => c.other_participant?.id).filter(Boolean)
    );
    return connections.filter((conn) => {
      const other = conn.other_user;
      if (!other || convPartnerIds.has(other.id)) return false;
      return (
        other.display_name?.toLowerCase().includes(normalizedQuery) ||
        other.username?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [connections, matchingConversations, normalizedQuery]);

  const hasSearch = normalizedQuery.length > 0;
  const totalResults = matchingConversations.length + matchingConnections.length;
  const showCenteredPlaceholder = !isSearchFocused && !searchQuery;

  const tiles = [
    {
      id: 'more-tile-profile',
      title: 'Profile',
      meta: null as string | null,
      alertDot: false,
      glyph: <ProfileTileGlyph avatarUrl={userAvatarUrl} name={userName} />,
      onClick: onOpenProfile,
    },
    {
      id: 'more-tile-connections',
      title: 'Connections',
      meta: connectionsCount > 0 ? String(connectionsCount) : null,
      alertDot: false,
      glyph: <ConnectionsTileGlyph />,
      onClick: onOpenConnections,
    },
    {
      id: 'more-tile-requests',
      title: 'Requests',
      meta: incomingRequestsCount > 0 ? String(incomingRequestsCount) : null,
      alertDot: incomingRequestsCount > 0,
      glyph: <RequestsTileGlyph />,
      onClick: onOpenRequests,
    },
    {
      id: 'more-tile-find-people',
      title: 'Find People',
      meta: null as string | null,
      alertDot: false,
      glyph: <FindPeopleTileGlyph />,
      onClick: onFindPeople,
    },
  ];

  return (
    <div
      id="more-view"
      className="flex-1 flex flex-col min-h-0 bg-[#F2F2F5] text-neutral-900 relative"
    >
      {/* Scrollable 2-Column Flat Tile Grid + Quiet Blocked Row or Search Results */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-36">
        {hasSearch ? (
          <div id="more-search-results" className="space-y-3">
            <div className="flex items-center justify-between px-1 text-xs text-neutral-500">
              <span className="font-medium text-neutral-700">Results</span>
              <span className="tabular-nums">{totalResults}</span>
            </div>

            {totalResults === 0 ? (
              <div className="p-8 rounded-[20px] ios-tile text-center space-y-1">
                <p className="text-sm font-medium text-neutral-800">No matches</p>
                <p className="text-xs text-neutral-500">
                  Try a name, username, or recent message.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {matchingConversations.map((conv) => {
                  const p = conv.other_participant;
                  const name = p?.display_name || p?.username || 'Tchat member';
                  return (
                    <button
                      key={`conv-${conv.id}`}
                      type="button"
                      onClick={() => onSelectConversation(conv)}
                      className="w-full p-3 rounded-[18px] ios-tile hover:bg-neutral-50 flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-neutral-100 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
                        {p?.avatar_url ? (
                          <img
                            src={p.avatar_url}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserIcon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-neutral-900 truncate">
                          {name}
                        </p>
                        <p className="text-xs text-neutral-500 truncate">
                          {conv.is_archived ? 'Archived · ' : ''}
                          {conv.last_message_preview || 'Open conversation'}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {matchingConnections.map((conn) => {
                  const other = conn.other_user;
                  if (!other) return null;
                  const name = other.display_name || other.username;
                  return (
                    <button
                      key={`conn-${conn.id}`}
                      type="button"
                      onClick={() => onOpenConnectionChat(other.id, other)}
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
                          <UserIcon className="w-4 h-4" />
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
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              {tiles.map((tile) => (
                <button
                  key={tile.id}
                  id={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className="p-[18px] rounded-[22px] ios-tile hover:bg-[#FAFAFC] flex flex-col items-start justify-between h-[116px] text-left transition-colors cursor-pointer active:scale-[0.98] active:bg-neutral-100"
                >
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="text-[16px] font-semibold tracking-[-0.015em] text-neutral-900 leading-tight truncate">
                      {tile.title}
                    </span>
                    {tile.meta && (
                      <span
                        className={`text-xs font-semibold tabular-nums shrink-0 ${
                          tile.alertDot
                            ? 'text-orange-600'
                            : 'text-neutral-400'
                        }`}
                      >
                        {tile.meta}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center">
                    {tile.glyph}
                  </div>
                </button>
              ))}
            </div>

            {/* Quiet grouped row for safety/privacy controls instead of inflating to a primary tile */}
            <button
              id="more-row-blocked"
              type="button"
              onClick={onOpenBlocked}
              className="w-full h-[52px] px-4 rounded-[18px] ios-tile hover:bg-[#FAFAFC] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99] active:bg-neutral-100"
            >
              <div className="flex items-center gap-3 min-w-0 text-neutral-700">
                <span className="text-neutral-500">
                  <BlockedRowGlyph />
                </span>
                <span className="text-[15px] font-medium tracking-[-0.01em] text-neutral-900">
                  Blocked
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {blockedCount > 0 && (
                  <span className="text-xs font-medium text-neutral-400 tabular-nums">
                    {blockedCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Liquid Glass Floating Search Pill — centered placeholder when idle, left-aligned when active */}
      <div className="absolute left-0 right-0 bottom-[calc(4.6rem+env(safe-area-inset-bottom,0px))] px-4 z-20 pointer-events-none">
        <div className="pointer-events-auto">
          <div className="relative flex items-center gap-2 h-11 px-4 rounded-full ios-glass">
            <Search className="w-[17px] h-[17px] text-neutral-500 shrink-0 stroke-[2]" />
            <input
              id="more-search-input"
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={showCenteredPlaceholder ? '' : 'Search'}
              aria-label="Search chats and connections"
              className="flex-1 bg-transparent text-[15px] text-neutral-900 placeholder-neutral-500 focus:outline-none min-w-0"
            />
            {showCenteredPlaceholder && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-[15px] font-normal text-neutral-500"
              >
                Search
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
