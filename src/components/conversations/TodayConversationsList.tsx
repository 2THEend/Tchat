import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, Clock, Archive, RotateCcw, Mail, MailOpen, Pin, PinOff } from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { shouldConversationAppearOnHome } from '../../domains/conversations/validation';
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
import { getConversationStreaks } from '../../domains/streaks/streaksService';
import { onStreakEvent } from '../../domains/streaks/events';
import { TchatStreak } from '../../domains/streaks/types';
import { getFeedInitials } from '../../domains/feed/validation';
import { formatConversationPreview } from '../../domains/groups/replyFormat';
import { StreakMark } from '../streaks/StreakMark';
import { useFocusMode, shouldHideUnreadBadgeForUser } from '../../domains/focus/focusService';
import {
  getAllConversationDrafts,
  getPinnedConversationIds,
  subscribeDraftChanges,
  subscribePinnedConversations,
  togglePinnedConversationId,
} from '../../domains/conversations/conversationState';

interface TodayConversationsListProps {
  conversations: TchatConversation[];
  isLoading: boolean;
  onSelectConversation: (conversation: TchatConversation) => void;
  onOpenConnections: () => void;
  onNewChat?: () => void;
  currentUserId?: string;
  searchQuery?: string;
  refreshNonce?: number;
  mode?: 'today' | 'unread';
  onOpenHistoryModal?: () => void;
  onOpenArchiveModal?: () => void;
}

function formatConversationTimestamp(dateStr: string | null): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const isSameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (isSameDay) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const TodayConversationsList: React.FC<TodayConversationsListProps> = ({
  conversations,
  isLoading,
  onSelectConversation,
  onOpenConnections,
  onNewChat,
  currentUserId,
  searchQuery = '',
  refreshNonce = 0,
  mode = 'today',
  onOpenHistoryModal,
  onOpenArchiveModal,
}) => {
  const { focus } = useFocusMode();
  const [isArchivingId, setIsArchivingId] = useState<string | null>(null);
  const [streaksMap, setStreaksMap] = useState<Record<string, TchatStreak | null>>({});
  const fetchedStreakIdsRef = useRef<Set<string>>(new Set());
  const [undoToast, setUndoToast] = useState<{ convId: string; name: string } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Swipe-left to reveal Archive & long-press context menu
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [swipedSide, setSwipedSide] = useState<'left' | 'right' | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<Record<string, number>>({});
  const [manualUnreadIds, setManualUnreadIds] = useState<Set<string>>(() =>
    getManualUnreadIds(currentUserId)
  );
  const [draftsMap, setDraftsMap] = useState<Record<string, string>>(() =>
    getAllConversationDrafts()
  );
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    getPinnedConversationIds(currentUserId)
  );
  const touchStateRef = useRef<{ id: string; startX: number; startY: number; baseOffset: number } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const didLongPressRef = useRef<boolean>(false);
  const [contextMenu, setContextMenu] = useState<{
    conv: TchatConversation;
    top: number;
    left: number;
  } | null>(null);

  // Home semantics: 'today' shows qualifying local-day 1:1 chats; 'unread' shows all non-archived unread or marked-unread 1:1 chats
  const rawTodayConversations = useMemo(
    () =>
      mode === 'unread'
        ? conversations.filter(
            (conv) =>
              !conv.is_archived &&
              (Number(conv.unread_count || 0) > 0 || manualUnreadIds.has(conv.id))
          )
        : conversations.filter((conv) => shouldConversationAppearOnHome(conv)),
    [conversations, mode, manualUnreadIds]
  );

  // Normal persistent conversation history (all non-archived conversations)
  const historyConversations = useMemo(
    () => conversations.filter((conv) => !conv.is_archived),
    [conversations]
  );

  // Explicitly archived conversations
  const archivedConversations = useMemo(
    () => conversations.filter((conv) => Boolean(conv.is_archived)),
    [conversations]
  );

  // Search filter (matches cleaned preview text, never raw quote prefixes) + pinned-first sort
  const todayConversations = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = !q
      ? rawTodayConversations
      : rawTodayConversations.filter((conv) => {
          const partner = conv.other_participant;
          const nameMatch = partner?.display_name?.toLowerCase().includes(q);
          const usernameMatch = partner?.username?.toLowerCase().includes(q);
          const cleanPreview = formatConversationPreview(conv.last_message_preview, '').toLowerCase();
          const draftMatch = (draftsMap[conv.id] || '').toLowerCase().includes(q);
          return Boolean(nameMatch || usernameMatch || cleanPreview.includes(q) || draftMatch);
        });
    if (pinnedIds.length === 0) return filtered;
    const rank = new Map(pinnedIds.map((id, idx) => [id, idx]));
    return [...filtered].sort((a, b) => {
      const aPin = rank.has(a.id) ? rank.get(a.id)! : Infinity;
      const bPin = rank.has(b.id) ? rank.get(b.id)! : Infinity;
      return aPin - bPin;
    });
  }, [rawTodayConversations, searchQuery, draftsMap, pinnedIds]);

  const fetchStreakForConversation = useCallback(async (convId: string) => {
    try {
      const res = await getConversationStreaks(convId);
      if (res.data && res.data.length > 0) {
        const prominent =
          res.data.find((s) => s.state === 'active') ||
          res.data.find((s) => s.state === 'dormant') ||
          res.data[0];
        return prominent || null;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  // Reset streak cache on explicit pull-to-refresh
  useEffect(() => {
    if (refreshNonce === 0) return;
    fetchedStreakIdsRef.current.clear();
  }, [refreshNonce]);

  const todayIdsKey = useMemo(
    () => rawTodayConversations.map((c) => c.id).sort().join(','),
    [rawTodayConversations]
  );

  // Fetch streaks only for conversations not yet fetched (or after refreshNonce bump)
  useEffect(() => {
    if (!todayIdsKey) return;
    const ids = todayIdsKey.split(',').filter(Boolean);
    const missingIds = ids.filter((id) => !fetchedStreakIdsRef.current.has(id));
    if (missingIds.length === 0) return;

    let isCancelled = false;
    missingIds.forEach((id) => fetchedStreakIdsRef.current.add(id));

    Promise.all(
      missingIds.map(async (id) => ({ id, streak: await fetchStreakForConversation(id) }))
    ).then((results) => {
      if (isCancelled) return;
      setStreaksMap((prev) => {
        const next = { ...prev };
        for (const { id, streak } of results) {
          next[id] = streak;
        }
        return next;
      });
    });

    return () => {
      isCancelled = true;
    };
  }, [todayIdsKey, refreshNonce, fetchStreakForConversation]);

  // Keep Home streak badges live when a streak starts, updates, or ends anywhere
  useEffect(() => {
    const unsub = onStreakEvent((event) => {
      const convId = event.streak?.conversation_id;
      if (!convId) return;
      fetchedStreakIdsRef.current.add(convId);
      fetchStreakForConversation(convId).then((streak) => {
        setStreaksMap((prev) => ({ ...prev, [convId]: streak }));
      });
    });
    return () => {
      unsub();
    };
  }, [fetchStreakForConversation]);

  useEffect(() => {
    setManualUnreadIds(getManualUnreadIds(currentUserId));
    return subscribeManualUnread(() => {
      setManualUnreadIds(getManualUnreadIds(currentUserId));
    });
  }, [currentUserId]);

  useEffect(() => {
    setDraftsMap(getAllConversationDrafts());
    return subscribeDraftChanges(() => {
      setDraftsMap(getAllConversationDrafts());
    });
  }, []);

  useEffect(() => {
    setPinnedIds(getPinnedConversationIds(currentUserId));
    return subscribePinnedConversations(() => {
      setPinnedIds(getPinnedConversationIds(currentUserId));
    });
  }, [currentUserId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const showUndoToast = (convId: string, name: string) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast({ convId, name });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 4500);
  };

  const handleUndoArchive = async () => {
    if (!undoToast) return;
    const { convId } = undoToast;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
    await unarchiveConversation(convId, currentUserId);
  };

  const resetSwipe = (convId: string) => {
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

  const handleToggleUnread = async (conv: TchatConversation) => {
    resetSwipe(conv.id);
    setContextMenu(null);
    const hasRealUnread = Number(conv.unread_count || 0) > 0;
    const isMarked = manualUnreadIds.has(conv.id);
    if (hasRealUnread || isMarked) {
      clearConversationManualUnread(currentUserId, conv.id);
      if (hasRealUnread && currentUserId) {
        await markConversationRead(conv.id, currentUserId);
      }
    } else {
      setConversationManualUnread(currentUserId, conv.id, true);
    }
  };

  const handleArchive = async (conv: TchatConversation) => {
    const name = conv.other_participant?.display_name || conv.other_participant?.username || 'chat';
    resetSwipe(conv.id);
    setContextMenu(null);
    setIsArchivingId(conv.id);
    try {
      await archiveConversation(conv.id, currentUserId);
      showUndoToast(conv.id, name);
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
      top: Math.min(window.innerHeight - 200, Math.max(72, clientY - 10)),
      left: Math.min(window.innerWidth - 196, Math.max(12, clientX - 88)),
    });
  };

  return (
    <div id="today-conversations-section" className="space-y-2.5">
      {/* Section Header */}
      {(rawTodayConversations.length > 0 || searchQuery.trim()) && (
        <div className="flex items-center justify-between px-1 text-[12px]">
          <div className="flex items-center">
            <h2 className="font-medium text-neutral-500">
              {mode === 'unread' ? 'Unread chats' : "Today's chats"}
            </h2>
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
        <div className="p-8 rounded-3xl ios-tile flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
        </div>
      ) : todayConversations.length === 0 ? (
        <div
          id="today-conversations-empty"
          className="p-7 rounded-3xl ios-tile space-y-3.5 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-black/[0.04] flex items-center justify-center mx-auto text-neutral-500">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-[16px] text-neutral-900 font-semibold tracking-tight">
              {searchQuery.trim()
                ? 'No matching chats today'
                : mode === 'unread'
                ? 'All caught up'
                : 'Quiet day so far'}
            </p>
            <p className="text-[13px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
              {searchQuery.trim()
                ? 'Try another name or check History.'
                : mode === 'unread'
                ? 'New messages or chats you swipe unread show up here.'
                : 'Chats from today show up here.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onNewChat || onOpenConnections}
              className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
            >
              Message someone
            </button>
            {historyConversations.length > 0 && onOpenHistoryModal && (
              <button
                id="btn-empty-state-view-history"
                type="button"
                onClick={onOpenHistoryModal}
                className="h-10 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[13px] font-medium transition-colors cursor-pointer tabular-nums"
              >
                History · {historyConversations.length}
              </button>
            )}
            {archivedConversations.length > 0 && onOpenArchiveModal && (
              <button
                id="btn-empty-state-view-archive"
                type="button"
                onClick={onOpenArchiveModal}
                className="h-10 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[13px] font-medium transition-colors cursor-pointer tabular-nums"
              >
                Archive · {archivedConversations.length}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl ios-tile divide-y divide-black/[0.06] overflow-hidden">
          {todayConversations.map((conv) => {
            const partner = conv.other_participant;
            const displayName = partner?.display_name || partner?.username || 'Tchat Member';
            const initials = getFeedInitials(partner?.display_name, partner?.username);
            const timeDisplay = formatConversationTimestamp(conv.last_activity_at);
            const unread = Number(conv.unread_count || 0);
            const isManualUnread = manualUnreadIds.has(conv.id);
            const isUnread = unread > 0 || isManualUnread;
            const isArchiving = isArchivingId === conv.id;
            const streak = streaksMap[conv.id];
            const draftText = draftsMap[conv.id];
            const isPinned = pinnedIds.includes(conv.id);
            const restingOffset =
              swipedId === conv.id ? (swipedSide === 'right' ? 84 : -84) : 0;
            const currentOffset = swipeOffset[conv.id] ?? restingOffset;

            return (
              <div
                key={conv.id}
                id={`today-conv-card-${conv.id}`}
                className="relative overflow-hidden bg-white touch-pan-y select-none"
              >
                {/* Revealed Unread/Read action behind row on swipe-right */}
                <div className="absolute inset-y-0 left-0 w-[84px] flex items-center justify-center bg-[#007AFF]">
                  <button
                    id={`btn-today-unread-${conv.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleUnread(conv);
                    }}
                    aria-label={isUnread ? `Mark ${displayName} as read` : `Mark ${displayName} as unread`}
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

                {/* Revealed Archive action behind row on swipe-left */}
                <div className="absolute inset-y-0 right-0 w-[84px] flex items-center justify-center bg-[#FF9500]">
                  <button
                    id={`btn-today-archive-${conv.id}`}
                    type="button"
                    disabled={isArchiving}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleArchive(conv);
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
                      baseOffset: restingOffset,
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
                      const next = Math.max(-92, Math.min(92, st.baseOffset + dx));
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
                        setSwipedSide('left');
                        setSwipeOffset((prev) => ({ ...prev, [conv.id]: -84 }));
                      } else if (finalOffset >= 44) {
                        setSwipedId(conv.id);
                        setSwipedSide('right');
                        setSwipeOffset((prev) => ({ ...prev, [conv.id]: 84 }));
                      } else {
                        resetSwipe(conv.id);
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
                      resetSwipe(conv.id);
                      return;
                    }
                    clearConversationManualUnread(currentUserId, conv.id);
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
                        draggable={false}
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

                      <span className="inline-flex items-center gap-1 text-[12px] text-neutral-400 tabular-nums shrink-0">
                        {isPinned && (
                          <Pin className="w-3 h-3 text-[#007AFF] shrink-0" aria-label="Pinned chat" />
                        )}
                        <span>{timeDisplay}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {draftText ? (
                        <p className="text-[13px] truncate text-neutral-600">
                          <span className="font-semibold text-[#007AFF]">Draft: </span>
                          {draftText.replace(/\s+/g, ' ').trim()}
                        </p>
                      ) : (
                        <p
                          className={`text-[13px] truncate ${
                            isUnread ? 'text-neutral-900 font-medium' : 'text-neutral-500'
                          }`}
                        >
                          {formatConversationPreview(conv.last_message_preview, 'No messages yet')}
                        </p>
                      )}
                      {!((focus.enabled && focus.muteBadges) && shouldHideUnreadBadgeForUser(partner?.id)) && (
                        unread > 0 ? (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#007AFF] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {unread}
                          </span>
                        ) : isManualUnread ? (
                          <span
                            aria-label="Marked unread"
                            className="w-2.5 h-2.5 rounded-full bg-[#007AFF] shrink-0"
                          />
                        ) : null
                      )}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Undo Archive Toast */}
      {undoToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed left-4 right-4 bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] z-[90] flex justify-center pointer-events-none">
            <div
              role="status"
              className="pointer-events-auto max-w-sm w-full px-4 py-2.5 rounded-full bg-[#1C1C1E]/95 text-white shadow-lg flex items-center justify-between gap-3 text-[13.5px] animate-in fade-in slide-in-from-bottom-2 duration-150"
            >
              <span className="truncate">Archived {undoToast.name}</span>
              <button
                type="button"
                onClick={handleUndoArchive}
                className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:opacity-80 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo
              </button>
            </div>
          </div>,
          document.body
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
                  clearConversationManualUnread(currentUserId, target.id);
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
                onClick={() => handleToggleUnread(contextMenu.conv)}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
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
                onClick={() => {
                  const target = contextMenu.conv;
                  setContextMenu(null);
                  togglePinnedConversationId(currentUserId, target.id);
                }}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
              >
                {pinnedIds.includes(contextMenu.conv.id) ? (
                  <>
                    <PinOff className="w-4 h-4 text-[#007AFF]" />
                    <span>Unpin chat</span>
                  </>
                ) : (
                  <>
                    <Pin className="w-4 h-4 text-[#007AFF]" />
                    <span>Pin chat</span>
                  </>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleArchive(contextMenu.conv)}
                className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
              >
                <Archive className="w-4 h-4 text-amber-600" />
                <span>Archive</span>
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
