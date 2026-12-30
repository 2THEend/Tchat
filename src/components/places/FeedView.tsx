import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  Users,
  Plus,
  CheckCircle2,
  AlertCircle,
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
  refreshSignal?: number;
  onRefreshingChange?: (refreshing: boolean) => void;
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
  refreshSignal = 0,
  onRefreshingChange,
  onSelectPost,
  onMessageAuthor,
  onOpenProfile,
}) => {
  const [posts, setPosts] = useState<TchatFeedPost[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
      if (showSpinner) {
        setIsLoading(true);
      } else {
        onRefreshingChange?.(true);
      }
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
        onRefreshingChange?.(false);
      }
    },
    [audience, onRefreshingChange]
  );

  useEffect(() => {
    loadFeed(true);
  }, [audience]);

  useEffect(() => {
    if (refreshSignal > 0) {
      loadFeed(false);
    }
  }, [refreshSignal]);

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

  return (
    <div
      id="feed-view-container"
      className="flex-1 overflow-y-auto bg-[#F2F2F5] text-neutral-900 px-4 pt-2 pb-28 space-y-4"
    >
      {/* Toast */}
      {toast && (
        <div className="fixed top-[max(4.5rem,env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[125] px-4 py-2 rounded-full bg-neutral-900/90 text-white text-[13px] font-medium shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Calm sub-heading context */}
      <div className="px-1 pt-0.5 space-y-0.5">
        <p className="text-[13px] text-neutral-500 leading-snug">
          {audience === 'yours'
            ? 'Moments from you and your connections · 24 hours'
            : 'Open prompts and thoughts from everyone · 24 hours'}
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
          <div className="p-10 rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
          </div>
        ) : posts.length === 0 ? (
          <div
            id="feed-empty-state"
            className="p-7 rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_8px_rgba(0,0,0,0.03)] text-center space-y-3"
          >
            <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-black/[0.04] flex items-center justify-center mx-auto text-neutral-500">
              {audience === 'yours' ? (
                <Users className="w-5 h-5" />
              ) : (
                <Compass className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-[16px] font-semibold tracking-tight text-neutral-900">
                {audience === 'yours'
                  ? 'Quiet in your circle'
                  : 'Nothing open right now'}
              </p>
              <p className="text-[13px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
                {audience === 'yours'
                  ? 'Share a quick note, photo, or voice note with your connections. Posts disappear after 24 hours.'
                  : 'Start a calm prompt or thought for others to jump into. Up to 2 Discover posts a day.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCompose}
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[2.4]" />
              <span>New Post</span>
            </button>
          </div>
        ) : (
          <>
            {posts.map((post) => (
              <FeedPostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                onOpenPost={onSelectPost}
                onOpenProfile={handleAuthorClick}
                onMessageAuthor={onMessageAuthor}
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
