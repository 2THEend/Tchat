-- #16: Asymmetric Read Receipts with Mutual Disclosure
-- Adds profiles.read_receipts_enabled (default true), extends privacy RPC,
-- and enforces mutual visibility server-side in get_conversation_messages.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS read_receipts_enabled BOOLEAN NOT NULL DEFAULT true;

-- Replace 2-arg update_own_privacy_settings with backwards-compatible 3-arg version
DROP FUNCTION IF EXISTS public.update_own_privacy_settings(boolean, boolean);

CREATE OR REPLACE FUNCTION public.update_own_privacy_settings(
  p_is_searchable boolean DEFAULT NULL,
  p_allow_connection_requests boolean DEFAULT NULL,
  p_read_receipts_enabled boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user_id UUID;
  v_result JSONB;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = v_user_id AND status = 'active') THEN
    RAISE EXCEPTION 'Account is not active or does not exist.';
  END IF;

  UPDATE public.profiles
  SET
    is_searchable = COALESCE(p_is_searchable, is_searchable),
    allow_connection_requests = COALESCE(p_allow_connection_requests, allow_connection_requests),
    read_receipts_enabled = COALESCE(p_read_receipts_enabled, read_receipts_enabled),
    updated_at = now()
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  SELECT jsonb_build_object(
    'id', id,
    'username', username,
    'normalized_username', normalized_username,
    'display_name', display_name,
    'avatar_url', avatar_url,
    'bio', bio,
    'is_searchable', is_searchable,
    'allow_connection_requests', allow_connection_requests,
    'read_receipts_enabled', read_receipts_enabled,
    'created_at', created_at,
    'updated_at', updated_at
  ) INTO v_result
  FROM public.profiles
  WHERE id = v_user_id;

  RETURN v_result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.update_own_privacy_settings(boolean, boolean, boolean) TO authenticated;

-- Helper RPC to check whether mutual read receipts are visible in a 1:1 conversation
CREATE OR REPLACE FUNCTION public.get_conversation_read_receipts_visible(
  p_conversation_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_caller_id uuid := auth.uid();
  v_conv record;
  v_other_id uuid;
  v_my_rr boolean := true;
  v_other_rr boolean := true;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_conv
  FROM public.conversations
  WHERE id = p_conversation_id;

  IF NOT FOUND OR (v_conv.user_a_id <> v_caller_id AND v_conv.user_b_id <> v_caller_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  v_other_id := CASE WHEN v_conv.user_a_id = v_caller_id THEN v_conv.user_b_id ELSE v_conv.user_a_id END;

  SELECT COALESCE(read_receipts_enabled, true) INTO v_my_rr
  FROM public.profiles WHERE id = v_caller_id;

  SELECT COALESCE(read_receipts_enabled, true) INTO v_other_rr
  FROM public.profiles WHERE id = v_other_id;

  RETURN COALESCE(v_my_rr, true) AND COALESCE(v_other_rr, true);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_conversation_read_receipts_visible(uuid) TO authenticated;

-- Enforce mutual read-receipt disclosure server-side in get_conversation_messages.
-- Senders only see status='read' and read_at when BOTH participants enable read_receipts_enabled.
-- Incoming messages retain their true read state so unread counts and dividers still work accurately.
CREATE OR REPLACE FUNCTION public.get_conversation_messages(
  p_conversation_id uuid,
  p_limit integer DEFAULT 50,
  p_before_seq bigint DEFAULT NULL::bigint
)
RETURNS TABLE(
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  message_type text,
  content text,
  media_asset_id uuid,
  sequence_number bigint,
  status text,
  delivered_at timestamp with time zone,
  read_at timestamp with time zone,
  created_at timestamp with time zone,
  media jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  u uuid := auth.uid();
  c record;
  v_other_id uuid;
  v_my_rr boolean := true;
  v_other_rr boolean := true;
  v_show_outgoing_read boolean := true;
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO c FROM public.conversations AS conv WHERE conv.id = p_conversation_id;
  IF NOT FOUND OR (c.user_a_id <> u AND c.user_b_id <> u) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  v_other_id := CASE WHEN c.user_a_id = u THEN c.user_b_id ELSE c.user_a_id END;

  IF public.are_users_blocked(u, v_other_id) THEN
    RAISE EXCEPTION 'Access denied due to block';
  END IF;

  SELECT COALESCE(p.read_receipts_enabled, true) INTO v_my_rr FROM public.profiles p WHERE p.id = u;
  SELECT COALESCE(p.read_receipts_enabled, true) INTO v_other_rr FROM public.profiles p WHERE p.id = v_other_id;
  v_show_outgoing_read := COALESCE(v_my_rr, true) AND COALESCE(v_other_rr, true);

  RETURN QUERY
  SELECT
    m.id,
    m.conversation_id,
    m.sender_id,
    m.message_type,
    m.content,
    m.media_asset_id,
    m.sequence_number,
    CASE
      WHEN m.sender_id = u AND NOT v_show_outgoing_read AND m.status = 'read' THEN 'delivered'
      ELSE m.status
    END AS status,
    m.delivered_at,
    CASE
      WHEN m.sender_id = u AND NOT v_show_outgoing_read THEN NULL
      ELSE m.read_at
    END AS read_at,
    m.created_at,
    CASE
      WHEN a.id IS NULL THEN NULL
      ELSE jsonb_build_object(
        'id', a.id,
        'uploader_id', a.uploader_id,
        'storage_path', CASE WHEN a.is_saved OR a.expires_at > now() THEN a.storage_path ELSE NULL END,
        'media_type', a.media_type,
        'mime_type', a.mime_type,
        'file_size_bytes', a.file_size_bytes,
        'original_filename', a.original_filename,
        'allow_recipient_save', a.allow_recipient_save,
        'is_saved', a.is_saved,
        'saved_at', a.saved_at,
        'saved_by_id', a.saved_by_id,
        'expires_at', a.expires_at,
        'created_at', a.created_at,
        'is_expired', a.expires_at <= now() AND NOT a.is_saved
      )
    END
  FROM public.messages AS m
  LEFT JOIN public.media_assets AS a ON a.id = m.media_asset_id
  WHERE m.conversation_id = p_conversation_id
    AND (p_before_seq IS NULL OR m.sequence_number < p_before_seq)
  ORDER BY m.sequence_number ASC
  LIMIT LEAST(p_limit, 100);
END;
$function$;
