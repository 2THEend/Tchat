import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, Clock, Archive } from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { shouldConversationAppearOnHome } from '../../domains/conversations/validation';
import { archiveConversation } from '../../domains/conversations/conversationsService';
import { getConversationStreaks } from '../../domains/streaks/streaksService';
import { TchatStreak } from '../../domains/streaks/types';
import { getFeedInitials } from '../../domains/feed/validation';
import { StreakMark } from '../streaks/StreakMark';
import { AllConversationsModal } from './AllConversationsModal';

interface TodayConversationsListProps {
  conversations: TchatConversation[];
  isLoading: boolean;
  onSelectConversation: (conversation: TchatConversation) => void;
  onOpenConnections: () => void;
  currentUserId?: string;
  searchQuery?: string;
  modalMode?: 'history' | 'archive' | null;
  onCloseModal?: () => void;
  onOpenHistoryModal?: () => void;
  onOpenArchiveModal?: () => void;
}

function formatTodayTime(dateStr: string | null): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const TodayConversationsList: React.FC<TodayConversationsListProps> = ({
  conversations,
  isLoading,
  onSelectConversation,
  onOpenConnections,
  currentUserId,
  searchQuery = '',
  modalMode: controlledModalMode,
  onCloseModal,
  onOpenHistoryModal,
  onOpenArchiveModal,
}) => {
  const [internalModalMode, setInternalModalMode] = useState<'history' | 'archive' | null>(null);
  const [isArchivingId, setIsArchivingId] = useState<string | null>(null);
  const [streaksMap, setStreaksMap] = useState<Record<string, TchatStreak | null>>({});

  // Swipe-left to reveal Archive & long-press context menu
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<Record<string, number>>({});
  const touchStateRef = useRef<{ id: string; startX: number; startY: number; baseOffset: number } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const didLongPressRef = useRef<boolean>(false);
  const [contextMenu, setContextMenu] = useState<{
    conv: TchatConversation;
    top: number;
    left: number;
  } | null>(null);

  const modalMode = controlledModalMode !== undefined ? controlledModalMode : internalModalMode;
  const setModalMode = (mode: 'history' | 'archive' | null) => {
    if (onCloseModal && mode === null) {
      onCloseModal();
    } else if (onOpenHistoryModal && mode === 'history') {
      onOpenHistoryModal();
    } else if (onOpenArchiveModal && mode === 'archive') {
      onOpenArchiveModal();
    } else {
      setInternalModalMode(mode);
    }
  };

  // Home semantics: 1:1 conversations with qualifying activity during user's current local day
  const rawTodayConversations = conversations.filter((conv) =>
    shouldConversationAppearOnHome(conv)
  );

  // Normal persistent conversation history (all non-archived conversations)
  const historyConversations = conversations.filter((conv) => !conv.is_archived);

  // Explicitly archived conversations
  const archivedConversations = conversations.filter((conv) => Boolean(conv.is_archived));

  // Search filter
  const todayConversations = rawTodayConversations.filter((conv) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const partner = conv.other_participant;
    const nameMatch = partner?.display_name?.toLowerCase().includes(q);
    const usernameMatch = partner?.username?.toLowerCase().includes(q);
    const previewMatch = conv.last_message_preview?.toLowerCase().includes(q);
    return Boolean(nameMatch || usernameMatch || previewMatch);
  });

  // Fetch streaks for today's conversations in the background
  useEffect(() => {
    if (todayConversations.length === 0) return;

    let isMounted = true;
    const fetchStreaks = async () => {
      const updates: Record<string, TchatStreak | null> = {};
      for (const conv of todayConversations) {
        if (streaksMap[conv.id] !== undefined) continue;
        try {
          const res = await getConversationStreaks(conv.id);
          if (res.data && res.data.length > 0) {
            const prominent =
              res.data.find((s) => s.state === 'active') ||
              res.data.find((s) => s.state === 'dormant') ||
              res.data[0];
            updates[conv.id] = prominent || null;
          } else {
            updates[conv.id] = null;
          }
        } catch {
          updates[conv.id] = null;
        }
      }
      if (isMounted && Object.keys(updates).length > 0) {
        setStreaksMap((prev) => ({ ...prev, ...updates }));
      }
    };

    fetchStreaks();

    return () => {
      isMounted = false;
    };
  }, [todayConversations]);

  const handleArchive = async (conversationId: string) => {
    setSwipedId(null);
    setSwipeOffset((prev) => {
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setContextMenu(null);
    setIsArchivingId(conversationId);
    try {
      await archiveConversation(conversationId, currentUserId);
    } finally {
      setIsArchivingId(null);
    }
  };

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

  return (
    <div id="today-conversations-section" className="space-y-2.5">
      {/* Section Header */}
      {(rawTodayConversations.length > 0 || searchQuery.trim()) && (
        <div className="flex items-center justify-between px-1 text-[12px]">
          <div className="flex items-center gap-1.5">
            <h2 className="font-medium text-neutral-500">
              Today's chats
            </h2>
            {rawTodayConversations.length > 0 && (
              <>
                <span className="text-neutral-300" aria-hidden="true">·</span>
                <span className="text-neutral-500 tabular-nums">
                  {rawTodayConversations.length}
                </span>
              </>
            )}
          </div>

          {searchQuery.trim() && (
            <span className="text-[11px] text-neutral-500 tabular-nums">
              {todayConversations.length} matching
            </span>
          )}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="p-8 rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
        </div>
      ) : todayConversations.length === 0 ? (
        <div
          id="today-conversations-empty"
          className="p-7 rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] space-y-3.5 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-black/[0.04] flex items-center justify-center mx-auto text-neutral-500">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-[16px] text-neutral-900 font-semibold tracking-tight">
              {searchQuery.trim() ? 'No matching chats today' : 'Quiet day so far'}
            </p>
            <p className="text-[13px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
              {searchQuery.trim()
                ? 'Try another name or check History.'
                : 'Chats from today show up here.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenConnections}
              className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
            >
              Message someone
            </button>
            {historyConversations.length > 0 && (
              <button
                id="btn-empty-state-view-history"
                type="button"
                onClick={() => setModalMode('history')}
                className="h-10 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[13px] font-medium transition-colors cursor-pointer tabular-nums"
              >
                History · {historyConversations.length}
              </button>
            )}
            {archivedConversations.length > 0 && (
              <button
                id="btn-empty-state-view-archive"
                type="button"
                onClick={() => setModalMode('archive')}
                className="h-10 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[13px] font-medium transition-colors cursor-pointer tabular-nums"
              >
                Archive · {archivedConversations.length}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] divide-y divide-black/[0.06] overflow-hidden">
          {todayConversations.map((conv) => {
            const partner = conv.other_participant;
            const displayName = partner?.display_name || partner?.username || 'Tchat Member';
            const initials = getFeedInitials(partner?.display_name, partner?.username);
            const timeDisplay = formatTodayTime(conv.last_activity_at);
            const unread = Number(conv.unread_count || 0);
            const isArchiving = isArchivingId === conv.id;
            const streak = streaksMap[conv.id];
            const currentOffset = swipeOffset[conv.id] ?? (swipedId === conv.id ? -84 : 0);

            return (
              <div
                key={conv.id}
                id={`today-conv-card-${conv.id}`}
                className="relative overflow-hidden bg-white touch-pan-y select-none"
              >
                {/* Revealed Archive action behind row on swipe-left */}
                <div className="absolute inset-y-0 right-0 w-[84px] flex items-center justify-center bg-[#FF9500]">
                  <button
                    id={`btn-today-archive-${conv.id}`}
                    type="button"
                    disabled={isArchiving}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleArchive(conv.id);
                    }}
                    aria-label={`Archive conversation with ${displayName}`}
                    className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-4 h-4" />
                    <span>Archive</span>
                  </button>
                </div>

                {/* Foreground conversation row */}
                <button
                  type="button"
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    didLongPressRef.current = false;
                    touchStateRef.current = {
                      id: conv.id,
                      startX: t.clientX,
                      startY: t.clientY,
                      baseOffset: swipedId === conv.id ? -84 : 0,
                    };
                    longPressRef.current = window.setTimeout(() => {
                      didLongPressRef.current = true;
                      openContextMenu(conv, t.clientX, t.clientY);
                    }, 480);
                  }}
                  onTouchMove={(e) => {
                    const st = touchStateRef.current;
                    if (!st || st.id !== conv.id) return;
                    const t = e.touches[0];
                    const dx = t.clientX - st.startX;
                    const dy = Math.abs(t.clientY - st.startY);
                    if (Math.abs(dx) > 10 || dy > 10) clearLongPress();
                    if (dy < 28) {
                      const next = Math.max(-92, Math.min(0, st.baseOffset + dx));
                      setSwipeOffset((prev) => ({ ...prev, [conv.id]: next }));
                    }
                  }}
                  onTouchEnd={() => {
                    clearLongPress();
                    const finalOffset = swipeOffset[conv.id];
                    touchStateRef.current = null;
                    if (finalOffset !== undefined) {
                      if (finalOffset <= -44) {
                        setSwipedId(conv.id);
                        setSwipeOffset((prev) => ({ ...prev, [conv.id]: -84 }));
                      } else {
                        if (swipedId === conv.id) setSwipedId(null);
                        setSwipeOffset((prev) => {
                          const next = { ...prev };
                          delete next[conv.id];
                          return next;
                        });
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
                      setSwipedId(null);
                      setSwipeOffset((prev) => {
                        const next = { ...prev };
                        delete next[conv.id];
                        return next;
                      });
                      return;
                    }
                    onSelectConversation(conv);
                  }}
                  style={
                    currentOffset
                      ? { transform: `translateX(${currentOffset}px)` }
                      : undefined
                  }
                  className="relative w-full px-3.5 py-3 bg-white hover:bg-neutral-50 active:bg-neutral-100/80 flex items-center gap-3 text-left transition-transform duration-150 cursor-pointer"
                >
                  {/* Signature Rounded-Square Avatar */}
                  <div className="w-12 h-12 rounded-xl bg-neutral-200/80 border border-black/[0.05] flex items-center justify-center text-[14px] font-semibold text-neutral-700 overflow-hidden shrink-0">
                    {partner?.avatar_url ? (
                      <img
                        src={partner.avatar_url}
                        alt={displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>

                  {/* Conversation Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[15px] font-semibold text-neutral-900 truncate leading-tight">
                          {displayName}
                        </span>
                        {/* Unique Tchat Continuity Streak Mark */}
                        {streak && streak.progress_count > 0 && (
                          streak.state === 'active' ? (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 shrink-0 tabular-nums"
                              title={`${streak.progress_count}-day streak`}
                            >
                              <StreakMark className="w-3.5 h-2.5 text-amber-600" />
                              <span>{streak.progress_count}</span>
                            </span>
                          ) : streak.state === 'dormant' ? (
                            <span
                              className="inline-flex items-center gap-0.5 text-[11px] text-neutral-400 shrink-0 tabular-nums"
                              title={`${streak.progress_count}-day paused streak`}
                            >
                              <Clock className="w-3 h-3 text-neutral-400" />
                              <span>{streak.progress_count}</span>
                            </span>
                          ) : null
                        )}
                      </div>

                      <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                        {timeDisplay}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-[13px] truncate ${
                          unread > 0 ? 'text-neutral-900 font-medium' : 'text-neutral-500'
                        }`}
                      >
                        {conv.last_message_preview || 'No messages yet'}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#007AFF] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Long-press / Right-click Context Menu */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[105]" onClick={() => setContextMenu(null)} />
            <div
              role="menu"
              style={{ top: `${contextMenu.top}px`, left: `${contextMenu.left}px` }}
              className="fixed z-[106] w-44 rounded-2xl bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.conv;
                  setContextMenu(null);
                  onSelectConversation(target);
                }}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#007AFF]" />
                <span>Open chat</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleArchive(contextMenu.conv.id)}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
              >
                <Archive className="w-4 h-4 text-amber-600" />
                <span>Archive</span>
              </button>
            </div>
          </>,
          document.body
        )}

      {/* History or Archive Surface Modal */}
      <AllConversationsModal
        conversations={conversations}
        isOpen={modalMode !== null}
        mode={modalMode || 'history'}
        onClose={() => setModalMode(null)}
        onSelectConversation={onSelectConversation}
        currentUserId={currentUserId}
      />
    </div>
  );
};
