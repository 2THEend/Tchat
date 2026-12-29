-- ==============================================================================
-- Tchat: Profile Privacy Settings Migration
-- Migration: 20261229090000_profile_privacy_settings.sql
-- Description: Adds real, server-enforced discovery & connection-request privacy
--              toggles to public.profiles and updates related RPCs.
-- ==============================================================================

-- 1. Add Privacy Columns to public.profiles (safe & idempotent)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_searchable BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_connection_requests BOOLEAN NOT NULL DEFAULT true;

-- 2. Dedicated Atomic RPC for Privacy Settings (avoids overloading update_own_profile)
CREATE OR REPLACE FUNCTION public.update_own_privacy_settings(
  p_is_searchable BOOLEAN,
  p_allow_connection_requests BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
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
    'created_at', created_at,
    'updated_at', updated_at
  ) INTO v_result
  FROM public.profiles
  WHERE id = v_user_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.update_own_privacy_settings(BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_own_privacy_settings(BOOLEAN, BOOLEAN) TO authenticated;

-- 3. Update search_profiles to respect is_searchable and return allow_connection_requests
DROP FUNCTION IF EXISTS public.search_profiles(TEXT, INT);

CREATE FUNCTION public.search_profiles(
  p_query TEXT,
  p_limit INT DEFAULT 20
)
RETURNS TABLE (
  id UUID,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  relationship_status TEXT,
  allow_connection_requests BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_clean_query TEXT;
  v_norm_query TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_clean_query := trim(p_query);
  IF v_clean_query LIKE '@%' THEN
    v_clean_query := substring(v_clean_query FROM 2);
  END IF;
  v_norm_query := lower(trim(v_clean_query));

  IF v_norm_query = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.bio,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.connections c
        WHERE (c.user_a_id = LEAST(v_caller_id, p.id) AND c.user_b_id = GREATEST(v_caller_id, p.id))
      ) THEN 'connected'
      WHEN EXISTS (
        SELECT 1 FROM public.connection_requests cr
        WHERE cr.sender_id = v_caller_id AND cr.recipient_id = p.id AND cr.status = 'pending'
      ) THEN 'request_sent'
      WHEN EXISTS (
        SELECT 1 FROM public.connection_requests cr
        WHERE cr.sender_id = p.id AND cr.recipient_id = v_caller_id AND cr.status = 'pending'
      ) THEN 'request_received'
      ELSE 'none'
    END AS relationship_status,
    COALESCE(p.allow_connection_requests, true) AS allow_connection_requests
  FROM public.profiles p
  JOIN public.accounts a ON a.id = p.id
  WHERE
    p.id <> v_caller_id
    AND a.status = 'active'
    AND COALESCE(p.is_searchable, true) = true
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_caller_id AND b.blocked_id = p.id)
         OR (b.blocker_id = p.id AND b.blocked_id = v_caller_id)
    )
    AND (
      p.normalized_username LIKE v_norm_query || '%'
      OR p.normalized_username LIKE '%' || v_norm_query || '%'
      OR (p.display_name IS NOT NULL AND p.display_name ILIKE '%' || v_clean_query || '%')
    )
  ORDER BY
    CASE WHEN p.normalized_username = v_norm_query THEN 0
         WHEN p.normalized_username LIKE v_norm_query || '%' THEN 1
         ELSE 2
    END,
    p.normalized_username ASC
  LIMIT LEAST(p_limit, 50);
END;
$$;

GRANT EXECUTE ON FUNCTION public.search_profiles(TEXT, INT) TO authenticated;

-- 4. Update send_connection_request to enforce allow_connection_requests server-side
CREATE OR REPLACE FUNCTION public.send_connection_request(
  p_recipient_id UUID,
  p_context TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sender_id UUID;
  v_sender_status TEXT;
  v_recipient_status TEXT;
  v_allow_requests BOOLEAN;
  v_trimmed_context TEXT;
  v_recent_request_count INT;
  v_new_request_id UUID;
  v_result JSONB;
BEGIN
  v_sender_id := auth.uid();
  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF v_sender_id = p_recipient_id THEN
    RAISE EXCEPTION 'Cannot send connection request to yourself.';
  END IF;

  v_trimmed_context := trim(p_context);
  IF v_trimmed_context IS NULL OR char_length(v_trimmed_context) < 3 THEN
    RAISE EXCEPTION 'A context or reason (minimum 3 characters) is required.';
  END IF;
  IF char_length(v_trimmed_context) > 300 THEN
    RAISE EXCEPTION 'Context cannot exceed 300 characters.';
  END IF;

  SELECT status INTO v_sender_status FROM public.accounts WHERE id = v_sender_id;
  IF v_sender_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not in active status.';
  END IF;

  SELECT status INTO v_recipient_status FROM public.accounts WHERE id = p_recipient_id;
  IF v_recipient_status IS NULL THEN
    RAISE EXCEPTION 'Recipient account does not exist.';
  END IF;
  IF v_recipient_status <> 'active' THEN
    RAISE EXCEPTION 'Recipient account is not active.';
  END IF;

  -- Check blocks in either direction
  IF EXISTS (
    SELECT 1 FROM public.blocks
    WHERE (blocker_id = v_sender_id AND blocked_id = p_recipient_id)
       OR (blocker_id = p_recipient_id AND blocked_id = v_sender_id)
  ) THEN
    RAISE EXCEPTION 'Unable to connect with this user.';
  END IF;

  -- Check recipient's privacy preference
  SELECT COALESCE(allow_connection_requests, true)
    INTO v_allow_requests
  FROM public.profiles
  WHERE id = p_recipient_id;

  IF v_allow_requests = false THEN
    RAISE EXCEPTION 'This person is not accepting connection requests right now.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.connections
    WHERE user_a_id = LEAST(v_sender_id, p_recipient_id)
      AND user_b_id = GREATEST(v_sender_id, p_recipient_id)
  ) THEN
    RAISE EXCEPTION 'You are already connected with this user.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.connection_requests
    WHERE ((sender_id = v_sender_id AND recipient_id = p_recipient_id)
        OR (sender_id = p_recipient_id AND recipient_id = v_sender_id))
      AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A pending connection request already exists between you and this user.';
  END IF;

  SELECT count(*) INTO v_recent_request_count
  FROM public.connection_requests
  WHERE sender_id = v_sender_id
    AND created_at > (now() - interval '1 hour');

  IF v_recent_request_count >= 20 THEN
    RAISE EXCEPTION 'Request limit reached. Please wait before sending more connection requests.';
  END IF;

  INSERT INTO public.connection_requests (
    sender_id,
    recipient_id,
    context,
    status,
    created_at,
    updated_at
  )
  VALUES (
    v_sender_id,
    p_recipient_id,
    v_trimmed_context,
    'pending',
    now(),
    now()
  )
  RETURNING id INTO v_new_request_id;

  SELECT jsonb_build_object(
    'id', cr.id,
    'sender_id', cr.sender_id,
    'recipient_id', cr.recipient_id,
    'context', cr.context,
    'status', cr.status,
    'created_at', cr.created_at
  ) INTO v_result
  FROM public.connection_requests cr
  WHERE cr.id = v_new_request_id;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_connection_request(UUID, TEXT) TO authenticated;

-- 5. Update get_other_user_profile to return allow_connection_requests
CREATE OR REPLACE FUNCTION public.get_other_user_profile(
  p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_profile RECORD;
  v_account RECORD;
  v_status TEXT := 'not_connected';
  v_pending_req_id UUID := NULL;
  v_pending_context TEXT := NULL;
  v_conv_id UUID := NULL;
  v_result JSONB;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT
    id,
    username,
    normalized_username,
    display_name,
    avatar_url,
    bio,
    created_at,
    COALESCE(allow_connection_requests, true) AS allow_connection_requests
  INTO v_profile
  FROM public.profiles
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  SELECT status INTO v_account
  FROM public.accounts
  WHERE id = p_target_user_id;

  IF v_account IS NULL OR v_account.status <> 'active' THEN
    RAISE EXCEPTION 'This account is not available.';
  END IF;

  IF v_caller_id = p_target_user_id THEN
    v_status := 'self';
  ELSIF EXISTS (
    SELECT 1 FROM public.blocks
    WHERE blocker_id = v_caller_id AND blocked_id = p_target_user_id
  ) THEN
    v_status := 'blocked';
  ELSIF EXISTS (
    SELECT 1 FROM public.blocks
    WHERE blocker_id = p_target_user_id AND blocked_id = v_caller_id
  ) THEN
    v_status := 'viewer_blocked';
  ELSIF EXISTS (
    SELECT 1 FROM public.connections
    WHERE user_a_id = LEAST(v_caller_id, p_target_user_id)
      AND user_b_id = GREATEST(v_caller_id, p_target_user_id)
  ) THEN
    v_status := 'connected';

    SELECT id INTO v_conv_id
    FROM public.conversations
    WHERE user_a_id = LEAST(v_caller_id, p_target_user_id)
      AND user_b_id = GREATEST(v_caller_id, p_target_user_id)
    LIMIT 1;
  ELSE
    SELECT id, context INTO v_pending_req_id, v_pending_context
    FROM public.connection_requests
    WHERE sender_id = v_caller_id
      AND recipient_id = p_target_user_id
      AND status = 'pending'
    LIMIT 1;

    IF v_pending_req_id IS NOT NULL THEN
      v_status := 'request_sent';
    ELSE
      SELECT id, context INTO v_pending_req_id, v_pending_context
      FROM public.connection_requests
      WHERE sender_id = p_target_user_id
        AND recipient_id = v_caller_id
        AND status = 'pending'
      LIMIT 1;

      IF v_pending_req_id IS NOT NULL THEN
        v_status := 'request_received';
      ELSE
        v_status := 'not_connected';
      END IF;
    END IF;
  END IF;

  SELECT jsonb_build_object(
    'id', v_profile.id,
    'username', v_profile.username,
    'normalized_username', v_profile.normalized_username,
    'display_name', v_profile.display_name,
    'avatar_url', v_profile.avatar_url,
    'bio', CASE WHEN v_status = 'viewer_blocked' THEN NULL ELSE v_profile.bio END,
    'created_at', v_profile.created_at,
    'allow_connection_requests', v_profile.allow_connection_requests,
    'relationship', jsonb_build_object(
      'status', v_status,
      'pending_request_id', v_pending_req_id,
      'request_context', v_pending_context,
      'conversation_id', v_conv_id
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_other_user_profile(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_other_user_profile(UUID) TO authenticated;
