import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  ChevronLeft,
  CornerUpLeft,
  Flag,
  Image as ImageIcon,
  Mic,
  MoreHorizontal,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  FeedMediaDraft,
  FeedReportReason,
  TchatFeedPost,
  TchatFeedReply,
} from '../../domains/feed/types';
import {
  createFeedPostReply,
  deleteFeedPost,
  deleteFeedPostReply,
  getFeedPostReplies,
  reportFeedItem,
  toggleFeedReaction,
} from '../../domains/feed/feedService';
import {
  formatFeedTime,
  getFeedInitials,
  MAX_FEED_REPLY_LENGTH,
  MAX_FEED_VIDEO_SECONDS,
  validateFeedMediaFile,
} from '../../domains/feed/validation';
import { FeedPostCard } from './FeedPostCard';
import { FeedMediaAttachment } from './FeedMediaAttachment';
import { FeedVoiceRecorder } from './FeedVoiceRecorder';
import { FeedDeleteSheet, FeedReportSheet } from './FeedSafetySheets';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';

interface FeedPostDetailViewProps {
  post: TchatFeedPost;
  currentUserId?: string;
  onBack: () => void;
  onOpenProfile?: (userId: string) => void;
  onMessageAuthor?: (post: TchatFeedPost) => void;
  onPostUpdated: (updated: TchatFeedPost) => void;
  onPostDeleted: (postId: string) => void;
}

export const FeedPostDetailView: React.FC<FeedPostDetailViewProps> = ({
  post: initialPost,
  currentUserId,
  onBack,
  onOpenProfile,
  onMessageAuthor,
  onPostUpdated,
  onPostDeleted,
}) => {
  const [post, setPost] = useState<TchatFeedPost>(initialPost);
  const [replies, setReplies] = useState<TchatFeedReply[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isV2Pending, setIsV2Pending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Composer state
  const [draft, setDraft] = useState('');
  const [media, setMedia] = useState<FeedMediaDraft | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [replyingTo, setReplyingTo] = useState<TchatFeedReply | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Header & item menus / modals
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [contextReply, setContextReply] = useState<{
    reply: TchatFeedReply;
    top: number;
    left: number;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'post' }
    | { kind: 'reply'; reply: TchatFeedReply }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reportTarget, setReportTarget] = useState<
    | { kind: 'post' }
    | { kind: 'reply'; replyId: string }
    | null
  >(null);
  const [isReporting, setIsReporting] = useState(false);
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  const handleOpenProfile = (userId: string) => {
    if (onOpenProfile) {
      onOpenProfile(userId);
    } else {
      setViewingProfileUserId(userId);
    }
  };

  // Swipe-to-reply refs
  const swipeState = useRef<{ id: string; startX: number; startY: number; active: boolean } | null>(null);
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const longPressTimer = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const mediaPreviewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    mediaPreviewUrlRef.current = media?.previewUrl ?? null;
  }, [media]);

  useEffect(() => {
    return () => {
      if (mediaPreviewUrlRef.current) {
        URL.revokeObjectURL(mediaPreviewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 112)}px`;
    }
  }, [draft]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const loadReplies = useCallback(
    async (scrollToBottom = false) => {
      setIsLoading(true);
      const res = await getFeedPostReplies(post.id);
      if (res.isV2Pending) {
        setIsV2Pending(true);
      } else if (res.data) {
        setReplies(res.data);
        const hasMyMedia = Boolean(
          currentUserId &&
            res.data.some((r) => r.author_id === currentUserId && r.media_storage_path)
        );
        const updated: TchatFeedPost = {
          ...post,
          reply_count: res.data.length,
          has_my_media_reply: hasMyMedia,
        };
        setPost(updated);
        onPostUpdated(updated);
      }
      setIsLoading(false);
      if (scrollToBottom) {
        window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    },
    [post.id, currentUserId]
  );

  useEffect(() => {
    loadReplies(false);
  }, [post.id]);

  const clearMedia = () => {
    setMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const hasUsedMediaReply =
    post.has_my_media_reply ||
    Boolean(
      currentUserId &&
        replies.some((r) => r.author_id === currentUserId && r.media_storage_path)
    );

  const handleToggleReaction = async (postId: string, emoji: string) => {
    const res = await toggleFeedReaction(postId, emoji);
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (res.data) {
      const updated = { ...post, reactions: res.data.reactions };
      setPost(updated);
      onPostUpdated(updated);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setComposerError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateFeedMediaFile(file);
    if (!check.isValid || !check.mediaType) {
      setComposerError(check.error || 'Unsupported file.');
      return;
    }

    if (check.mediaType === 'video') {
      const previewUrl = URL.createObjectURL(file);
      const tempVideo = document.createElement('video');
      tempVideo.preload = 'metadata';
      tempVideo.src = previewUrl;
      tempVideo.onloadedmetadata = () => {
        if (Number.isFinite(tempVideo.duration) && tempVideo.duration > MAX_FEED_VIDEO_SECONDS) {
          URL.revokeObjectURL(previewUrl);
          setComposerError(`Videos must be ${MAX_FEED_VIDEO_SECONDS} seconds or shorter.`);
          return;
        }
        clearMedia();
        setMedia({
          file,
          mediaType: 'video',
          mimeType: file.type || 'video/mp4',
          previewUrl,
          durationSeconds: Math.max(1, Math.round(tempVideo.duration || 1)),
          sizeBytes: file.size,
        });
      };
      tempVideo.onerror = () => {
        clearMedia();
        setMedia({
          file,
          mediaType: 'video',
          mimeType: file.type || 'video/mp4',
          previewUrl,
          sizeBytes: file.size,
        });
      };
      return;
    }

    clearMedia();
    setMedia({
      file,
      mediaType: check.mediaType,
      mimeType: file.type || (check.mediaType === 'gif' ? 'image/gif' : 'image/jpeg'),
      previewUrl: URL.createObjectURL(file),
      sizeBytes: file.size,
    });
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentUserId || isSending || isRecording) return;
    if (!draft.trim() && !media) return;

    setComposerError(null);
    setIsSending(true);
    try {
      const res = await createFeedPostReply({
        userId: currentUserId,
        postId: post.id,
        content: draft,
        replyToId: replyingTo?.id ?? null,
        media,
      });

      if (res.error) {
        setComposerError(res.error);
        return;
      }

      setDraft('');
      setReplyingTo(null);
      clearMedia();
      await loadReplies(true);
    } catch (err: any) {
      setComposerError(err?.message || 'Could not send reply.');
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === 'post') {
        const res = await deleteFeedPost(post.id);
        if (res.error) {
          showToast(res.error);
        } else {
          setDeleteTarget(null);
          onPostDeleted(post.id);
        }
      } else {
        const res = await deleteFeedPostReply(deleteTarget.reply.id);
        if (res.error) {
          showToast(res.error);
        } else {
          setDeleteTarget(null);
          await loadReplies(false);
        }
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmitReport = async (reason: FeedReportReason, details: string) => {
    if (!reportTarget || isReporting) return;
    setIsReporting(true);
    try {
      const res = await reportFeedItem({
        postId: post.id,
        replyId: reportTarget.kind === 'reply' ? reportTarget.replyId : null,
        reason,
        details,
      });
      if (res.error) {
        showToast(res.error);
      } else {
        showToast('Report submitted. Thank you.');
        setReportTarget(null);
      }
    } finally {
      setIsReporting(false);
    }
  };

  const triggerReply = (reply: TchatFeedReply) => {
    setReplyingTo(reply);
    setContextReply(null);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  const clearLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const openReplyContextMenu = (reply: TchatFeedReply, clientX: number, clientY: number) => {
    setContextReply({
      reply,
      top: Math.min(window.innerHeight - 170, Math.max(72, clientY - 12)),
      left: Math.min(window.innerWidth - 196, Math.max(12, clientX - 88)),
    });
  };

  const isPostMine = Boolean(currentUserId && post.author_id === currentUserId);

  return (
    <div className="flex-1 flex flex-col bg-[#F2F2F5] text-neutral-900 overflow-hidden relative">
      {/* Top Header */}
      <header className="w-full pt-[max(0.75rem,env(safe-area-inset-top,0px))] px-4 pb-2.5 flex items-center justify-between bg-[#F2F2F5]/95 backdrop-blur-md border-b border-black/[0.05] shrink-0 z-20">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Feed"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <span className="text-[15px] font-semibold tracking-tight text-neutral-900">
          Conversation
        </span>

        <button
          type="button"
          onClick={() => setHeaderMenuOpen((v) => !v)}
          aria-label="Post options"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 cursor-pointer active:scale-95"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </header>

      {/* Header Overflow Menu */}
      {headerMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[105]" onClick={() => setHeaderMenuOpen(false)} />
            <div className="fixed top-[max(3.75rem,calc(env(safe-area-inset-top,0px)+3rem))] right-4 z-[106] w-48 rounded-2xl bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]">
              {!isPostMine && post.audience === 'yours' && onMessageAuthor && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onMessageAuthor(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <Send className="w-4 h-4 text-[#007AFF]" />
                  <span>Reply privately</span>
                </button>
              )}
              {!isPostMine && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setReportTarget({ kind: 'post' });
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4 text-neutral-500" />
                  <span>Report</span>
                </button>
              )}
              {isPostMine && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setDeleteTarget({ kind: 'post' });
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

      {/* Toast */}
      {toast && (
        <div className="fixed top-[max(4.5rem,env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[125] px-4 py-2 rounded-full bg-neutral-900/90 text-white text-[13px] font-medium shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Scrollable Post + Flat Chronological Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4 space-y-4">
        <FeedPostCard
          post={post}
          currentUserId={currentUserId}
          onOpenPost={() => {}}
          onOpenProfile={handleOpenProfile}
          onMessageAuthor={onMessageAuthor}
          onToggleReaction={handleToggleReaction}
          onRequestDelete={() => setDeleteTarget({ kind: 'post' })}
          onRequestReport={() => setReportTarget({ kind: 'post' })}
          hideOpenButton
          hideAudienceBadge={false}
          hideMenuButton
        />

        {/* Flat conversation section */}
        <div className="space-y-2">
          {replies.length > 0 && (
            <p className="text-[12px] font-medium text-neutral-500 px-1 tabular-nums">
              {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
            </p>
          )}

          {isLoading ? (
            <div className="py-10 flex justify-center">
              <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-700 rounded-full animate-spin" />
            </div>
          ) : isV2Pending ? (
            <div className="p-5 rounded-3xl ios-tile text-center text-[13px] text-neutral-500">
              Replies are temporarily unavailable.
            </div>
          ) : replies.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-1">
              <p className="text-[14px] font-medium text-neutral-700">
                {post.allow_replies ? 'No replies yet' : 'Replies are turned off'}
              </p>
              {post.allow_replies && (
                <p className="text-[12px] text-neutral-500">
                  Start the conversation below. You can share one photo, video, GIF, or voice note.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] divide-y divide-black/[0.05] overflow-hidden">
              {replies.map((reply) => {
                const name = reply.author_display_name || reply.author_username;
                const initials = getFeedInitials(reply.author_display_name, reply.author_username);
                const { timeAgo } = formatFeedTime(reply.created_at);
                const offset = swipeOffsets[reply.id] || 0;
                const quoteSnippet =
                  reply.reply_to_content?.trim() ||
                  (reply.reply_to_media_type === 'audio'
                    ? 'Voice note'
                    : reply.reply_to_media_type === 'gif'
                    ? 'GIF'
                    : reply.reply_to_media_type === 'image'
                    ? 'Photo'
                    : '');

                return (
                  <div
                    key={reply.id}
                    className="relative overflow-hidden touch-pan-y select-none sm:select-text"
                    onTouchStart={(e) => {
                      const t = e.touches[0];
                      swipeState.current = {
                        id: reply.id,
                        startX: t.clientX,
                        startY: t.clientY,
                        active: false,
                      };
                      longPressTimer.current = window.setTimeout(() => {
                        openReplyContextMenu(reply, t.clientX, t.clientY);
                      }, 480);
                    }}
                    onTouchMove={(e) => {
                      const t = e.touches[0];
                      const st = swipeState.current;
                      if (!st || st.id !== reply.id) return;
                      const dx = t.clientX - st.startX;
                      const dy = Math.abs(t.clientY - st.startY);
                      if (Math.abs(dx) > 10 || dy > 10) clearLongPress();
                      if (post.allow_replies && dx > 12 && dy < 28) {
                        st.active = true;
                        setSwipeOffsets((prev) => ({
                          ...prev,
                          [reply.id]: Math.min(64, dx - 12),
                        }));
                      }
                    }}
                    onTouchEnd={() => {
                      clearLongPress();
                      const currentOffset = swipeOffsets[reply.id] || 0;
                      if (currentOffset >= 48 && post.allow_replies) {
                        triggerReply(reply);
                      }
                      swipeState.current = null;
                      setSwipeOffsets((prev) => {
                        if (!prev[reply.id]) return prev;
                        const next = { ...prev };
                        delete next[reply.id];
                        return next;
                      });
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openReplyContextMenu(reply, e.clientX, e.clientY);
                    }}
                  >
                    {/* Swipe Reply Icon */}
                    {offset > 8 && (
                      <div
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#007AFF]"
                        style={{ opacity: Math.min(1, offset / 44) }}
                      >
                        <CornerUpLeft className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className="px-3.5 py-3 flex items-start gap-2.5 bg-white transition-transform duration-150"
                      style={offset ? { transform: `translateX(${offset}px)` } : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenProfile(reply.author_id)}
                        className="w-8 h-8 rounded-[10px] bg-neutral-200/80 border border-black/[0.05] flex items-center justify-center text-[11px] font-semibold text-neutral-700 overflow-hidden shrink-0 mt-0.5 cursor-pointer"
                      >
                        {reply.author_avatar_url ? (
                          <img
                            src={reply.author_avatar_url}
                            alt={name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        {/* Single-line quote reference (flat stream, NOT nested!) */}
                        {reply.reply_to_id && reply.reply_to_author_name && (
                          <div className="flex items-center gap-1.5 text-[12px] text-neutral-500 min-w-0 pl-2 border-l-2 border-black/15">
                            <span className="font-medium text-neutral-700 shrink-0">
                              @{reply.reply_to_author_name}
                            </span>
                            {quoteSnippet && (
                              <span className="truncate">{quoteSnippet}</span>
                            )}
                          </div>
                        )}

                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleOpenProfile(reply.author_id)}
                              className="text-[13px] font-semibold text-neutral-900 truncate cursor-pointer hover:underline"
                            >
                              {name}
                            </button>
                            <span className="text-[11px] text-neutral-400 shrink-0 tabular-nums">
                              {timeAgo}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              openReplyContextMenu(reply, rect.left, rect.bottom);
                            }}
                            aria-label="Reply options"
                            className="w-6 h-6 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-400 shrink-0 cursor-pointer"
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {reply.content.trim().length > 0 && (
                          <p className="text-[14px] text-neutral-800 leading-relaxed whitespace-pre-wrap break-words">
                            {reply.content}
                          </p>
                        )}

                        {reply.media_storage_path && reply.media_type && (
                          <div className="pt-1">
                            <FeedMediaAttachment
                              storagePath={reply.media_storage_path}
                              mediaType={reply.media_type}
                              durationSeconds={reply.media_duration_seconds}
                              compact
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Reply Composer */}
      {post.allow_replies && !isV2Pending ? (
        <form
          onSubmit={handleSendReply}
          className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-[#F2F2F5]/95 backdrop-blur-md border-t border-black/[0.06] space-y-2 shrink-0"
        >
          {replyingTo && (
            <div className="px-3 py-2 rounded-2xl bg-white ring-[0.5px] ring-black/[0.07] shadow-xs flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1">
              <div className="w-0.5 self-stretch rounded-full bg-[#007AFF] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[11.5px] font-semibold text-[#007AFF] leading-tight truncate">
                  Replying to {replyingTo.author_display_name || replyingTo.author_username}
                </p>
                <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
                  {replyingTo.content?.trim() ||
                    (replyingTo.media_type === 'audio'
                      ? 'Voice note'
                      : replyingTo.media_type === 'video'
                      ? 'Video'
                      : replyingTo.media_type === 'gif'
                      ? 'GIF'
                      : replyingTo.media_type === 'image'
                      ? 'Photo'
                      : 'Reply')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Cancel reply"
                className="w-7 h-7 rounded-full hover:bg-black/[0.06] flex items-center justify-center text-neutral-400 hover:text-neutral-700 shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {media && (
            <div className="relative inline-block">
              <FeedMediaAttachment
                storagePath=""
                mediaType={media.mediaType}
                durationSeconds={media.durationSeconds}
                localPreviewUrl={media.previewUrl}
                compact
              />
              <button
                type="button"
                onClick={clearMedia}
                aria-label="Remove attachment"
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-neutral-900 text-white flex items-center justify-center shadow cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isRecording && (
            <FeedVoiceRecorder
              onRecorded={(draftMedia) => {
                clearMedia();
                setMedia(draftMedia);
                setIsRecording(false);
              }}
              onCancel={() => setIsRecording(false)}
              onError={(msg) => setComposerError(msg)}
            />
          )}

          {hasUsedMediaReply && !media && !isRecording && (
            <p className="text-[11px] text-neutral-500 px-2">
              Text replies only after your media reply on this post.
            </p>
          )}

          {composerError && (
            <p className="text-[12px] text-[#FF3B30] px-2">{composerError}</p>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={hasUsedMediaReply || Boolean(media) || isRecording}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach photo, video, or GIF"
              className="w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:bg-neutral-50 flex items-center justify-center text-neutral-700 disabled:opacity-35 shrink-0 cursor-pointer active:scale-95 transition-colors"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0 rounded-[20px] bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] focus-within:ring-[#007AFF]/45 transition-all">
              <textarea
                ref={inputRef}
                rows={1}
                maxLength={MAX_FEED_REPLY_LENGTH}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (composerError) setComposerError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendReply();
                  }
                }}
                placeholder="Write a reply..."
                className="w-full px-3.5 py-2 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none max-h-28 leading-snug"
              />
            </div>

            {draft.trim() || media || hasUsedMediaReply ? (
              <button
                type="submit"
                disabled={isSending || isRecording || (!draft.trim() && !media)}
                aria-label="Send reply"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  draft.trim() || media
                    ? 'bg-[#007AFF] hover:bg-[#0066D6] text-white shadow-sm cursor-pointer disabled:opacity-60'
                    : 'bg-black/[0.07] text-neutral-400 cursor-not-allowed'
                }`}
              >
                {isSending ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <ArrowUp className="w-5 h-5 stroke-[2.3]" />
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={isRecording}
                onClick={() => {
                  setComposerError(null);
                  setIsRecording(true);
                }}
                aria-label="Record voice note"
                className="w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:bg-neutral-50 text-neutral-700 hover:text-[#007AFF] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-colors disabled:opacity-40"
              >
                <Mic className="w-[18px] h-[18px] stroke-[2]" />
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="px-4 py-3 pb-[max(0.9rem,env(safe-area-inset-bottom,0px))] bg-[#F2F2F5] border-t border-black/[0.05] text-center text-[13px] text-neutral-500 shrink-0">
          {post.allow_replies
            ? 'Replies are unavailable right now.'
            : 'Replies are turned off for this post.'}
        </div>
      )}

      {/* Reply Context Menu (Portaled) */}
      {contextReply &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[105]" onClick={() => setContextReply(null)} />
            <div
              role="menu"
              style={{ top: `${contextReply.top}px`, left: `${contextReply.left}px` }}
              className="fixed z-[106] w-44 rounded-2xl bg-white/95 backdrop-blur-xl border border-black/[0.08] shadow-xl overflow-hidden divide-y divide-black/[0.05]"
            >
              {post.allow_replies && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerReply(contextReply.reply)}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <CornerUpLeft className="w-4 h-4 text-[#007AFF]" />
                  <span>Reply</span>
                </button>
              )}

              {contextReply.reply.author_id !== currentUserId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const id = contextReply.reply.id;
                    setContextReply(null);
                    setReportTarget({ kind: 'reply', replyId: id });
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-neutral-900 hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4 text-neutral-500" />
                  <span>Report</span>
                </button>
              )}

              {contextReply.reply.author_id === currentUserId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = contextReply.reply;
                    setContextReply(null);
                    setDeleteTarget({ kind: 'reply', reply: target });
                  }}
                  className="w-full px-3.5 py-2.5 text-[14px] text-[#FF3B30] hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </>,
          document.body
        )}

      {/* Delete Confirmation Sheet */}
      <FeedDeleteSheet
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'post' ? 'Delete post?' : 'Delete reply?'}
        description={
          deleteTarget?.kind === 'post'
            ? 'This removes the post and its replies for everyone.'
            : 'This removes your reply from the conversation.'
        }
        confirmLabel={deleteTarget?.kind === 'post' ? 'Delete Post' : 'Delete Reply'}
        isDeleting={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Report Sheet */}
      <FeedReportSheet
        isOpen={Boolean(reportTarget)}
        isSubmitting={isReporting}
        onSubmit={handleSubmitReport}
        onClose={() => setReportTarget(null)}
      />

      {/* Profile Modal */}
      {viewingProfileUserId && (
        <OtherUserProfileModal
          targetUserId={viewingProfileUserId}
          currentUserId={currentUserId}
          isOpen={!!viewingProfileUserId}
          onClose={() => setViewingProfileUserId(null)}
        />
      )}
    </div>
  );
};
