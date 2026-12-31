import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Flag,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Send,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { TchatFeedPost } from '../../domains/feed/types';
import {
  FEED_QUICK_REACTIONS,
  formatFeedTime,
  getFeedInitials,
} from '../../domains/feed/validation';
import { FeedMediaAttachment } from './FeedMediaAttachment';

interface FeedPostCardProps {
  post: TchatFeedPost;
  currentUserId?: string;
  onOpenPost: (post: TchatFeedPost) => void;
  onOpenProfile: (userId: string) => void;
  onMessageAuthor?: (post: TchatFeedPost) => void;
  onToggleReaction: (postId: string, emoji: string) => void;
  onRequestDelete: (post: TchatFeedPost) => void;
  onRequestReport: (post: TchatFeedPost) => void;
  hideOpenButton?: boolean;
  hideAudienceBadge?: boolean;
  hideMenuButton?: boolean;
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  currentUserId,
  onOpenPost,
  onOpenProfile,
  onMessageAuthor,
  onToggleReaction,
  onRequestDelete,
  onRequestReport,
  hideOpenButton = false,
  hideAudienceBadge = true,
  hideMenuButton = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 0, right: 16 });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPos, setPickerPos] = useState<{ top: number; left: number }>({ top: 0, left: 16 });
  const [customEmojiOpen, setCustomEmojiOpen] = useState(false);
  const [customEmojiValue, setCustomEmojiValue] = useState('');
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const reactBtnRef = useRef<HTMLButtonElement | null>(null);
  const emojiInputRef = useRef<HTMLInputElement | null>(null);
  const reactPressTimerRef = useRef<number | null>(null);
  const reactPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);

  const canMessagePrivately = !Boolean(currentUserId && post.author_id === currentUserId) && post.audience === 'yours' && Boolean(onMessageAuthor);

  const isMine = Boolean(currentUserId && post.author_id === currentUserId);
  const { timeAgo, timeLeft } = formatFeedTime(post.created_at, post.expires_at);
  const displayName = post.author_display_name || post.author_username;
  const initials = getFeedInitials(post.author_display_name, post.author_username);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    const close = () => {
      setPickerOpen(false);
      setCustomEmojiOpen(false);
      setCustomEmojiValue('');
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [pickerOpen]);

  useEffect(() => {
    return () => {
      if (reactPressTimerRef.current !== null) {
        window.clearTimeout(reactPressTimerRef.current);
      }
    };
  }, []);

  const clearReactPressTimer = () => {
    if (reactPressTimerRef.current !== null) {
      window.clearTimeout(reactPressTimerRef.current);
      reactPressTimerRef.current = null;
    }
    reactPressStartRef.current = null;
  };

  const openEmojiPicker = () => {
    const rect = reactBtnRef.current?.getBoundingClientRect();
    if (rect) {
      const placeAbove = rect.top > 124;
      setPickerPos({
        top: placeAbove ? rect.top - 52 : Math.min(window.innerHeight - 60, rect.bottom + 8),
        left: Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - 304)),
      });
    }
    setCustomEmojiOpen(false);
    setCustomEmojiValue('');
    setPickerOpen(true);
  };

  const startReactLongPress = (clientX: number, clientY: number) => {
    clearReactPressTimer();
    didLongPressRef.current = false;
    reactPressStartRef.current = { x: clientX, y: clientY };
    reactPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      reactPressTimerRef.current = null;
      try {
        navigator.vibrate?.(12);
      } catch {
        // Ignore on unsupported devices
      }
      openEmojiPicker();
    }, 420);
  };

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    const rect = menuBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPos({
        top: Math.min(window.innerHeight - 180, rect.bottom + 6),
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    setMenuOpen((v) => !v);
  };

  return (
    <article
      id={`feed-post-${post.id}`}
      onClick={() => {
        if (!hideOpenButton) onOpenPost(post);
      }}
      className={`p-4 rounded-3xl ios-tile space-y-3 text-left ${
        !hideOpenButton ? 'cursor-pointer active:bg-neutral-50/70 transition-colors' : ''
      }`}
    >
      {/* Author Header */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile(post.author_id);
          }}
          className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-neutral-200/80 border border-black/[0.05] flex items-center justify-center text-[13px] font-semibold text-neutral-700 overflow-hidden shrink-0">
            {post.author_avatar_url ? (
              <img
                src={post.author_avatar_url}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[15px] font-semibold text-neutral-900 truncate leading-tight">
                {displayName}
              </span>
              {isMine && (
                <span className="text-[11px] font-medium text-neutral-400 shrink-0 leading-tight">
                  You
                </span>
              )}
              {!hideAudienceBadge && (
                <span className="text-[10px] font-medium text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded-full shrink-0">
                  {post.audience === 'yours' ? 'Yours' : 'Discover'}
                </span>
              )}
            </div>
            <div className="text-[12px] text-neutral-500 truncate tabular-nums">
              {timeAgo}
              {timeLeft ? ` · ${timeLeft}` : ''}
            </div>
          </div>
        </button>

        {!hideMenuButton && (
          <button
            ref={menuBtnRef}
            type="button"
            onClick={openMenu}
            aria-label="Post options"
            className="w-8 h-8 -mr-1 -mt-0.5 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-400 hover:text-neutral-700 cursor-pointer shrink-0 transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Text Content */}
      {post.content.trim().length > 0 && (
        <p className="text-[15px] text-neutral-900 leading-[1.45] whitespace-pre-wrap break-words">
          {post.content}
        </p>
      )}

      {/* Optional Single Attachment */}
      {post.media_storage_path && post.media_type && (
        <FeedMediaAttachment
          storagePath={post.media_storage_path}
          mediaType={post.media_type}
          durationSeconds={post.media_duration_seconds}
        />
      )}

      {/* Reactions + Reply Action Row */}
      <div
        className="flex items-center flex-wrap gap-1.5 pt-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        {post.reactions.map((reaction) => (
          <button
            key={reaction.emoji}
            type="button"
            onClick={() => onToggleReaction(post.id, reaction.emoji)}
            className={`h-7 px-2.5 rounded-full text-[12px] inline-flex items-center gap-1 border transition-colors cursor-pointer active:scale-95 tabular-nums ${
              reaction.reacted_by_me
                ? 'bg-[#007AFF]/12 border-[#007AFF]/30 text-[#007AFF] font-semibold'
                : 'bg-neutral-100/90 border-black/[0.04] text-neutral-700 hover:bg-neutral-200/70'
            }`}
          >
            <span>{reaction.emoji}</span>
            <span>{reaction.count}</span>
          </button>
        ))}

        <div className="relative">
          <button
            ref={reactBtnRef}
            type="button"
            onTouchStart={(e) => {
              const t = e.touches[0];
              startReactLongPress(t.clientX, t.clientY);
            }}
            onTouchMove={(e) => {
              const start = reactPressStartRef.current;
              if (!start) return;
              const t = e.touches[0];
              if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) {
                clearReactPressTimer();
              }
            }}
            onTouchEnd={clearReactPressTimer}
            onTouchCancel={clearReactPressTimer}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              startReactLongPress(e.clientX, e.clientY);
            }}
            onMouseUp={clearReactPressTimer}
            onMouseLeave={clearReactPressTimer}
            onContextMenu={(e) => {
              e.preventDefault();
              clearReactPressTimer();
              didLongPressRef.current = true;
              openEmojiPicker();
            }}
            onClick={() => {
              if (didLongPressRef.current) {
                didLongPressRef.current = false;
                return;
              }
              onToggleReaction(post.id, '❤️');
            }}
            title="Tap for heart, hold for more"
            aria-label="React with heart. Hold for more emojis."
            className="h-7 w-7 rounded-full bg-neutral-100/90 hover:bg-neutral-200/80 border border-black/[0.04] text-neutral-500 hover:text-neutral-800 inline-flex items-center justify-center cursor-pointer active:scale-95 transition-colors select-none"
          >
            <SmilePlus className="w-3.5 h-3.5" />
          </button>

          {pickerOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <>
                <div
                  className="fixed inset-0 z-[107]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPickerOpen(false);
                    setCustomEmojiOpen(false);
                    setCustomEmojiValue('');
                  }}
                />
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{ top: `${pickerPos.top}px`, left: `${pickerPos.left}px` }}
                  className="fixed z-[108] px-1.5 py-1 rounded-full bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-xl flex items-center gap-0.5"
                >
                  {customEmojiOpen ? (
                    <form
                      className="flex items-center gap-1.5 pl-2.5 pr-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = customEmojiValue.trim();
                        if (!trimmed) return;
                        const chars = Array.from(trimmed);
                        const picked = chars.slice(0, 4).join('');
                        setPickerOpen(false);
                        setCustomEmojiOpen(false);
                        setCustomEmojiValue('');
                        onToggleReaction(post.id, picked);
                      }}
                    >
                      <input
                        ref={emojiInputRef}
                        type="text"
                        value={customEmojiValue}
                        onChange={(e) => setCustomEmojiValue(e.target.value)}
                        placeholder="Pick emoji"
                        maxLength={8}
                        aria-label="Choose custom emoji reaction"
                        className="w-24 h-7 text-[15px] bg-transparent text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!customEmojiValue.trim()}
                        className="h-7 px-3 rounded-full bg-[#007AFF] text-white text-[12px] font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  ) : (
                    <>
                      {FEED_QUICK_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setPickerOpen(false);
                            onToggleReaction(post.id, emoji);
                          }}
                          className="w-8 h-8 rounded-full hover:bg-neutral-100 text-[17px] flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                        >
                          {emoji}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setCustomEmojiOpen(true);
                          window.setTimeout(() => emojiInputRef.current?.focus(), 40);
                        }}
                        aria-label="More reactions from emoji keyboard"
                        className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center cursor-pointer active:scale-90 transition-colors"
                      >
                        <Plus className="w-4 h-4 stroke-[2.2]" />
                      </button>
                    </>
                  )}
                </div>
              </>,
              document.body
            )}
        </div>

        <div className="flex-1" />

        {!hideOpenButton &&
          (post.allow_replies ? (
            <button
              type="button"
              onClick={() => onOpenPost(post)}
              className="h-7 px-2.5 rounded-full bg-neutral-100/90 hover:bg-neutral-200/80 border border-black/[0.04] text-[12px] font-medium text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-colors tabular-nums"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{post.reply_count > 0 ? post.reply_count : 'Reply'}</span>
            </button>
          ) : (
            <span className="text-[11px] text-neutral-400 px-1.5">
              Replies off
            </span>
          ))}
      </div>

      {/* Portaled Overflow Menu (avoids overflow/header overlap) */}
      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[105]"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
              }}
            />
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              style={{ top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
              className="fixed z-[106] w-48 rounded-2xl bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]"
            >
              {canMessagePrivately && onMessageAuthor && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMessageAuthor(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100/80 flex items-center gap-2.5 cursor-pointer"
                >
                  <Send className="w-4 h-4 text-[#007AFF]" />
                  <span>Reply privately</span>
                </button>
              )}

              {!isMine && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestReport(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100/80 flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4 text-neutral-500" />
                  <span>Report</span>
                </button>
              )}

              {isMine && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestDelete(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-[#FF3B30] hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete post</span>
                </button>
              )}
            </div>
          </>,
          document.body
        )}
    </article>
  );
};
