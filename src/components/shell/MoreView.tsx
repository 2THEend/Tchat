import React, { useMemo, useState } from 'react';
import {
  Archive,
  Search,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { TchatConnection } from '../../domains/connections/types';

interface MoreViewProps {
  connectionsCount: number;
  incomingRequestsCount: number;
  archivedCount: number;
  conversations: TchatConversation[];
  connections: TchatConnection[];
  onOpenProfile: () => void;
  onOpenConnections: () => void;
  onFindPeople: () => void;
  onOpenArchive: () => void;
  onSelectConversation: (conversation: TchatConversation) => void;
  onOpenConnectionChat: (userId: string, partnerProfile?: TchatConnection['other_user']) => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  connectionsCount,
  incomingRequestsCount,
  archivedCount,
  conversations,
  connections,
  onOpenProfile,
  onOpenConnections,
  onFindPeople,
  onOpenArchive,
  onSelectConversation,
  onOpenConnectionChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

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

  const tiles = [
    {
      id: 'more-tile-profile',
      title: 'Profile',
      subtitle: 'Identity & account',
      icon: UserIcon,
      iconColor: 'text-stone-700',
      iconBg: 'bg-stone-100',
      onClick: onOpenProfile,
    },
    {
      id: 'more-tile-connections',
      title: 'Connections',
      subtitle:
        incomingRequestsCount > 0
          ? `${incomingRequestsCount} pending request${incomingRequestsCount === 1 ? '' : 's'}`
          : `${connectionsCount} connected`,
      icon: Users,
      iconColor: 'text-sky-600',
      iconBg: 'bg-sky-50',
      onClick: onOpenConnections,
    },
    {
      id: 'more-tile-find-people',
      title: 'Find People',
      subtitle: 'Connect with context',
      icon: UserPlus,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50',
      onClick: onFindPeople,
    },
    {
      id: 'more-tile-archive',
      title: 'Archive',
      subtitle: `${archivedCount} saved thread${archivedCount === 1 ? '' : 's'}`,
      icon: Archive,
      iconColor: 'text-amber-600',
      iconBg: 'bg-amber-50',
      onClick: onOpenArchive,
    },
  ];

  return (
    <div
      id="more-view"
      className="flex-1 flex flex-col min-h-0 bg-[#F6F5F2] text-stone-900 relative"
    >
      {/* Scrollable 2-Column Tile Grid or Search Results */}
      <div className="flex-1 overflow-y-auto px-5 pt-4 pb-36">
        {hasSearch ? (
          <div id="more-search-results" className="space-y-4">
            <div className="flex items-center justify-between px-1 text-xs text-stone-500">
              <span className="font-medium text-stone-700">Results</span>
              <span className="tabular-nums">{totalResults}</span>
            </div>

            {totalResults === 0 ? (
              <div className="p-8 rounded-3xl bg-white border border-black/[0.05] text-center space-y-1">
                <p className="text-sm font-medium text-stone-800">No matches</p>
                <p className="text-xs text-stone-500">
                  Try searching by display name, username, or recent message.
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
                      className="w-full p-3 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.05] flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center text-stone-500">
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
                        <p className="text-sm font-medium text-stone-900 truncate">
                          {name}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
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
                      className="w-full p-3 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.05] flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center text-stone-500">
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
                        <p className="text-sm font-medium text-stone-900 truncate">
                          {name}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          Connection · @{other.username}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3.5">
              {tiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.id}
                    id={tile.id}
                    type="button"
                    onClick={tile.onClick}
                    className="p-5 rounded-3xl bg-white hover:bg-stone-50 border border-black/[0.04] shadow-[0_2px_10px_rgba(0,0,0,0.025)] flex flex-col items-start justify-between gap-6 min-h-[124px] text-left transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <div className="space-y-1">
                      <span className="block text-[15px] font-semibold tracking-tight text-stone-900">
                        {tile.title}
                      </span>
                      <span className="block text-xs text-stone-500 tabular-nums">
                        {tile.subtitle}
                      </span>
                    </div>

                    <div
                      className={`w-9 h-9 rounded-xl ${tile.iconBg} ${tile.iconColor} flex items-center justify-center`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Floating Search Pill sitting directly above the bottom navigation bar (mirrors ChatGPT iOS More view) */}
      <div className="absolute left-0 right-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] px-4 z-20 pointer-events-none">
        <div className="max-w-sm mx-auto pointer-events-auto">
          <div className="flex items-center gap-2.5 h-12 px-4 rounded-full bg-white/92 backdrop-blur-xl border border-black/[0.06] shadow-[0_6px_24px_rgba(0,0,0,0.07)]">
            <Search className="w-[18px] h-[18px] text-stone-400 shrink-0" />
            <input
              id="more-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats & people"
              aria-label="Search chats and connections"
              className="flex-1 bg-transparent text-sm text-stone-900 placeholder-stone-400 focus:outline-none min-w-0"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-7 h-7 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
