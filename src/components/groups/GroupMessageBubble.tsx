import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, Bookmark, Download, Reply, BellOff, Trash2, Flag } from 'lucide-react';
import { GroupMessage, GroupMessageMedia } from '../../domains/groups/types';
import { GroupMediaBubble } from './GroupMediaBubble';
import { isMediaExpired } from '../../domains/media/validation';
import { getSignedMediaUrl } from '../../domains/media/mediaService';
import { saveGroupMediaAsset } from '../../domains/groups/groupsService';
import {
  ReplyTarget,
  parseReplyMessage,
  parseStickerMessage,
  getReplyPreviewText,
  isSilentMessage,
  stripSilentMarker,
} from '../../domains/groups/replyFormat';
import { getFeedInitials } from '../../domains/feed/validation';
import { MessageReactionSummary } from '../../domains/reactions/types';
import { MessageReactionPills, QuickReactionBar } from '../shared/MessageReactions';

interface GroupMessageBubbleProps {
  message: GroupMessage;
  currentUserId: string;
  groupId: string;
  showSenderHeader: boolean;
  onMediaSaved?: (updatedAsset: GroupMessageMedia) => void;
  onOpenProfile?: (userId: string) => void;
  onReply?: (target: ReplyTarget) => void;
  reactions?: MessageReactionSummary[];
  onToggleReaction?: (messageId: string, emoji: string) => void;
  canDelete?: boolean;
  onRequestDelete?: (message: GroupMessage) => void;
  onRequestReport?: (message: GroupMessage) => void;
}

function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFullTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString(undefined, {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const SWIPE_TRIGGER_PX = 56;
const SWIPE_MAX_PX = 72;

export const GroupMessageBubble: React.FC<GroupMessageBubbleProps> = ({
  message,
  currentUserId,
  groupId,
  showSenderHeader,
  onMediaSaved,
  onOpenProfile,
  onReply,
  reactions = [],
  onToggleReaction,
  canDelete = false,
  onRequestDelete,
  onRequestReport,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [menuNotice, setMenuNotice] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const swipeAxisRef = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const swipeXRef = useRef(0);
  const lastTapRef = useRef<number>(0);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setIsPressing(false);
  };

  const resetGesture = () => {
    clearLongPress();
    startPosRef.current = null;
    swipeAxisRef.current = 'none';
    swipeXRef.current = 0;
    setSwipeX(0);
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen]);

  const isMine = message.sender_id === currentUserId;
  const timeFormatted = formatTime(message.created_at);
  const isSystem = message.message_type === 'system';

  if (isSystem) {
    return (
      <div
        id={`group-system-msg-${message.id}`}
        className="flex justify-center my-2.5 select-none"
      >
        <div className="px-3 py-1 rounded-full bg-black/[0.05] text-[12px] text-neutral-500 max-w-sm text-center leading-snug">
          {message.content}
        </div>
      </div>
    );
  }

  const senderName = message.sender?.display_name || message.sender?.username || 'Member';
  const senderRole = message.sender?.role || 'member';
  const initials = getFeedInitials(message.sender?.display_name, message.sender?.username);

  const rawContent = message.content || '';
  const isSilent = isSilentMessage(rawContent);
  const cleanContent = stripSilentMarker(rawContent);
  const parsedReply = parseReplyMessage(cleanContent);
  const displayContent = parsedReply ? parsedReply.body : cleanContent;
  const stickerEmoji = parseStickerMessage(displayContent);
  const hasText = Boolean(displayContent && displayContent.trim().length > 0 && !stickerEmoji);
  const hasActiveMedia = Boolean(
    message.media && !isMediaExpired(message.media.expires_at, message.media.is_saved)
  );
  const canSaveMedia = Boolean(
    message.media &&
      hasActiveMedia &&
      message.media.allow_recipient_save &&
      !message.media.is_saved
  );
  const canDownloadMedia = Boolean(
    message.media &&
      hasActiveMedia &&
      (message.media.allow_recipient_save || isMine)
  );

  const triggerReply = () => {
    if (!onReply) return;
    onReply({
      id: message.id,
      senderName: isMine ? 'You' : senderName,
      preview: getReplyPreviewText(message),
    });
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore unsupported haptic
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    swipeAxisRef.current = 'none';
    setIsPressing(true);
    longPressTimerRef.current = window.setTimeout(() => {
      setIsPressing(false);
      setMenuNotice(null);
      setCopied(false);
      setIsMenuOpen(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // Ignore unsupported haptic calls
        }
      }
    }, 450);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!startPosRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;

    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      clearLongPress();
    }

    if (!onReply) return;

    if (swipeAxisRef.current === 'none' && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) {
      swipeAxisRef.current = dx > 12 && Math.abs(dx) > Math.abs(dy) * 1.4 ? 'horizontal' : 'vertical';
    }

    if (swipeAxisRef.current === 'horizontal') {
      const clamped = Math.max(0, Math.min(dx, SWIPE_MAX_PX));
      swipeXRef.current = clamped;
      setSwipeX(clamped);
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    const shouldReply = swipeAxisRef.current === 'horizontal' && swipeXRef.current >= SWIPE_TRIGGER_PX;
    const wasTap = swipeAxisRef.current === 'none';
    resetGesture();
    if (shouldReply) {
      triggerReply();
      return;
    }
    if (wasTap && e.type === 'pointerup' && onToggleReaction) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        onToggleReaction(message.id, '❤️');
      } else {
        lastTapRef.current = now;
      }
    }
  };

  const handleCopy = async () => {
    const copyVal = stickerEmoji || displayContent;
    if (!copyVal) return;
    try {
      await navigator.clipboard.writeText(copyVal);
      setCopied(true);
      setTimeout(() => {
        setIsMenuOpen(false);
        setCopied(false);
      }, 600);
    } catch {
      setMenuNotice('Could not copy');
    }
  };

  const handleSaveMedia = async () => {
    if (!message.media || isSaving || !canSaveMedia) return;
    setIsSaving(true);
    const res = await saveGroupMediaAsset(message.media.id, groupId, currentUserId);
    setIsSaving(false);
    if (res.error) {
      setMenuNotice(res.error);
    } else if (res.data) {
      onMediaSaved?.(res.data);
      setMenuNotice('Saved to group');
      setTimeout(() => {
        setIsMenuOpen(false);
        setMenuNotice(null);
      }, 700);
    }
  };

  const handleDownloadMedia = async () => {
    if (!message.media || !canDownloadMedia) return;
    const url = await getSignedMediaUrl(
      message.media.storage_path,
      message.media.id,
      message.media.is_saved,
      message.media.expires_at
    );
    if (!url) {
      setMenuNotice('Could not download');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = message.media.original_filename || 'media';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setIsMenuOpen(false);
  };

  const swipeProgress = Math.min(1, swipeX / SWIPE_TRIGGER_PX);

  const contextMenu =
    isMenuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/25 backdrop-blur-[6px] flex items-center justify-center p-6 animate-in fade-in duration-100"
            onClick={() => setIsMenuOpen(false)}
          >
            <div
              className="w-full max-w-[292px] flex flex-col items-center gap-2 animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {onToggleReaction && (
                <QuickReactionBar
                  activeEmojis={reactions.filter((r) => r.reacted_by_me).map((r) => r.emoji)}
                  onSelect={(emoji) => {
                    setIsMenuOpen(false);
                    onToggleReaction(message.id, emoji);
                  }}
                />
              )}

              {/* Message preview header */}
              <div className="w-full px-3.5 py-2.5 rounded-[18px] bg-white/95 ring-[0.5px] ring-black/[0.08] shadow-lg">
                <p className="text-[12px] font-semibold text-neutral-500">
                  {isMine ? 'You' : senderName} · {formatFullTimestamp(message.created_at)}
                </p>
                {hasText && (
                  <p className="text-[14px] text-neutral-900 mt-1 line-clamp-3 leading-snug">
                    {displayContent}
                  </p>
                )}
              </div>

              {/* Action Menu */}
              <div className="w-full rounded-[18px] bg-white/95 ring-[0.5px] ring-black/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.06]">
                {onReply && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      triggerReply();
                    }}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                  >
                    <span>Reply</span>
                    <Reply className="w-4 h-4 text-neutral-500" />
                  </button>
                )}

                {hasText && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                  >
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                    {copied ? (
                      <Check className="w-4 h-4 text-[#007AFF]" />
                    ) : (
                      <Copy className="w-4 h-4 text-neutral-500" />
                    )}
                  </button>
                )}

                {canSaveMedia && (
                  <button
                    type="button"
                    onClick={handleSaveMedia}
                    disabled={isSaving}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSaving ? 'Saving...' : 'Save to group'}</span>
                    <Bookmark className="w-4 h-4 text-neutral-500" />
                  </button>
                )}

                {canDownloadMedia && (
                  <button
                    type="button"
                    onClick={handleDownloadMedia}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                  >
                    <span>Download</span>
                    <Download className="w-4 h-4 text-neutral-500" />
                  </button>
                )}

                {!isMine && onRequestReport && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onRequestReport(message);
                    }}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-[#FF3B30] hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <span>Report</span>
                    <Flag className="w-4 h-4" />
                  </button>
                )}

                {canDelete && onRequestDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onRequestDelete(message);
                    }}
                    className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-[#FF3B30] hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <span>{isMine ? 'Unsend' : 'Delete'}</span>
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                {menuNotice && (
                  <div className="px-4 py-2 text-[12.5px] text-[#007AFF] text-center bg-[#007AFF]/[0.05]">
                    {menuNotice}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        id={`group-message-${message.id}`}
        className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
          showSenderHeader ? 'mt-3' : 'mt-1'
        }`}
      >
        {/* Sliding Reply Indicator while swiping right */}
        {swipeX > 8 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-colors"
            style={{
              opacity: swipeProgress,
              transform: `translateY(-50%) scale(${0.7 + 0.3 * swipeProgress})`,
              backgroundColor: swipeX >= SWIPE_TRIGGER_PX ? 'rgba(0,122,255,0.14)' : 'rgba(0,0,0,0.06)',
              color: swipeX >= SWIPE_TRIGGER_PX ? '#007AFF' : '#6b7280',
            }}
          >
            <Reply className="w-4 h-4 stroke-[2.2]" />
          </div>
        )}

        {/* Sender Header for Other Members */}
        {!isMine && showSenderHeader && (
          <button
            type="button"
            onClick={() => onOpenProfile?.(message.sender_id)}
            className={`flex items-center gap-2 mb-1 pl-1 text-left ${
              onOpenProfile ? 'hover:opacity-80 cursor-pointer transition-opacity' : 'cursor-default'
            }`}
            title={onOpenProfile ? `View ${senderName}'s profile` : undefined}
          >
            <div className="w-5 h-5 rounded-[7px] bg-black/[0.07] flex items-center justify-center overflow-hidden shrink-0">
              {message.sender?.avatar_url ? (
                <img
                  src={message.sender.avatar_url}
                  alt={senderName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[9px] font-semibold uppercase text-neutral-600">
                  {initials}
                </span>
              )}
            </div>

            <span className="text-[12.5px] font-semibold text-neutral-700">
              {senderName}
            </span>

            {senderRole === 'admin' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#007AFF]/10 text-[#007AFF] leading-none">
                Admin
              </span>
            )}
            {senderRole === 'mod' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-black/[0.06] text-neutral-600 leading-none">
                Mod
              </span>
            )}
            {senderRole === 'special' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 leading-none">
                Special
              </span>
            )}
          </button>
        )}

        {/* Message Content Container (supports swipe-to-reply + long-press/right-click menu) */}
        <div
          className={`max-w-[85%] sm:max-w-[75%] flex flex-col touch-pan-y ${
            isMine ? 'items-end' : 'items-start'
          } ${isPressing ? 'scale-[0.97]' : ''}`}
          style={
            swipeX > 0
              ? { transform: `translateX(${swipeX}px)` }
              : { transition: 'transform 160ms ease-out' }
          }
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={resetGesture}
          onPointerLeave={resetGesture}
          onContextMenu={(e) => {
            if (!hasText && !hasActiveMedia) return;
            e.preventDefault();
            resetGesture();
            setMenuNotice(null);
            setCopied(false);
            setIsMenuOpen(true);
          }}
        >
          {message.media && (
            <div className={hasText || parsedReply ? 'mb-1' : ''}>
              <GroupMediaBubble
                media={message.media}
                currentUserId={currentUserId}
                groupId={groupId}
                isMine={isMine}
                onMediaSaved={onMediaSaved}
              />
            </div>
          )}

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
              className={`px-3.5 py-2 rounded-[20px] text-[15px] leading-[1.38] break-words select-none ${
                isMine
                  ? 'bg-[#007AFF] text-white rounded-br-[6px]'
                  : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              }`}
            >
              {parsedReply && (
                <div
                  className={`mb-1.5 pl-2.5 pr-2 py-1 rounded-[10px] border-l-2 text-[12.5px] leading-snug ${
                    isMine
                      ? 'bg-white/15 border-white/70 text-white/90'
                      : 'bg-black/[0.04] border-[#007AFF] text-neutral-600'
                  }`}
                >
                  <p className={`font-semibold text-[11.5px] truncate ${isMine ? 'text-white' : 'text-[#007AFF]'}`}>
                    {parsedReply.senderName}
                  </p>
                  <p className="truncate opacity-90">{parsedReply.preview}</p>
                </div>
              )}
              {hasText && <span>{displayContent}</span>}
            </div>
          )}

          {reactions.length > 0 && onToggleReaction && (
            <MessageReactionPills
              reactions={reactions}
              isMine={isMine}
              onToggle={(emoji) => onToggleReaction(message.id, emoji)}
            />
          )}

          <div className="flex items-center gap-1 mt-0.5 px-1.5">
            <span className="text-[10.5px] text-neutral-400 select-none tabular-nums">
              {timeFormatted}
            </span>
            {isSilent && (
              <BellOff
                className="w-2.5 h-2.5 text-neutral-400 shrink-0"
                aria-label="Sent silently"
              />
            )}
          </div>
        </div>
      </div>

      {contextMenu}
    </>
  );
};
