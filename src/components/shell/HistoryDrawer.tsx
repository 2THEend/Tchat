import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Archive,
  ArchiveRestore,
  Search,
  Settings,
  SquarePen,
  User as UserIcon,
  X,
} from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import {
  archiveConversation,
  unarchiveConversation,
} from '../../domains/conversations/conversationsService';

export type HistoryDrawerTab = 'chats' | 'archive';

interface HistoryDrawerProps {
  isOpen: boolean;
  initialTab?: HistoryDrawerTab;
  initialSearchFocused?: boolean;
  onClose: () => void;
  conversations: TchatConversation[];
  currentUserId: string;
  onSelectConversation: (conversation: TchatConversation) => void;
  onFindPeople: () => void;
  onOpenAccount: () => void;
}

function formatDrawerDate(dateStr: string | null): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  initialTab = 'chats',
  initialSearchFocused = false,
  onClose,
  conversations,
  currentUserId,
  onSelectConversation,
  onFindPeople,
  onOpenAccount,
}) => {
  const [activeTab, setActiveTab] = useState<HistoryDrawerTab>(initialTab);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(initialSearchFocused);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setIsSearchOpen(initialSearchFocused);
      if (!initialSearchFocused) {
        setSearchQuery('');
      }
    }
  }, [isOpen, initialTab, initialSearchFocused]);

  useEffect(() => {
    if (isOpen && isSearchOpen) {
      const id = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [isOpen, isSearchOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const historyConversations = useMemo(
    () => conversations.filter((c) => !c.is_archived),
    [conversations]
  );

  const archivedConversations = useMemo(
    () => conversations.filter((c) => Boolean(c.is_archived)),
    [conversations]
  );

  const visibleList = useMemo(() => {
    const base = activeTab === 'archive' ? archivedConversations : historyConversations;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) => {
      const p = c.other_participant;
      return (
        p?.display_name?.toLowerCase().includes(q) ||
        p?.username?.toLowerCase().includes(q) ||
        c.last_message_preview?.toLowerCase().includes(q)
      );
    });
  }, [activeTab, archivedConversations, historyConversations, searchQuery]);

  if (!isOpen) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const diffX = touchStartXRef.current - e.changedTouches[0].clientX;
    if (diffX > 55) {
      onClose();
    }
    touchStartXRef.current = null;
  };

  const handleToggleArchive = async (
    e: React.MouseEvent,
    conversation: TchatConversation
  ) => {
    e.stopPropagation();
    setProcessingId(conversation.id);
    try {
      if (conversation.is_archived) {
        await unarchiveConversation(conversation.id, currentUserId);
      } else {
        await archiveConversation(conversation.id, currentUserId);
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div
      id="history-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Conversation history drawer"
      className="absolute inset-0 z-50 flex bg-black/25 backdrop-blur-[2px] transition-opacity"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <aside
        id="history-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        className="w-[84%] max-w-[330px] h-full bg-[#F2F2F5] text-neutral-900 flex flex-col border-r border-black/[0.06] shadow-[8px_0_32px_rgba(0,0,0,0.12)] pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
      >
        {/* Top Segmented Header: Chats (History) & Archive */}
        <div className="px-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex-1 flex items-center gap-1 p-1 rounded-full bg-stone-200/65">
            <button
              id="btn-drawer-tab-chats"
              type="button"
              onClick={() => setActiveTab('chats')}
              className={`flex-1 py-1.5 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'chats'
                  ? 'bg-white text-stone-950 shadow-[0_1px_4px_rgba(0,0,0,0.06)]'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Chats
            </button>
            <button
              id="btn-drawer-tab-archive"
              type="button"
              onClick={() => setActiveTab('archive')}
              className={`flex-1 py-1.5 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'archive'
                  ? 'bg-white text-stone-950 shadow-[0_1px_4px_rgba(0,0,0,0.06)]'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Archive
            </button>
          </div>

          <button
            id="btn-close-history-drawer"
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-9 h-9 rounded-full bg-white/80 hover:bg-white border border-black/[0.06] flex items-center justify-center text-stone-600 hover:text-stone-900 shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Count Metadata */}
        <div className="px-5 pt-1 pb-2 flex items-center justify-between text-[11px] text-stone-500 shrink-0">
          <span className="font-medium text-stone-700">
            {activeTab === 'archive' ? 'Archived' : 'All chats'}
          </span>
          <span className="tabular-nums">
            {visibleList.length}
          </span>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-0.5">
          {visibleList.length === 0 ? (
            <div
              id="history-drawer-empty"
              className="px-4 py-12 text-center space-y-1.5"
            >
              <p className="text-sm font-medium text-stone-700">
                {searchQuery.trim()
                  ? 'No matching chats'
                  : activeTab === 'archive'
                  ? 'Nothing archived'
                  : 'No conversations yet'}
              </p>
              <p className="text-xs text-stone-500 leading-relaxed max-w-[210px] mx-auto">
                {searchQuery.trim()
                  ? 'Try a different name or message word.'
                  : activeTab === 'archive'
                  ? 'Chats you archive move here and stay out of your main list.'
                  : '1:1 conversations with your connections appear here.'}
              </p>
            </div>
          ) : (
            visibleList.map((conv) => {
              const partner = conv.other_participant;
              const name = partner?.display_name || partner?.username || 'Tchat member';
              const dateText = formatDrawerDate(conv.last_activity_at);
              const unread = Number(conv.unread_count || 0);
              const isBusy = processingId === conv.id;

              return (
                <div
                  key={conv.id}
                  id={`drawer-conv-row-${conv.id}`}
                  className="group flex items-center gap-1 rounded-2xl hover:bg-stone-200/55 transition-colors pr-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectConversation(conv);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-3 px-2.5 py-2.5 text-left cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-stone-200/90 border border-stone-300/60 overflow-hidden shrink-0 flex items-center justify-center text-stone-500">
                      {partner?.avatar_url ? (
                        <img
                          src={partner.avatar_url}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-stone-900 truncate">
                          {name}
                        </span>
                        {dateText && (
                          <span className="text-[11px] text-stone-500 tabular-nums shrink-0">
                            {dateText}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-stone-500 truncate">
                          {conv.last_message_preview || 'No messages yet'}
                        </p>
                        {unread > 0 && (
                          <span className="text-[10px] font-semibold text-white bg-stone-900 rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center tabular-nums shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    id={`btn-drawer-toggle-archive-${conv.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => handleToggleArchive(e, conv)}
                    aria-label={conv.is_archived ? `Unarchive ${name}` : `Archive ${name}`}
                    title={conv.is_archived ? 'Move back to Chats' : 'Archive chat'}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-400 hover:text-stone-900 hover:bg-stone-200/80 transition-colors shrink-0 disabled:opacity-40 cursor-pointer"
                  >
                    {conv.is_archived ? (
                      <ArchiveRestore className="w-4 h-4" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Drawer Controls (ChatGPT iOS-inspired: New pill + Search/Settings pill) */}
        <div className="px-4 pt-2 shrink-0">
          {isSearchOpen ? (
            <div className="flex items-center gap-2 px-3.5 h-11 rounded-full bg-white border border-black/[0.08] shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
              <Search className="w-4 h-4 text-stone-400 shrink-0" />
              <input
                ref={searchInputRef}
                id="history-drawer-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'archive' ? 'Search archive...' : 'Search chats...'}
                className="flex-1 bg-transparent text-sm text-stone-900 placeholder-stone-400 focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  if (searchQuery) {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  } else {
                    setIsSearchOpen(false);
                  }
                }}
                aria-label={searchQuery ? 'Clear search' : 'Close search'}
                className="w-7 h-7 rounded-full flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <button
                id="btn-drawer-new"
                type="button"
                onClick={() => {
                  onClose();
                  onFindPeople();
                }}
                className="flex items-center gap-2 px-5 h-11 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium shadow-[0_4px_16px_rgba(0,0,0,0.14)] transition-colors cursor-pointer active:scale-[0.98]"
              >
                <SquarePen className="w-4 h-4" />
                <span>New</span>
              </button>

              <div className="flex items-center p-1 rounded-full bg-white border border-black/[0.06] shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
                <button
                  id="btn-drawer-search"
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  aria-label="Search chats"
                  title="Search chats"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-stone-700 hover:text-stone-950 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  <Search className="w-[18px] h-[18px]" />
                </button>
                <button
                  id="btn-drawer-settings"
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAccount();
                  }}
                  aria-label="Account and profile"
                  title="Account and profile"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-stone-700 hover:text-stone-950 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  <Settings className="w-[18px] h-[18px]" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
