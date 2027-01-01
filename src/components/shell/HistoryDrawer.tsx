import React, { useEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArchiveRestore,
  MessageSquare,
  Search,
  Settings,
  SquarePen,
  Users,
  UserPlus,
  Layers,
  Mail,
  MailOpen,
  RotateCcw,
  X,
} from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import {
  archiveConversation,
  unarchiveConversation,
  markConversationRead,
} from '../../domains/conversations/conversationsService';
import {
  getManualUnreadIds,
  setConversationManualUnread,
  clearConversationManualUnread,
  subscribeManualUnread,
} from '../../domains/conversations/unreadMarks';
import { getFeedInitials } from '../../domains/feed/validation';
import { formatConversationPreview } from '../../domains/groups/replyFormat';

export type HistoryDrawerTab = 'chats' | 'archive';

interface HistoryDrawerProps {
  isOpen: boolean;
  initialTab?: HistoryDrawerTab;
  initialSearchFocused?: boolean;
  onClose: () => void;
  conversations: TchatConversation[];
  currentUserId: string;
  onSelectConversation: (conversation: TchatConversation) => void;
  onNewChat?: () => void;
  onNewPost?: () => void;
  onNewGroup?: () => void;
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
  onNewChat,
  onNewPost,
  onNewGroup,
  onFindPeople,
  onOpenAccount,
}) => {
  const [activeTab, setActiveTab] = useState<HistoryDrawerTab>(initialTab);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(initialSearchFocused);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isNewMenuOpen, setIsNewMenuOpen] = useState<boolean>(false);
  const [newMenuPos, setNewMenuPos] = useState<{ bottom: number; left: number }>({
    bottom: 76,
    left: 16,
  });

  // Swipe-left to reveal Archive/Unarchive + long-press context menu
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [swipedSide, setSwipedSide] = useState<'left' | 'right' | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<Record<string, number>>({});
  const [manualUnreadIds, setManualUnreadIds] = useState<Set<string>>(() =>
    getManualUnreadIds(currentUserId)
  );
  const rowTouchRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    baseOffset: number;
  } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const didLongPressRef = useRef<boolean>(false);
  const [contextMenu, setContextMenu] = useState<{
    conv: TchatConversation;
    top: number;
    left: number;
  } | null>(null);

  const [undoToast, setUndoToast] = useState<{
    convId: string;
    name: string;
    wasArchived: boolean;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const drawerTouchStartXRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const newBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setManualUnreadIds(getManualUnreadIds(currentUserId));
    return subscribeManualUnread(() => {
      setManualUnreadIds(getManualUnreadIds(currentUserId));
    });
  }, [currentUserId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setIsSearchOpen(initialSearchFocused);
      setIsNewMenuOpen(false);
      setSwipedId(null);
      setSwipedSide(null);
      setSwipeOffset({});
      setContextMenu(null);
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
        if (contextMenu) {
          setContextMenu(null);
        } else if (isNewMenuOpen) {
          setIsNewMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, contextMenu, isNewMenuOpen, onClose]);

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
      const cleanPreview = formatConversationPreview(c.last_message_preview, '').toLowerCase();
      return (
        p?.display_name?.toLowerCase().includes(q) ||
        p?.username?.toLowerCase().includes(q) ||
        cleanPreview.includes(q)
      );
    });
  }, [activeTab, archivedConversations, historyConversations, searchQuery]);

  if (!isOpen) return null;

  const clearLongPress = () => {
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  const openContextMenu = (conv: TchatConversation, clientX: number, clientY: number) => {
    setContextMenu({
      conv,
      top: Math.min(window.innerHeight - 140, Math.max(72, clientY - 10)),
      left: Math.min(window.innerWidth - 196, Math.max(12, clientX - 88)),
    });
  };

  const handleDrawerTouchStart = (e: React.TouchEvent) => {
    drawerTouchStartXRef.current = e.touches[0].clientX;
  };

  const handleDrawerTouchEnd = (e: React.TouchEvent) => {
    if (drawerTouchStartXRef.current === null) return;
    const diffX = drawerTouchStartXRef.current - e.changedTouches[0].clientX;
    // Only close drawer if user wasn't swiping a conversation row
    if (diffX > 70 && !rowTouchRef.current && !swipedId) {
      onClose();
    }
    drawerTouchStartXRef.current = null;
  };

  const showUndoToast = (convId: string, name: string, wasArchived: boolean) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast({ convId, name, wasArchived });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 4500);
  };

  const handleUndoToggle = async () => {
    if (!undoToast) return;
    const { convId, wasArchived } = undoToast;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
    if (wasArchived) {
      await archiveConversation(convId, currentUserId);
    } else {
      await unarchiveConversation(convId, currentUserId);
    }
  };

  const resetRowSwipe = (convId: string) => {
    if (swipedId === convId) {
      setSwipedId(null);
      setSwipedSide(null);
    }
    setSwipeOffset((prev) => {
      if (!(convId in prev)) return prev;
      const next = { ...prev };
      delete next[convId];
      return next;
    });
  };

  const handleToggleUnread = async (conversation: TchatConversation) => {
    resetRowSwipe(conversation.id);
    setContextMenu(null);
    const hasRealUnread = Number(conversation.unread_count || 0) > 0;
    const isMarked = manualUnreadIds.has(conversation.id);
    if (hasRealUnread || isMarked) {
      clearConversationManualUnread(currentUserId, conversation.id);
      if (hasRealUnread && currentUserId) {
        await markConversationRead(conversation.id, currentUserId);
      }
    } else {
      setConversationManualUnread(currentUserId, conversation.id, true);
    }
  };

  const handleToggleArchive = async (conversation: TchatConversation) => {
    const name = conversation.other_participant?.display_name || conversation.other_participant?.username || 'chat';
    const wasArchived = Boolean(conversation.is_archived);
    resetRowSwipe(conversation.id);
    setContextMenu(null);
    setProcessingId(conversation.id);
    try {
      if (wasArchived) {
        await unarchiveConversation(conversation.id, currentUserId);
      } else {
        await archiveConversation(conversation.id, currentUserId);
      }
      showUndoToast(conversation.id, name, wasArchived);
    } finally {
      setProcessingId(null);
    }
  };

  const handleToggleNewMenu = () => {
    if (newBtnRef.current) {
      const rect = newBtnRef.current.getBoundingClientRect();
      setNewMenuPos({
        bottom: Math.max(72, window.innerHeight - rect.top + 10),
        left: Math.max(16, rect.left),
      });
    }
    setIsNewMenuOpen((prev) => !prev);
  };

  return (
    <div
      id="history-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Conversation history drawer"
      className="absolute inset-0 z-50 flex bg-black/25 backdrop-blur-[2px] transition-opacity"
      onClick={onClose}
      onTouchStart={handleDrawerTouchStart}
      onTouchEnd={handleDrawerTouchEnd}
    >
      <aside
        id="history-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        className="w-[84%] max-w-[330px] h-full bg-[#F2F2F5] text-neutral-900 flex flex-col border-r border-black/[0.06] shadow-[8px_0_32px_rgba(0,0,0,0.12)] pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
      >
        {/* Top Segmented Header: Chats & Archive */}
        <div className="px-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex-1 flex items-center gap-1 p-1 rounded-full bg-neutral-200/70">
            <button
              id="btn-drawer-tab-chats"
              type="button"
              onClick={() => {
                setActiveTab('chats');
                setSwipedId(null);
                setSwipeOffset({});
              }}
              className={`flex-1 py-1.5 px-3 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'chats'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Chats
            </button>
            <button
              id="btn-drawer-tab-archive"
              type="button"
              onClick={() => {
                setActiveTab('archive');
                setSwipedId(null);
                setSwipeOffset({});
              }}
              className={`flex-1 py-1.5 px-3 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'archive'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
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
            className="w-9 h-9 rounded-full ios-glass flex items-center justify-center text-neutral-700 hover:text-neutral-900 shrink-0 transition-transform active:scale-95 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Calm Section Label (no redundant counts) */}
        <div className="px-5 pt-1 pb-2 flex items-center justify-between text-[12px] shrink-0">
          <span className="font-medium text-neutral-500">
            {activeTab === 'archive' ? 'Archived' : 'All chats'}
          </span>
          {searchQuery.trim() && (
            <span className="text-[11px] text-neutral-500 tabular-nums">
              {visibleList.length} matching
            </span>
          )}
        </div>

        {/* Conversation List inside clean white grouped card */}
        <div className="flex-1 overflow-y-auto px-3.5 pb-4">
          {visibleList.length === 0 ? (
            <div
              id="history-drawer-empty"
              className="px-4 py-12 text-center space-y-1.5"
            >
              <p className="text-[15px] font-semibold text-neutral-800">
                {searchQuery.trim()
                  ? 'No matching chats'
                  : activeTab === 'archive'
                  ? 'Nothing archived'
                  : 'No chats yet'}
              </p>
              <p className="text-[13px] text-neutral-500 leading-relaxed max-w-[215px] mx-auto">
                {searchQuery.trim()
                  ? 'Try a different name or message.'
                  : activeTab === 'archive'
                  ? 'Swipe left on a chat to move it here.'
                  : 'Your past chats with connections appear here.'}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl ios-tile divide-y divide-black/[0.05] overflow-hidden">
              {visibleList.map((conv) => {
                const partner = conv.other_participant;
                const name = partner?.display_name || partner?.username || 'Member';
                const initials = getFeedInitials(partner?.display_name, partner?.username);
                const dateText = formatDrawerDate(conv.last_activity_at);
                const unread = Number(conv.unread_count || 0);
                const isManualUnread = manualUnreadIds.has(conv.id);
                const isUnread = unread > 0 || isManualUnread;
                const isBusy = processingId === conv.id;
                const isArchived = Boolean(conv.is_archived);
                const restingOffset =
                  swipedId === conv.id ? (swipedSide === 'right' ? 84 : -84) : 0;
                const currentOffset = swipeOffset[conv.id] ?? restingOffset;

                return (
                  <div
                    key={conv.id}
                    id={`drawer-conv-row-${conv.id}`}
                    className="relative overflow-hidden bg-white touch-pan-y select-none"
                  >
                    {/* Swipe-right Unread / Read action behind row */}
                    <div className="absolute inset-y-0 left-0 w-[84px] flex items-center justify-center bg-[#007AFF]">
                      <button
                        id={`btn-drawer-toggle-unread-${conv.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleUnread(conv);
                        }}
                        aria-label={isUnread ? `Mark ${name} as read` : `Mark ${name} as unread`}
                        className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {isUnread ? (
                          <>
                            <MailOpen className="w-4 h-4" />
                            <span>Read</span>
                          </>
                        ) : (
                          <>
                            <Mail className="w-4 h-4" />
                            <span>Unread</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Swipe-left Archive / Unarchive action behind row */}
                    <div
                      className={`absolute inset-y-0 right-0 w-[84px] flex items-center justify-center ${
                        isArchived ? 'bg-[#007AFF]' : 'bg-[#FF9500]'
                      }`}
                    >
                      <button
                        id={`btn-drawer-toggle-archive-${conv.id}`}
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleArchive(conv);
                        }}
                        aria-label={isArchived ? `Unarchive ${name}` : `Archive ${name}`}
                        className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isArchived ? (
                          <>
                            <ArchiveRestore className="w-4 h-4" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Archive className="w-4 h-4" />
                            <span>Archive</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Foreground row */}
                    <button
                      type="button"
                      onTouchStart={(e) => {
                        e.stopPropagation();
                        const t = e.touches[0];
                        didLongPressRef.current = false;
                        rowTouchRef.current = {
                          id: conv.id,
                          startX: t.clientX,
                          startY: t.clientY,
                          baseOffset: restingOffset,
                        };
                        longPressRef.current = window.setTimeout(() => {
                          didLongPressRef.current = true;
                          openContextMenu(conv, t.clientX, t.clientY);
                        }, 480);
                      }}
                      onTouchMove={(e) => {
                        const st = rowTouchRef.current;
                        if (!st || st.id !== conv.id) return;
                        e.stopPropagation();
                        const t = e.touches[0];
                        const dx = t.clientX - st.startX;
                        const dy = Math.abs(t.clientY - st.startY);
                        if (Math.abs(dx) > 10 || dy > 10) clearLongPress();
                        if (dy < 28) {
                          const next = Math.max(-92, Math.min(92, st.baseOffset + dx));
                          setSwipeOffset((prev) => ({ ...prev, [conv.id]: next }));
                        }
                      }}
                      onTouchEnd={(e) => {
                        e.stopPropagation();
                        clearLongPress();
                        const finalOffset = swipeOffset[conv.id];
                        rowTouchRef.current = null;
                        if (finalOffset !== undefined) {
                          if (finalOffset <= -44) {
                            setSwipedId(conv.id);
                            setSwipedSide('left');
                            setSwipeOffset((prev) => ({ ...prev, [conv.id]: -84 }));
                          } else if (finalOffset >= 44) {
                            setSwipedId(conv.id);
                            setSwipedSide('right');
                            setSwipeOffset((prev) => ({ ...prev, [conv.id]: 84 }));
                          } else {
                            resetRowSwipe(conv.id);
                          }
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        openContextMenu(conv, e.clientX, e.clientY);
                      }}
                      onClick={() => {
                        if (didLongPressRef.current) {
                          didLongPressRef.current = false;
                          return;
                        }
                        if (swipedId === conv.id) {
                          resetRowSwipe(conv.id);
                          return;
                        }
                        clearConversationManualUnread(currentUserId, conv.id);
                        onClose();
                        onSelectConversation(conv);
                      }}
                      style={
                        currentOffset
                          ? { transform: `translateX(${currentOffset}px)` }
                          : undefined
                      }
                      className="relative w-full flex items-center gap-3 px-3 py-2.5 bg-white hover:bg-neutral-50 active:bg-neutral-100/80 text-left transition-transform duration-150 cursor-pointer"
                    >
                      {/* Signature Rounded-Square Avatar with initials fallback */}
                      <div className="w-10 h-10 rounded-xl bg-neutral-200/80 ring-[0.5px] ring-black/[0.06] overflow-hidden shrink-0 flex items-center justify-center text-[13px] font-semibold text-neutral-700">
                        {partner?.avatar_url ? (
                          <img
                            src={partner.avatar_url}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14.5px] font-semibold text-neutral-900 truncate leading-tight">
                            {name}
                          </span>
                          {dateText && (
                            <span className="text-[11.5px] text-neutral-400 tabular-nums shrink-0">
                              {dateText}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p
                            className={`text-[13px] truncate ${
                              isUnread ? 'text-neutral-900 font-medium' : 'text-neutral-500'
                            }`}
                          >
                            {formatConversationPreview(conv.last_message_preview, 'No messages yet')}
                          </p>
                          {unread > 0 ? (
                            <span className="text-[11px] font-semibold text-white bg-[#007AFF] rounded-full min-w-[19px] h-[19px] px-1.5 flex items-center justify-center tabular-nums shrink-0">
                              {unread}
                            </span>
                          ) : isManualUnread ? (
                            <span
                              aria-label="Marked unread"
                              className="w-2.5 h-2.5 rounded-full bg-[#007AFF] shrink-0"
                            />
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Drawer Controls: Quick-create New + Search & Settings */}
        <div className="px-4 pt-2 shrink-0">
          {isSearchOpen ? (
            <div className="flex items-center gap-2 px-3.5 h-11 rounded-full ios-glass">
              <Search className="w-4 h-4 text-neutral-400 shrink-0" />
              <input
                ref={searchInputRef}
                id="history-drawer-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'archive' ? 'Search archive...' : 'Search chats & archive...'}
                className="flex-1 bg-transparent text-[14.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none min-w-0"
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
                className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <button
                ref={newBtnRef}
                id="btn-drawer-new"
                type="button"
                onClick={handleToggleNewMenu}
                aria-haspopup="menu"
                aria-expanded={isNewMenuOpen}
                className="flex items-center gap-2 px-5 h-11 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold shadow-[0_4px_14px_rgba(0,122,255,0.28)] transition-all cursor-pointer active:scale-[0.97]"
              >
                <SquarePen className="w-4 h-4" />
                <span>New</span>
              </button>

              <div className="flex items-center p-1 rounded-full ios-glass">
                <button
                  id="btn-drawer-search"
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  aria-label="Search chats"
                  title="Search chats"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-700 hover:text-neutral-950 hover:bg-black/[0.05] transition-colors cursor-pointer"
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
                  aria-label="Settings"
                  title="Settings"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-700 hover:text-neutral-950 hover:bg-black/[0.05] transition-colors cursor-pointer"
                >
                  <Settings className="w-[18px] h-[18px]" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Quick-Create Menu for New button (Chat / Post / Group / Find people) */}
      {isNewMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[105]"
              onClick={(e) => {
                e.stopPropagation();
                setIsNewMenuOpen(false);
              }}
            />
            <div
              id="drawer-quick-create-menu"
              role="menu"
              style={{ bottom: `${newMenuPos.bottom}px`, left: `${newMenuPos.left}px` }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[106] w-52 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_38px_rgba(0,0,0,0.18)] overflow-hidden divide-y divide-black/[0.05] animate-in fade-in zoom-in-95 duration-100"
            >
              {onNewChat && (
                <button
                  id="btn-drawer-quick-chat"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsNewMenuOpen(false);
                    onClose();
                    onNewChat();
                  }}
                  className="w-full px-4 py-3 text-[14.5px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-3 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-[#007AFF] shrink-0" />
                  <span>New chat</span>
                </button>
              )}
              {onNewPost && (
                <button
                  id="btn-drawer-quick-post"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsNewMenuOpen(false);
                    onClose();
                    onNewPost();
                  }}
                  className="w-full px-4 py-3 text-[14.5px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-3 cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-[#007AFF] shrink-0" />
                  <span>New post</span>
                </button>
              )}
              {onNewGroup && (
                <button
                  id="btn-drawer-quick-group"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsNewMenuOpen(false);
                    onClose();
                    onNewGroup();
                  }}
                  className="w-full px-4 py-3 text-[14.5px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-3 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#007AFF] shrink-0" />
                  <span>New group</span>
                </button>
              )}
              <button
                id="btn-drawer-quick-find"
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsNewMenuOpen(false);
                  onClose();
                  onFindPeople();
                }}
                className="w-full px-4 py-3 text-[14.5px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-3 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-neutral-600 shrink-0" />
                <span>Find people</span>
              </button>
            </div>
          </>,
          document.body
        )}

      {/* Long-press / Right-click Row Context Menu */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[105]"
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
              }}
            />
            <div
              role="menu"
              style={{ top: `${contextMenu.top}px`, left: `${contextMenu.left}px` }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[106] w-44 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.conv;
                  setContextMenu(null);
                  clearConversationManualUnread(currentUserId, target.id);
                  onClose();
                  onSelectConversation(target);
                }}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#007AFF]" />
                <span>Open chat</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleToggleUnread(contextMenu.conv)}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
              >
                {Number(contextMenu.conv.unread_count || 0) > 0 || manualUnreadIds.has(contextMenu.conv.id) ? (
                  <>
                    <MailOpen className="w-4 h-4 text-[#007AFF]" />
                    <span>Mark read</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4 text-[#007AFF]" />
                    <span>Mark unread</span>
                  </>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleToggleArchive(contextMenu.conv)}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
              >
                {contextMenu.conv.is_archived ? (
                  <>
                    <ArchiveRestore className="w-4 h-4 text-[#007AFF]" />
                    <span>Restore</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-4 h-4 text-amber-600" />
                    <span>Archive</span>
                  </>
                )}
              </button>
            </div>
          </>,
          document.body
        )}
      {/* Undo Archive / Restore Toast */}
      {undoToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed left-4 right-4 bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] z-[120] flex justify-center pointer-events-none">
            <div
              role="status"
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto max-w-sm w-full px-4 py-2.5 rounded-full bg-[#1C1C1E]/95 text-white shadow-lg flex items-center justify-between gap-3 text-[13.5px] animate-in fade-in slide-in-from-bottom-2 duration-150"
            >
              <span className="truncate">
                {undoToast.wasArchived ? `Restored ${undoToast.name}` : `Archived ${undoToast.name}`}
              </span>
              <button
                type="button"
                onClick={handleUndoToggle}
                className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:opacity-80 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
