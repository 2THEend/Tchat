import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  RotateCw,
  Send,
  User,
  AlertCircle,
  Database
} from 'lucide-react';
import { TchatFeedPost } from '../../domains/feed/types';
import { createFeedPost, getActiveFeedPosts } from '../../domains/feed/feedService';
import { MAX_FEED_POST_LENGTH } from '../../domains/feed/validation';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';

interface FeedViewProps {
  currentUserId?: string;
  onOpenProfile?: (userId: string) => void;
}

function formatPostTime(createdStr: string, expiresStr: string): { timeAgo: string; timeLeft: string } {
  try {
    const created = new Date(createdStr).getTime();
    const expires = new Date(expiresStr).getTime();
    const now = Date.now();

    const diffCreated = Math.max(0, now - created);
    const minsAgo = Math.floor(diffCreated / (60 * 1000));
    const hoursAgo = Math.floor(minsAgo / 60);

    let timeAgo = 'Just now';
    if (hoursAgo > 0) {
      timeAgo = `${hoursAgo}h ago`;
    } else if (minsAgo > 0) {
      timeAgo = `${minsAgo}m ago`;
    }

    const diffExpires = Math.max(0, expires - now);
    const minsLeft = Math.floor(diffExpires / (60 * 1000));
    const hoursLeft = Math.floor(minsLeft / 60);

    let timeLeft = 'Expiring soon';
    if (hoursLeft > 0) {
      timeLeft = `${hoursLeft}h left`;
    } else if (minsLeft > 0) {
      timeLeft = `${minsLeft}m left`;
    }

    return { timeAgo, timeLeft };
  } catch {
    return { timeAgo: '', timeLeft: '' };
  }
}

export const FeedView: React.FC<FeedViewProps> = ({
  currentUserId,
  onOpenProfile,
}) => {
  const [posts, setPosts] = useState<TchatFeedPost[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isSchemaPending, setIsSchemaPending] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Compose State
  const [draftContent, setDraftContent] = useState<string>('');
  const [composeError, setComposeError] = useState<string | null>(null);

  // Profile Modal State
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  const loadFeed = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);

    try {
      const res = await getActiveFeedPosts();
      if (res.isSchemaPending) {
        setIsSchemaPending(true);
        setPosts([]);
      } else if (res.error) {
        setErrorMessage(res.error);
        setPosts([]);
      } else {
        setIsSchemaPending(false);
        setPosts(res.data || []);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to load feed.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposeError(null);

    const trimmed = draftContent.trim();
    if (!trimmed) {
      setComposeError('Post content cannot be empty.');
      return;
    }

    if (draftContent.length > MAX_FEED_POST_LENGTH) {
      setComposeError(`Post exceeds maximum limit of ${MAX_FEED_POST_LENGTH} characters.`);
      return;
    }

    setIsPublishing(true);
    try {
      const res = await createFeedPost(trimmed);
      if (res.error) {
        setComposeError(res.error);
      } else {
        setDraftContent('');
        await loadFeed(true);
      }
    } catch (err: any) {
      setComposeError(err?.message || 'Failed to publish post.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleAuthorClick = (authorId: string) => {
    if (onOpenProfile) {
      onOpenProfile(authorId);
    } else {
      setViewingProfileUserId(authorId);
    }
  };

  return (
    <div
      id="feed-view-container"
      className="flex-1 overflow-y-auto bg-[#F2F2F5] text-neutral-900 px-5 pt-4 pb-28 space-y-6"
    >
      {/* 1. Header with Refresh */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold tracking-tight text-stone-900 leading-tight">
            Feed
          </h1>
          <p className="text-sm text-stone-500">
            Public perspectives that expire in 24 hours.
          </p>
        </div>

        <button
          id="btn-refresh-feed"
          type="button"
          onClick={() => loadFeed(true)}
          disabled={isLoading || isRefreshing}
          aria-label="Refresh feed"
          className="w-10 h-10 rounded-full bg-white hover:bg-stone-50 border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.04)] flex items-center justify-center text-stone-600 hover:text-stone-900 transition-colors disabled:opacity-50 cursor-pointer shrink-0 active:scale-95"
        >
          <RotateCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-stone-900' : ''}`} />
        </button>
      </div>

      {/* 2. Compose Perspective */}
      <form
        id="feed-compose-form"
        onSubmit={handlePublish}
        className="p-4 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-stone-700">Share a perspective</span>
          <span className="text-[11px] text-stone-400">
            24h lifespan
          </span>
        </div>

        <div className="space-y-2.5">
          <textarea
            id="input-feed-compose"
            rows={3}
            value={draftContent}
            onChange={(e) => {
              setDraftContent(e.target.value);
              if (composeError) setComposeError(null);
            }}
            placeholder="Share a perspective with the community..."
            maxLength={MAX_FEED_POST_LENGTH}
            className="w-full bg-stone-50 border border-black/[0.06] rounded-2xl p-3 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-hidden focus:border-stone-400 resize-none transition-colors"
          />

          <div className="flex items-center justify-between">
            <span className={`text-[11px] tabular-nums ${
              draftContent.length > MAX_FEED_POST_LENGTH ? 'text-rose-600 font-medium' : 'text-stone-400'
            }`}>
              {draftContent.length} / {MAX_FEED_POST_LENGTH}
            </span>

            <button
              id="btn-publish-feed-post"
              type="submit"
              disabled={isPublishing || !draftContent.trim() || draftContent.length > MAX_FEED_POST_LENGTH}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isPublishing ? 'Sharing...' : 'Share'}</span>
            </button>
          </div>
        </div>

        {composeError && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{composeError}</span>
          </div>
        )}
      </form>

      {/* 3. Schema Pending Alert */}
      {isSchemaPending && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <Database className="w-4 h-4 text-amber-700" />
            <span>Feed Schema Pending</span>
          </div>
          <p className="text-[11px] text-amber-800/80">
            Feed migrations are awaiting execution in the database.
          </p>
        </div>
      )}

      {/* 4. Error State */}
      {errorMessage && !isSchemaPending && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => loadFeed()}
            className="text-xs font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 5. Posts Feed Stream */}
      <div className="space-y-3" id="feed-posts-stream">
        {isLoading ? (
          <div className="p-8 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-700 rounded-full animate-spin" />
          </div>
        ) : posts.length === 0 ? (
          <div
            id="feed-empty-state"
            className="p-6 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] text-center space-y-2.5"
          >
            <div className="w-11 h-11 rounded-2xl bg-stone-100 border border-stone-200/70 flex items-center justify-center mx-auto text-stone-500">
              <Compass className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-stone-900">
              No active perspectives
            </p>
            <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
              Feed posts expire automatically after 24 hours. Be the first to share a perspective.
            </p>
          </div>
        ) : (
          posts.map((post) => {
            const { timeAgo, timeLeft } = formatPostTime(post.created_at, post.expires_at);

            return (
              <article
                key={post.id}
                id={`feed-post-${post.id}`}
                className="p-4 rounded-2xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3 text-left"
              >
                {/* Author Bar */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAuthorClick(post.author_id)}
                    className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity cursor-pointer"
                    title={`View ${post.author_display_name || post.author_username}'s profile`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-200/70 flex items-center justify-center text-stone-500 overflow-hidden shrink-0">
                      {post.author_avatar_url ? (
                        <img
                          src={post.author_avatar_url}
                          alt={post.author_display_name || post.author_username}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4 text-stone-400" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-900 truncate leading-tight">
                        {post.author_display_name || post.author_username}
                      </div>
                      <div className="text-[11px] text-stone-500 truncate">
                        @{post.author_username}
                      </div>
                    </div>
                  </button>

                  {/* Temporal Expiration Metadata */}
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400 tabular-nums shrink-0">
                    <span>{timeAgo}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 font-medium">
                      {timeLeft}
                    </span>
                  </div>
                </div>

                {/* Post Content */}
                <div className="text-sm text-stone-800 leading-relaxed whitespace-pre-wrap break-words">
                  {post.content}
                </div>
              </article>
            );
          })
        )}
      </div>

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
