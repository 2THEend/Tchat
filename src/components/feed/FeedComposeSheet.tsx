import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Mic, X } from 'lucide-react';
import {
  FeedAudience,
  FeedMediaDraft,
  FeedQuotas,
} from '../../domains/feed/types';
import { createFeedPost, getFeedQuotas } from '../../domains/feed/feedService';
import {
  MAX_FEED_DISCOVER_POSTS_PER_DAY,
  MAX_FEED_POST_LENGTH,
  MAX_FEED_VIDEO_SECONDS,
  MAX_FEED_YOURS_POSTS_PER_DAY,
  validateFeedMediaFile,
} from '../../domains/feed/validation';
import { FeedMediaAttachment } from './FeedMediaAttachment';
import { FeedVoiceRecorder } from './FeedVoiceRecorder';

interface FeedComposeSheetProps {
  isOpen: boolean;
  userId: string;
  initialAudience: FeedAudience;
  onClose: () => void;
  onPublished: (audience: FeedAudience) => void;
}

export const FeedComposeSheet: React.FC<FeedComposeSheetProps> = ({
  isOpen,
  userId,
  initialAudience,
  onClose,
  onPublished,
}) => {
  const [audience, setAudience] = useState<FeedAudience>(initialAudience);
  const [content, setContent] = useState<string>('');
  const [allowReplies, setAllowReplies] = useState<boolean>(true);
  const [alsoShareToDiscover, setAlsoShareToDiscover] = useState<boolean>(false);
  const [media, setMedia] = useState<FeedMediaDraft | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [quotas, setQuotas] = useState<FeedQuotas>({
    yours_used: 0,
    yours_max: MAX_FEED_YOURS_POSTS_PER_DAY,
    yours_remaining: MAX_FEED_YOURS_POSTS_PER_DAY,
    discover_used: 0,
    discover_max: MAX_FEED_DISCOVER_POSTS_PER_DAY,
    discover_remaining: MAX_FEED_DISCOVER_POSTS_PER_DAY,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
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
    if (!isOpen) return;
    setAudience(initialAudience);
    setContent('');
    setAllowReplies(true);
    setAlsoShareToDiscover(false);
    setIsRecording(false);
    setError(null);
    setMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });

    getFeedQuotas().then((res) => {
      if (res.data) setQuotas(res.data);
    });

    const t = window.setTimeout(() => textareaRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, [isOpen, initialAudience]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPublishing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPublishing, onClose]);

  const clearMedia = () => {
    setMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateFeedMediaFile(file);
    if (!check.isValid || !check.mediaType) {
      setError(check.error || 'Unsupported file.');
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
          setError(`Videos must be ${MAX_FEED_VIDEO_SECONDS} seconds or shorter.`);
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

    if (check.mediaType === 'audio') {
      const previewUrl = URL.createObjectURL(file);
      const tempAudio = new Audio(previewUrl);
      tempAudio.onloadedmetadata = () => {
        if (Number.isFinite(tempAudio.duration) && tempAudio.duration > 60) {
          URL.revokeObjectURL(previewUrl);
          setError('Voice notes must be 60 seconds or shorter.');
          return;
        }
        clearMedia();
        setMedia({
          file,
          mediaType: 'audio',
          mimeType: file.type || 'audio/mpeg',
          previewUrl,
          durationSeconds: Math.max(1, Math.round(tempAudio.duration || 1)),
          sizeBytes: file.size,
        });
      };
      tempAudio.onerror = () => {
        clearMedia();
        setMedia({
          file,
          mediaType: 'audio',
          mimeType: file.type || 'audio/mpeg',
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

  const limitReached =
    audience === 'discover' ? quotas.discover_remaining <= 0 : quotas.yours_remaining <= 0;
  const remainingText =
    audience === 'discover'
      ? quotas.discover_remaining > 0
        ? `${quotas.discover_remaining} left today`
        : `${quotas.discover_used}/${quotas.discover_max} used`
      : quotas.yours_remaining > 0
      ? `${quotas.yours_remaining} left today`
      : `${quotas.yours_used}/${quotas.yours_max} used`;

  const canAlsoDiscover = audience === 'yours' && quotas.discover_remaining > 0;

  const canPost =
    !isPublishing &&
    !isRecording &&
    !limitReached &&
    content.length <= MAX_FEED_POST_LENGTH &&
    (content.trim().length > 0 || Boolean(media));

  const handlePublish = async () => {
    if (!canPost) return;
    setError(null);
    setIsPublishing(true);

    try {
      const res = await createFeedPost({
        userId,
        content,
        audience,
        allowReplies,
        media,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      // If user opted in on Yours, post a separate independent copy to Discover
      if (audience === 'yours' && alsoShareToDiscover && quotas.discover_remaining > 0) {
        const discoverRes = await createFeedPost({
          userId,
          content,
          audience: 'discover',
          allowReplies,
          media,
        });
        if (discoverRes.error) {
          setError(`Posted to Yours, but couldn't share to Discover: ${discoverRes.error}`);
          onPublished('yours');
          return;
        }
      }

      clearMedia();
      setContent('');
      onPublished(audience);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not publish post.');
    } finally {
      setIsPublishing(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const charsRemaining = MAX_FEED_POST_LENGTH - content.length;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-xs"
      onClick={() => {
        if (!isPublishing) onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#F2F2F5] border border-black/[0.06] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-black/15 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* iOS Sheet Top Bar */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/[0.06] shrink-0">
          <button
            type="button"
            disabled={isPublishing}
            onClick={onClose}
            className="text-[15px] text-neutral-600 hover:text-neutral-900 cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <span className="text-[16px] font-semibold tracking-tight text-neutral-900">
            New Post
          </span>
          <button
            id="btn-publish-feed-post"
            type="button"
            disabled={!canPost}
            onClick={handlePublish}
            className="text-[15px] font-semibold text-[#007AFF] hover:text-[#0066D6] disabled:text-neutral-400 cursor-pointer disabled:cursor-not-allowed"
          >
            {isPublishing ? 'Posting...' : 'Post'}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {/* Audience Segmented Control */}
          <div className="space-y-1.5">
            <div className="p-1 rounded-full bg-black/[0.06] grid grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setAudience('yours');
                  setError(null);
                }}
                className={`h-8 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  audience === 'yours'
                    ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
              >
                Yours
              </button>
              <button
                type="button"
                onClick={() => {
                  setAudience('discover');
                  setAlsoShareToDiscover(false);
                  setError(null);
                }}
                className={`h-8 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  audience === 'discover'
                    ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
              >
                Discover
              </button>
            </div>
            <p className="text-[12px] text-neutral-500 px-2 flex items-center justify-between gap-2">
              <span>
                {audience === 'yours'
                  ? 'Connections only'
                  : 'Public · 24h'}
              </span>
              <span
                className={`tabular-nums shrink-0 font-medium ${
                  limitReached ? 'text-[#FF3B30]' : 'text-neutral-500'
                }`}
              >
                {remainingText}
              </span>
            </p>
            {limitReached && (
              <p className="text-[12px] text-[#FF3B30] px-2">
                Daily {audience === 'discover' ? 'Discover' : 'Yours'} limit reached. Try again tomorrow.
              </p>
            )}
          </div>

          {/* Text Input Tile */}
          <div className="rounded-3xl ios-tile p-3.5 space-y-3">
            <textarea
              ref={textareaRef}
              id="input-feed-compose"
              rows={4}
              maxLength={MAX_FEED_POST_LENGTH}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                audience === 'yours'
                  ? 'Share something with your connections...'
                  : 'Start a conversation or share a thought...'
              }
              className="w-full bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 leading-relaxed focus:outline-none resize-none"
            />

            {media && (
              <div className="relative inline-block max-w-full">
                <FeedMediaAttachment
                  storagePath=""
                  mediaType={media.mediaType}
                  durationSeconds={media.durationSeconds}
                  localPreviewUrl={media.previewUrl}
                />
                <button
                  type="button"
                  onClick={clearMedia}
                  aria-label="Remove attachment"
                  className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-neutral-900/85 text-white flex items-center justify-center shadow-md cursor-pointer active:scale-95"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isRecording && (
              <FeedVoiceRecorder
                onRecorded={(draft) => {
                  clearMedia();
                  setMedia(draft);
                  setIsRecording(false);
                }}
                onCancel={() => setIsRecording(false)}
                onError={(msg) => setError(msg)}
              />
            )}

            <div className="flex items-center justify-between pt-2 border-t border-black/[0.05]">
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={Boolean(media) || isRecording}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photo / Video</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(media) || isRecording}
                  onClick={() => {
                    setError(null);
                    setIsRecording(true);
                  }}
                  className="h-8 px-3 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voice note</span>
                </button>
              </div>

              {charsRemaining <= 80 && (
                <span
                  className={`text-[11px] tabular-nums font-medium ${
                    charsRemaining <= 15 ? 'text-[#FF3B30]' : 'text-neutral-400'
                  }`}
                >
                  {charsRemaining}
                </span>
              )}
            </div>
          </div>

          <p className="text-[12px] text-neutral-500 px-2">
            One photo, GIF, short video, or voice note per post (up to 60s).
          </p>

          {/* Grouped Settings Tile */}
          <div className="rounded-2xl ios-tile divide-y divide-black/[0.05] overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[14px] font-medium text-neutral-900">
                  Allow replies
                </div>
                <div className="text-[12px] text-neutral-500">
                  Turn off to share without replies.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={allowReplies}
                onClick={() => setAllowReplies((v) => !v)}
                className={`w-[51px] h-[31px] rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  allowReplies ? 'bg-[#34C759]' : 'bg-black/[0.14]'
                }`}
              >
                <span
                  className={`block w-[27px] h-[27px] rounded-full bg-white shadow-sm transition-transform ${
                    allowReplies ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {audience === 'yours' && (
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[14px] font-medium text-neutral-900">
                    Cross-post to Discover
                  </div>
                  <div className="text-[12px] text-neutral-500">
                    {canAlsoDiscover
                      ? `Public post · uses 1 of ${quotas.discover_max} today (${quotas.discover_remaining} left).`
                      : `Daily Discover limit reached (${quotas.discover_used}/${quotas.discover_max}).`}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  disabled={!canAlsoDiscover}
                  aria-checked={alsoShareToDiscover && canAlsoDiscover}
                  onClick={() => setAlsoShareToDiscover((v) => !v)}
                  className={`w-[51px] h-[31px] rounded-full p-0.5 transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    alsoShareToDiscover && canAlsoDiscover ? 'bg-[#007AFF]' : 'bg-black/[0.14]'
                  }`}
                >
                  <span
                    className={`block w-[27px] h-[27px] rounded-full bg-white shadow-sm transition-transform ${
                      alsoShareToDiscover && canAlsoDiscover ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200/80 text-[13px] text-[#B42318]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
