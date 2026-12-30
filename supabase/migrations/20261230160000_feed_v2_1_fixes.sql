-- ==============================================================================
-- Tchat: Feed Domain Migration — v2.1
-- Migration: 20261230160000_feed_v2_1_fixes.sql
-- Description:
--   1. Fixes get_active_feed_posts('yours') so Discover posts NEVER leak into Yours
--      (Yours strictly shows your own + connections' audience = 'yours' posts).
--   2. Adds video support ('video') to feed_posts, feed_post_replies, and the
--      private 'feed-media' bucket (25 MB limit).
--   3. Adds rolling 24h limit of 5 posts/day on 'yours' (keeping 2/day on 'discover').
--   4. Adds get_feed_quotas() RPC returning both Yours & Discover daily counts.
-- ==============================================================================

-- 1. Expand private 'feed-media' bucket to support short videos (25 MB max)
UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 26214400, -- 25MB max
  allowed_mime_types = ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/wav',
    'audio/aac', 'audio/x-m4a'
  ]
WHERE id = 'feed-media';

-- 2. Allow 'video' media_type and 25 MB size on feed_posts & feed_post_replies
ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_media_type_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_media_type_check
  CHECK (media_type IS NULL OR media_type IN ('image', 'gif', 'video', 'audio'));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_media_size_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_media_size_check
  CHECK (media_size_bytes IS NULL OR (media_size_bytes >= 0 AND media_size_bytes <= 26214400));

ALTER TABLE public.feed_post_replies DROP CONSTRAINT IF EXISTS feed_post_replies_media_type_check;
ALTER TABLE public.feed_post_replies ADD CONSTRAINT feed_post_replies_media_type_check
  CHECK (media_type IS NULL OR media_type IN ('image', 'gif', 'video', 'audio'));

ALTER TABLE public.feed_post_replies DROP CONSTRAINT IF EXISTS feed_post_replies_media_size_check;
ALTER TABLE public.feed_post_replies ADD CONSTRAINT feed_post_replies_media_size_check
  CHECK (media_size_bytes IS NULL OR (media_size_bytes >= 0 AND media_size_bytes <= 26214400));

-- 3. RPC: get_feed_quotas (Yours: 5/24h, Discover: 2/24h)
CREATE OR REPLACE FUNCTION public.get_feed_quotas()
RETURNS TABLE (
  yours_used INTEGER,
  yours_max INTEGER,
  yours_remaining INTEGER,
  discover_used INTEGER,
  discover_max INTEGER,
  discover_remaining INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_yours_used INTEGER;
  v_discover_used INTEGER;
  v_yours_max CONSTANT INTEGER := 5;
  v_discover_max CONSTANT INTEGER := 2;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE fp.audience = 'yours')::INTEGER,
    COUNT(*) FILTER (WHERE fp.audience = 'discover')::INTEGER
  INTO v_yours_used, v_discover_used
  FROM public.feed_posts fp
  WHERE fp.author_id = v_caller_id
    AND fp.created_at > (now() - interval '24 hours');

  RETURN QUERY SELECT
    COALESCE(v_yours_used, 0),
    v_yours_max,
    GREATEST(0, v_yours_max - COALESCE(v_yours_used, 0)),
    COALESCE(v_discover_used, 0),
    v_discover_max,
    GREATEST(0, v_discover_max - COALESCE(v_discover_used, 0));
END;
$$;

-- 4. Update create_feed_post: enforce 5/24h on Yours, 2/24h on Discover, allow video (25 MB)
CREATE OR REPLACE FUNCTION public.create_feed_post(
  p_content TEXT DEFAULT '',
  p_audience TEXT DEFAULT 'discover',
  p_allow_replies BOOLEAN DEFAULT true,
  p_media_storage_path TEXT DEFAULT NULL,
  p_media_type TEXT DEFAULT NULL,
  p_media_mime_type TEXT DEFAULT NULL,
  p_media_duration_seconds INTEGER DEFAULT NULL,
  p_media_size_bytes BIGINT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_author_id UUID;
  v_clean_content TEXT;
  v_audience TEXT;
  v_recent_count INTEGER;
  v_post_id UUID;
BEGIN
  v_author_id := auth.uid();
  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_audience := lower(trim(COALESCE(p_audience, 'discover')));
  IF v_audience NOT IN ('yours', 'discover') THEN
    RAISE EXCEPTION 'Invalid audience.';
  END IF;

  v_clean_content := trim(COALESCE(p_content, ''));
  IF char_length(v_clean_content) > 500 THEN
    RAISE EXCEPTION 'Post content cannot exceed 500 characters.';
  END IF;

  IF p_media_storage_path IS NOT NULL THEN
    IF p_media_type IS NULL OR p_media_type NOT IN ('image', 'gif', 'video', 'audio') THEN
      RAISE EXCEPTION 'Invalid media type.';
    END IF;
    IF split_part(p_media_storage_path, '/', 1) <> v_author_id::text THEN
      RAISE EXCEPTION 'Invalid media ownership.';
    END IF;
    IF p_media_type IN ('audio', 'video') AND p_media_duration_seconds IS NOT NULL AND p_media_duration_seconds > 60 THEN
      RAISE EXCEPTION 'Audio and video clips must be 60 seconds or shorter.';
    END IF;
    IF p_media_size_bytes IS NOT NULL AND p_media_size_bytes > 26214400 THEN
      RAISE EXCEPTION 'Attachment must be 25 MB or smaller.';
    END IF;
  END IF;

  IF char_length(v_clean_content) = 0 AND p_media_storage_path IS NULL THEN
    RAISE EXCEPTION 'Write something or attach a photo, video, GIF, or voice note.';
  END IF;

  -- Enforce rolling 24h limits: 5/day on Yours, 2/day on Discover
  SELECT COUNT(*)::INTEGER
  INTO v_recent_count
  FROM public.feed_posts fp
  WHERE fp.author_id = v_author_id
    AND fp.audience = v_audience
    AND fp.created_at > (now() - interval '24 hours');

  IF v_audience = 'discover' AND v_recent_count >= 2 THEN
    RAISE EXCEPTION 'You have reached the daily limit of 2 Discover posts.';
  END IF;

  IF v_audience = 'yours' AND v_recent_count >= 5 THEN
    RAISE EXCEPTION 'You have reached the daily limit of 5 posts in Yours.';
  END IF;

  INSERT INTO public.feed_posts (
    author_id,
    content,
    audience,
    allow_replies,
    media_storage_path,
    media_type,
    media_mime_type,
    media_duration_seconds,
    media_size_bytes,
    created_at,
    expires_at
  ) VALUES (
    v_author_id,
    v_clean_content,
    v_audience,
    COALESCE(p_allow_replies, true),
    p_media_storage_path,
    p_media_type,
    p_media_mime_type,
    p_media_duration_seconds,
    p_media_size_bytes,
    now(),
    now() + interval '24 hours'
  )
  RETURNING id INTO v_post_id;

  RETURN v_post_id;
END;
$$;

-- 5. Fix get_active_feed_posts: strictly separate Yours (audience='yours') and Discover (audience='discover')
CREATE OR REPLACE FUNCTION public.get_active_feed_posts(
  p_audience TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  author_id UUID,
  content TEXT,
  audience TEXT,
  allow_replies BOOLEAN,
  media_storage_path TEXT,
  media_type TEXT,
  media_mime_type TEXT,
  media_duration_seconds INTEGER,
  media_size_bytes BIGINT,
  created_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  author_username TEXT,
  author_display_name TEXT,
  author_avatar_url TEXT,
  is_connected BOOLEAN,
  reply_count INTEGER,
  has_my_media_reply BOOLEAN,
  reactions JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_audience TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_audience := CASE
    WHEN p_audience IS NULL OR trim(p_audience) = '' THEN NULL
    ELSE lower(trim(p_audience))
  END;

  IF v_audience IS NOT NULL AND v_audience NOT IN ('yours', 'discover') THEN
    RAISE EXCEPTION 'Invalid audience filter.';
  END IF;

  RETURN QUERY
  SELECT
    fp.id,
    fp.author_id,
    fp.content,
    fp.audience,
    fp.allow_replies,
    fp.media_storage_path,
    fp.media_type,
    fp.media_mime_type,
    fp.media_duration_seconds,
    fp.media_size_bytes,
    fp.created_at,
    fp.expires_at,
    p.username AS author_username,
    p.display_name AS author_display_name,
    p.avatar_url AS author_avatar_url,
    public.are_users_connected(fp.author_id, v_caller_id) AS is_connected,
    (
      SELECT COUNT(*)::INTEGER
      FROM public.feed_post_replies fr
      WHERE fr.post_id = fp.id
        AND NOT public.are_users_blocked(fr.author_id, v_caller_id)
    ) AS reply_count,
    EXISTS (
      SELECT 1
      FROM public.feed_post_replies fr
      WHERE fr.post_id = fp.id
        AND fr.author_id = v_caller_id
        AND fr.media_storage_path IS NOT NULL
    ) AS has_my_media_reply,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'emoji', agg.emoji,
          'count', agg.cnt,
          'reacted_by_me', agg.mine
        )
        ORDER BY agg.cnt DESC, agg.emoji ASC
      )
      FROM (
        SELECT
          r.emoji,
          COUNT(*)::INTEGER AS cnt,
          bool_or(r.user_id = v_caller_id) AS mine
        FROM public.feed_post_reactions r
        WHERE r.post_id = fp.id
          AND NOT public.are_users_blocked(r.user_id, v_caller_id)
        GROUP BY r.emoji
      ) agg
    ), '[]'::jsonb) AS reactions
  FROM public.feed_posts fp
  JOIN public.profiles p ON p.id = fp.author_id
  WHERE fp.expires_at > now()
    AND NOT public.are_users_blocked(fp.author_id, v_caller_id)
    AND (
      (
        v_audience = 'yours'
        AND fp.audience = 'yours'
        AND (
          fp.author_id = v_caller_id
          OR public.are_users_connected(fp.author_id, v_caller_id)
        )
      )
      OR (
        v_audience = 'discover'
        AND fp.audience = 'discover'
      )
      OR (
        v_audience IS NULL
        AND (
          fp.audience = 'discover'
          OR fp.author_id = v_caller_id
          OR public.are_users_connected(fp.author_id, v_caller_id)
        )
      )
    )
  ORDER BY fp.created_at DESC;
END;
$$;

-- 6. Update create_feed_post_reply to allow video (still max 1 media reply per user per post)
CREATE OR REPLACE FUNCTION public.create_feed_post_reply(
  p_post_id UUID,
  p_content TEXT DEFAULT '',
  p_reply_to_id UUID DEFAULT NULL,
  p_media_storage_path TEXT DEFAULT NULL,
  p_media_type TEXT DEFAULT NULL,
  p_media_mime_type TEXT DEFAULT NULL,
  p_media_duration_seconds INTEGER DEFAULT NULL,
  p_media_size_bytes BIGINT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_allow_replies BOOLEAN;
  v_clean_content TEXT;
  v_reply_id UUID;
  v_already_used_media BOOLEAN;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.can_view_feed_post(p_post_id, v_caller_id) THEN
    RAISE EXCEPTION 'This post is unavailable or has expired.';
  END IF;

  SELECT fp.allow_replies
  INTO v_allow_replies
  FROM public.feed_posts fp
  WHERE fp.id = p_post_id;

  IF NOT COALESCE(v_allow_replies, false) THEN
    RAISE EXCEPTION 'Replies are turned off for this post.';
  END IF;

  v_clean_content := trim(COALESCE(p_content, ''));
  IF char_length(v_clean_content) > 500 THEN
    RAISE EXCEPTION 'Reply cannot exceed 500 characters.';
  END IF;

  IF p_reply_to_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.feed_post_replies fr
      WHERE fr.id = p_reply_to_id AND fr.post_id = p_post_id
    ) THEN
      RAISE EXCEPTION 'Referenced reply was not found.';
    END IF;
  END IF;

  IF p_media_storage_path IS NOT NULL THEN
    IF p_media_type IS NULL OR p_media_type NOT IN ('image', 'gif', 'video', 'audio') THEN
      RAISE EXCEPTION 'Invalid media type.';
    END IF;
    IF split_part(p_media_storage_path, '/', 1) <> v_caller_id::text THEN
      RAISE EXCEPTION 'Invalid media ownership.';
    END IF;
    IF p_media_type IN ('audio', 'video') AND p_media_duration_seconds IS NOT NULL AND p_media_duration_seconds > 60 THEN
      RAISE EXCEPTION 'Audio and video clips must be 60 seconds or shorter.';
    END IF;
    IF p_media_size_bytes IS NOT NULL AND p_media_size_bytes > 26214400 THEN
      RAISE EXCEPTION 'Attachment must be 25 MB or smaller.';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.feed_post_replies fr
      WHERE fr.post_id = p_post_id
        AND fr.author_id = v_caller_id
        AND fr.media_storage_path IS NOT NULL
    ) INTO v_already_used_media;

    IF v_already_used_media THEN
      RAISE EXCEPTION 'You already shared a media reply on this post. You can keep replying with text.';
    END IF;
  END IF;

  IF char_length(v_clean_content) = 0 AND p_media_storage_path IS NULL THEN
    RAISE EXCEPTION 'Write a reply or add one photo, video, GIF, or voice note.';
  END IF;

  INSERT INTO public.feed_post_replies (
    post_id,
    author_id,
    content,
    reply_to_id,
    media_storage_path,
    media_type,
    media_mime_type,
    media_duration_seconds,
    media_size_bytes
  ) VALUES (
    p_post_id,
    v_caller_id,
    v_clean_content,
    p_reply_to_id,
    p_media_storage_path,
    p_media_type,
    p_media_mime_type,
    p_media_duration_seconds,
    p_media_size_bytes
  )
  RETURNING id INTO v_reply_id;

  RETURN v_reply_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_feed_quotas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feed_quotas() TO authenticated;
