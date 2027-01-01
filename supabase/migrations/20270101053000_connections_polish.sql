-- ==============================================================================
-- Tchat: Connections Polish Migration
-- Migration: 20270101053000_connections_polish.sql
-- Description:
--   1. Adds recipient_seen_at to public.connection_requests for cross-device
--      incoming request badge syncing.
--   2. Adds RPC public.update_sent_connection_request_note so senders can edit
--      the note on pending outgoing requests.
--   3. Adds RPC public.mark_incoming_requests_seen to persist seen state across
--      all of the recipient's devices.
-- ==============================================================================

ALTER TABLE public.connection_requests
  ADD COLUMN IF NOT EXISTS recipient_seen_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_connection_requests_recipient_unseen
  ON public.connection_requests (recipient_id, status, recipient_seen_at);

-- RPC: update_sent_connection_request_note
CREATE OR REPLACE FUNCTION public.update_sent_connection_request_note(
  p_request_id UUID,
  p_context TEXT
)
RETURNS public.connection_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_clean TEXT;
  v_updated public.connection_requests;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_clean := trim(COALESCE(p_context, ''));
  IF char_length(v_clean) < 3 THEN
    RAISE EXCEPTION 'Context must be at least 3 characters long.';
  END IF;
  IF char_length(v_clean) > 300 THEN
    RAISE EXCEPTION 'Context cannot exceed 300 characters.';
  END IF;

  UPDATE public.connection_requests cr
  SET
    context = v_clean,
    updated_at = now()
  WHERE cr.id = p_request_id
    AND cr.sender_id = v_user_id
    AND cr.status = 'pending'
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending request not found or already answered.';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_sent_connection_request_note(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_sent_connection_request_note(UUID, TEXT) TO authenticated;

-- RPC: mark_incoming_requests_seen
CREATE OR REPLACE FUNCTION public.mark_incoming_requests_seen(
  p_request_ids UUID[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_count INTEGER := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_request_ids IS NULL OR array_length(p_request_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.connection_requests cr
  SET recipient_seen_at = now()
  WHERE cr.recipient_id = v_user_id
    AND cr.status = 'pending'
    AND cr.recipient_seen_at IS NULL
    AND cr.id = ANY(p_request_ids);

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_incoming_requests_seen(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_incoming_requests_seen(UUID[]) TO authenticated;
