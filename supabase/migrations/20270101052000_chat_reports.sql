-- ==============================================================================
-- Tchat: Real DM / Group / Circle Message & Media Reporting Migration
-- Migration: 20270101052000_chat_reports.sql
-- Description:
--   1. Creates public.chat_reports matching public.feed_reports reason taxonomy.
--   2. Enables RLS so users can only view their own submitted reports.
--   3. Creates public.report_chat_message RPC validating auth, access, self-report
--      protection, and duplicate prevention.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.chat_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('dm', 'group', 'circle')),
  container_id UUID NOT NULL,
  message_id UUID NOT NULL,
  media_asset_id UUID NULL,
  reason TEXT NOT NULL CHECK (reason IN ('harassment', 'spam', 'hate', 'inappropriate', 'other')),
  details TEXT NULL CHECK (details IS NULL OR char_length(details) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, scope, message_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_reports_status_created
  ON public.chat_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_reports_reported_user
  ON public.chat_reports (reported_user_id, created_at DESC);

ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS chat_reports_select_own ON public.chat_reports;
CREATE POLICY chat_reports_select_own
  ON public.chat_reports
  FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid());

-- RPC: report_chat_message
CREATE OR REPLACE FUNCTION public.report_chat_message(
  p_scope TEXT,
  p_container_id UUID,
  p_message_id UUID,
  p_reason TEXT,
  p_details TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_reporter_id UUID;
  v_scope TEXT;
  v_reason TEXT;
  v_details TEXT;
  v_sender_id UUID;
  v_media_asset_id UUID;
  v_report_id UUID;
BEGIN
  v_reporter_id := auth.uid();
  IF v_reporter_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_scope := lower(trim(COALESCE(p_scope, '')));
  IF v_scope NOT IN ('dm', 'group', 'circle') THEN
    RAISE EXCEPTION 'Invalid report scope.';
  END IF;

  v_reason := lower(trim(COALESCE(p_reason, '')));
  IF v_reason NOT IN ('harassment', 'spam', 'hate', 'inappropriate', 'other') THEN
    RAISE EXCEPTION 'Please choose a valid report reason.';
  END IF;

  v_details := NULLIF(trim(COALESCE(p_details, '')), '');
  IF v_details IS NOT NULL AND char_length(v_details) > 500 THEN
    RAISE EXCEPTION 'Details must be 500 characters or fewer.';
  END IF;

  IF NOT public.can_access_message_reaction_target(v_scope, p_container_id, p_message_id, v_reporter_id) THEN
    RAISE EXCEPTION 'Message is unavailable or cannot be reported.';
  END IF;

  IF v_scope = 'dm' THEN
    SELECT m.sender_id, m.media_asset_id
    INTO v_sender_id, v_media_asset_id
    FROM public.messages m
    WHERE m.id = p_message_id AND m.conversation_id = p_container_id;
  ELSIF v_scope = 'group' THEN
    SELECT gm.sender_id, gm.media_asset_id
    INTO v_sender_id, v_media_asset_id
    FROM public.group_messages gm
    WHERE gm.id = p_message_id AND gm.group_id = p_container_id;
  ELSIF v_scope = 'circle' THEN
    SELECT cm.sender_id, cm.media_asset_id
    INTO v_sender_id, v_media_asset_id
    FROM public.circle_messages cm
    WHERE cm.id = p_message_id AND cm.circle_id = p_container_id;
  END IF;

  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'Message not found.';
  END IF;

  IF v_sender_id = v_reporter_id THEN
    RAISE EXCEPTION 'You cannot report your own message.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.chat_reports cr
    WHERE cr.reporter_id = v_reporter_id
      AND cr.scope = v_scope
      AND cr.message_id = p_message_id
  ) THEN
    RAISE EXCEPTION 'You already reported this message.';
  END IF;

  INSERT INTO public.chat_reports (
    reporter_id,
    reported_user_id,
    scope,
    container_id,
    message_id,
    media_asset_id,
    reason,
    details
  ) VALUES (
    v_reporter_id,
    v_sender_id,
    v_scope,
    p_container_id,
    p_message_id,
    v_media_asset_id,
    v_reason,
    v_details
  )
  RETURNING id INTO v_report_id;

  RETURN v_report_id;
END;
$$;

REVOKE ALL ON FUNCTION public.report_chat_message(TEXT, UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_chat_message(TEXT, UUID, UUID, TEXT, TEXT) TO authenticated;
