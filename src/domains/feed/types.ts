/**
 * Tchat: Feed Domain Types
 * v2: Yours / Discover ephemeral spaces, flat replies, lightweight media, reactions & safety.
 */

export type FeedAudience = 'yours' | 'discover';

export type FeedMediaType = 'image' | 'gif' | 'video' | 'audio';

export type FeedReportReason =
  | 'harassment'
  | 'spam'
  | 'hate'
  | 'inappropriate'
  | 'other';

export interface FeedReactionSummary {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
}

export interface FeedMediaDraft {
  file: File;
  mediaType: FeedMediaType;
  mimeType: string;
  previewUrl: string;
  durationSeconds?: number;
  sizeBytes: number;
}

export interface TchatFeedPost {
  id: string;
  author_id: string;
  content: string;
  audience: FeedAudience;
  allow_replies: boolean;
  media_storage_path: string | null;
  media_type: FeedMediaType | null;
  media_mime_type: string | null;
  media_duration_seconds: number | null;
  media_size_bytes: number | null;
  created_at: string;
  expires_at: string;
  author_username: string;
  author_display_name: string | null;
  author_avatar_url: string | null;
  is_connected: boolean;
  reply_count: number;
  has_my_media_reply: boolean;
  reactions: FeedReactionSummary[];
}

export interface TchatFeedReply {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  reply_to_id: string | null;
  reply_to_author_name: string | null;
  reply_to_content: string | null;
  reply_to_media_type: FeedMediaType | null;
  media_storage_path: string | null;
  media_type: FeedMediaType | null;
  media_mime_type: string | null;
  media_duration_seconds: number | null;
  media_size_bytes: number | null;
  created_at: string;
  author_username: string;
  author_display_name: string | null;
  author_avatar_url: string | null;
}

export interface FeedDiscoverQuota {
  used_today: number;
  max_per_day: number;
  remaining: number;
}

export interface FeedQuotas {
  yours_used: number;
  yours_max: number;
  yours_remaining: number;
  discover_used: number;
  discover_max: number;
  discover_remaining: number;
}

export interface FeedServiceResult<T> {
  data?: T;
  error?: string;
  isV2Pending?: boolean;
}
