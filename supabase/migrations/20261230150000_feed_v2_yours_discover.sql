-- ==============================================================================
-- Tchat: Feed Domain Migration — v2 (Yours / Discover, Flat Replies, Media, Safety)
-- Migration: 20261230150000_feed_v2_yours_discover.sql
-- Description:
--   - Adds Yours (connections + self) vs Discover (public) audience to feed_posts
--   - Enforces max 2 Discover posts per rolling 24h per user on the server
--   - Supports 1 optional attachment per post (image, gif, or audio <= 60s)
--   - Adds allow_replies toggle per post
--   - Adds lightweight reactions (feed_post_reactions)
--   - Adds flat chronological post replies (feed_post_replies) with single-line
--     optional quote reference (reply_to_id) and server-enforced max 1 media reply
--     per user per post
--   - Adds private feed_reports table for user safety reporting
--   - Creates private 'feed-media' storage bucket with ownership & block checks
--   - Feed interactions remain completely separate from 1:1 streaks & conversations
-- ==============================================================================

-- 1. Private Storage Bucket for Ephemeral Feed Media (Images, GIFs, Voice Notes)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'feed-media',
  'feed-media',
  false,
  15728640, -- 15MB maximum upload limit
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/wav',
    'audio/aac', 'audio/x-m4a'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/wav',
    'audio/aac', 'audio/x-m4a'
  ];

-- 2. Extend public.feed_posts
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'discover',
  ADD COLUMN IF NOT EXISTS allow_replies BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS media_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS media_type TEXT,
  ADD COLUMN IF NOT EXISTS media_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS media_duration_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS media_size_bytes BIGINT;

-- Ensure constraints match v2 rules safely
ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_audience_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_audience_check
  CHECK (audience IN ('yours', 'discover'));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_media_type_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_media_type_check
  CHECK (media_type IS NULL OR media_type IN ('image', 'gif', 'audio'));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_media_duration_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_media_duration_check
  CHECK (media_duration_seconds IS NULL OR (media_duration_seconds >= 1 AND media_duration_seconds <= 60));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_media_size_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_media_size_check
  CHECK (media_size_bytes IS NULL OR (media_size_bytes >= 0 AND media_size_bytes <= 15728640));

-- Allow content to be empty when a media attachment is present; otherwise 1..500 chars
ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_content_check;
ALTER TABLE public.feed_posts ALTER COLUMN content SET DEFAULT '';
ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_content_or_media_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_content_or_media_check
  CHECK (
    char_length(COALESCE(content, '')) <= 500
    AND (
      char_length(trim(COALESCE(content, ''))) >= 1
      OR (media_storage_path IS NOT NULL AND media_type IS NOT NULL)
    )
  );

CREATE INDEX IF NOT EXISTS idx_feed_posts_audience_expires
  ON public.feed_posts (audience, expires_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_posts_author_audience_created
  ON public.feed_posts (author_id, audience, created_at DESC);

-- 3. Relationship & Visibility Helpers
CREATE OR REPLACE FUNCTION public.are_users_connected(p_user_a UUID, p_user_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN p_user_a IS NULL OR p_user_b IS NULL OR p_user_a = p_user_b THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.connections c
      WHERE c.user_a_id = LEAST(p_user_a, p_user_b)
        AND c.user_b_id = GREATEST(p_user_a, p_user_b)
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_view_feed_post(p_post_id UUID, p_viewer_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN p_post_id IS NULL OR p_viewer_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.feed_posts fp
      WHERE fp.id = p_post_id
        AND fp.expires_at > now()
        AND NOT public.are_users_blocked(fp.author_id, p_viewer_id)
        AND (
          fp.audience = 'discover'
          OR fp.author_id = p_viewer_id
          OR public.are_users_connected(fp.author_id, p_viewer_id)
        )
    )
  END;
$$;

-- Tighten SELECT policy on feed_posts so 'yours' posts stay strictly private to author + connections
DROP POLICY IF EXISTS "Authenticated users can view active unblocked feed posts" ON public.feed_posts;
CREATE POLICY "Authenticated users can view active unblocked feed posts"
  ON public.feed_posts
  FOR SELECT
  TO authenticated
  USING (
    expires_at > now()
    AND NOT public.are_users_blocked(author_id, auth.uid())
    AND (
      audience = 'discover'
      OR author_id = auth.uid()
      OR public.are_users_connected(author_id, auth.uid())
    )
  );

-- 4. Feed Post Reactions Table
CREATE TABLE IF NOT EXISTS public.feed_post_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (char_length(trim(emoji)) >= 1 AND char_length(emoji) <= 8),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_feed_post_reaction UNIQUE (post_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_feed_post_reactions_post
  ON public.feed_post_reactions (post_id);

ALTER TABLE public.feed_post_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view reactions on visible feed posts" ON public.feed_post_reactions;
CREATE POLICY "Users can view reactions on visible feed posts"
  ON public.feed_post_reactions
  FOR SELECT
  TO authenticated
  USING (
    public.can_view_feed_post(post_id, auth.uid())
    AND NOT public.are_users_blocked(user_id, auth.uid())
  );

DROP POLICY IF EXISTS "Users can add own reactions on visible feed posts" ON public.feed_post_reactions;
CREATE POLICY "Users can add own reactions on visible feed posts"
  ON public.feed_post_reactions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.can_view_feed_post(post_id, auth.uid())
  );

DROP POLICY IF EXISTS "Users can remove own reactions" ON public.feed_post_reactions;
CREATE POLICY "Users can remove own reactions"
  ON public.feed_post_reactions
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- 5. Feed Post Replies Table (Flat Chronological Stream with Optional Single-Line Quote)
CREATE TABLE IF NOT EXISTS public.feed_post_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '' CHECK (char_length(content) <= 500),
  reply_to_id UUID REFERENCES public.feed_post_replies(id) ON DELETE SET NULL,
  media_storage_path TEXT,
  media_type TEXT CHECK (media_type IS NULL OR media_type IN ('image', 'gif', 'audio')),
  media_mime_type TEXT,
  media_duration_seconds INTEGER CHECK (media_duration_seconds IS NULL OR (media_duration_seconds >= 1 AND media_duration_seconds <= 60)),
  media_size_bytes BIGINT CHECK (media_size_bytes IS NULL OR (media_size_bytes >= 0 AND media_size_bytes <= 15728640)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT feed_post_replies_content_or_media_check CHECK (
    char_length(trim(COALESCE(content, ''))) >= 1
    OR (media_storage_path IS NOT NULL AND media_type IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_feed_post_replies_post_created
  ON public.feed_post_replies (post_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_feed_post_replies_author
  ON public.feed_post_replies (author_id);

-- Enforce max 1 media reply per person per post at the database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_feed_post_replies_one_media_per_user
  ON public.feed_post_replies (post_id, author_id)
  WHERE media_storage_path IS NOT NULL;

ALTER TABLE public.feed_post_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view replies on visible feed posts" ON public.feed_post_replies;
CREATE POLICY "Users can view replies on visible feed posts"
  ON public.feed_post_replies
  FOR SELECT
  TO authenticated
  USING (
    public.can_view_feed_post(post_id, auth.uid())
    AND NOT public.are_users_blocked(author_id, auth.uid())
  );

DROP POLICY IF EXISTS "Users can create own replies on visible feed posts" ON public.feed_post_replies;
CREATE POLICY "Users can create own replies on visible feed posts"
  ON public.feed_post_replies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.can_view_feed_post(post_id, auth.uid())
  );

DROP POLICY IF EXISTS "Authors can delete own feed replies" ON public.feed_post_replies;
CREATE POLICY "Authors can delete own feed replies"
  ON public.feed_post_replies
  FOR DELETE
  TO authenticated
  USING (author_id = auth.uid());

-- 6. Feed Reports Table (Safety & Moderation)
CREATE TABLE IF NOT EXISTS public.feed_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id UUID REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  reply_id UUID REFERENCES public.feed_post_replies(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('harassment', 'spam', 'hate', 'inappropriate', 'other')),
  details TEXT CHECK (details IS NULL OR char_length(details) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT feed_reports_target_check CHECK (post_id IS NOT NULL OR reply_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_feed_reports_reporter
  ON public.feed_reports (reporter_id, created_at DESC);

ALTER TABLE public.feed_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can submit own feed reports" ON public.feed_reports;
CREATE POLICY "Users can submit own feed reports"
  ON public.feed_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own feed reports" ON public.feed_reports;
CREATE POLICY "Users can view own feed reports"
  ON public.feed_reports
  FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid());

-- 7. Storage RLS Policies for 'feed-media'
DROP POLICY IF EXISTS "Authenticated users can upload own feed media" ON storage.objects;
CREATE POLICY "Authenticated users can upload own feed media"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'feed-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete own feed media" ON storage.objects;
CREATE POLICY "Users can delete own feed media"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'feed-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can read accessible feed media" ON storage.objects;
CREATE POLICY "Users can read accessible feed media"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'feed-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM public.feed_posts fp
        WHERE fp.media_storage_path = name
          AND public.can_view_feed_post(fp.id, auth.uid())
      )
      OR EXISTS (
        SELECT 1 FROM public.feed_post_replies fr
        WHERE fr.media_storage_path = name
          AND public.can_view_feed_post(fr.post_id, auth.uid())
          AND NOT public.are_users_blocked(fr.author_id, auth.uid())
      )
    )
  );

-- 8. Drop legacy 1-arg / 0-arg overloads to avoid PostgREST ambiguity
DROP FUNCTION IF EXISTS public.create_feed_post(TEXT);
DROP FUNCTION IF EXISTS public.get_active_feed_posts();

-- 9. RPC: get_feed_discover_quota (rolling 24h window, max 2 Discover posts)
CREATE OR REPLACE FUNCTION public.get_feed_discover_quota()
RETURNS TABLE (
  used_today INTEGER,
  max_per_day INTEGER,
  remaining INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_used INTEGER;
  v_max CONSTANT INTEGER := 2;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO v_used
  FROM public.feed_posts fp
  WHERE fp.author_id = v_caller_id
    AND fp.audience = 'discover'
    AND fp.created_at > (now() - interval '24 hours');

  RETURN QUERY SELECT v_used, v_max, GREATEST(0, v_max - v_used);
END;
$$;

-- 10. RPC: create_feed_post (v2)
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
  v_recent_discover INTEGER;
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
    IF p_media_type IS NULL OR p_media_type NOT IN ('image', 'gif', 'audio') THEN
      RAISE EXCEPTION 'Invalid media type.';
    END IF;
    IF split_part(p_media_storage_path, '/', 1) <> v_author_id::text THEN
      RAISE EXCEPTION 'Invalid media ownership.';
    END IF;
    IF p_media_type = 'audio' AND p_media_duration_seconds IS NOT NULL AND p_media_duration_seconds > 60 THEN
      RAISE EXCEPTION 'Voice notes must be 60 seconds or shorter.';
    END IF;
    IF p_media_size_bytes IS NOT NULL AND p_media_size_bytes > 15728640 THEN
      RAISE EXCEPTION 'Attachment must be 15 MB or smaller.';
    END IF;
  END IF;

  IF char_length(v_clean_content) = 0 AND p_media_storage_path IS NULL THEN
    RAISE EXCEPTION 'Write something or attach a photo, GIF, or voice note.';
  END IF;

  -- Enforce max 2 Discover posts per rolling 24 hours
  IF v_audience = 'discover' THEN
    SELECT COUNT(*)::INTEGER
    INTO v_recent_discover
    FROM public.feed_posts fp
    WHERE fp.author_id = v_author_id
      AND fp.audience = 'discover'
      AND fp.created_at > (now() - interval '24 hours');

    IF v_recent_discover >= 2 THEN
      RAISE EXCEPTION 'You have reached the daily limit of 2 Discover posts.';
    END IF;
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

-- 11. RPC: get_active_feed_posts (v2)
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

-- 12. RPC: delete_feed_post
CREATE OR REPLACE FUNCTION public.delete_feed_post(p_post_id UUID)
RETURNS TABLE (
  deleted_post_id UUID,
  media_paths TEXT[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_author_id UUID;
  v_paths TEXT[];
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT fp.author_id
  INTO v_author_id
  FROM public.feed_posts fp
  WHERE fp.id = p_post_id;

  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Post not found.';
  END IF;

  IF v_author_id <> v_caller_id THEN
    RAISE EXCEPTION 'You can only delete your own posts.';
  END IF;

  SELECT COALESCE(array_agg(p_path), ARRAY[]::TEXT[])
  INTO v_paths
  FROM (
    SELECT fp.media_storage_path AS p_path
    FROM public.feed_posts fp
    WHERE fp.id = p_post_id AND fp.media_storage_path IS NOT NULL
    UNION ALL
    SELECT fr.media_storage_path AS p_path
    FROM public.feed_post_replies fr
    WHERE fr.post_id = p_post_id AND fr.media_storage_path IS NOT NULL
  ) paths;

  DELETE FROM public.feed_posts WHERE id = p_post_id;

  RETURN QUERY SELECT p_post_id, v_paths;
END;
$$;

-- 13. RPC: toggle_feed_reaction
CREATE OR REPLACE FUNCTION public.toggle_feed_reaction(
  p_post_id UUID,
  p_emoji TEXT
)
RETURNS TABLE (
  reacted BOOLEAN,
  reactions JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_clean_emoji TEXT;
  v_existing_id UUID;
  v_reacted BOOLEAN;
  v_reactions JSONB;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.can_view_feed_post(p_post_id, v_caller_id) THEN
    RAISE EXCEPTION 'This post is unavailable or has expired.';
  END IF;

  v_clean_emoji := trim(COALESCE(p_emoji, ''));
  IF char_length(v_clean_emoji) < 1 OR char_length(v_clean_emoji) > 8 THEN
    RAISE EXCEPTION 'Invalid reaction.';
  END IF;

  SELECT r.id
  INTO v_existing_id
  FROM public.feed_post_reactions r
  WHERE r.post_id = p_post_id
    AND r.user_id = v_caller_id
    AND r.emoji = v_clean_emoji;

  IF v_existing_id IS NOT NULL THEN
    DELETE FROM public.feed_post_reactions WHERE id = v_existing_id;
    v_reacted := false;
  ELSE
    INSERT INTO public.feed_post_reactions (post_id, user_id, emoji)
    VALUES (p_post_id, v_caller_id, v_clean_emoji);
    v_reacted := true;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'emoji', agg.emoji,
      'count', agg.cnt,
      'reacted_by_me', agg.mine
    )
    ORDER BY agg.cnt DESC, agg.emoji ASC
  ), '[]'::jsonb)
  INTO v_reactions
  FROM (
    SELECT
      r.emoji,
      COUNT(*)::INTEGER AS cnt,
      bool_or(r.user_id = v_caller_id) AS mine
    FROM public.feed_post_reactions r
    WHERE r.post_id = p_post_id
      AND NOT public.are_users_blocked(r.user_id, v_caller_id)
    GROUP BY r.emoji
  ) agg;

  RETURN QUERY SELECT v_reacted, v_reactions;
END;
$$;

-- 14. RPC: get_feed_post_replies (flat chronological conversation stream)
CREATE OR REPLACE FUNCTION public.get_feed_post_replies(p_post_id UUID)
RETURNS TABLE (
  id UUID,
  post_id UUID,
  author_id UUID,
  content TEXT,
  reply_to_id UUID,
  reply_to_author_name TEXT,
  reply_to_content TEXT,
  reply_to_media_type TEXT,
  media_storage_path TEXT,
  media_type TEXT,
  media_mime_type TEXT,
  media_duration_seconds INTEGER,
  media_size_bytes BIGINT,
  created_at TIMESTAMPTZ,
  author_username TEXT,
  author_display_name TEXT,
  author_avatar_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.can_view_feed_post(p_post_id, v_caller_id) THEN
    RAISE EXCEPTION 'This post is unavailable or has expired.';
  END IF;

  RETURN QUERY
  SELECT
    fr.id,
    fr.post_id,
    fr.author_id,
    fr.content,
    fr.reply_to_id,
    CASE
      WHEN parent.id IS NOT NULL AND NOT public.are_users_blocked(parent.author_id, v_caller_id)
        THEN COALESCE(NULLIF(parent_profile.display_name, ''), parent_profile.username)
      ELSE NULL
    END AS reply_to_author_name,
    CASE
      WHEN parent.id IS NOT NULL AND NOT public.are_users_blocked(parent.author_id, v_caller_id)
        THEN left(parent.content, 120)
      ELSE NULL
    END AS reply_to_content,
    CASE
      WHEN parent.id IS NOT NULL AND NOT public.are_users_blocked(parent.author_id, v_caller_id)
        THEN parent.media_type
      ELSE NULL
    END AS reply_to_media_type,
    fr.media_storage_path,
    fr.media_type,
    fr.media_mime_type,
    fr.media_duration_seconds,
    fr.media_size_bytes,
    fr.created_at,
    p.username AS author_username,
    p.display_name AS author_display_name,
    p.avatar_url AS author_avatar_url
  FROM public.feed_post_replies fr
  JOIN public.profiles p ON p.id = fr.author_id
  LEFT JOIN public.feed_post_replies parent ON parent.id = fr.reply_to_id
  LEFT JOIN public.profiles parent_profile ON parent_profile.id = parent.author_id
  WHERE fr.post_id = p_post_id
    AND NOT public.are_users_blocked(fr.author_id, v_caller_id)
  ORDER BY fr.created_at ASC;
END;
$$;

-- 15. RPC: create_feed_post_reply (enforces max 1 media reply per user per post)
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
    IF p_media_type IS NULL OR p_media_type NOT IN ('image', 'gif', 'audio') THEN
      RAISE EXCEPTION 'Invalid media type.';
    END IF;
    IF split_part(p_media_storage_path, '/', 1) <> v_caller_id::text THEN
      RAISE EXCEPTION 'Invalid media ownership.';
    END IF;
    IF p_media_type = 'audio' AND p_media_duration_seconds IS NOT NULL AND p_media_duration_seconds > 60 THEN
      RAISE EXCEPTION 'Voice notes must be 60 seconds or shorter.';
    END IF;
    IF p_media_size_bytes IS NOT NULL AND p_media_size_bytes > 15728640 THEN
      RAISE EXCEPTION 'Attachment must be 15 MB or smaller.';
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
    RAISE EXCEPTION 'Write a reply or add one photo, GIF, or voice note.';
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

-- 16. RPC: delete_feed_post_reply
CREATE OR REPLACE FUNCTION public.delete_feed_post_reply(p_reply_id UUID)
RETURNS TABLE (
  deleted_reply_id UUID,
  media_storage_path TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_author_id UUID;
  v_path TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT fr.author_id, fr.media_storage_path
  INTO v_author_id, v_path
  FROM public.feed_post_replies fr
  WHERE fr.id = p_reply_id;

  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Reply not found.';
  END IF;

  IF v_author_id <> v_caller_id THEN
    RAISE EXCEPTION 'You can only delete your own replies.';
  END IF;

  DELETE FROM public.feed_post_replies WHERE id = p_reply_id;

  RETURN QUERY SELECT p_reply_id, v_path;
END;
$$;

-- 17. RPC: report_feed_item
CREATE OR REPLACE FUNCTION public.report_feed_item(
  p_post_id UUID DEFAULT NULL,
  p_reply_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT 'inappropriate',
  p_details TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_reason TEXT;
  v_report_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_post_id IS NULL AND p_reply_id IS NULL THEN
    RAISE EXCEPTION 'Specify a post or reply to report.';
  END IF;

  v_reason := lower(trim(COALESCE(p_reason, 'inappropriate')));
  IF v_reason NOT IN ('harassment', 'spam', 'hate', 'inappropriate', 'other') THEN
    v_reason := 'other';
  END IF;

  INSERT INTO public.feed_reports (
    reporter_id,
    post_id,
    reply_id,
    reason,
    details
  ) VALUES (
    v_caller_id,
    p_post_id,
    p_reply_id,
    v_reason,
    NULLIF(trim(COALESCE(p_details, '')), '')
  )
  RETURNING id INTO v_report_id;

  RETURN v_report_id;
END;
$$;

-- 18. Permissions
REVOKE ALL ON public.feed_post_reactions FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.feed_post_reactions TO authenticated;

REVOKE ALL ON public.feed_post_replies FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.feed_post_replies TO authenticated;

REVOKE ALL ON public.feed_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.feed_reports TO authenticated;

REVOKE ALL ON FUNCTION public.are_users_connected(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.are_users_connected(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.can_view_feed_post(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_feed_post(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_feed_discover_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feed_discover_quota() TO authenticated;

REVOKE ALL ON FUNCTION public.create_feed_post(TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INTEGER, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_feed_post(TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INTEGER, BIGINT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_active_feed_posts(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_active_feed_posts(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_feed_post(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_feed_post(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.toggle_feed_reaction(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_feed_reaction(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_feed_post_replies(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feed_post_replies(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.create_feed_post_reply(UUID, TEXT, UUID, TEXT, TEXT, TEXT, INTEGER, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_feed_post_reply(UUID, TEXT, UUID, TEXT, TEXT, TEXT, INTEGER, BIGINT) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_feed_post_reply(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_feed_post_reply(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.report_feed_item(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_feed_item(UUID, UUID, TEXT, TEXT) TO authenticated;
