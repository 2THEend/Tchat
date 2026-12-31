import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Users,
  Plus,
  CheckCircle2,
  AlertCircle,
  Search,
  X,
  Newspaper,
  Loader2,
} from 'lucide-react';
import {
  FeedAudience,
  FeedReportReason,
  TchatFeedPost,
} from '../../domains/feed/types';
import {
  deleteFeedPost,
  getActiveFeedPosts,
  reportFeedItem,
  toggleFeedReaction,
} from '../../domains/feed/feedService';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import { FeedPostCard } from '../feed/FeedPostCard';
import { FeedComposeSheet } from '../feed/FeedComposeSheet';
import { FeedDeleteSheet, FeedReportSheet } from '../feed/FeedSafetySheets';

interface FeedViewProps {
  currentUserId?: string;
  audience: FeedAudience;
  onAudienceChange: (audience: FeedAudience) => void;
  isComposeOpen: boolean;
  onCloseCompose: () => void;
  onOpenCompose: () => void;
  isSearchOpen: boolean;
  onCloseSearch: () => void;
  onSelectPost: (post: TchatFeedPost) => void;
  onMessageAuthor?: (post: TchatFeedPost) => void;
  onOpenProfile?: (userId: string) => void;
}

export const FeedView: React.FC<FeedViewProps> = ({
  currentUserId,
  audience,
  onAudienceChange,
  isComposeOpen,
  onCloseCompose,
  onOpenCompose,
  isSearchOpen,
  onCloseSearch,
  onSelectPost,
  onMessageAuthor,
  onOpenProfile,
}) => {
  const [posts, setPosts] = useState<TchatFeedPost[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [pullOffset, setPullOffset] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);
  const hapticFiredRef = useRef<boolean>(false);
  const PULL_THRESHOLD = 52;

  // Profile / Delete / Report modals
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TchatFeedPost | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [reportTarget, setReportTarget] = useState<TchatFeedPost | null>(null);
  const [isReporting, setIsReporting] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const loadFeed = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setIsLoading(true);
      setErrorMessage(null);

      try {
        const res = await getActiveFeedPosts(audience);
        if (res.error) {
          setErrorMessage(res.error);
          setPosts([]);
        } else {
          setPosts(res.data || []);
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Could not load feed.');
      } finally {
        setIsLoading(false);
      }
    },
    [audience]
  );

  useEffect(() => {
    loadFeed(true);
  }, [audience]);

  useEffect(() => {
    if (isSearchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setSearchQuery('');
    }
  }, [isSearchOpen]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.content.toLowerCase().includes(q) ||
        p.author_username.toLowerCase().includes(q) ||
        (p.author_display_name || '').toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const handleAuthorClick = (authorId: string) => {
    if (onOpenProfile) {
      onOpenProfile(authorId);
    } else {
      setViewingProfileUserId(authorId);
    }
  };

  const handleToggleReaction = async (postId: string, emoji: string) => {
    const res = await toggleFeedReaction(postId, emoji);
    if (res.error) {
      showToast(res.error);
      return;
    }
    if (res.data) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, reactions: res.data!.reactions } : p
        )
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deleteFeedPost(deleteTarget.id);
      if (res.error) {
        showToast(res.error);
      } else {
        setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        setDeleteTarget(null);
        showToast('Post deleted.');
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
        postId: reportTarget.id,
        reason,
        details,
      });
      if (res.error) {
        showToast(res.error);
      } else {
        setReportTarget(null);
        showToast('Report submitted. Thank you.');
      }
    } finally {
      setIsReporting(false);
    }
  };

  const handlePublished = (publishedAudience: FeedAudience) => {
    if (publishedAudience !== audience) {
      onAudienceChange(publishedAudience);
    } else {
      loadFeed(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing) return;
    if ((scrollRef.current?.scrollTop ?? 0) <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
      hapticFiredRef.current = false;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || isRefreshing) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta <= 0) {
      setPullOffset(0);
      return;
    }
    const damped = Math.min(76, delta * 0.48);
    setPullOffset(damped);
    if (damped >= PULL_THRESHOLD && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      try {
        navigator.vibrate?.(18);
      } catch {
        // Ignore on unsupported devices
      }
    }
  };

  const handleTouchEnd = async () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullOffset >= PULL_THRESHOLD && !isRefreshing) {
      setIsRefreshing(true);
      setPullOffset(40);
      try {
        await loadFeed(false);
      } finally {
        setIsRefreshing(false);
        setPullOffset(0);
      }
    } else {
      setPullOffset(0);
    }
  };

  return (
    <div
      ref={scrollRef}
      id="feed-view-container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="flex-1 overflow-y-auto overscroll-y-contain bg-[#F2F2F5] text-neutral-900 px-4 pt-2 pb-28 space-y-4"
    >
      {/* Quiet Pull-to-Refresh Spinner */}
      {(pullOffset > 6 || isRefreshing) && (
        <div
          className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
          style={{ height: `${isRefreshing ? 36 : Math.min(44, pullOffset)}px` }}
          aria-hidden="true"
        >
          <Loader2
            className={`w-4 h-4 text-neutral-400 ${
              isRefreshing || pullOffset >= PULL_THRESHOLD ? 'animate-spin' : ''
            }`}
          />
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed top-[max(4.5rem,env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[125] px-4 py-2 rounded-full bg-neutral-900/90 text-white text-[13px] font-medium shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Search Bar (shown when top-right search button is active) */}
      {isSearchOpen && (
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 h-10 px-3.5 rounded-full ios-glass">
            <Search className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                audience === 'yours' ? 'Search Yours...' : 'Search Discover...'
              }
              className="flex-1 min-w-0 bg-transparent text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-5 h-5 rounded-full bg-neutral-200/80 text-neutral-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onCloseSearch}
            className="text-[14px] font-medium text-[#007AFF] px-1 cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Calm sub-heading context */}
      <div className="px-1 pt-0.5">
        <p className="text-[13px] text-neutral-500 leading-snug">
          {audience === 'yours'
            ? 'Connections only · 24h'
            : 'Public posts · 24h'}
        </p>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200/80 text-[#B42318] text-[13px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => loadFeed(true)}
            className="text-xs font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stream */}
      <div className="space-y-3" id="feed-posts-stream">
        {isLoading ? (
          <div className="p-10 rounded-3xl ios-tile flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
          </div>
        ) : filteredPosts.length === 0 ? (
          <div
            id="feed-empty-state"
            className="p-7 rounded-3xl ios-tile text-center space-y-3"
          >
            <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-black/[0.04] flex items-center justify-center mx-auto text-neutral-500">
              {isSearchOpen && searchQuery.trim() ? (
                <Search className="w-5 h-5" />
              ) : audience === 'yours' ? (
                <Users className="w-5 h-5" />
              ) : (
                <Newspaper className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[16px] font-semibold tracking-tight text-neutral-900">
                {isSearchOpen && searchQuery.trim()
                  ? 'No matching posts'
                  : audience === 'yours'
                  ? 'Nothing from your connections yet'
                  : 'Nothing posted yet'}
              </p>
              <p className="text-[13px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
                {isSearchOpen && searchQuery.trim()
                  ? 'Try another word or name.'
                  : audience === 'yours'
                  ? 'Share a note, photo, video, GIF, or voice note with your connections. No view counts.'
                  : 'Share a thought, photo, video, or voice note to start a conversation. Up to 2 Discover posts a day.'}
              </p>
            </div>
            {!(isSearchOpen && searchQuery.trim()) && (
              <button
                type="button"
                onClick={onOpenCompose}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4 stroke-[2.4]" />
                <span>New Post</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {filteredPosts.map((post) => (
              <FeedPostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                onOpenPost={onSelectPost}
                onOpenProfile={handleAuthorClick}
                onMessageAuthor={post.audience === 'yours' ? onMessageAuthor : undefined}
                onToggleReaction={handleToggleReaction}
                onRequestDelete={(target) => setDeleteTarget(target)}
                onRequestReport={(target) => setReportTarget(target)}
              />
            ))}

            {/* Calm Chronological Exhaustion State */}
            <div className="py-5 text-center flex flex-col items-center gap-1.5 text-neutral-400">
              <CheckCircle2 className="w-4 h-4" />
              <p className="text-[13px] font-medium text-neutral-500">
                You're caught up.
              </p>
            </div>
          </>
        )}
      </div>

      {/* Compose Sheet */}
      {currentUserId && (
        <FeedComposeSheet
          isOpen={isComposeOpen}
          userId={currentUserId}
          initialAudience={audience}
          onClose={onCloseCompose}
          onPublished={handlePublished}
        />
      )}

      {/* Delete Confirmation Sheet */}
      <FeedDeleteSheet
        isOpen={Boolean(deleteTarget)}
        title="Delete post?"
        description="This removes the post and its replies for everyone."
        confirmLabel="Delete Post"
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

      {/* Author Profile Modal */}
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
