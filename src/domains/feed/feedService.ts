/**
 * Feed Domain Service Layer (v2)
 * Interfaces with Supabase PostgreSQL RPCs & private 'feed-media' Storage bucket.
 * Includes graceful fallback when the live database is still on Feed v1 so
 * existing posts keep loading and author deletion works right away.
 */

import { supabase } from '../../lib/supabase';
import {
  FeedAudience,
  FeedDiscoverQuota,
  FeedMediaDraft,
  FeedQuotas,
  FeedReactionSummary,
  FeedReportReason,
  FeedServiceResult,
  TchatFeedPost,
  TchatFeedReply,
} from './types';
import {
  MAX_FEED_DISCOVER_POSTS_PER_DAY,
  MAX_FEED_YOURS_POSTS_PER_DAY,
  validateFeedMediaFile,
  validateFeedPostContent,
} from './validation';

const FEED_MEDIA_BUCKET = 'feed-media';
const SIGNED_URL_TTL_SECONDS = 60 * 45; // 45m

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function isV2SignatureMissing(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';
  return (
    code === 'PGRST202' ||
    code === 'PGRST203' ||
    code === '42883' ||
    code === '42P01' ||
    code === '42703' ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function normalizeReactions(raw: any): FeedReactionSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.emoji === 'string')
    .map((item) => ({
      emoji: item.emoji,
      count: Number(item.count) || 0,
      reacted_by_me: Boolean(item.reacted_by_me),
    }))
    .filter((item) => item.count > 0);
}

function mapPostRow(row: any): TchatFeedPost {
  return {
    id: row.id,
    author_id: row.author_id,
    content: row.content ?? '',
    audience: row.audience === 'yours' ? 'yours' : 'discover',
    allow_replies: row.allow_replies !== false,
    media_storage_path: row.media_storage_path || null,
    media_type: row.media_type || null,
    media_mime_type: row.media_mime_type || null,
    media_duration_seconds: row.media_duration_seconds ?? null,
    media_size_bytes: row.media_size_bytes ?? null,
    created_at: row.created_at,
    expires_at: row.expires_at,
    author_username: row.author_username || 'user',
    author_display_name: row.author_display_name || null,
    author_avatar_url: row.author_avatar_url || null,
    is_connected: Boolean(row.is_connected),
    reply_count: Number(row.reply_count) || 0,
    has_my_media_reply: Boolean(row.has_my_media_reply),
    reactions: normalizeReactions(row.reactions),
  };
}

function mapReplyRow(row: any): TchatFeedReply {
  return {
    id: row.id,
    post_id: row.post_id,
    author_id: row.author_id,
    content: row.content ?? '',
    reply_to_id: row.reply_to_id || null,
    reply_to_author_name: row.reply_to_author_name || null,
    reply_to_content: row.reply_to_content || null,
    reply_to_media_type: row.reply_to_media_type || null,
    media_storage_path: row.media_storage_path || null,
    media_type: row.media_type || null,
    media_mime_type: row.media_mime_type || null,
    media_duration_seconds: row.media_duration_seconds ?? null,
    media_size_bytes: row.media_size_bytes ?? null,
    created_at: row.created_at,
    author_username: row.author_username || 'user',
    author_display_name: row.author_display_name || null,
    author_avatar_url: row.author_avatar_url || null,
  };
}

function extensionForMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('quicktime')) return 'mov';
  if (lower.includes('video/mp4')) return 'mp4';
  if (lower.includes('video/webm')) return 'webm';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('aac')) return 'aac';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  return 'bin';
}

export async function uploadFeedMedia(
  userId: string,
  draft: FeedMediaDraft,
  scope: 'post' | 'reply'
): Promise<FeedServiceResult<{ path: string }>> {
  if (!supabase) return { error: 'Not connected.' };

  const validation = validateFeedMediaFile(draft.file);
  if (!validation.isValid) {
    return { error: validation.error };
  }

  const ext = extensionForMime(draft.mimeType || draft.file.type || '');
  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${scope}-${uniqueId}.${ext}`;

  const { error } = await supabase.storage.from(FEED_MEDIA_BUCKET).upload(path, draft.file, {
    contentType: draft.mimeType || draft.file.type || undefined,
    upsert: false,
  });

  if (error) {
    if (error.message?.toLowerCase().includes('bucket')) {
      return {
        isV2Pending: true,
        error: 'Media uploads will be ready once the Feed update finishes applying.',
      };
    }
    return { error: error.message || 'Could not upload attachment.' };
  }

  return { data: { path } };
}

export async function removeFeedMediaPaths(paths: Array<string | null | undefined>): Promise<void> {
  if (!supabase) return;
  const cleanPaths = paths.filter((p): p is string => Boolean(p));
  if (cleanPaths.length === 0) return;

  for (const p of cleanPaths) {
    signedUrlCache.delete(p);
  }

  try {
    await supabase.storage.from(FEED_MEDIA_BUCKET).remove(cleanPaths);
  } catch {
    // Best-effort storage cleanup
  }
}

export async function getFeedMediaSignedUrl(
  storagePath: string
): Promise<string | null> {
  if (!supabase || !storagePath) return null;

  const cached = signedUrlCache.get(storagePath);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }

  try {
    const { data, error } = await supabase.storage
      .from(FEED_MEDIA_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) return null;

    signedUrlCache.set(storagePath, {
      url: data.signedUrl,
      expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
    });
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function getFeedDiscoverQuota(): Promise<FeedServiceResult<FeedDiscoverQuota>> {
  if (!supabase) {
    return {
      data: {
        used_today: 0,
        max_per_day: MAX_FEED_DISCOVER_POSTS_PER_DAY,
        remaining: MAX_FEED_DISCOVER_POSTS_PER_DAY,
      },
    };
  }

  try {
    const { data, error } = await supabase.rpc('get_feed_discover_quota');
    if (error) {
      if (isV2SignatureMissing(error)) {
        return {
          isV2Pending: true,
          data: {
            used_today: 0,
            max_per_day: MAX_FEED_DISCOVER_POSTS_PER_DAY,
            remaining: MAX_FEED_DISCOVER_POSTS_PER_DAY,
          },
        };
      }
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return {
        data: {
          used_today: 0,
          max_per_day: MAX_FEED_DISCOVER_POSTS_PER_DAY,
          remaining: MAX_FEED_DISCOVER_POSTS_PER_DAY,
        },
      };
    }

    return {
      data: {
        used_today: Number(row.used_today) || 0,
        max_per_day: Number(row.max_per_day) || MAX_FEED_DISCOVER_POSTS_PER_DAY,
        remaining: Number(row.remaining) ?? MAX_FEED_DISCOVER_POSTS_PER_DAY,
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Could not check daily limit.' };
  }
}

export async function getFeedQuotas(): Promise<FeedServiceResult<FeedQuotas>> {
  const fallback: FeedQuotas = {
    yours_used: 0,
    yours_max: MAX_FEED_YOURS_POSTS_PER_DAY,
    yours_remaining: MAX_FEED_YOURS_POSTS_PER_DAY,
    discover_used: 0,
    discover_max: MAX_FEED_DISCOVER_POSTS_PER_DAY,
    discover_remaining: MAX_FEED_DISCOVER_POSTS_PER_DAY,
  };

  if (!supabase) return { data: fallback };

  try {
    const { data, error } = await supabase.rpc('get_feed_quotas');
    if (error) {
      if (isV2SignatureMissing(error)) {
        const legacyDiscover = await getFeedDiscoverQuota();
        return {
          data: {
            ...fallback,
            discover_used: legacyDiscover.data?.used_today ?? 0,
            discover_remaining: legacyDiscover.data?.remaining ?? MAX_FEED_DISCOVER_POSTS_PER_DAY,
          },
          isV2Pending: true,
        };
      }
      return { data: fallback, error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { data: fallback };

    return {
      data: {
        yours_used: Number(row.yours_used) || 0,
        yours_max: Number(row.yours_max) || MAX_FEED_YOURS_POSTS_PER_DAY,
        yours_remaining: Number(row.yours_remaining) ?? MAX_FEED_YOURS_POSTS_PER_DAY,
        discover_used: Number(row.discover_used) || 0,
        discover_max: Number(row.discover_max) || MAX_FEED_DISCOVER_POSTS_PER_DAY,
        discover_remaining: Number(row.discover_remaining) ?? MAX_FEED_DISCOVER_POSTS_PER_DAY,
      },
    };
  } catch (err: any) {
    return { data: fallback, error: err?.message };
  }
}

export async function getActiveFeedPosts(
  audience: FeedAudience
): Promise<FeedServiceResult<TchatFeedPost[]>> {
  if (!supabase) {
    return { data: [], error: 'Not connected.' };
  }

  try {
    const { data, error } = await supabase.rpc('get_active_feed_posts', {
      p_audience: audience,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        const legacy = await supabase.rpc('get_active_feed_posts');
        if (legacy.error) {
          return { data: [], error: legacy.error.message, isV2Pending: true };
        }
        const mapped = (legacy.data || [])
          .map(mapPostRow)
          .filter((p: TchatFeedPost) => p.audience === audience);
        return { data: mapped, isV2Pending: true };
      }
      return { data: [], error: error.message };
    }

    // Strict audience separation guard (matches v2.1 SQL contract)
    const mapped = (data || [])
      .map(mapPostRow)
      .filter((p: TchatFeedPost) => p.audience === audience);
    return { data: mapped };
  } catch (err: any) {
    return { data: [], error: err?.message || 'Failed to load feed.' };
  }
}

export async function createFeedPost(params: {
  userId: string;
  content: string;
  audience: FeedAudience;
  allowReplies: boolean;
  media?: FeedMediaDraft | null;
}): Promise<FeedServiceResult<string>> {
  if (!supabase) return { error: 'Not connected.' };

  const validation = validateFeedPostContent(params.content, Boolean(params.media));
  if (!validation.isValid) {
    return { error: validation.error };
  }

  let uploadedPath: string | null = null;
  try {
    if (params.media) {
      const uploadRes = await uploadFeedMedia(params.userId, params.media, 'post');
      if (uploadRes.error || !uploadRes.data) {
        return { error: uploadRes.error || 'Could not upload attachment.', isV2Pending: uploadRes.isV2Pending };
      }
      uploadedPath = uploadRes.data.path;
    }

    const { data, error } = await supabase.rpc('create_feed_post', {
      p_content: validation.cleanContent,
      p_audience: params.audience,
      p_allow_replies: params.allowReplies,
      p_media_storage_path: uploadedPath,
      p_media_type: params.media?.mediaType ?? null,
      p_media_mime_type: params.media?.mimeType ?? null,
      p_media_duration_seconds: params.media?.durationSeconds ?? null,
      p_media_size_bytes: params.media?.sizeBytes ?? null,
    });

    if (error) {
      if (uploadedPath) await removeFeedMediaPaths([uploadedPath]);

      if (isV2SignatureMissing(error)) {
        if (params.media) {
          return {
            isV2Pending: true,
            error: 'Media posts will be ready once the Feed update finishes applying.',
          };
        }
        // Text-only fallback to legacy 1-arg RPC
        const legacy = await supabase.rpc('create_feed_post', {
          p_content: validation.cleanContent,
        });
        if (legacy.error) {
          return { error: legacy.error.message, isV2Pending: true };
        }
        return { data: legacy.data as string, isV2Pending: true };
      }

      return { error: error.message };
    }

    return { data: data as string };
  } catch (err: any) {
    if (uploadedPath) await removeFeedMediaPaths([uploadedPath]);
    return { error: err?.message || 'Failed to publish post.' };
  }
}

export async function deleteFeedPost(postId: string): Promise<FeedServiceResult<boolean>> {
  if (!supabase) return { error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('delete_feed_post', {
      p_post_id: postId,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        // Direct RLS-protected DELETE already works on v1 feed_posts
        const direct = await supabase.from('feed_posts').delete().eq('id', postId);
        if (direct.error) {
          return { error: direct.error.message };
        }
        return { data: true };
      }
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row?.media_paths && Array.isArray(row.media_paths)) {
      await removeFeedMediaPaths(row.media_paths);
    }
    return { data: true };
  } catch (err: any) {
    return { error: err?.message || 'Could not delete post.' };
  }
}

export async function toggleFeedReaction(
  postId: string,
  emoji: string
): Promise<FeedServiceResult<{ reacted: boolean; reactions: FeedReactionSummary[] }>> {
  if (!supabase) return { error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('toggle_feed_reaction', {
      p_post_id: postId,
      p_emoji: emoji,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        return {
          isV2Pending: true,
          error: 'Reactions will be ready once the Feed update finishes applying.',
        };
      }
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    return {
      data: {
        reacted: Boolean(row?.reacted),
        reactions: normalizeReactions(row?.reactions),
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Could not update reaction.' };
  }
}

export async function getFeedPostReplies(
  postId: string
): Promise<FeedServiceResult<TchatFeedReply[]>> {
  if (!supabase) return { data: [], error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('get_feed_post_replies', {
      p_post_id: postId,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        return { data: [], isV2Pending: true };
      }
      return { data: [], error: error.message };
    }

    return { data: (data || []).map(mapReplyRow) };
  } catch (err: any) {
    return { data: [], error: err?.message || 'Could not load replies.' };
  }
}

export async function createFeedPostReply(params: {
  userId: string;
  postId: string;
  content: string;
  replyToId?: string | null;
  media?: FeedMediaDraft | null;
}): Promise<FeedServiceResult<string>> {
  if (!supabase) return { error: 'Not connected.' };

  const validation = validateFeedPostContent(params.content, Boolean(params.media));
  if (!validation.isValid) {
    return { error: validation.error };
  }

  let uploadedPath: string | null = null;
  try {
    if (params.media) {
      const uploadRes = await uploadFeedMedia(params.userId, params.media, 'reply');
      if (uploadRes.error || !uploadRes.data) {
        return { error: uploadRes.error || 'Could not upload attachment.', isV2Pending: uploadRes.isV2Pending };
      }
      uploadedPath = uploadRes.data.path;
    }

    const { data, error } = await supabase.rpc('create_feed_post_reply', {
      p_post_id: params.postId,
      p_content: validation.cleanContent,
      p_reply_to_id: params.replyToId ?? null,
      p_media_storage_path: uploadedPath,
      p_media_type: params.media?.mediaType ?? null,
      p_media_mime_type: params.media?.mimeType ?? null,
      p_media_duration_seconds: params.media?.durationSeconds ?? null,
      p_media_size_bytes: params.media?.sizeBytes ?? null,
    });

    if (error) {
      if (uploadedPath) await removeFeedMediaPaths([uploadedPath]);
      if (isV2SignatureMissing(error)) {
        return {
          isV2Pending: true,
          error: 'Replies will be ready once the Feed update finishes applying.',
        };
      }
      return { error: error.message };
    }

    return { data: data as string };
  } catch (err: any) {
    if (uploadedPath) await removeFeedMediaPaths([uploadedPath]);
    return { error: err?.message || 'Could not send reply.' };
  }
}

export async function deleteFeedPostReply(
  replyId: string
): Promise<FeedServiceResult<boolean>> {
  if (!supabase) return { error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('delete_feed_post_reply', {
      p_reply_id: replyId,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        return {
          isV2Pending: true,
          error: 'Replies will be ready once the Feed update finishes applying.',
        };
      }
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row?.media_storage_path) {
      await removeFeedMediaPaths([row.media_storage_path]);
    }
    return { data: true };
  } catch (err: any) {
    return { error: err?.message || 'Could not delete reply.' };
  }
}

export async function reportFeedItem(params: {
  postId?: string | null;
  replyId?: string | null;
  reason: FeedReportReason;
  details?: string;
}): Promise<FeedServiceResult<string>> {
  if (!supabase) return { error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('report_feed_item', {
      p_post_id: params.postId ?? null,
      p_reply_id: params.replyId ?? null,
      p_reason: params.reason,
      p_details: params.details?.trim() || null,
    });

    if (error) {
      if (isV2SignatureMissing(error)) {
        return {
          isV2Pending: true,
          error: 'Reporting will be ready once the Feed update finishes applying.',
        };
      }
      return { error: error.message };
    }

    return { data: data as string };
  } catch (err: any) {
    return { error: err?.message || 'Could not submit report.' };
  }
}
