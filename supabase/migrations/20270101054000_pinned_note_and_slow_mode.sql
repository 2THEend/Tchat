-- ==============================================================================
-- Tchat: Inline Pinned Note & Slow Mode for Groups and Circles
-- Migration: 20270101054000_pinned_note_and_slow_mode.sql
-- Description:
--   1. Adds pinned_note, pinned_note_updated_at, pinned_note_by, slow_mode_seconds
--      to public.groups and public.circles.
--   2. Adds get_room_settings, update_group_room_settings, and
--      update_circle_room_settings RPCs.
--   3. Enforces slow_mode_seconds server-side in send_group_message and
--      send_circle_message (admins/mods and system messages exempt).
-- ==============================================================================

-- 1. Columns on public.groups
ALTER TABLE public.groups
  ADD COLUMN IF NOT EXISTS pinned_note TEXT NULL,
  ADD COLUMN IF NOT EXISTS pinned_note_updated_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS pinned_note_by UUID NULL REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slow_mode_seconds INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_pinned_note_len_check;
ALTER TABLE public.groups ADD CONSTRAINT groups_pinned_note_len_check
  CHECK (pinned_note IS NULL OR char_length(pinned_note) <= 280);

ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_slow_mode_check;
ALTER TABLE public.groups ADD CONSTRAINT groups_slow_mode_check
  CHECK (slow_mode_seconds IN (0, 10, 30, 60, 300));

-- 2. Columns on public.circles
ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS pinned_note TEXT NULL,
  ADD COLUMN IF NOT EXISTS pinned_note_updated_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS pinned_note_by UUID NULL REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slow_mode_seconds INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.circles DROP CONSTRAINT IF EXISTS circles_pinned_note_len_check;
ALTER TABLE public.circles ADD CONSTRAINT circles_pinned_note_len_check
  CHECK (pinned_note IS NULL OR char_length(pinned_note) <= 280);

ALTER TABLE public.circles DROP CONSTRAINT IF EXISTS circles_slow_mode_check;
ALTER TABLE public.circles ADD CONSTRAINT circles_slow_mode_check
  CHECK (slow_mode_seconds IN (0, 10, 30, 60, 300));

-- 3. RPC: get_room_settings
CREATE OR REPLACE FUNCTION public.get_room_settings(
  p_scope TEXT,
  p_id UUID
)
RETURNS TABLE (
  pinned_note TEXT,
  pinned_note_updated_at TIMESTAMPTZ,
  slow_mode_seconds INTEGER,
  cooldown_remaining_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_scope TEXT;
  v_note TEXT;
  v_note_at TIMESTAMPTZ;
  v_slow INTEGER := 0;
  v_last_sent TIMESTAMPTZ;
  v_elapsed NUMERIC;
  v_remaining INTEGER := 0;
  v_is_mod BOOLEAN := false;
  v_parent_group_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_scope := lower(trim(COALESCE(p_scope, '')));

  IF v_scope = 'group' THEN
    SELECT g.pinned_note, g.pinned_note_updated_at, COALESCE(g.slow_mode_seconds, 0)
    INTO v_note, v_note_at, v_slow
    FROM public.groups g
    WHERE g.id = p_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Group not found.';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.group_members mbr
      WHERE mbr.group_id = p_id AND mbr.user_id = v_user_id AND mbr.status = 'active'
    ) INTO v_is_mod; -- reuse temporarily for membership check

    IF NOT v_is_mod THEN
      RAISE EXCEPTION 'Not authorized to view group settings.';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.group_members mbr
      WHERE mbr.group_id = p_id AND mbr.user_id = v_user_id AND mbr.status = 'active' AND mbr.role IN ('admin', 'mod')
    ) INTO v_is_mod;

    IF v_slow > 0 AND NOT v_is_mod THEN
      SELECT MAX(gm.created_at) INTO v_last_sent
      FROM public.group_messages gm
      WHERE gm.group_id = p_id
        AND gm.sender_id = v_user_id
        AND gm.message_type <> 'system';
      IF v_last_sent IS NOT NULL THEN
        v_elapsed := EXTRACT(EPOCH FROM (now() - v_last_sent));
        v_remaining := GREATEST(0, CEIL(v_slow - v_elapsed)::INTEGER);
      END IF;
    END IF;

  ELSIF v_scope = 'circle' THEN
    SELECT ci.pinned_note, ci.pinned_note_updated_at, COALESCE(ci.slow_mode_seconds, 0), ci.group_id
    INTO v_note, v_note_at, v_slow, v_parent_group_id
    FROM public.circles ci
    WHERE ci.id = p_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Circle not found.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.group_members mbr
      WHERE mbr.group_id = v_parent_group_id AND mbr.user_id = v_user_id AND mbr.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Not authorized to view circle settings.';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.group_members mbr
      WHERE mbr.group_id = v_parent_group_id AND mbr.user_id = v_user_id AND mbr.status = 'active' AND mbr.role IN ('admin', 'mod')
    ) INTO v_is_mod;

    IF v_slow > 0 AND NOT v_is_mod THEN
      SELECT MAX(cm.created_at) INTO v_last_sent
      FROM public.circle_messages cm
      WHERE cm.circle_id = p_id
        AND cm.sender_id = v_user_id
        AND cm.message_type <> 'system';
      IF v_last_sent IS NOT NULL THEN
        v_elapsed := EXTRACT(EPOCH FROM (now() - v_last_sent));
        v_remaining := GREATEST(0, CEIL(v_slow - v_elapsed)::INTEGER);
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid scope.';
  END IF;

  RETURN QUERY SELECT v_note, v_note_at, v_slow, v_remaining;
END;
$$;

REVOKE ALL ON FUNCTION public.get_room_settings(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_room_settings(TEXT, UUID) TO authenticated;

-- 4. RPC: update_group_room_settings
CREATE OR REPLACE FUNCTION public.update_group_room_settings(
  p_group_id UUID,
  p_pinned_note TEXT DEFAULT NULL,
  p_update_note BOOLEAN DEFAULT false,
  p_slow_mode_seconds INTEGER DEFAULT NULL
)
RETURNS TABLE (
  pinned_note TEXT,
  pinned_note_updated_at TIMESTAMPTZ,
  slow_mode_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_clean_note TEXT;
  v_g public.groups;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members mbr
    WHERE mbr.group_id = p_group_id
      AND mbr.user_id = v_user_id
      AND mbr.status = 'active'
      AND mbr.role IN ('admin', 'mod')
  ) THEN
    RAISE EXCEPTION 'Only group admins and moderators can update these settings.';
  END IF;

  IF p_slow_mode_seconds IS NOT NULL AND p_slow_mode_seconds NOT IN (0, 10, 30, 60, 300) THEN
    RAISE EXCEPTION 'Invalid slow mode interval.';
  END IF;

  IF p_update_note THEN
    v_clean_note := NULLIF(trim(COALESCE(p_pinned_note, '')), '');
    IF v_clean_note IS NOT NULL AND char_length(v_clean_note) > 280 THEN
      RAISE EXCEPTION 'Pinned note cannot exceed 280 characters.';
    END IF;
  END IF;

  UPDATE public.groups g
  SET
    pinned_note = CASE WHEN p_update_note THEN v_clean_note ELSE g.pinned_note END,
    pinned_note_updated_at = CASE WHEN p_update_note THEN now() ELSE g.pinned_note_updated_at END,
    pinned_note_by = CASE WHEN p_update_note THEN (CASE WHEN v_clean_note IS NULL THEN NULL ELSE v_user_id END) ELSE g.pinned_note_by END,
    slow_mode_seconds = COALESCE(p_slow_mode_seconds, g.slow_mode_seconds),
    updated_at = now()
  WHERE g.id = p_group_id
  RETURNING * INTO v_g;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Group not found.';
  END IF;

  RETURN QUERY SELECT v_g.pinned_note, v_g.pinned_note_updated_at, v_g.slow_mode_seconds;
END;
$$;

REVOKE ALL ON FUNCTION public.update_group_room_settings(UUID, TEXT, BOOLEAN, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_group_room_settings(UUID, TEXT, BOOLEAN, INTEGER) TO authenticated;

-- 5. RPC: update_circle_room_settings
CREATE OR REPLACE FUNCTION public.update_circle_room_settings(
  p_circle_id UUID,
  p_pinned_note TEXT DEFAULT NULL,
  p_update_note BOOLEAN DEFAULT false,
  p_slow_mode_seconds INTEGER DEFAULT NULL
)
RETURNS TABLE (
  pinned_note TEXT,
  pinned_note_updated_at TIMESTAMPTZ,
  slow_mode_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_clean_note TEXT;
  v_ci public.circles;
  v_can_edit BOOLEAN := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_ci FROM public.circles WHERE id = p_circle_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Circle not found.';
  END IF;

  v_can_edit := (v_ci.created_by = v_user_id) OR EXISTS (
    SELECT 1 FROM public.group_members mbr
    WHERE mbr.group_id = v_ci.group_id
      AND mbr.user_id = v_user_id
      AND mbr.status = 'active'
      AND mbr.role IN ('admin', 'mod')
  );

  IF NOT v_can_edit THEN
    RAISE EXCEPTION 'Only the circle host or group moderators can update these settings.';
  END IF;

  IF p_slow_mode_seconds IS NOT NULL AND p_slow_mode_seconds NOT IN (0, 10, 30, 60, 300) THEN
    RAISE EXCEPTION 'Invalid slow mode interval.';
  END IF;

  IF p_update_note THEN
    v_clean_note := NULLIF(trim(COALESCE(p_pinned_note, '')), '');
    IF v_clean_note IS NOT NULL AND char_length(v_clean_note) > 280 THEN
      RAISE EXCEPTION 'Pinned note cannot exceed 280 characters.';
    END IF;
  END IF;

  UPDATE public.circles ci
  SET
    pinned_note = CASE WHEN p_update_note THEN v_clean_note ELSE ci.pinned_note END,
    pinned_note_updated_at = CASE WHEN p_update_note THEN now() ELSE ci.pinned_note_updated_at END,
    pinned_note_by = CASE WHEN p_update_note THEN (CASE WHEN v_clean_note IS NULL THEN NULL ELSE v_user_id END) ELSE ci.pinned_note_by END,
    slow_mode_seconds = COALESCE(p_slow_mode_seconds, ci.slow_mode_seconds)
  WHERE ci.id = p_circle_id
  RETURNING * INTO v_ci;

  RETURN QUERY SELECT v_ci.pinned_note, v_ci.pinned_note_updated_at, v_ci.slow_mode_seconds;
END;
$$;

REVOKE ALL ON FUNCTION public.update_circle_room_settings(UUID, TEXT, BOOLEAN, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_circle_room_settings(UUID, TEXT, BOOLEAN, INTEGER) TO authenticated;

-- 6. Enforce slow mode in send_group_message (admins/mods & system exempt)
CREATE OR REPLACE FUNCTION public.send_group_message(
  p_group_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text'::text,
  p_media_asset_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_caller_id UUID;
  v_group public.groups;
  v_member RECORD;
  v_clean_content TEXT;
  v_msg_id UUID;
  v_seq BIGINT;
  v_created_at TIMESTAMPTZ;
  v_sender_profile RECORD;
  v_media RECORD;
  v_result JSONB;
  v_last_sent TIMESTAMPTZ;
  v_wait_secs INTEGER;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_group := public.sync_group_lifecycle(p_group_id);

  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  IF v_group.expires_at <= now() OR v_group.lifecycle_status = 'read_only' THEN
    RAISE EXCEPTION 'Group has expired and cannot accept new messages';
  END IF;

  IF v_group.lifecycle_status <> 'active' THEN
    RAISE EXCEPTION 'Group is not active (status: %)', v_group.lifecycle_status;
  END IF;

  SELECT * INTO v_member
  FROM public.group_members
  WHERE group_id = p_group_id AND user_id = v_caller_id AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authorized: You are not an active member of this group';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_bans gb
    WHERE gb.group_id = p_group_id AND gb.user_id = v_caller_id
  ) THEN
    RAISE EXCEPTION 'User is banned from this group';
  END IF;

  -- Slow mode enforcement for non-moderators
  IF p_message_type <> 'system' AND v_member.role NOT IN ('admin', 'mod') AND COALESCE(v_group.slow_mode_seconds, 0) > 0 THEN
    SELECT MAX(gm.created_at) INTO v_last_sent
    FROM public.group_messages gm
    WHERE gm.group_id = p_group_id
      AND gm.sender_id = v_caller_id
      AND gm.message_type <> 'system';
    IF v_last_sent IS NOT NULL THEN
      v_wait_secs := CEIL(v_group.slow_mode_seconds - EXTRACT(EPOCH FROM (now() - v_last_sent)))::INTEGER;
      IF v_wait_secs > 0 THEN
        RAISE EXCEPTION 'Slow mode is on. Wait %s before sending again.', v_wait_secs;
      END IF;
    END IF;
  END IF;

  IF p_message_type = 'text' THEN
    v_clean_content := trim(p_content);
    IF v_clean_content IS NULL OR char_length(v_clean_content) < 1 THEN
      RAISE EXCEPTION 'Message content cannot be empty';
    END IF;
    IF char_length(p_content) > 2000 THEN
      RAISE EXCEPTION 'Message content exceeds maximum length of 2000 characters';
    END IF;
  ELSIF p_message_type = 'media' THEN
    IF p_media_asset_id IS NULL AND (p_content IS NULL OR trim(p_content) = '') THEN
      RAISE EXCEPTION 'Media message must have a media asset or content';
    END IF;
    v_clean_content := trim(COALESCE(p_content, ''));

    IF p_media_asset_id IS NOT NULL THEN
      SELECT * INTO v_media
      FROM public.media_assets
      WHERE id = p_media_asset_id AND group_id = p_group_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Media asset not found or does not belong to this group';
      END IF;

      IF v_media.uploader_id <> v_caller_id THEN
        RAISE EXCEPTION 'You are not authorized to send this media asset';
      END IF;

      IF v_media.expires_at <= now() THEN
        RAISE EXCEPTION 'Media asset has expired and cannot be sent';
      END IF;
    END IF;
  ELSIF p_message_type = 'system' THEN
    IF v_member.role NOT IN ('admin', 'mod') THEN
      RAISE EXCEPTION 'Only group admins or moderators can send system messages';
    END IF;
    v_clean_content := trim(p_content);
    IF v_clean_content IS NULL OR char_length(v_clean_content) < 1 THEN
      RAISE EXCEPTION 'System message content cannot be empty';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported message type: %', p_message_type;
  END IF;

  INSERT INTO public.group_messages (
    group_id, sender_id, message_type, content, media_asset_id, created_at
  ) VALUES (
    p_group_id, v_caller_id, p_message_type, v_clean_content, p_media_asset_id, now()
  )
  RETURNING id, sequence_number, created_at INTO v_msg_id, v_seq, v_created_at;

  UPDATE public.group_members
  SET last_read_message_id = v_msg_id, last_read_at = v_created_at
  WHERE group_id = p_group_id AND user_id = v_caller_id AND status = 'active';

  SELECT id, username, display_name, avatar_url INTO v_sender_profile
  FROM public.profiles
  WHERE id = v_caller_id;

  SELECT jsonb_build_object(
    'id', gm.id,
    'group_id', gm.group_id,
    'sender_id', gm.sender_id,
    'message_type', gm.message_type,
    'content', gm.content,
    'media_asset_id', gm.media_asset_id,
    'sequence_number', gm.sequence_number,
    'created_at', gm.created_at,
    'sender', jsonb_build_object(
      'id', v_sender_profile.id,
      'username', v_sender_profile.username,
      'display_name', v_sender_profile.display_name,
      'avatar_url', v_sender_profile.avatar_url,
      'role', v_member.role
    ),
    'sender_username', v_sender_profile.username,
    'sender_display_name', v_sender_profile.display_name,
    'sender_avatar_url', v_sender_profile.avatar_url,
    'sender_role', v_member.role,
    'media', CASE WHEN ma.id IS NOT NULL THEN jsonb_build_object(
      'id', ma.id,
      'storage_path', ma.storage_path,
      'media_type', ma.media_type,
      'mime_type', ma.mime_type,
      'file_size_bytes', ma.file_size_bytes,
      'original_filename', ma.original_filename,
      'allow_recipient_save', ma.allow_recipient_save,
      'is_saved', ma.is_saved,
      'expires_at', ma.expires_at,
      'is_expired', (ma.expires_at <= now() AND NOT ma.is_saved)
    ) ELSE NULL END
  ) INTO v_result
  FROM public.group_messages gm
  LEFT JOIN public.media_assets ma ON ma.id = gm.media_asset_id
  WHERE gm.id = v_msg_id;

  RETURN v_result;
END;
$function$;

-- 7. Enforce slow mode in send_circle_message (parent group admins/mods & system exempt)
CREATE OR REPLACE FUNCTION public.send_circle_message(
  p_circle_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text'::text,
  p_media_asset_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_caller_id UUID;
  v_circle public.circles;
  v_group public.groups;
  v_clean_content TEXT;
  v_msg_id UUID;
  v_seq BIGINT;
  v_created_at TIMESTAMPTZ;
  v_sender_profile RECORD;
  v_media public.media_assets;
  v_result JSONB;
  v_is_mod BOOLEAN := false;
  v_last_sent TIMESTAMPTZ;
  v_wait_secs INTEGER;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_circle FROM public.circles WHERE id = p_circle_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Circle not found';
  END IF;

  IF v_circle.lifecycle_status <> 'active' OR v_circle.expires_at <= now() OR v_circle.ended_at IS NOT NULL THEN
    RAISE EXCEPTION 'Circle is not active or has expired';
  END IF;

  SELECT * INTO v_group FROM public.groups WHERE id = v_circle.group_id;
  IF v_group.lifecycle_status <> 'active' OR v_group.expires_at <= now() THEN
    RAISE EXCEPTION 'Parent group is not active or has expired';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.circle_members
    WHERE circle_id = p_circle_id AND user_id = v_caller_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Not authorized: You are not an active member of this circle';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_bans
    WHERE group_id = v_circle.group_id AND user_id = v_caller_id
  ) THEN
    RAISE EXCEPTION 'User is banned from this group';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = v_circle.group_id AND user_id = v_caller_id AND status = 'active' AND role IN ('admin', 'mod')
  ) INTO v_is_mod;

  IF p_message_type <> 'system' AND NOT v_is_mod AND COALESCE(v_circle.slow_mode_seconds, 0) > 0 THEN
    SELECT MAX(cm.created_at) INTO v_last_sent
    FROM public.circle_messages cm
    WHERE cm.circle_id = p_circle_id
      AND cm.sender_id = v_caller_id
      AND cm.message_type <> 'system';
    IF v_last_sent IS NOT NULL THEN
      v_wait_secs := CEIL(v_circle.slow_mode_seconds - EXTRACT(EPOCH FROM (now() - v_last_sent)))::INTEGER;
      IF v_wait_secs > 0 THEN
        RAISE EXCEPTION 'Slow mode is on. Wait %s before sending again.', v_wait_secs;
      END IF;
    END IF;
  END IF;

  IF p_message_type = 'text' THEN
    v_clean_content := trim(p_content);
    IF v_clean_content IS NULL OR char_length(v_clean_content) < 1 THEN
      RAISE EXCEPTION 'Message content cannot be empty';
    END IF;
    IF char_length(p_content) > 2000 THEN
      RAISE EXCEPTION 'Message content exceeds maximum length of 2000 characters';
    END IF;
  ELSIF p_message_type = 'media' THEN
    IF p_media_asset_id IS NULL AND (p_content IS NULL OR trim(p_content) = '') THEN
      RAISE EXCEPTION 'Media message must have a media asset or content';
    END IF;
    v_clean_content := trim(COALESCE(p_content, ''));
    IF p_media_asset_id IS NOT NULL THEN
      SELECT * INTO v_media FROM public.media_assets WHERE id = p_media_asset_id AND circle_id = p_circle_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Media asset not found or does not belong to this circle';
      END IF;
    END IF;
  ELSIF p_message_type = 'system' THEN
    v_clean_content := trim(p_content);
    IF v_clean_content IS NULL OR char_length(v_clean_content) < 1 THEN
      RAISE EXCEPTION 'System message content cannot be empty';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported message type: %', p_message_type;
  END IF;

  INSERT INTO public.circle_messages (
    circle_id, sender_id, message_type, content, media_asset_id
  ) VALUES (
    p_circle_id, v_caller_id, p_message_type, v_clean_content, p_media_asset_id
  )
  RETURNING id, sequence_number, created_at INTO v_msg_id, v_seq, v_created_at;

  SELECT username, display_name, avatar_url INTO v_sender_profile
  FROM public.profiles
  WHERE id = v_caller_id;

  SELECT jsonb_build_object(
    'id', v_msg_id,
    'circle_id', p_circle_id,
    'sender_id', v_caller_id,
    'message_type', p_message_type,
    'content', v_clean_content,
    'media_asset_id', p_media_asset_id,
    'sequence_number', v_seq,
    'created_at', v_created_at,
    'sender_username', v_sender_profile.username,
    'sender_display_name', v_sender_profile.display_name,
    'sender_avatar_url', v_sender_profile.avatar_url,
    'media', CASE WHEN p_media_asset_id IS NOT NULL AND v_media.id IS NOT NULL THEN jsonb_build_object(
      'id', v_media.id,
      'storage_path', v_media.storage_path,
      'media_type', v_media.media_type,
      'mime_type', v_media.mime_type,
      'file_size_bytes', v_media.file_size_bytes,
      'original_filename', v_media.original_filename,
      'allow_recipient_save', v_media.allow_recipient_save,
      'is_saved', v_media.is_saved,
      'expires_at', v_media.expires_at,
      'is_expired', (v_media.expires_at <= now() AND NOT v_media.is_saved)
    ) ELSE NULL END
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
