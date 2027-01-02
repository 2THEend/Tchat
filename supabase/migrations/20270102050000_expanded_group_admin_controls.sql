-- ==============================================================================
-- Tchat: Expanded Group Admin Controls
-- Migration: 20270102050000_expanded_group_admin_controls.sql
-- Description: Lets group admins edit name, reason, cover photo, visibility,
--              and access settings after creation. Adds member mute support
--              enforced in send_group_message and a banned-users list RPC.
-- ==============================================================================

-- 1. Add muted_until column to group_members
ALTER TABLE public.group_members
  ADD COLUMN IF NOT EXISTS muted_until TIMESTAMPTZ NULL;

-- 2. RPC: Edit Group Details (Admin only)
CREATE OR REPLACE FUNCTION public.update_group_details(
  p_group_id UUID,
  p_name TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL,
  p_cover_url TEXT DEFAULT NULL,
  p_clear_cover BOOLEAN DEFAULT false,
  p_visibility TEXT DEFAULT NULL,
  p_access_mode TEXT DEFAULT NULL,
  p_joining_question TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_group public.groups;
  v_role TEXT;
  v_new_name TEXT;
  v_new_reason TEXT;
  v_new_cover TEXT;
  v_new_visibility TEXT;
  v_new_access_mode TEXT;
  v_new_question TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_group := public.sync_group_lifecycle(p_group_id);
  IF v_group.id IS NULL OR v_group.lifecycle_status <> 'active' THEN
    RAISE EXCEPTION 'Only active groups can be edited.';
  END IF;

  SELECT role INTO v_role
  FROM public.group_members
  WHERE group_id = p_group_id
    AND user_id = v_caller_id
    AND status = 'active';

  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only the group admin can edit group settings.';
  END IF;

  v_new_name := COALESCE(NULLIF(trim(COALESCE(p_name, '')), ''), v_group.name);
  IF char_length(v_new_name) < 2 OR char_length(v_new_name) > 50 THEN
    RAISE EXCEPTION 'Group name must be between 2 and 50 characters.';
  END IF;

  IF p_reason IS NOT NULL THEN
    v_new_reason := trim(p_reason);
    IF char_length(v_new_reason) < 2 OR char_length(v_new_reason) > 200 THEN
      RAISE EXCEPTION 'Group purpose must be between 2 and 200 characters.';
    END IF;
  ELSE
    v_new_reason := v_group.reason;
  END IF;

  IF p_clear_cover THEN
    v_new_cover := NULL;
  ELSIF p_cover_url IS NOT NULL THEN
    v_new_cover := NULLIF(trim(p_cover_url), '');
  ELSE
    v_new_cover := v_group.cover_url;
  END IF;

  v_new_visibility := COALESCE(p_visibility, v_group.visibility);
  IF v_new_visibility NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'Invalid visibility option.';
  END IF;

  v_new_access_mode := COALESCE(p_access_mode, v_group.access_mode);
  IF v_new_access_mode NOT IN ('open', 'request', 'question') THEN
    RAISE EXCEPTION 'Invalid access mode.';
  END IF;

  IF v_new_access_mode = 'question' THEN
    v_new_question := NULLIF(trim(COALESCE(p_joining_question, v_group.joining_question, '')), '');
    IF v_new_question IS NULL OR char_length(v_new_question) < 5 THEN
      RAISE EXCEPTION 'Add a short joining question (at least 5 characters).';
    END IF;
  ELSE
    v_new_question := NULL;
  END IF;

  UPDATE public.groups
  SET name = v_new_name,
      reason = v_new_reason,
      cover_url = v_new_cover,
      visibility = v_new_visibility,
      access_mode = v_new_access_mode,
      joining_question = v_new_question,
      updated_at = now()
  WHERE id = p_group_id;

  RETURN jsonb_build_object(
    'id', p_group_id,
    'name', v_new_name,
    'reason', v_new_reason,
    'cover_url', v_new_cover,
    'visibility', v_new_visibility,
    'access_mode', v_new_access_mode,
    'joining_question', v_new_question
  );
END;
$$;

-- 3. RPC: Mute or Unmute a Group Member (Admin/Mod)
CREATE OR REPLACE FUNCTION public.mute_group_member(
  p_group_id UUID,
  p_target_user_id UUID,
  p_duration_minutes INT DEFAULT 60
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_role TEXT;
  v_target_role TEXT;
  v_muted_until TIMESTAMPTZ := NULL;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_target_user_id = v_caller_id THEN
    RAISE EXCEPTION 'You cannot mute yourself.';
  END IF;

  SELECT role INTO v_caller_role
  FROM public.group_members
  WHERE group_id = p_group_id AND user_id = v_caller_id AND status = 'active';

  IF v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only admins or moderators can mute members.';
  END IF;

  SELECT role INTO v_target_role
  FROM public.group_members
  WHERE group_id = p_group_id AND user_id = p_target_user_id AND status = 'active';

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'Member is not active in this group.';
  END IF;

  IF v_target_role = 'admin' THEN
    RAISE EXCEPTION 'The group admin cannot be muted.';
  END IF;

  IF v_caller_role = 'mod' AND v_target_role = 'mod' THEN
    RAISE EXCEPTION 'Moderators cannot mute other moderators.';
  END IF;

  IF COALESCE(p_duration_minutes, 0) > 0 THEN
    v_muted_until := now() + make_interval(mins => LEAST(p_duration_minutes, 10080)); -- up to 7 days
  ELSE
    v_muted_until := NULL;
  END IF;

  UPDATE public.group_members
  SET muted_until = v_muted_until,
      updated_at = now()
  WHERE group_id = p_group_id
    AND user_id = p_target_user_id
    AND status = 'active';

  RETURN jsonb_build_object(
    'success', true,
    'user_id', p_target_user_id,
    'muted_until', v_muted_until
  );
END;
$$;

-- 4. RPC: Get active mutes map for a group
CREATE OR REPLACE FUNCTION public.get_group_member_mutes(
  p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_result JSONB;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_caller_id AND status = 'active'
  ) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('user_id', gm.user_id, 'muted_until', gm.muted_until)
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.group_members gm
  WHERE gm.group_id = p_group_id
    AND gm.status = 'active'
    AND gm.muted_until IS NOT NULL
    AND gm.muted_until > now();

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- 5. RPC: List Banned Users for Admin/Mod
CREATE OR REPLACE FUNCTION public.list_group_bans(
  p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_role TEXT;
  v_result JSONB;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role INTO v_caller_role
  FROM public.group_members
  WHERE group_id = p_group_id AND user_id = v_caller_id AND status = 'active';

  IF v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only admins or moderators can view banned users.';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'user_id', gb.user_id,
        'username', COALESCE(pr.username, ''),
        'display_name', pr.display_name,
        'avatar_url', pr.avatar_url,
        'reason', gb.reason,
        'created_at', gb.created_at
      )
      ORDER BY gb.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.group_bans gb
  LEFT JOIN public.profiles pr ON pr.id = gb.user_id
  WHERE gb.group_id = p_group_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- 6. Enforce muted_until in send_group_message
CREATE OR REPLACE FUNCTION public.send_group_message(
  p_group_id uuid,
  p_content text,
  p_message_type text DEFAULT 'text'::text,
  p_media_asset_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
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

  -- Mute enforcement for non-moderators
  IF p_message_type <> 'system'
     AND v_member.role NOT IN ('admin', 'mod')
     AND v_member.muted_until IS NOT NULL
     AND v_member.muted_until > now() THEN
    RAISE EXCEPTION 'You are muted in this group until %.', to_char(v_member.muted_until AT TIME ZONE 'UTC', 'HH24:MI UTC');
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

GRANT EXECUTE ON FUNCTION public.update_group_details(UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mute_group_member(UUID, UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_member_mutes(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_group_bans(UUID) TO authenticated;
