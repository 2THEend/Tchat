-- ==============================================================================
-- Tchat #20: Streak Sets (Private Multi-Send Lists)
-- Migration: 20270102030000_streak_sets.sql
-- Description: Private owner-only lists of 1:1 conversations for calm multi-send
--              updates without creating group chats or exposing recipients.
-- ==============================================================================

-- 1. Tables
CREATE TABLE IF NOT EXISTS public.streak_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_streak_sets_owner
  ON public.streak_sets(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.streak_set_members (
  set_id UUID NOT NULL REFERENCES public.streak_sets(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (set_id, conversation_id)
);

CREATE INDEX IF NOT EXISTS idx_streak_set_members_conv
  ON public.streak_set_members(conversation_id);

-- 2. Strict Owner-Only Row Level Security
ALTER TABLE public.streak_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streak_set_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own streak sets" ON public.streak_sets;
CREATE POLICY "Users can view own streak sets"
  ON public.streak_sets FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert own streak sets" ON public.streak_sets;
CREATE POLICY "Users can insert own streak sets"
  ON public.streak_sets FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own streak sets" ON public.streak_sets;
CREATE POLICY "Users can update own streak sets"
  ON public.streak_sets FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete own streak sets" ON public.streak_sets;
CREATE POLICY "Users can delete own streak sets"
  ON public.streak_sets FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own streak set members" ON public.streak_set_members;
CREATE POLICY "Users can view own streak set members"
  ON public.streak_set_members FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.streak_sets s
      WHERE s.id = streak_set_members.set_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can insert own streak set members" ON public.streak_set_members;
CREATE POLICY "Users can insert own streak set members"
  ON public.streak_set_members FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.streak_sets s
      WHERE s.id = streak_set_members.set_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can delete own streak set members" ON public.streak_set_members;
CREATE POLICY "Users can delete own streak set members"
  ON public.streak_set_members FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.streak_sets s
      WHERE s.id = streak_set_members.set_id
        AND s.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.streak_sets TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.streak_set_members TO authenticated;

-- 3. RPC: Get Eligible 1:1 Conversations with Streak Summary
CREATE OR REPLACE FUNCTION public.get_streak_eligible_conversations()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_result JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(
    jsonb_agg(row_data ORDER BY has_active_streak DESC, last_activity_at DESC NULLS LAST, display_sort ASC),
    '[]'::jsonb
  )
  INTO v_result
  FROM (
    SELECT
      jsonb_build_object(
        'conversation_id', c.id,
        'other_id', other_p.id,
        'username', COALESCE(other_p.username, ''),
        'display_name', other_p.display_name,
        'avatar_url', other_p.avatar_url,
        'last_activity_at', c.last_activity_at,
        'active_streaks', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', s.id,
              'type', s.type,
              'state', s.state,
              'progress_count', s.progress_count,
              'has_qualifying_today', EXISTS (
                SELECT 1 FROM public.streak_participant_days spd
                WHERE spd.streak_id = s.id
                  AND spd.user_id = v_user_id
                  AND spd.local_date = (now() AT TIME ZONE spd.timezone_id)::date
              )
            )
            ORDER BY
              CASE s.state WHEN 'active' THEN 1 WHEN 'dormant' THEN 2 ELSE 3 END,
              s.type ASC
          )
          FROM public.streaks s
          WHERE s.conversation_id = c.id
            AND s.state IN ('active', 'dormant')
        ), '[]'::jsonb)
      ) AS row_data,
      EXISTS (
        SELECT 1 FROM public.streaks s
        WHERE s.conversation_id = c.id
          AND s.state IN ('active', 'dormant')
      ) AS has_active_streak,
      c.last_activity_at,
      lower(COALESCE(NULLIF(trim(other_p.display_name), ''), other_p.username, '')) AS display_sort
    FROM public.conversations c
    JOIN public.profiles other_p
      ON other_p.id = CASE WHEN c.user_a_id = v_user_id THEN c.user_b_id ELSE c.user_a_id END
    WHERE (c.user_a_id = v_user_id OR c.user_b_id = v_user_id)
      AND NOT public.are_users_blocked(c.user_a_id, c.user_b_id)
      AND EXISTS (
        SELECT 1 FROM public.connections conn
        WHERE conn.user_a_id = LEAST(c.user_a_id, c.user_b_id)
          AND conn.user_b_id = GREATEST(c.user_a_id, c.user_b_id)
      )
  ) t;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- 4. RPC: Get Caller's Private Streak Sets
CREATE OR REPLACE FUNCTION public.get_my_streak_sets()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_result JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ss.id,
        'name', ss.name,
        'created_at', ss.created_at,
        'updated_at', ss.updated_at,
        'members', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'conversation_id', c.id,
              'other_id', other_p.id,
              'username', COALESCE(other_p.username, ''),
              'display_name', other_p.display_name,
              'avatar_url', other_p.avatar_url,
              'is_available', (
                NOT public.are_users_blocked(c.user_a_id, c.user_b_id)
                AND EXISTS (
                  SELECT 1 FROM public.connections conn
                  WHERE conn.user_a_id = LEAST(c.user_a_id, c.user_b_id)
                    AND conn.user_b_id = GREATEST(c.user_a_id, c.user_b_id)
                )
              ),
              'active_streaks', COALESCE((
                SELECT jsonb_agg(
                  jsonb_build_object(
                    'id', s.id,
                    'type', s.type,
                    'state', s.state,
                    'progress_count', s.progress_count,
                    'has_qualifying_today', EXISTS (
                      SELECT 1 FROM public.streak_participant_days spd
                      WHERE spd.streak_id = s.id
                        AND spd.user_id = v_user_id
                        AND spd.local_date = (now() AT TIME ZONE spd.timezone_id)::date
                    )
                  )
                  ORDER BY
                    CASE s.state WHEN 'active' THEN 1 WHEN 'dormant' THEN 2 ELSE 3 END,
                    s.type ASC
                )
                FROM public.streaks s
                WHERE s.conversation_id = c.id
                  AND s.state IN ('active', 'dormant')
              ), '[]'::jsonb)
            )
            ORDER BY lower(COALESCE(NULLIF(trim(other_p.display_name), ''), other_p.username, '')) ASC
          )
          FROM public.streak_set_members ssm
          JOIN public.conversations c ON c.id = ssm.conversation_id
          JOIN public.profiles other_p
            ON other_p.id = CASE WHEN c.user_a_id = v_user_id THEN c.user_b_id ELSE c.user_a_id END
          WHERE ssm.set_id = ss.id
            AND (c.user_a_id = v_user_id OR c.user_b_id = v_user_id)
        ), '[]'::jsonb)
      )
      ORDER BY ss.updated_at DESC, ss.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.streak_sets ss
  WHERE ss.owner_id = v_user_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- 5. RPC: Create or Update a Private Streak Set
CREATE OR REPLACE FUNCTION public.save_streak_set(
  p_set_id UUID DEFAULT NULL,
  p_name TEXT DEFAULT '',
  p_conversation_ids UUID[] DEFAULT '{}'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_name TEXT;
  v_set_id UUID;
  v_unique_ids UUID[];
  v_valid_count INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_clean_name := trim(COALESCE(p_name, ''));
  IF char_length(v_clean_name) < 1 THEN
    RAISE EXCEPTION 'Set name cannot be empty.';
  END IF;
  IF char_length(v_clean_name) > 40 THEN
    RAISE EXCEPTION 'Set name must be 40 characters or fewer.';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT cid), '{}'::uuid[])
  INTO v_unique_ids
  FROM unnest(COALESCE(p_conversation_ids, '{}'::uuid[])) AS cid
  WHERE cid IS NOT NULL;

  IF COALESCE(array_length(v_unique_ids, 1), 0) < 1 THEN
    RAISE EXCEPTION 'Choose at least one friend for this set.';
  END IF;
  IF array_length(v_unique_ids, 1) > 25 THEN
    RAISE EXCEPTION 'A Streak Set can include up to 25 people.';
  END IF;

  -- Verify caller participates in every selected conversation
  SELECT count(*) INTO v_valid_count
  FROM public.conversations c
  WHERE c.id = ANY(v_unique_ids)
    AND (c.user_a_id = v_user_id OR c.user_b_id = v_user_id);

  IF v_valid_count <> array_length(v_unique_ids, 1) THEN
    RAISE EXCEPTION 'One or more selected chats are not available.';
  END IF;

  IF p_set_id IS NOT NULL THEN
    UPDATE public.streak_sets
    SET name = v_clean_name,
        updated_at = now()
    WHERE id = p_set_id
      AND owner_id = v_user_id
    RETURNING id INTO v_set_id;

    IF v_set_id IS NULL THEN
      RAISE EXCEPTION 'Streak set not found or not authorized.';
    END IF;

    DELETE FROM public.streak_set_members WHERE set_id = v_set_id;
  ELSE
    INSERT INTO public.streak_sets (owner_id, name)
    VALUES (v_user_id, v_clean_name)
    RETURNING id INTO v_set_id;
  END IF;

  INSERT INTO public.streak_set_members (set_id, conversation_id)
  SELECT v_set_id, cid
  FROM unnest(v_unique_ids) AS cid;

  RETURN jsonb_build_object(
    'id', v_set_id,
    'name', v_clean_name,
    'conversation_ids', v_unique_ids
  );
END;
$$;

-- 6. RPC: Delete a Private Streak Set
CREATE OR REPLACE FUNCTION public.delete_streak_set(
  p_set_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_deleted UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  DELETE FROM public.streak_sets
  WHERE id = p_set_id
    AND owner_id = v_user_id
  RETURNING id INTO v_deleted;

  IF v_deleted IS NULL THEN
    RAISE EXCEPTION 'Streak set not found or not authorized.';
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_deleted);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_streak_eligible_conversations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_streak_sets() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_streak_set(UUID, TEXT, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_streak_set(UUID) TO authenticated;
