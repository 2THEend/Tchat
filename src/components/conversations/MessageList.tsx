import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  MessageSquare,
  RotateCcw,
  Reply,
  Copy,
  BellOff,
  Trash2,
  Flag,
} from 'lucide-react';
import { TchatMessage, TchatParticipantProfile } from '../../domains/conversations/types';
import { TchatMediaAsset } from '../../domains/media/types';
import {
  ReplyTarget,
  getReplyPreviewText,
  parseReplyMessage,
  parseStickerMessage,
  isSilentMessage,
  stripSilentMarker,
} from '../../domains/groups/replyFormat';
import { MediaBubble } from './MediaBubble';
import { JumpToBottomButton, NewMessagesDivider } from '../shared/JumpToBottomButton';
import { MessageReactionPills, QuickReactionBar } from '../shared/MessageReactions';
import { ReactionsByMessageId } from '../../domains/reactions/types';

interface MessageListProps {
  messages: TchatMessage[];
  currentUserId: string;
  partner: TchatParticipantProfile;
  conversationId: string;
  readReceiptsVisible?: boolean;
  onRetryMessage?: (msg: TchatMessage) => void;
  onMediaSaved?: (updatedAsset: TchatMediaAsset) => void;
  onReplyMessage?: (target: ReplyTarget) => void;
  reactionsByMessage?: ReactionsByMessageId;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onRequestDeleteMessage?: (msg: TchatMessage) => void;
  onRequestReportMessage?: (msg: TchatMessage) => void;
  onPullUpSwitcher?: () => void;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

function getLocalDayKey(dateString: string): string {
  try {
    const d = new Date(dateString);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  } catch {
    return '';
  }
}

function formatDayDivider(dateString: string): string {
  try {
    const d = new Date(dateString);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const msgStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayStart - msgStart) / (24 * 60 * 60 * 1000));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (d.getFullYear() === now.getFullYear()) {
      return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

function formatMessageTime(dateString: string): string {
  try {
    const d = new Date(dateString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  currentUserId,
  partner,
  conversationId,
  readReceiptsVisible = true,
  onRetryMessage,
  onMediaSaved,
  onReplyMessage,
  reactionsByMessage = {},
  onToggleReaction,
  onRequestDeleteMessage,
  onRequestReportMessage,
  onPullUpSwitcher,
}) => {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pullUpStartYRef = useRef<number | null>(null);
  const [pullUpDistance, setPullUpDistance] = useState(0);
  const isNearBottomRef = useRef<boolean>(true);
  const prevLastIdRef = useRef<string | null>(null);
  const initializedUnreadRef = useRef<boolean>(false);
  const [showJumpButton, setShowJumpButton] = useState<boolean>(false);
  const [newBelowCount, setNewBelowCount] = useState<number>(0);
  const [firstNewMessageId, setFirstNewMessageId] = useState<string | null>(null);

  // Swipe-right to reply + long-press/right-click context menu + double-tap heart
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const touchRef = useRef<{ id: string; startX: number; startY: number; triggered: boolean } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  const lastTouchReactAtRef = useRef<number>(0);
  const [contextMenu, setContextMenu] = useState<{
    message: TchatMessage;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextMenu]);

  const partnerDisplayName = partner.display_name || partner.username;

  // Reset divider/scroll state when switching conversations
  useEffect(() => {
    initializedUnreadRef.current = false;
    prevLastIdRef.current = null;
    isNearBottomRef.current = true;
    setShowJumpButton(false);
    setNewBelowCount(0);
    setFirstNewMessageId(null);
  }, [conversationId]);

  // Capture initial unread incoming message once on open
  useEffect(() => {
    if (initializedUnreadRef.current || messages.length === 0) return;
    initializedUnreadRef.current = true;
    const firstUnread = messages.find(
      (m) => m.sender_id !== currentUserId && m.status !== 'read' && !m.read_at
    );
    if (firstUnread) {
      setFirstNewMessageId(firstUnread.client_temp_id || firstUnread.id);
    }
  }, [messages, currentUserId]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 140;
    isNearBottomRef.current = nearBottom;
    setShowJumpButton(!nearBottom);
    if (nearBottom) {
      setNewBelowCount(0);
    }
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    scrollEndRef.current?.scrollIntoView({ behavior });
    setNewBelowCount(0);
    setShowJumpButton(false);
    isNearBottomRef.current = true;
  };

  // Smart auto-scroll: follow bottom if user is near bottom, sent the message, or initial load
  useEffect(() => {
    if (messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    const lastKey = lastMsg.client_temp_id || lastMsg.id;
    const isInitial = prevLastIdRef.current === null;
    const isNewLast = prevLastIdRef.current !== lastKey;
    prevLastIdRef.current = lastKey;

    if (isInitial) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'auto' });
      return;
    }

    if (!isNewLast) return;

    const isMine = lastMsg.sender_id === currentUserId;
    if (isMine || isNearBottomRef.current) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setNewBelowCount(0);
    } else {
      setNewBelowCount((c) => c + 1);
      setFirstNewMessageId((prev) => prev || lastKey);
      setShowJumpButton(true);
    }
  }, [messages, currentUserId]);

  const clearLongPress = () => {
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  const buildReplyTarget = (msg: TchatMessage): ReplyTarget => ({
    id: msg.id,
    senderName: msg.sender_id === currentUserId ? 'You' : partnerDisplayName,
    preview: getReplyPreviewText(msg),
  });

  const openMenu = (msg: TchatMessage, clientX: number, clientY: number) => {
    setContextMenu({
      message: msg,
      top: Math.min(window.innerHeight - 210, Math.max(76, clientY - 28)),
      left: Math.min(window.innerWidth - 296, Math.max(12, clientX - 140)),
    });
  };

  if (messages.length === 0) {
    return (
      <div
        id="conversation-empty-state"
        className="flex-1 flex flex-col items-center justify-center p-6 text-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] shadow-[0_1px_6px_rgba(0,0,0,0.04)] flex items-center justify-center text-neutral-400 mb-3">
          <MessageSquare className="w-5 h-5" />
        </div>
        <h3 className="text-[16px] font-semibold text-neutral-900 mb-1 tracking-tight">
          Say hello to {partnerDisplayName}
        </h3>
        <p className="text-[13px] text-neutral-500 max-w-xs leading-relaxed">
          Send a message, photo, or voice note to start talking.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={containerRef}
        id="conversation-message-list"
        onScroll={handleScroll}
        onTouchStart={(e) => {
          if (!onPullUpSwitcher) return;
          const el = containerRef.current;
          if (!el) return;
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 6;
          if (atBottom) {
            pullUpStartYRef.current = e.touches[0].clientY;
          } else {
            pullUpStartYRef.current = null;
          }
        }}
        onTouchMove={(e) => {
          if (!onPullUpSwitcher || pullUpStartYRef.current === null) return;
          const el = containerRef.current;
          if (!el) return;
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 6;
          if (!atBottom) {
            pullUpStartYRef.current = null;
            if (pullUpDistance !== 0) setPullUpDistance(0);
            return;
          }
          const deltaUp = pullUpStartYRef.current - e.touches[0].clientY;
          if (deltaUp > 12) {
            setPullUpDistance(Math.min(84, deltaUp - 12));
          } else if (pullUpDistance !== 0) {
            setPullUpDistance(0);
          }
        }}
        onTouchEnd={() => {
          if (pullUpDistance >= 52 && onPullUpSwitcher) {
            try {
              navigator.vibrate?.(12);
            } catch {
              // Ignore unsupported haptics
            }
            onPullUpSwitcher();
          }
          pullUpStartYRef.current = null;
          setPullUpDistance(0);
        }}
        onTouchCancel={() => {
          pullUpStartYRef.current = null;
          setPullUpDistance(0);
        }}
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5"
      >
      {messages.map((msg, index) => {
        const key = msg.client_temp_id || msg.id;
        const isMine = msg.sender_id === currentUserId;
        const isFailed = msg.status === 'failed';
        const hasMedia = Boolean(msg.media || msg.media_asset_id);
        const rawText = msg.content || '';
        const isSilent = isSilentMessage(rawText);
        const cleanRawText = stripSilentMarker(rawText);
        const parsedReply = parseReplyMessage(cleanRawText);
        const bodyText = parsedReply ? parsedReply.body : cleanRawText;
        const stickerEmoji = parseStickerMessage(bodyText);
        const hasText = Boolean(bodyText && bodyText.trim().length > 0 && !stickerEmoji);

        const prevMsg = index > 0 ? messages[index - 1] : null;
        const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;

        const currTime = new Date(msg.created_at).getTime();
        const prevTime = prevMsg ? new Date(prevMsg.created_at).getTime() : 0;
        const nextTime = nextMsg ? new Date(nextMsg.created_at).getTime() : 0;

        const currDayKey = getLocalDayKey(msg.created_at);
        const prevDayKey = prevMsg ? getLocalDayKey(prevMsg.created_at) : '';
        const showDayDivider = Boolean(currDayKey && currDayKey !== prevDayKey);

        const isNewGroup =
          !prevMsg ||
          showDayDivider ||
          prevMsg.sender_id !== msg.sender_id ||
          currTime - prevTime > FIVE_MINUTES_MS;
        const nextDayKey = nextMsg ? getLocalDayKey(nextMsg.created_at) : '';
        const isEndOfGroup =
          !nextMsg ||
          (nextDayKey && nextDayKey !== currDayKey) ||
          nextMsg.sender_id !== msg.sender_id ||
          nextTime - currTime > FIVE_MINUTES_MS ||
          isFailed;
        const isLastMessage = index === messages.length - 1;
        const msgReactions = reactionsByMessage[msg.id] || [];
        const hasReactions = msgReactions.length > 0;
        const showMeta = isEndOfGroup || isLastMessage || msg.status === 'sending' || hasReactions;
        const showGap = isNewGroup && index > 0 && !showDayDivider;
        const canReact = Boolean(
          onToggleReaction &&
            !msg.id.startsWith('temp-') &&
            msg.status !== 'sending' &&
            msg.status !== 'failed'
        );

        const offset = swipeOffsets[key] || 0;

        return (
          <React.Fragment key={key}>
            {showDayDivider && (
              <div className={`flex justify-center ${index === 0 ? 'pb-2' : 'pt-3 pb-2'}`}>
                <span className="px-3 py-1 rounded-full bg-black/[0.05] text-[11px] font-medium text-neutral-500 select-none">
                  {formatDayDivider(msg.created_at)}
                </span>
              </div>
            )}
            {firstNewMessageId === key && <NewMessagesDivider />}
            <div
              id={`message-item-${key}`}
              className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
                showGap ? 'pt-2.5' : ''
              } touch-pan-y select-none`}
            onTouchStart={(e) => {
              const t = e.touches[0];
              touchRef.current = { id: key, startX: t.clientX, startY: t.clientY, triggered: false };
              longPressRef.current = window.setTimeout(() => {
                openMenu(msg, t.clientX, t.clientY);
              }, 460);
            }}
            onTouchMove={(e) => {
              const st = touchRef.current;
              if (!st || st.id !== key) return;
              const t = e.touches[0];
              const dx = t.clientX - st.startX;
              const dy = Math.abs(t.clientY - st.startY);
              if (Math.abs(dx) > 10 || dy > 10) clearLongPress();
              if (onReplyMessage && dx > 6 && dy < 26) {
                const clamped = Math.min(56, dx);
                setSwipeOffsets((prev) => ({ ...prev, [key]: clamped }));
                if (clamped >= 44 && !st.triggered) {
                  st.triggered = true;
                }
              }
            }}
            onDoubleClick={() => {
              if (!canReact || !onToggleReaction) return;
              if (Date.now() - lastTouchReactAtRef.current < 600) return;
              onToggleReaction(msg.id, '❤️');
            }}
            onTouchEnd={() => {
              clearLongPress();
              const st = touchRef.current;
              touchRef.current = null;
              if (st?.id === key && st.triggered && onReplyMessage) {
                onReplyMessage(buildReplyTarget(msg));
              } else if (st?.id === key && canReact && onToggleReaction) {
                const now = Date.now();
                const prev = lastTapRef.current;
                if (prev && prev.id === key && now - prev.at < 280) {
                  lastTapRef.current = null;
                  lastTouchReactAtRef.current = now;
                  onToggleReaction(msg.id, '❤️');
                } else {
                  lastTapRef.current = { id: key, at: now };
                }
              }
              setSwipeOffsets((prev) => {
                if (!(key in prev)) return prev;
                const next = { ...prev };
                delete next[key];
                return next;
              });
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              openMenu(msg, e.clientX, e.clientY);
            }}
          >
            {/* Subtle reply icon appearing when swiping right */}
            {offset > 12 && (
              <div
                className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white ring-[0.5px] ring-black/[0.08] flex items-center justify-center text-[#007AFF] shadow-sm"
                style={{ opacity: Math.min(1, offset / 40) }}
              >
                <Reply className="w-3.5 h-3.5" />
              </div>
            )}

            <div
              className={`max-w-[82%] sm:max-w-[72%] flex flex-col ${
                isMine ? 'items-end' : 'items-start'
              } transition-transform duration-150`}
              style={offset ? { transform: `translateX(${offset}px)` } : undefined}
            >
              {/* Ephemeral Media Attachment Bubble */}
              {hasMedia && (
                <div className={hasText ? 'mb-1' : ''}>
                  {msg.media ? (
                    <MediaBubble
                      media={msg.media}
                      currentUserId={currentUserId}
                      conversationId={conversationId}
                      isMine={isMine}
                      onMediaSaved={onMediaSaved}
                    />
                  ) : (
                    <div
                      id={`media-loading-${msg.media_asset_id}`}
                      className={`px-3.5 py-2.5 rounded-[18px] flex items-center gap-2.5 max-w-[220px] select-none shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                        isMine
                          ? 'bg-[#007AFF]/85 text-white'
                          : 'bg-white ring-[0.5px] ring-black/[0.06] text-neutral-500'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 border-2 rounded-full animate-spin shrink-0 ${
                          isMine
                            ? 'border-white/35 border-t-white'
                            : 'border-neutral-300 border-t-neutral-600'
                        }`}
                      />
                      <span className="text-[12.5px] font-medium">Loading media…</span>
                    </div>
                  )}
                </div>
              )}

              {/* Text / Quoted Reply / Sticker Bubble */}
              {stickerEmoji ? (
                <div className={`flex flex-col gap-1 ${isMine ? 'items-end' : 'items-start'}`}>
                  {parsedReply && (
                    <div className="px-3 py-1.5 rounded-[14px] bg-white ring-[0.5px] ring-black/[0.07] text-[12px] text-neutral-600 max-w-[220px]">
                      <p className="font-semibold text-[11px] text-[#007AFF] truncate">
                        {parsedReply.senderName}
                      </p>
                      <p className="truncate">{parsedReply.preview}</p>
                    </div>
                  )}
                  <span
                    role="img"
                    aria-label="Sticker"
                    className="text-[56px] leading-none py-1 px-1 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.08)]"
                  >
                    {stickerEmoji}
                  </span>
                </div>
              ) : (hasText || parsedReply) && (
                <div
                  className={`px-3.5 py-2 rounded-[20px] text-[15px] leading-[1.35] break-words shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
                    isMine
                      ? isFailed
                        ? 'bg-red-50 text-red-900 ring-[0.5px] ring-red-200 rounded-br-md'
                        : 'bg-[#007AFF] text-white rounded-br-md'
                      : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.06] rounded-bl-md'
                  }`}
                >
                  {parsedReply && (
                    <div
                      className={`mb-1.5 pl-2.5 pr-2 py-1 rounded-lg border-l-2 text-[12px] leading-snug ${
                        isMine
                          ? 'border-white/70 bg-white/15 text-white/90'
                          : 'border-[#007AFF] bg-black/[0.04] text-neutral-600'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1.5 text-[11px] leading-tight ${
                          isMine ? 'text-white' : 'text-[#007AFF]'
                        }`}
                      >
                        <span className="font-semibold truncate">{parsedReply.senderName}</span>
                        {parsedReply.isPostReply && (
                          <span
                            className={`text-[10px] font-medium shrink-0 ${
                              isMine ? 'text-white/75' : 'text-neutral-500'
                            }`}
                          >
                            · From post
                          </span>
                        )}
                      </div>
                      <span className="line-clamp-2">{parsedReply.preview}</span>
                    </div>
                  )}
                  {hasText && <span className="whitespace-pre-wrap">{bodyText}</span>}
                </div>
              )}

              {hasReactions && onToggleReaction && (
                <MessageReactionPills
                  reactions={msgReactions}
                  isMine={isMine}
                  onToggle={(emoji) => onToggleReaction(msg.id, emoji)}
                />
              )}
            </div>

            {/* Calmer grouped timestamp + status ticks */}
            {showMeta && (
              <div
                className={`flex items-center gap-1 mt-1 px-1 text-[10.5px] text-neutral-400 tabular-nums ${
                  isMine ? 'justify-end' : 'justify-start'
                }`}
              >
                <span>{formatMessageTime(msg.created_at)}</span>
                {isSilent && (
                  <BellOff
                    className="w-2.5 h-2.5 text-neutral-400 shrink-0"
                    aria-label="Sent silently"
                  />
                )}

                {isMine && (
                  <span className="inline-flex items-center">
                    {msg.status === 'sending' && (
                      <Clock className="w-3 h-3 text-neutral-400 animate-pulse" aria-label="Sending" />
                    )}
                    {msg.status === 'sent' && (
                      <Check className="w-3 h-3 text-neutral-400" aria-label="Sent" />
                    )}
                    {msg.status === 'delivered' && (
                      <CheckCheck className="w-3.5 h-3.5 text-neutral-400" aria-label="Delivered" />
                    )}
                    {msg.status === 'read' && (
                      readReceiptsVisible ? (
                        <CheckCheck className="w-3.5 h-3.5 text-[#007AFF]" aria-label="Read" />
                      ) : (
                        <CheckCheck className="w-3.5 h-3.5 text-neutral-400" aria-label="Delivered" />
                      )
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1 text-[#FF3B30] ml-0.5">
                        <AlertCircle className="w-3 h-3" />
                        <span>Failed</span>
                        {onRetryMessage && (msg.content || msg.media_asset_id) && (
                          <button
                            type="button"
                            onClick={() => onRetryMessage(msg)}
                            className="ml-0.5 underline inline-flex items-center gap-0.5 hover:opacity-80 cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Retry
                          </button>
                        )}
                      </span>
                    )}
                  </span>
                )}
              </div>
            )}
            </div>
          </React.Fragment>
        );
      })}
      <div ref={scrollEndRef} />

      {/* Portaled long-press / right-click context menu */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[105] bg-black/15 backdrop-blur-[2px]"
              onClick={() => setContextMenu(null)}
            />
            <div
              style={{ top: `${contextMenu.top}px`, left: `${contextMenu.left}px` }}
              className="fixed z-[106] flex flex-col gap-2 max-w-[calc(100vw-24px)]"
            >
              {onToggleReaction &&
                !contextMenu.message.id.startsWith('temp-') &&
                contextMenu.message.status !== 'sending' &&
                contextMenu.message.status !== 'failed' && (
                  <QuickReactionBar
                    activeEmojis={(reactionsByMessage[contextMenu.message.id] || [])
                      .filter((r) => r.reacted_by_me)
                      .map((r) => r.emoji)}
                    onSelect={(emoji) => {
                      const targetId = contextMenu.message.id;
                      setContextMenu(null);
                      onToggleReaction(targetId, emoji);
                    }}
                  />
                )}
              <div
                role="menu"
                className="w-44 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]"
              >
                {onReplyMessage && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = buildReplyTarget(contextMenu.message);
                      setContextMenu(null);
                      onReplyMessage(target);
                    }}
                    className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Reply className="w-4 h-4 text-[#007AFF]" />
                    <span>Reply</span>
                  </button>
                )}

                {stripSilentMarker(contextMenu.message.content || '').trim().length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const cleaned = stripSilentMarker(contextMenu.message.content || '');
                      const parsed = parseReplyMessage(cleaned);
                      const rawBody = parsed ? parsed.body : cleaned;
                      const textToCopy = parseStickerMessage(rawBody) || rawBody;
                      navigator.clipboard?.writeText(textToCopy).catch(() => {});
                      setContextMenu(null);
                    }}
                    className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Copy className="w-4 h-4 text-neutral-500" />
                    <span>Copy</span>
                  </button>
                )}

                {onRequestReportMessage &&
                  contextMenu.message.sender_id !== currentUserId &&
                  !contextMenu.message.id.startsWith('temp-') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = contextMenu.message;
                        setContextMenu(null);
                        onRequestReportMessage(target);
                      }}
                      className="w-full px-3.5 py-2.5 text-[14px] text-[#FF3B30] hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                      <span>Report</span>
                    </button>
                  )}

                {onRequestDeleteMessage &&
                  contextMenu.message.sender_id === currentUserId &&
                  !contextMenu.message.id.startsWith('temp-') &&
                  contextMenu.message.status !== 'sending' &&
                  contextMenu.message.status !== 'failed' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const target = contextMenu.message;
                        setContextMenu(null);
                        onRequestDeleteMessage(target);
                      }}
                      className="w-full px-3.5 py-2.5 text-[14px] text-[#FF3B30] hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Unsend</span>
                    </button>
                  )}
              </div>
            </div>
          </>,
          document.body
        )}
      </div>
      {pullUpDistance > 6 && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-3 z-10 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md ring-[0.5px] ring-black/[0.08] shadow-md text-[12px] font-semibold text-neutral-700 transition-opacity"
          style={{
            opacity: Math.min(1, pullUpDistance / 44),
            transform: `translate(-50%, -${Math.min(18, pullUpDistance * 0.22)}px)`,
          }}
        >
          {pullUpDistance >= 52 ? 'Release to switch chat' : 'Pull up to switch chat'}
        </div>
      )}
      <JumpToBottomButton
        visible={showJumpButton}
        newCount={newBelowCount}
        onClick={() => scrollToBottom('smooth')}
      />
    </div>
  );
};
