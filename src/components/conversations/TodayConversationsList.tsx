import React, { useState, useEffect } from 'react';
import { MessageSquare, User, Clock, Archive, Sparkles } from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import { shouldConversationAppearOnHome } from '../../domains/conversations/validation';
import { archiveConversation } from '../../domains/conversations/conversationsService';
import { getConversationStreaks } from '../../domains/streaks/streaksService';
import { TchatStreak } from '../../domains/streaks/types';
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
            // Find active or dormant streak
            const prominent = res.data.find((s) => s.state === 'active') ||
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

  const handleQuickArchive = async (e: React.MouseEvent, conversationId: string) => {
    e.stopPropagation();
    setIsArchivingId(conversationId);
    try {
      await archiveConversation(conversationId, currentUserId);
    } finally {
      setIsArchivingId(null);
    }
  };

  return (
    <div id="today-conversations-section" className="space-y-2.5">
      {/* Section Header */}
      <div className="flex items-center justify-between px-0.5 text-xs">
        <div className="flex items-center gap-1.5">
          <h2 className="font-medium text-stone-700">
            Today's activity
          </h2>
          {rawTodayConversations.length > 0 && (
            <>
              <span className="text-stone-400" aria-hidden="true">·</span>
              <span className="text-stone-500 tabular-nums">
                {rawTodayConversations.length}
              </span>
            </>
          )}
        </div>

        {searchQuery.trim() && (
          <span className="text-[11px] text-stone-500 tabular-nums">
            {todayConversations.length} matching
          </span>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="p-8 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-stone-200 border-t-stone-700 rounded-full animate-spin" />
        </div>
      ) : todayConversations.length === 0 ? (
        <div
          id="today-conversations-empty"
          className="p-6 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3 text-center"
        >
          <div className="w-11 h-11 rounded-2xl bg-stone-100 border border-stone-200/70 flex items-center justify-center mx-auto text-stone-500">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm text-stone-900 font-semibold">
              {searchQuery.trim() ? 'No matching conversations today' : 'No conversations today yet'}
            </p>
            <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
              {searchQuery.trim()
                ? 'Try adjusting your search terms or browse History.'
                : 'Conversations appear here when meaningful communication happens during your day.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 pt-1">
            <button
              type="button"
              onClick={onOpenConnections}
              className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Message a connection
            </button>
            {historyConversations.length > 0 && (
              <button
                id="btn-empty-state-view-history"
                type="button"
                onClick={() => setModalMode('history')}
                className="px-3.5 py-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium transition-colors cursor-pointer tabular-nums"
              >
                History · {historyConversations.length}
              </button>
            )}
            {archivedConversations.length > 0 && (
              <button
                id="btn-empty-state-view-archive"
                type="button"
                onClick={() => setModalMode('archive')}
                className="px-3.5 py-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium transition-colors cursor-pointer tabular-nums"
              >
                Archive · {archivedConversations.length}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {todayConversations.map((conv) => {
            const partner = conv.other_participant;
            const timeDisplay = formatTodayTime(conv.last_activity_at);
            const unread = Number(conv.unread_count || 0);
            const isArchiving = isArchivingId === conv.id;
            const streak = streaksMap[conv.id];

            return (
              <div
                key={conv.id}
                id={`today-conv-card-${conv.id}`}
                className="w-full p-3.5 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center gap-3 transition-colors text-left group"
              >
                <button
                  type="button"
                  onClick={() => onSelectConversation(conv)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                >
                  {/* Partner Avatar: Square-oriented with soft corners */}
                  <div className="w-12 h-12 rounded-xl bg-stone-100 border border-stone-200/70 flex items-center justify-center text-stone-500 overflow-hidden shrink-0">
                    {partner?.avatar_url ? (
                      <img
                        src={partner.avatar_url}
                        alt={partner.display_name || partner.username}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-stone-400" />
                    )}
                  </div>

                  {/* Conversation Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-stone-900 truncate">
                          {partner?.display_name || partner?.username || 'Tchat Member'}
                        </span>
                        {/* Unboxed Streak Indicator */}
                        {streak && streak.progress_count > 0 && (
                          streak.state === 'active' ? (
                            <span
                              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 shrink-0 tabular-nums"
                              title={`Continuity streak: ${streak.progress_count} days`}
                            >
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              <span>{streak.progress_count}</span>
                            </span>
                          ) : streak.state === 'dormant' ? (
                            <span
                              className="inline-flex items-center gap-0.5 text-[11px] text-stone-400 shrink-0 tabular-nums"
                              title={`Dormant streak: ${streak.progress_count} days preserved`}
                            >
                              <Clock className="w-3 h-3 text-stone-400" />
                              <span>{streak.progress_count}</span>
                            </span>
                          ) : null
                        )}
                      </div>

                      <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                        {timeDisplay}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs truncate ${unread > 0 ? 'text-stone-800 font-medium' : 'text-stone-500'}`}>
                        {conv.last_message_preview || 'No messages yet'}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-stone-900 text-white text-[10px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Quick Archive Action */}
                <button
                  id={`btn-today-archive-${conv.id}`}
                  type="button"
                  disabled={isArchiving}
                  onClick={(e) => handleQuickArchive(e, conv.id)}
                  title="Archive conversation"
                  aria-label={`Archive conversation with ${partner?.display_name || partner?.username || 'member'}`}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-400 hover:text-amber-700 hover:bg-amber-50 transition-colors shrink-0 disabled:opacity-40 cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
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
