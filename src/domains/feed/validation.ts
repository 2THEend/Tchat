/**
 * Feed Validation, Bounds & Formatting Helpers
 */

import { FeedMediaType, FeedReportReason } from './types';

export const MIN_FEED_POST_LENGTH = 1;
export const MAX_FEED_POST_LENGTH = 500;
export const MAX_FEED_REPLY_LENGTH = 500;
export const MAX_FEED_YOURS_POSTS_PER_DAY = 5;
export const MAX_FEED_DISCOVER_POSTS_PER_DAY = 2;
export const MAX_FEED_AUDIO_SECONDS = 60;
export const MAX_FEED_VIDEO_SECONDS = 60;
export const MAX_FEED_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB

export const FEED_QUICK_REACTIONS = ['❤️', '😂', '😭', '👍', '🔥', '😮'] as const;

export const FEED_REPORT_REASONS: Array<{ value: FeedReportReason; label: string }> = [
  { value: 'harassment', label: 'Harassment or personal attack' },
  { value: 'spam', label: 'Spam or flooding' },
  { value: 'hate', label: 'Hate or discrimination' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'other', label: 'Something else' },
];

export const FEED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const FEED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const FEED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp4',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

export interface FeedPostValidationResult {
  isValid: boolean;
  cleanContent: string;
  error?: string;
}

export function validateFeedPostContent(
  content: string | null | undefined,
  hasMedia = false
): FeedPostValidationResult {
  const raw = content ?? '';
  const clean = raw.trim();

  if (raw.length > MAX_FEED_POST_LENGTH) {
    return {
      isValid: false,
      cleanContent: clean,
      error: `Keep it under ${MAX_FEED_POST_LENGTH} characters.`,
    };
  }

  if (clean.length < MIN_FEED_POST_LENGTH && !hasMedia) {
    return {
      isValid: false,
      cleanContent: '',
      error: 'Write something or add a photo, GIF, or voice note.',
    };
  }

  return {
    isValid: true,
    cleanContent: clean,
  };
}

export function detectFeedMediaType(file: File): FeedMediaType | null {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/gif') return 'gif';
  if (FEED_IMAGE_MIME_TYPES.has(mime)) return 'image';
  if (FEED_VIDEO_MIME_TYPES.has(mime)) return 'video';
  if (FEED_AUDIO_MIME_TYPES.has(mime)) return 'audio';
  return null;
}

export function validateFeedMediaFile(file: File): {
  isValid: boolean;
  mediaType?: FeedMediaType;
  error?: string;
} {
  const mediaType = detectFeedMediaType(file);
  if (!mediaType) {
    return {
      isValid: false,
      error: 'Choose a photo, GIF, short video, or voice note.',
    };
  }

  if (file.size > MAX_FEED_MEDIA_BYTES) {
    return {
      isValid: false,
      error: 'Attachments must be 25 MB or smaller.',
    };
  }

  return { isValid: true, mediaType };
}

export function getFeedInitials(displayName?: string | null, username?: string | null): string {
  const source = (displayName || username || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatFeedDuration(seconds?: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFeedTime(
  createdStr: string,
  expiresStr?: string
): { timeAgo: string; timeLeft: string } {
  try {
    const created = new Date(createdStr).getTime();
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

    let timeLeft = '';
    if (expiresStr) {
      const expires = new Date(expiresStr).getTime();
      const diffExpires = Math.max(0, expires - now);
      const minsLeft = Math.floor(diffExpires / (60 * 1000));
      const hoursLeft = Math.floor(minsLeft / 60);

      if (hoursLeft > 0) {
        timeLeft = `${hoursLeft}h left`;
      } else if (minsLeft > 0) {
        timeLeft = `${minsLeft}m left`;
      } else {
        timeLeft = 'Ending soon';
      }
    }

    return { timeAgo, timeLeft };
  } catch {
    return { timeAgo: '', timeLeft: '' };
  }
}
