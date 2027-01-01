-- ==============================================================================
-- Tchat: Message Delete / Unsend Migration
-- Migration: 20270101051000_message_delete.sql
-- Description:
--   1. Sets REPLICA IDENTITY FULL on messages, group_messages, circle_messages,
--      and message_reactions so filtered Realtime DELETE events broadcast cleanly.
--   2. Ensures circle_messages is registered in supabase_realtime publication.
--   3. Creates public.delete_chat_message RPC for DMs, Groups, and Circles:
--      - DMs: sender only; updates conversation preview/last_sender/last_activity_at.
--      - Groups: sender or active admin/mod (non-system messages only).
--      - Circles: sender or active parent-group admin/mod (non-system messages only).
--      - Removes orphaned media_assets rows and returns storage path for cleanup.
-- ==============================================================================

-- 1. Ensure filtered Realtime DELETE events include full row columns
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.group_messages REPLICA IDENTITY FULL;
ALTER TABLE public.circle_messages REPLICA IDENTITY FULL;
ALTER TABLE public.message_reactions REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_messages;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

-- 2. RPC: delete_chat_message
CREATE OR REPLACE FUNCTION public.delete_chat_message(
  p_scope TEXT,
  p_container_id UUID,
  p_message_id UUID
)
RETURNS TABLE (
  deleted BOOLEAN,
  media_storage_path TEXT,
  last_message_preview TEXT,
  last_sender_id UUID,
  last_activity_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_scope TEXT;
  v_sender_id UUID;
  v_message_type TEXT;
  v_media_asset_id UUID;
  v_storage_path TEXT := NULL;
  v_is_mod BOOLEAN := false;
  v_parent_group_id UUID;
  v_prev_msg RECORD;
  v_preview TEXT := NULL;
  v_next_sender UUID := NULL;
  v_next_activity TIMESTAMPTZ := NULL;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_scope := lower(trim(COALESCE(p_scope, '')));
  IF v_scope NOT IN ('dm', 'group', 'circle') THEN
    RAISE EXCEPTION 'Invalid scope.';
  END IF;

  IF v_scope = 'dm' THEN
    SELECT m.sender_id, m.message_type, m.media_asset_id
    INTO v_sender_id, v_message_type, v_media_asset_id
    FROM public.messages m
    JOIN public.conversations c ON c.id = m.conversation_id
    WHERE m.id = p_message_id
      AND m.conversation_id = p_container_id
      AND (c.user_a_id = v_user_id OR c.user_b_id = v_user_id);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Message not found.';
    END IF;

    IF v_sender_id <> v_user_id THEN
      RAISE EXCEPTION 'You can only unsend your own messages.';
    END IF;

    DELETE FROM public.messages
    WHERE id = p_message_id
      AND conversation_id = p_container_id;

    -- Recompute latest conversation preview from remaining messages
    SELECT
      m.content,
      m.message_type,
      m.sender_id,
      m.created_at,
      ma.media_type
    INTO v_prev_msg
    FROM public.messages m
    LEFT JOIN public.media_assets ma ON ma.id = m.media_asset_id
    WHERE m.conversation_id = p_container_id
    ORDER BY m.sequence_number DESC, m.created_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_next_sender := v_prev_msg.sender_id;
      v_next_activity := v_prev_msg.created_at;
      IF v_prev_msg.content IS NOT NULL AND char_length(trim(v_prev_msg.content)) > 0 THEN
        v_preview := left(v_prev_msg.content, 160);
      ELSIF v_prev_msg.message_type = 'media' THEN
        v_preview := CASE v_prev_msg.media_type
          WHEN 'image' THEN 'Sent a photo'
          WHEN 'video' THEN 'Sent a video'
          WHEN 'audio' THEN 'Sent a voice note'
          ELSE 'Sent an attachment'
        END;
      END IF;
    END IF;

    UPDATE public.conversations c
    SET
      last_message_preview = v_preview,
      last_sender_id = v_next_sender,
      last_activity_at = COALESCE(v_next_activity, c.last_activity_at),
      updated_at = now()
    WHERE c.id = p_container_id;

  ELSIF v_scope = 'group' THEN
    SELECT gm.sender_id, gm.message_type, gm.media_asset_id
    INTO v_sender_id, v_message_type, v_media_asset_id
    FROM public.group_messages gm
    WHERE gm.id = p_message_id
      AND gm.group_id = p_container_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Message not found.';
    END IF;

    IF v_message_type = 'system' THEN
      RAISE EXCEPTION 'System messages cannot be deleted.';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.group_members mbr
      WHERE mbr.group_id = p_container_id
        AND mbr.user_id = v_user_id
        AND mbr.status = 'active'
        AND mbr.role IN ('admin', 'mod')
    ) INTO v_is_mod;

    IF NOT v_is_mod THEN
      IF v_sender_id <> v_user_id THEN
        RAISE EXCEPTION 'You can only unsend your own messages.';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM public.group_members mbr
        WHERE mbr.group_id = p_container_id
          AND mbr.user_id = v_user_id
          AND mbr.status = 'active'
      ) THEN
        RAISE EXCEPTION 'You are no longer a member of this group.';
      END IF;
    END IF;

    DELETE FROM public.group_messages
    WHERE id = p_message_id
      AND group_id = p_container_id;

  ELSIF v_scope = 'circle' THEN
    SELECT cm.sender_id, cm.message_type, cm.media_asset_id, ci.group_id
    INTO v_sender_id, v_message_type, v_media_asset_id, v_parent_group_id
    FROM public.circle_messages cm
    JOIN public.circles ci ON ci.id = cm.circle_id
    WHERE cm.id = p_message_id
      AND cm.circle_id = p_container_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Message not found.';
    END IF;

    IF v_message_type = 'system' THEN
      RAISE EXCEPTION 'System messages cannot be deleted.';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.group_members mbr
      WHERE mbr.group_id = v_parent_group_id
        AND mbr.user_id = v_user_id
        AND mbr.status = 'active'
        AND mbr.role IN ('admin', 'mod')
    ) INTO v_is_mod;

    IF NOT v_is_mod THEN
      IF v_sender_id <> v_user_id THEN
        RAISE EXCEPTION 'You can only unsend your own messages.';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM public.circle_members cmbr
        WHERE cmbr.circle_id = p_container_id
          AND cmbr.user_id = v_user_id
          AND cmbr.status = 'active'
      ) THEN
        RAISE EXCEPTION 'You are no longer a member of this circle.';
      END IF;
    END IF;

    DELETE FROM public.circle_messages
    WHERE id = p_message_id
      AND circle_id = p_container_id;
  END IF;

  -- Remove orphaned media_assets row if no message still references it
  IF v_media_asset_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.messages WHERE media_asset_id = v_media_asset_id)
      AND NOT EXISTS (SELECT 1 FROM public.group_messages WHERE media_asset_id = v_media_asset_id)
      AND NOT EXISTS (SELECT 1 FROM public.circle_messages WHERE media_asset_id = v_media_asset_id)
    THEN
      DELETE FROM public.media_assets
      WHERE id = v_media_asset_id
      RETURNING storage_path INTO v_storage_path;
    END IF;
  END IF;

  RETURN QUERY SELECT true, v_storage_path, v_preview, v_next_sender, v_next_activity;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_chat_message(TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_chat_message(TEXT, UUID, UUID) TO authenticated;
