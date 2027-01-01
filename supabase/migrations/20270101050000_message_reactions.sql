-- ==============================================================================
-- Tchat: Unified Message Reactions Migration
-- Migration: 20270101050000_message_reactions.sql
-- Description:
--   1. Creates public.message_reactions for DMs, Groups, and Circles.
--   2. Adds access helper public.can_access_message_reaction_target.
--   3. Enables RLS with strict participant/member + block checks.
--   4. Adds RPC public.toggle_message_reaction returning aggregated counts.
--   5. Adds cleanup triggers when messages are deleted.
--   6. Enables Supabase Realtime on public.message_reactions.
-- ==============================================================================

-- 1. Table: public.message_reactions
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL CHECK (scope IN ('dm', 'group', 'circle')),
  container_id UUID NOT NULL,
  message_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (char_length(trim(emoji)) >= 1 AND char_length(emoji) <= 8),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scope, message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_message_reactions_container
  ON public.message_reactions (scope, container_id, message_id);

CREATE INDEX IF NOT EXISTS idx_message_reactions_message
  ON public.message_reactions (scope, message_id);

-- 2. Access control helper
CREATE OR REPLACE FUNCTION public.can_access_message_reaction_target(
  p_scope TEXT,
  p_container_id UUID,
  p_message_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL OR p_scope IS NULL OR p_container_id IS NULL OR p_message_id IS NULL THEN
    RETURN false;
  END IF;

  IF p_scope = 'dm' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE m.id = p_message_id
        AND m.conversation_id = p_container_id
        AND (c.user_a_id = p_user_id OR c.user_b_id = p_user_id)
    );
  ELSIF p_scope = 'group' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.group_messages gm
      JOIN public.group_members mbr ON mbr.group_id = gm.group_id
      WHERE gm.id = p_message_id
        AND gm.group_id = p_container_id
        AND gm.message_type <> 'system'
        AND mbr.user_id = p_user_id
        AND mbr.status = 'active'
    );
  ELSIF p_scope = 'circle' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.circle_messages cm
      JOIN public.circle_members cmbr ON cmbr.circle_id = cm.circle_id
      WHERE cm.id = p_message_id
        AND cm.circle_id = p_container_id
        AND cm.message_type <> 'system'
        AND cmbr.user_id = p_user_id
        AND cmbr.status = 'active'
    );
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_message_reaction_target(TEXT, UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_message_reaction_target(TEXT, UUID, UUID, UUID) TO authenticated;

-- 3. Row Level Security
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS message_reactions_select_policy ON public.message_reactions;
CREATE POLICY message_reactions_select_policy
  ON public.message_reactions
  FOR SELECT
  TO authenticated
  USING (
    public.can_access_message_reaction_target(scope, container_id, message_id, auth.uid())
    AND NOT public.are_users_blocked(user_id, auth.uid())
  );

DROP POLICY IF EXISTS message_reactions_insert_policy ON public.message_reactions;
CREATE POLICY message_reactions_insert_policy
  ON public.message_reactions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.can_access_message_reaction_target(scope, container_id, message_id, auth.uid())
  );

DROP POLICY IF EXISTS message_reactions_delete_policy ON public.message_reactions;
CREATE POLICY message_reactions_delete_policy
  ON public.message_reactions
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- 4. RPC: toggle_message_reaction
CREATE OR REPLACE FUNCTION public.toggle_message_reaction(
  p_scope TEXT,
  p_container_id UUID,
  p_message_id UUID,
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
  v_user_id UUID;
  v_scope TEXT;
  v_emoji TEXT;
  v_existing_id UUID;
  v_reacted BOOLEAN;
  v_reactions JSONB;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_scope := lower(trim(COALESCE(p_scope, '')));
  IF v_scope NOT IN ('dm', 'group', 'circle') THEN
    RAISE EXCEPTION 'Invalid reaction scope.';
  END IF;

  v_emoji := trim(COALESCE(p_emoji, ''));
  IF char_length(v_emoji) < 1 OR char_length(v_emoji) > 8 THEN
    RAISE EXCEPTION 'Invalid reaction emoji.';
  END IF;

  IF NOT public.can_access_message_reaction_target(v_scope, p_container_id, p_message_id, v_user_id) THEN
    RAISE EXCEPTION 'You do not have access to react to this message.';
  END IF;

  SELECT mr.id
  INTO v_existing_id
  FROM public.message_reactions mr
  WHERE mr.scope = v_scope
    AND mr.message_id = p_message_id
    AND mr.user_id = v_user_id
    AND mr.emoji = v_emoji;

  IF v_existing_id IS NOT NULL THEN
    DELETE FROM public.message_reactions WHERE id = v_existing_id;
    v_reacted := false;
  ELSE
    INSERT INTO public.message_reactions (scope, container_id, message_id, user_id, emoji)
    VALUES (v_scope, p_container_id, p_message_id, v_user_id, v_emoji)
    ON CONFLICT (scope, message_id, user_id, emoji) DO NOTHING;
    v_reacted := true;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'emoji', agg.emoji,
        'count', agg.cnt,
        'reacted_by_me', agg.mine
      )
      ORDER BY agg.cnt DESC, agg.first_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_reactions
  FROM (
    SELECT
      mr.emoji,
      COUNT(*)::INTEGER AS cnt,
      bool_or(mr.user_id = v_user_id) AS mine,
      MIN(mr.created_at) AS first_at
    FROM public.message_reactions mr
    WHERE mr.scope = v_scope
      AND mr.message_id = p_message_id
      AND NOT public.are_users_blocked(mr.user_id, v_user_id)
    GROUP BY mr.emoji
  ) agg;

  RETURN QUERY SELECT v_reacted, v_reactions;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_message_reaction(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_message_reaction(TEXT, UUID, UUID, TEXT) TO authenticated;

-- 5. Orphan cleanup triggers when source messages are deleted
CREATE OR REPLACE FUNCTION public.cleanup_message_reactions_on_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.message_reactions
  WHERE scope = TG_ARGV[0]
    AND message_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_dm_reactions ON public.messages;
CREATE TRIGGER trg_cleanup_dm_reactions
  AFTER DELETE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_message_reactions_on_delete('dm');

DROP TRIGGER IF EXISTS trg_cleanup_group_reactions ON public.group_messages;
CREATE TRIGGER trg_cleanup_group_reactions
  AFTER DELETE ON public.group_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_message_reactions_on_delete('group');

DROP TRIGGER IF EXISTS trg_cleanup_circle_reactions ON public.circle_messages;
CREATE TRIGGER trg_cleanup_circle_reactions
  AFTER DELETE ON public.circle_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_message_reactions_on_delete('circle');

-- 6. Enable Supabase Realtime
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
