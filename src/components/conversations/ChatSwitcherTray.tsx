import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pin, PinOff, X } from 'lucide-react';
import { TchatConversation } from '../../domains/conversations/types';
import {
  getAllConversationDrafts,
  getPinnedConversationIds,
  subscribeDraftChanges,
  subscribePinnedConversations,
  togglePinnedConversationId,
} from '../../domains/conversations/conversationState';
import { getFeedInitials } from '../../domains/feed/validation';

interface ChatSwitcherTrayProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: TchatConversation[];
  activeConversationId: string;
  currentUserId: string;
  onSwitchConversation: (conversation: TchatConversation) => void;
}

/**
 * #22 The Switcher — Calm, floating Liquid Glass tray of pinned & recent 1:1 chats.
 * Triggered by pulling up past the bottom of a 1:1 chat stream (or from the header menu).
 * Never sits permanently on screen.
 */
export const ChatSwitcherTray: React.FC<ChatSwitcherTrayProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  currentUserId,
  onSwitchConversation,
}) => {
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    getPinnedConversationIds(currentUserId)
  );
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    getAllConversationDrafts()
  );
  const [limitNotice, setLimitNotice] = useState(false);

  useEffect(() => {
    setPinnedIds(getPinnedConversationIds(currentUserId));
    return subscribePinnedConversations(() => {
      setPinnedIds(getPinnedConversationIds(currentUserId));
    });
  }, [currentUserId]);

  useEffect(() => {
    if (!isOpen) return;
    setDrafts(getAllConversationDrafts());
    return subscribeDraftChanges(() => {
      setDrafts(getAllConversationDrafts());
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const orderedConversations = useMemo(() => {
    const eligible = conversations.filter(
      (c) => !c.is_archived && Boolean(c.other_participant)
    );
    const pinRank = new Map(pinnedIds.map((id, idx) => [id, idx]));
    return [...eligible].sort((a, b) => {
      const aPin = pinRank.has(a.id) ? pinRank.get(a.id)! : Infinity;
      const bPin = pinRank.has(b.id) ? pinRank.get(b.id)! : Infinity;
      if (aPin !== bPin) return aPin - bPin;
      const aTime = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0;
      const bTime = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0;
      return bTime - aTime;
    }).slice(0, 12);
  }, [conversations, pinnedIds]);

  const isCurrentPinned = pinnedIds.includes(activeConversationId);

  const handleTogglePinCurrent = () => {
    const res = togglePinnedConversationId(currentUserId, activeConversationId);
    if (res.limitReached) {
      setLimitNotice(true);
      window.setTimeout(() => setLimitNotice(false), 2400);
    }
  };

  if (!isOpen) return null;

  const tray = (
    <div
      id="chat-switcher-backdrop"
      className="fixed inset-0 z-[110] bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="chat-switcher-tray"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[28px] bg-white/92 backdrop-blur-2xl ring-[0.5px] ring-black/[0.08] shadow-[0_18px_48px_rgba(0,0,0,0.2)] overflow-hidden animate-in slide-in-from-bottom-5 duration-200"
      >
        <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.15]" />
        </div>

        <div className="px-4 pt-1 pb-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[15.5px] font-semibold tracking-[-0.02em] text-neutral-900">
              Switch chat
            </h3>
            {limitNotice ? (
              <p className="text-[11.5px] text-amber-600">
                Up to 5 pinned chats — unpin one first.
              </p>
            ) : (
              <p className="text-[11.5px] text-neutral-500">
                Pinned and recent 1:1 chats
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleTogglePinCurrent}
              className={`h-8 px-2.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                isCurrentPinned
                  ? 'bg-[#007AFF]/12 text-[#007AFF]'
                  : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.08]'
              }`}
            >
              {isCurrentPinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5" />
                  <span>Unpin</span>
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5" />
                  <span>Pin this</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close switcher"
              className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-neutral-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 pb-4 pt-1">
          {orderedConversations.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-neutral-500">
              No other chats yet.
            </p>
          ) : (
            <div className="flex items-start gap-3 overflow-x-auto pb-1 scrollbar-none">
              {orderedConversations.map((conv) => {
                const partner = conv.other_participant;
                if (!partner) return null;
                const name = partner.display_name || partner.username || 'Friend';
                const shortName = name.split(' ')[0];
                const isActive = conv.id === activeConversationId;
                const isPinned = pinnedIds.includes(conv.id);
                const unread = Number(conv.unread_count || 0);
                const hasDraft = Boolean(drafts[conv.id]);

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      if (!isActive) onSwitchConversation(conv);
                    }}
                    className="w-[64px] shrink-0 flex flex-col items-center gap-1.5 group cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="relative">
                      <div
                        className={`w-[54px] h-[54px] rounded-[16px] bg-neutral-200/80 overflow-hidden flex items-center justify-center text-[15px] font-semibold text-neutral-700 ${
                          isActive
                            ? 'ring-2 ring-[#007AFF] ring-offset-2 ring-offset-white'
                            : 'ring-[0.5px] ring-black/[0.08]'
                        }`}
                      >
                        {partner.avatar_url ? (
                          <img
                            src={partner.avatar_url}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{getFeedInitials(partner.display_name, partner.username)}</span>
                        )}
                      </div>

                      {unread > 0 && !isActive && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#007AFF] text-white text-[10px] font-semibold flex items-center justify-center ring-2 ring-white tabular-nums">
                          {unread}
                        </span>
                      )}

                      {hasDraft && !isActive && unread === 0 && (
                        <span
                          title="Unsent draft"
                          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-500 ring-2 ring-white"
                        />
                      )}

                      {isPinned && (
                        <span
                          title="Pinned"
                          className="absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full bg-white ring-[0.5px] ring-black/10 shadow-xs flex items-center justify-center text-[#007AFF]"
                        >
                          <Pin className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>

                    <span
                      className={`text-[11.5px] leading-tight truncate max-w-full ${
                        isActive
                          ? 'font-semibold text-[#007AFF]'
                          : 'font-medium text-neutral-700'
                      }`}
                    >
                      {shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(tray, document.body) : tray;
};
