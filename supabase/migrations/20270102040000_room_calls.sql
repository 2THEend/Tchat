-- ==============================================================================
-- Tchat #21: Group & Circle Room Calls (Calm Opt-In)
-- Migration: 20270102040000_room_calls.sql
-- Description: Server-authoritative room calls inside active Groups & Circles.
--              No loud ringing — posts a live opt-in Room Call state with real
--              participant list, mute/camera flags, stale cleanup, and strict RLS.
-- ==============================================================================

-- 1. Tables
CREATE TABLE IF NOT EXISTS public.room_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type TEXT NOT NULL CHECK (scope_type IN ('group', 'circle')),
  scope_id UUID NOT NULL,
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  circle_id UUID REFERENCES public.circles(id) ON DELETE CASCADE,
  started_by UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  title TEXT CHECK (title IS NULL OR char_length(trim(title)) <= 60),
  mode TEXT NOT NULL DEFAULT 'audio' CHECK (mode IN ('audio', 'video')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_room_call_circle_scope CHECK (
    (scope_type = 'group' AND circle_id IS NULL AND scope_id = group_id)
    OR (scope_type = 'circle' AND circle_id IS NOT NULL AND scope_id = circle_id)
  )
);

-- At most one active call per Group or Circle
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_room_call
  ON public.room_calls(scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_room_calls_group
  ON public.room_calls(group_id, status);

CREATE TABLE IF NOT EXISTS public.room_call_participants (
  call_id UUID NOT NULL REFERENCES public.room_calls(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  is_muted BOOLEAN NOT NULL DEFAULT false,
  is_camera_on BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at TIMESTAMPTZ NULL,
  PRIMARY KEY (call_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_call_participants_active
  ON public.room_call_participants(call_id)
  WHERE left_at IS NULL;

-- 2. Strict Authorization Helper
CREATE OR REPLACE FUNCTION public.can_access_room_call_scope(
  p_scope_type TEXT,
  p_scope_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, auth
AS $$
DECLARE
  v_group_id UUID;
BEGIN
  IF p_user_id IS NULL OR p_scope_id IS NULL THEN
    RETURN false;
  END IF;

  IF p_scope_type = 'group' THEN
    v_group_id := p_scope_id;
    RETURN EXISTS (
      SELECT 1
      FROM public.groups g
      JOIN public.group_members gm ON gm.group_id = g.id
      WHERE g.id = v_group_id
        AND gm.user_id = p_user_id
        AND gm.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM public.group_bans gb
          WHERE gb.group_id = g.id AND gb.user_id = p_user_id
        )
    );
  ELSIF p_scope_type = 'circle' THEN
    SELECT c.group_id INTO v_group_id
    FROM public.circles c
    WHERE c.id = p_scope_id
      AND c.lifecycle_status <> 'deleted';

    IF v_group_id IS NULL THEN
      RETURN false;
    END IF;

    RETURN EXISTS (
      SELECT 1
      FROM public.group_members gm
      JOIN public.circle_members cm ON cm.circle_id = p_scope_id AND cm.user_id = p_user_id
      WHERE gm.group_id = v_group_id
        AND gm.user_id = p_user_id
        AND gm.status = 'active'
        AND cm.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM public.group_bans gb
          WHERE gb.group_id = v_group_id AND gb.user_id = p_user_id
        )
    );
  END IF;

  RETURN false;
END;
$$;

-- Helper to serialize a room call with active participants
CREATE OR REPLACE FUNCTION public.build_room_call_json(p_call_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, auth
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id', rc.id,
    'scope_type', rc.scope_type,
    'scope_id', rc.scope_id,
    'group_id', rc.group_id,
    'circle_id', rc.circle_id,
    'started_by', rc.started_by,
    'title', rc.title,
    'mode', rc.mode,
    'status', rc.status,
    'created_at', rc.created_at,
    'ended_at', rc.ended_at,
    'participants', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', p.user_id,
          'username', COALESCE(pr.username, ''),
          'display_name', pr.display_name,
          'avatar_url', pr.avatar_url,
          'is_muted', p.is_muted,
          'is_camera_on', p.is_camera_on,
          'joined_at', p.joined_at,
          'last_seen_at', p.last_seen_at
        )
        ORDER BY p.joined_at ASC
      )
      FROM public.room_call_participants p
      LEFT JOIN public.profiles pr ON pr.id = p.user_id
      WHERE p.call_id = rc.id
        AND p.left_at IS NULL
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM public.room_calls rc
  WHERE rc.id = p_call_id;

  RETURN v_result;
END;
$$;

-- Internal helper to clean stale participants and expire dead calls
CREATE OR REPLACE FUNCTION public.cleanup_room_call_state(p_call_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_rc RECORD;
  v_active_count INT;
  v_room_expired BOOLEAN := false;
BEGIN
  SELECT * INTO v_rc FROM public.room_calls WHERE id = p_call_id FOR UPDATE;
  IF NOT FOUND OR v_rc.status <> 'active' THEN
    RETURN;
  END IF;

  -- Check parent group expiry
  IF EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = v_rc.group_id
      AND (g.lifecycle_status <> 'active' OR g.expires_at <= now())
  ) THEN
    v_room_expired := true;
  END IF;

  -- Check circle expiry if applicable
  IF NOT v_room_expired AND v_rc.circle_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.circles c
      WHERE c.id = v_rc.circle_id
        AND (c.lifecycle_status <> 'active' OR c.expires_at <= now())
    ) THEN
      v_room_expired := true;
    END IF;
  END IF;

  IF v_room_expired THEN
    UPDATE public.room_call_participants
    SET left_at = now()
    WHERE call_id = p_call_id AND left_at IS NULL;

    UPDATE public.room_calls
    SET status = 'ended', ended_at = now()
    WHERE id = p_call_id;
    RETURN;
  END IF;

  -- Mark stale heartbeats (> 95 seconds without ping) as left
  UPDATE public.room_call_participants
  SET left_at = now()
  WHERE call_id = p_call_id
    AND left_at IS NULL
    AND last_seen_at < (now() - interval '95 seconds');

  SELECT count(*) INTO v_active_count
  FROM public.room_call_participants
  WHERE call_id = p_call_id AND left_at IS NULL;

  IF v_active_count = 0 THEN
    UPDATE public.room_calls
    SET status = 'ended', ended_at = now()
    WHERE id = p_call_id;
  END IF;
END;
$$;

-- 3. Row Level Security
ALTER TABLE public.room_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_call_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view room calls" ON public.room_calls;
CREATE POLICY "Members can view room calls"
  ON public.room_calls FOR SELECT
  TO authenticated
  USING (public.can_access_room_call_scope(scope_type, scope_id, auth.uid()));

DROP POLICY IF EXISTS "Members can view room call participants" ON public.room_call_participants;
CREATE POLICY "Members can view room call participants"
  ON public.room_call_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.room_calls rc
      WHERE rc.id = room_call_participants.call_id
        AND public.can_access_room_call_scope(rc.scope_type, rc.scope_id, auth.uid())
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.room_calls FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.room_call_participants FROM anon, authenticated;
GRANT SELECT ON public.room_calls TO authenticated;
GRANT SELECT ON public.room_call_participants TO authenticated;

-- 4. Authoritative RPCs

-- 4.1 Get active room call for a Group or Circle
CREATE OR REPLACE FUNCTION public.get_active_room_call(
  p_scope_type TEXT,
  p_scope_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_call_id UUID;
  v_status TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.can_access_room_call_scope(p_scope_type, p_scope_id, v_user_id) THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_call_id
  FROM public.room_calls
  WHERE scope_type = p_scope_type
    AND scope_id = p_scope_id
    AND status = 'active'
  LIMIT 1;

  IF v_call_id IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM public.cleanup_room_call_state(v_call_id);

  SELECT status INTO v_status FROM public.room_calls WHERE id = v_call_id;
  IF v_status <> 'active' THEN
    RETURN NULL;
  END IF;

  RETURN public.build_room_call_json(v_call_id);
END;
$$;

-- 4.2 Start (or return existing active) room call
CREATE OR REPLACE FUNCTION public.start_room_call(
  p_scope_type TEXT,
  p_scope_id UUID,
  p_mode TEXT DEFAULT 'audio',
  p_title TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_group_id UUID;
  v_circle_id UUID := NULL;
  v_clean_title TEXT;
  v_clean_mode TEXT;
  v_existing_id UUID;
  v_call_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_scope_type NOT IN ('group', 'circle') THEN
    RAISE EXCEPTION 'Invalid call scope.';
  END IF;

  v_clean_mode := CASE WHEN p_mode = 'video' THEN 'video' ELSE 'audio' END;
  v_clean_title := NULLIF(trim(COALESCE(p_title, '')), '');
  IF v_clean_title IS NOT NULL AND char_length(v_clean_title) > 60 THEN
    v_clean_title := left(v_clean_title, 60);
  END IF;

  IF NOT public.can_access_room_call_scope(p_scope_type, p_scope_id, v_user_id) THEN
    RAISE EXCEPTION 'You must be an active member to start a call here.';
  END IF;

  IF p_scope_type = 'group' THEN
    SELECT id INTO v_group_id
    FROM public.groups
    WHERE id = p_scope_id
      AND lifecycle_status = 'active'
      AND expires_at > now();

    IF v_group_id IS NULL THEN
      RAISE EXCEPTION 'This group has ended and cannot start a call.';
    END IF;
  ELSE
    SELECT c.group_id, c.id INTO v_group_id, v_circle_id
    FROM public.circles c
    JOIN public.groups g ON g.id = c.group_id
    WHERE c.id = p_scope_id
      AND c.lifecycle_status = 'active'
      AND c.expires_at > now()
      AND g.lifecycle_status = 'active'
      AND g.expires_at > now();

    IF v_group_id IS NULL THEN
      RAISE EXCEPTION 'This circle has ended and cannot start a call.';
    END IF;
  END IF;

  -- Check for an already-active call first
  SELECT id INTO v_existing_id
  FROM public.room_calls
  WHERE scope_type = p_scope_type
    AND scope_id = p_scope_id
    AND status = 'active'
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    PERFORM public.cleanup_room_call_state(v_existing_id);
    IF EXISTS (SELECT 1 FROM public.room_calls WHERE id = v_existing_id AND status = 'active') THEN
      INSERT INTO public.room_call_participants (call_id, user_id, is_muted, is_camera_on, joined_at, last_seen_at, left_at)
      VALUES (v_existing_id, v_user_id, false, (v_clean_mode = 'video'), now(), now(), NULL)
      ON CONFLICT (call_id, user_id) DO UPDATE
      SET is_muted = false,
          is_camera_on = (v_clean_mode = 'video'),
          last_seen_at = now(),
          left_at = NULL;
      RETURN public.build_room_call_json(v_existing_id);
    END IF;
  END IF;

  INSERT INTO public.room_calls (scope_type, scope_id, group_id, circle_id, started_by, title, mode, status)
  VALUES (p_scope_type, p_scope_id, v_group_id, v_circle_id, v_user_id, v_clean_title, v_clean_mode, 'active')
  RETURNING id INTO v_call_id;

  INSERT INTO public.room_call_participants (call_id, user_id, is_muted, is_camera_on, joined_at, last_seen_at, left_at)
  VALUES (v_call_id, v_user_id, false, (v_clean_mode = 'video'), now(), now(), NULL);

  RETURN public.build_room_call_json(v_call_id);
END;
$$;

-- 4.3 Join active room call
CREATE OR REPLACE FUNCTION public.join_room_call(
  p_call_id UUID,
  p_is_camera_on BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_rc RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  PERFORM public.cleanup_room_call_state(p_call_id);

  SELECT * INTO v_rc FROM public.room_calls WHERE id = p_call_id;
  IF NOT FOUND OR v_rc.status <> 'active' THEN
    RAISE EXCEPTION 'This room call has ended.';
  END IF;

  IF NOT public.can_access_room_call_scope(v_rc.scope_type, v_rc.scope_id, v_user_id) THEN
    RAISE EXCEPTION 'You are not allowed to join this call.';
  END IF;

  INSERT INTO public.room_call_participants (call_id, user_id, is_muted, is_camera_on, joined_at, last_seen_at, left_at)
  VALUES (p_call_id, v_user_id, false, COALESCE(p_is_camera_on, false), now(), now(), NULL)
  ON CONFLICT (call_id, user_id) DO UPDATE
  SET is_muted = false,
      is_camera_on = COALESCE(p_is_camera_on, false),
      last_seen_at = now(),
      left_at = NULL;

  RETURN public.build_room_call_json(p_call_id);
END;
$$;

-- 4.4 Update caller mute / camera state
CREATE OR REPLACE FUNCTION public.update_room_call_participant_state(
  p_call_id UUID,
  p_is_muted BOOLEAN,
  p_is_camera_on BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.room_call_participants
  SET is_muted = COALESCE(p_is_muted, is_muted),
      is_camera_on = COALESCE(p_is_camera_on, is_camera_on),
      last_seen_at = now()
  WHERE call_id = p_call_id
    AND user_id = v_user_id
    AND left_at IS NULL;

  RETURN public.build_room_call_json(p_call_id);
END;
$$;

-- 4.5 Heartbeat participant presence
CREATE OR REPLACE FUNCTION public.heartbeat_room_call_participant(
  p_call_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.room_call_participants
  SET last_seen_at = now()
  WHERE call_id = p_call_id
    AND user_id = v_user_id
    AND left_at IS NULL;
END;
$$;

-- 4.6 Leave room call (auto-ends when last participant leaves)
CREATE OR REPLACE FUNCTION public.leave_room_call(
  p_call_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_active_count INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.room_call_participants
  SET left_at = now()
  WHERE call_id = p_call_id
    AND user_id = v_user_id
    AND left_at IS NULL;

  SELECT count(*) INTO v_active_count
  FROM public.room_call_participants
  WHERE call_id = p_call_id
    AND left_at IS NULL;

  IF v_active_count = 0 THEN
    UPDATE public.room_calls
    SET status = 'ended',
        ended_at = now()
    WHERE id = p_call_id
      AND status = 'active';
  END IF;

  RETURN jsonb_build_object('success', true, 'remaining', v_active_count);
END;
$$;

-- 4.7 End room call for everyone (starter or group admin/mod)
CREATE OR REPLACE FUNCTION public.end_room_call(
  p_call_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_rc RECORD;
  v_is_admin_or_mod BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_rc FROM public.room_calls WHERE id = p_call_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = v_rc.group_id
      AND gm.user_id = v_user_id
      AND gm.status = 'active'
      AND gm.role IN ('admin', 'mod')
  ) INTO v_is_admin_or_mod;

  IF v_rc.started_by <> v_user_id AND NOT v_is_admin_or_mod THEN
    RAISE EXCEPTION 'Only the call host or a group admin/mod can end this call for everyone.';
  END IF;

  UPDATE public.room_call_participants
  SET left_at = now()
  WHERE call_id = p_call_id
    AND left_at IS NULL;

  UPDATE public.room_calls
  SET status = 'ended',
      ended_at = now()
  WHERE id = p_call_id
    AND status = 'active';

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 5. Enable Realtime replication (idempotent)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_calls'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.room_calls;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_call_participants'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.room_call_participants;
    END IF;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.can_access_room_call_scope(TEXT, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.build_room_call_json(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_room_call(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_room_call(TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_room_call(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_room_call_participant_state(UUID, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_room_call_participant(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_room_call(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_room_call(UUID) TO authenticated;
