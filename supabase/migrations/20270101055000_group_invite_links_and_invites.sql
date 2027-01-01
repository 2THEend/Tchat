-- ==============================================================================
-- Migration: 20270101055000_group_invite_links_and_invites.sql
-- Description: Group invite links (revocable, expiring, max-uses) and direct
--              in-app invites to accepted connections.
-- ==============================================================================

-- 1. Shareable Group Invite Links
CREATE TABLE IF NOT EXISTS public.group_invite_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  max_uses INT NULL CHECK (max_uses IS NULL OR (max_uses >= 1 AND max_uses <= 100)),
  uses_count INT NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_invite_links_group
  ON public.group_invite_links (group_id, created_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_group_invite_links_code
  ON public.group_invite_links (code);

ALTER TABLE public.group_invite_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_group_invite_links_select ON public.group_invite_links;
CREATE POLICY p_group_invite_links_select ON public.group_invite_links
FOR SELECT
TO authenticated
USING (
  public.get_group_member_role(group_id, auth.uid()) IN ('admin', 'mod')
);

DROP POLICY IF EXISTS p_group_invite_links_insert_deny ON public.group_invite_links;
CREATE POLICY p_group_invite_links_insert_deny ON public.group_invite_links
FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS p_group_invite_links_update_deny ON public.group_invite_links;
CREATE POLICY p_group_invite_links_update_deny ON public.group_invite_links
FOR UPDATE TO authenticated USING (false);

DROP POLICY IF EXISTS p_group_invite_links_delete_deny ON public.group_invite_links;
CREATE POLICY p_group_invite_links_delete_deny ON public.group_invite_links
FOR DELETE TO authenticated USING (false);

GRANT SELECT ON public.group_invite_links TO authenticated;

-- 2. Direct Group Invites (to accepted connections)
CREATE TABLE IF NOT EXISTS public.group_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_group_invites_unique_pending
  ON public.group_invites (group_id, invitee_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_group_invites_invitee_pending
  ON public.group_invites (invitee_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_group_invites_group
  ON public.group_invites (group_id, created_at DESC);

ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_group_invites_select ON public.group_invites;
CREATE POLICY p_group_invites_select ON public.group_invites
FOR SELECT
TO authenticated
USING (
  invitee_id = auth.uid()
  OR public.get_group_member_role(group_id, auth.uid()) IN ('admin', 'mod')
);

DROP POLICY IF EXISTS p_group_invites_insert_deny ON public.group_invites;
CREATE POLICY p_group_invites_insert_deny ON public.group_invites
FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS p_group_invites_update_deny ON public.group_invites;
CREATE POLICY p_group_invites_update_deny ON public.group_invites
FOR UPDATE TO authenticated USING (false);

DROP POLICY IF EXISTS p_group_invites_delete_deny ON public.group_invites;
CREATE POLICY p_group_invites_delete_deny ON public.group_invites
FOR DELETE TO authenticated USING (false);

GRANT SELECT ON public.group_invites TO authenticated;

ALTER TABLE public.group_invites REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'group_invites'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.group_invites;
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. RPC: Create Group Invite Link (Admin / Mod)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_group_invite_link(
  p_group_id UUID,
  p_expires_in_hours INT DEFAULT 24,
  p_max_uses INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_group RECORD;
  v_expires_at TIMESTAMPTZ;
  v_code TEXT;
  v_active_links INT;
  v_link RECORD;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_caller_role := public.get_group_member_role(p_group_id, v_caller_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only group admins or moderators can create invite links';
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  IF v_group.lifecycle_status <> 'active' OR now() >= v_group.expires_at THEN
    RAISE EXCEPTION 'This group has ended and cannot create invite links';
  END IF;

  IF p_max_uses IS NOT NULL AND (p_max_uses < 1 OR p_max_uses > 100) THEN
    RAISE EXCEPTION 'Max uses must be between 1 and 100';
  END IF;

  SELECT count(*) INTO v_active_links
  FROM public.group_invite_links
  WHERE group_id = p_group_id
    AND revoked_at IS NULL
    AND expires_at > now()
    AND (max_uses IS NULL OR uses_count < max_uses);

  IF v_active_links >= 10 THEN
    RAISE EXCEPTION 'Too many active invite links. Revoke an older link first.';
  END IF;

  -- Cap expiry at group expiration; NULL or <= 0 means end of group
  IF p_expires_in_hours IS NULL OR p_expires_in_hours <= 0 THEN
    v_expires_at := v_group.expires_at;
  ELSE
    v_expires_at := LEAST(v_group.expires_at, now() + make_interval(hours => LEAST(p_expires_in_hours, 168)));
  END IF;

  -- Generate cryptographically random URL-safe hex code (64 bits entropy)
  v_code := encode(extensions.gen_random_bytes(8), 'hex');

  INSERT INTO public.group_invite_links (
    group_id,
    code,
    created_by,
    max_uses,
    expires_at
  ) VALUES (
    p_group_id,
    v_code,
    v_caller_id,
    p_max_uses,
    v_expires_at
  ) RETURNING * INTO v_link;

  RETURN jsonb_build_object(
    'id', v_link.id,
    'group_id', v_link.group_id,
    'code', v_link.code,
    'max_uses', v_link.max_uses,
    'uses_count', v_link.uses_count,
    'expires_at', v_link.expires_at,
    'revoked_at', v_link.revoked_at,
    'created_at', v_link.created_at
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. RPC: List Active Group Invite Links (Admin / Mod)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_group_invite_links(
  p_group_id UUID
)
RETURNS TABLE (
  id UUID,
  group_id UUID,
  code TEXT,
  max_uses INT,
  uses_count INT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  created_by_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_caller_role := public.get_group_member_role(p_group_id, v_caller_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only group admins or moderators can view invite links';
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.group_id,
    l.code,
    l.max_uses,
    l.uses_count,
    l.expires_at,
    l.created_at,
    COALESCE(p.display_name, p.username, 'Admin') AS created_by_name
  FROM public.group_invite_links l
  LEFT JOIN public.profiles p ON p.id = l.created_by
  WHERE l.group_id = p_group_id
    AND l.revoked_at IS NULL
    AND l.expires_at > now()
    AND (l.max_uses IS NULL OR l.uses_count < l.max_uses)
  ORDER BY l.created_at DESC;
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. RPC: Revoke Group Invite Link (Admin / Mod)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_group_invite_link(
  p_link_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_link RECORD;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_link
  FROM public.group_invite_links
  WHERE id = p_link_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite link not found';
  END IF;

  v_caller_role := public.get_group_member_role(v_link.group_id, v_caller_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only group admins or moderators can revoke invite links';
  END IF;

  UPDATE public.group_invite_links
  SET revoked_at = now()
  WHERE id = p_link_id AND revoked_at IS NULL;

  RETURN jsonb_build_object('success', true, 'id', p_link_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. RPC: Preview Group via Invite Code (Any authenticated user with the code)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_group_invite_preview(
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_clean_code TEXT;
  v_link RECORD;
  v_group RECORD;
  v_member_count INT;
  v_admin_profile RECORD;
  v_existing_member RECORD;
  v_admin_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_clean_code := lower(trim(COALESCE(p_code, '')));
  IF v_clean_code = '' THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Invalid invite link.');
  END IF;

  SELECT * INTO v_link
  FROM public.group_invite_links
  WHERE lower(code) = v_clean_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This invite link is invalid or no longer exists.');
  END IF;

  IF v_link.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This invite link has been revoked.');
  END IF;

  IF v_link.expires_at <= now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This invite link has expired.');
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = v_link.group_id;

  IF NOT FOUND OR v_group.lifecycle_status <> 'active' OR v_group.expires_at <= now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'This group has ended.');
  END IF;

  IF public.is_user_group_banned(v_group.id, v_caller_id) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'You are restricted from joining this group.');
  END IF;

  SELECT gm.user_id, p.display_name, p.username, p.avatar_url
  INTO v_admin_profile
  FROM public.group_members gm
  JOIN public.profiles p ON p.id = gm.user_id
  WHERE gm.group_id = v_group.id AND gm.role = 'admin' AND gm.status = 'active'
  LIMIT 1;

  v_admin_id := v_admin_profile.user_id;
  IF v_admin_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_caller_id AND b.blocked_id = v_admin_id)
       OR (b.blocker_id = v_admin_id AND b.blocked_id = v_caller_id)
  ) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Cannot join this group due to safety block settings.');
  END IF;

  SELECT * INTO v_existing_member
  FROM public.group_members
  WHERE group_id = v_group.id AND user_id = v_caller_id;

  SELECT count(*)::INT INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_group.id AND status = 'active';

  IF (v_existing_member.id IS NULL OR v_existing_member.status <> 'active') THEN
    IF v_link.max_uses IS NOT NULL AND v_link.uses_count >= v_link.max_uses THEN
      RETURN jsonb_build_object('valid', false, 'error', 'This invite link has reached its usage limit.');
    END IF;
    IF v_existing_member.id IS NOT NULL AND v_existing_member.status = 'removed' THEN
      RETURN jsonb_build_object('valid', false, 'error', 'You were removed from this group and cannot rejoin.');
    END IF;
    IF v_member_count >= v_group.max_size THEN
      RETURN jsonb_build_object('valid', false, 'error', 'This group is already full.');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_link.code,
    'link_expires_at', v_link.expires_at,
    'max_uses', v_link.max_uses,
    'uses_count', v_link.uses_count,
    'is_member', (v_existing_member.id IS NOT NULL AND v_existing_member.status = 'active'),
    'group', jsonb_build_object(
      'id', v_group.id,
      'name', v_group.name,
      'reason', v_group.reason,
      'cover_url', v_group.cover_url,
      'lifetime', v_group.lifetime,
      'expires_at', v_group.expires_at,
      'visibility', v_group.visibility,
      'max_size', v_group.max_size,
      'member_count', v_member_count,
      'lifecycle_status', v_group.lifecycle_status,
      'admin_name', COALESCE(v_admin_profile.display_name, v_admin_profile.username, 'Admin')
    )
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. RPC: Join Group with Invite Code (Atomic & race-safe)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.join_group_with_invite(
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_clean_code TEXT;
  v_link RECORD;
  v_group RECORD;
  v_existing_member RECORD;
  v_active_count INT;
  v_admin_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_clean_code := lower(trim(COALESCE(p_code, '')));
  IF v_clean_code = '' THEN
    RAISE EXCEPTION 'Invalid invite link';
  END IF;

  SELECT * INTO v_link
  FROM public.group_invite_links
  WHERE lower(code) = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite link is invalid or no longer exists';
  END IF;

  IF v_link.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invite link has been revoked';
  END IF;

  IF v_link.expires_at <= now() THEN
    RAISE EXCEPTION 'This invite link has expired';
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = v_link.group_id
  FOR UPDATE;

  IF NOT FOUND OR v_group.lifecycle_status <> 'active' OR v_group.expires_at <= now() THEN
    RAISE EXCEPTION 'This group has ended';
  END IF;

  IF public.is_user_group_banned(v_group.id, v_caller_id) THEN
    RAISE EXCEPTION 'You are restricted from joining this group';
  END IF;

  SELECT user_id INTO v_admin_id
  FROM public.group_members
  WHERE group_id = v_group.id AND role = 'admin' AND status = 'active'
  LIMIT 1;

  IF v_admin_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_caller_id AND b.blocked_id = v_admin_id)
       OR (b.blocker_id = v_admin_id AND b.blocked_id = v_caller_id)
  ) THEN
    RAISE EXCEPTION 'Cannot join this group due to safety block settings';
  END IF;

  SELECT * INTO v_existing_member
  FROM public.group_members
  WHERE group_id = v_group.id AND user_id = v_caller_id;

  IF FOUND THEN
    IF v_existing_member.status = 'active' THEN
      SELECT count(*)::INT INTO v_active_count
      FROM public.group_members
      WHERE group_id = v_group.id AND status = 'active';
      RETURN jsonb_build_object(
        'group_id', v_group.id,
        'role', v_existing_member.role,
        'status', 'active',
        'member_count', v_active_count,
        'already_member', true
      );
    ELSIF v_existing_member.status = 'removed' THEN
      RAISE EXCEPTION 'You were removed from this group and cannot rejoin';
    END IF;
  END IF;

  IF v_link.max_uses IS NOT NULL AND v_link.uses_count >= v_link.max_uses THEN
    RAISE EXCEPTION 'This invite link has reached its usage limit';
  END IF;

  SELECT count(*)::INT INTO v_active_count
  FROM public.group_members
  WHERE group_id = v_group.id AND status = 'active';

  IF v_active_count >= v_group.max_size THEN
    RAISE EXCEPTION 'This group has reached maximum capacity';
  END IF;

  IF v_existing_member.id IS NOT NULL AND v_existing_member.status = 'left' THEN
    UPDATE public.group_members
    SET
      status = 'active',
      role = 'member',
      joined_at = now(),
      left_at = NULL,
      removed_at = NULL,
      removed_by_id = NULL
    WHERE id = v_existing_member.id;
  ELSE
    INSERT INTO public.group_members (group_id, user_id, role, status, joined_at)
    VALUES (v_group.id, v_caller_id, 'member', 'active', now());
  END IF;

  UPDATE public.group_invite_links
  SET uses_count = uses_count + 1
  WHERE id = v_link.id;

  UPDATE public.group_join_requests
  SET status = 'approved', reviewed_at = now()
  WHERE group_id = v_group.id AND user_id = v_caller_id AND status = 'pending';

  UPDATE public.group_invites
  SET status = 'accepted', responded_at = now()
  WHERE group_id = v_group.id AND invitee_id = v_caller_id AND status = 'pending';

  RETURN jsonb_build_object(
    'group_id', v_group.id,
    'role', 'member',
    'status', 'active',
    'member_count', v_active_count + 1,
    'already_member', false
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. RPC: Get Invite Candidates (Accepted connections + group status)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_group_invite_candidates(
  p_group_id UUID
)
RETURNS TABLE (
  user_id UUID,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  candidate_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_caller_role := public.get_group_member_role(p_group_id, v_caller_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only group admins or moderators can invite connections';
  END IF;

  RETURN QUERY
  WITH my_connections AS (
    SELECT CASE WHEN c.user_a_id = v_caller_id THEN c.user_b_id ELSE c.user_a_id END AS other_id
    FROM public.connections c
    WHERE c.user_a_id = v_caller_id OR c.user_b_id = v_caller_id
  )
  SELECT
    p.id AS user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = p_group_id AND gm.user_id = p.id AND gm.status = 'active'
      ) THEN 'member'
      WHEN public.is_user_group_banned(p_group_id, p.id) THEN 'banned'
      WHEN EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = p_group_id AND gm.user_id = p.id AND gm.status = 'removed'
      ) THEN 'removed'
      WHEN EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = v_caller_id AND b.blocked_id = p.id)
           OR (b.blocker_id = p.id AND b.blocked_id = v_caller_id)
      ) THEN 'blocked'
      WHEN EXISTS (
        SELECT 1 FROM public.group_invites gi
        WHERE gi.group_id = p_group_id AND gi.invitee_id = p.id AND gi.status = 'pending'
      ) THEN 'invited'
      ELSE 'available'
    END AS candidate_status
  FROM my_connections mc
  JOIN public.profiles p ON p.id = mc.other_id
  ORDER BY
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = p_group_id AND gm.user_id = p.id AND gm.status = 'active'
      ) THEN 2
      WHEN EXISTS (
        SELECT 1 FROM public.group_invites gi
        WHERE gi.group_id = p_group_id AND gi.invitee_id = p.id AND gi.status = 'pending'
      ) THEN 1
      ELSE 0
    END,
    lower(COALESCE(p.display_name, p.username, ''));
END;
$$;

-- ------------------------------------------------------------------------------
-- 9. RPC: Invite Connections to Group (Batch up to 20)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invite_connections_to_group(
  p_group_id UUID,
  p_invitee_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_group RECORD;
  v_target_id UUID;
  v_sent_count INT := 0;
  v_skipped_count INT := 0;
  v_is_connection BOOLEAN;
  v_active_member BOOLEAN;
  v_was_removed BOOLEAN;
  v_already_invited BOOLEAN;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_caller_role := public.get_group_member_role(p_group_id, v_caller_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'mod') THEN
    RAISE EXCEPTION 'Only group admins or moderators can invite connections';
  END IF;

  IF p_invitee_ids IS NULL OR array_length(p_invitee_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('sent_count', 0, 'skipped_count', 0);
  END IF;

  IF array_length(p_invitee_ids, 1) > 20 THEN
    RAISE EXCEPTION 'You can invite up to 20 connections at a time';
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  IF NOT FOUND OR v_group.lifecycle_status <> 'active' OR v_group.expires_at <= now() THEN
    RAISE EXCEPTION 'This group has ended';
  END IF;

  FOREACH v_target_id IN ARRAY p_invitee_ids LOOP
    IF v_target_id IS NULL OR v_target_id = v_caller_id THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    -- Must be an accepted connection
    SELECT EXISTS (
      SELECT 1 FROM public.connections c
      WHERE (c.user_a_id = v_caller_id AND c.user_b_id = v_target_id)
         OR (c.user_b_id = v_caller_id AND c.user_a_id = v_target_id)
    ) INTO v_is_connection;

    IF NOT v_is_connection THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    -- Check block / ban
    IF public.is_user_group_banned(p_group_id, v_target_id) OR EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_caller_id AND b.blocked_id = v_target_id)
         OR (b.blocker_id = v_target_id AND b.blocked_id = v_caller_id)
    ) THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = p_group_id AND gm.user_id = v_target_id AND gm.status = 'active'
    ) INTO v_active_member;

    SELECT EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = p_group_id AND gm.user_id = v_target_id AND gm.status = 'removed'
    ) INTO v_was_removed;

    SELECT EXISTS (
      SELECT 1 FROM public.group_invites gi
      WHERE gi.group_id = p_group_id AND gi.invitee_id = v_target_id AND gi.status = 'pending'
    ) INTO v_already_invited;

    IF v_active_member OR v_was_removed OR v_already_invited THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.group_invites (group_id, inviter_id, invitee_id, status)
    VALUES (p_group_id, v_caller_id, v_target_id, 'pending')
    ON CONFLICT DO NOTHING;

    v_sent_count := v_sent_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'sent_count', v_sent_count,
    'skipped_count', v_skipped_count
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 10. RPC: Get My Pending Group Invites
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_group_invites()
RETURNS TABLE (
  id UUID,
  group_id UUID,
  group_name TEXT,
  group_reason TEXT,
  group_cover_url TEXT,
  group_lifetime TEXT,
  group_expires_at TIMESTAMPTZ,
  group_member_count INT,
  group_max_size INT,
  inviter_id UUID,
  inviter_name TEXT,
  inviter_username TEXT,
  inviter_avatar_url TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT
    gi.id,
    g.id AS group_id,
    g.name AS group_name,
    g.reason AS group_reason,
    g.cover_url AS group_cover_url,
    g.lifetime AS group_lifetime,
    g.expires_at AS group_expires_at,
    public.get_group_active_member_count(g.id) AS group_member_count,
    g.max_size AS group_max_size,
    p.id AS inviter_id,
    COALESCE(p.display_name, p.username, 'Member') AS inviter_name,
    COALESCE(p.username, '') AS inviter_username,
    p.avatar_url AS inviter_avatar_url,
    gi.created_at
  FROM public.group_invites gi
  JOIN public.groups g ON g.id = gi.group_id
  JOIN public.profiles p ON p.id = gi.inviter_id
  WHERE gi.invitee_id = v_caller_id
    AND gi.status = 'pending'
    AND g.lifecycle_status = 'active'
    AND g.expires_at > now()
    AND NOT public.is_user_group_banned(g.id, v_caller_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = g.id AND gm.user_id = v_caller_id AND gm.status IN ('active', 'removed')
    )
  ORDER BY gi.created_at DESC;
END;
$$;

-- ------------------------------------------------------------------------------
-- 11. RPC: Respond to Group Invite (Accept / Decline)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.respond_to_group_invite(
  p_invite_id UUID,
  p_accept BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id UUID;
  v_invite RECORD;
  v_group RECORD;
  v_existing_member RECORD;
  v_active_count INT;
  v_admin_id UUID;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_invite
  FROM public.group_invites
  WHERE id = p_invite_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite not found';
  END IF;

  IF v_invite.invitee_id <> v_caller_id THEN
    RAISE EXCEPTION 'Only the invited user can respond to this invite';
  END IF;

  IF v_invite.status <> 'pending' THEN
    RAISE EXCEPTION 'This invite is no longer pending';
  END IF;

  IF NOT p_accept THEN
    UPDATE public.group_invites
    SET status = 'declined', responded_at = now()
    WHERE id = p_invite_id;

    RETURN jsonb_build_object(
      'success', true,
      'group_id', v_invite.group_id,
      'status', 'declined'
    );
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = v_invite.group_id
  FOR UPDATE;

  IF NOT FOUND OR v_group.lifecycle_status <> 'active' OR v_group.expires_at <= now() THEN
    UPDATE public.group_invites SET status = 'cancelled', responded_at = now() WHERE id = p_invite_id;
    RAISE EXCEPTION 'This group has ended';
  END IF;

  IF public.is_user_group_banned(v_group.id, v_caller_id) THEN
    UPDATE public.group_invites SET status = 'declined', responded_at = now() WHERE id = p_invite_id;
    RAISE EXCEPTION 'You are restricted from joining this group';
  END IF;

  SELECT user_id INTO v_admin_id
  FROM public.group_members
  WHERE group_id = v_group.id AND role = 'admin' AND status = 'active'
  LIMIT 1;

  IF v_admin_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_caller_id AND b.blocked_id = v_admin_id)
       OR (b.blocker_id = v_admin_id AND b.blocked_id = v_caller_id)
  ) THEN
    RAISE EXCEPTION 'Cannot join this group due to safety block settings';
  END IF;

  SELECT * INTO v_existing_member
  FROM public.group_members
  WHERE group_id = v_group.id AND user_id = v_caller_id;

  IF FOUND THEN
    IF v_existing_member.status = 'active' THEN
      UPDATE public.group_invites SET status = 'accepted', responded_at = now() WHERE id = p_invite_id;
      RETURN jsonb_build_object('success', true, 'group_id', v_group.id, 'status', 'accepted');
    ELSIF v_existing_member.status = 'removed' THEN
      UPDATE public.group_invites SET status = 'declined', responded_at = now() WHERE id = p_invite_id;
      RAISE EXCEPTION 'You were removed from this group and cannot rejoin';
    END IF;
  END IF;

  SELECT count(*)::INT INTO v_active_count
  FROM public.group_members
  WHERE group_id = v_group.id AND status = 'active';

  IF v_active_count >= v_group.max_size THEN
    RAISE EXCEPTION 'This group has reached maximum capacity';
  END IF;

  IF v_existing_member.id IS NOT NULL AND v_existing_member.status = 'left' THEN
    UPDATE public.group_members
    SET
      status = 'active',
      role = 'member',
      joined_at = now(),
      left_at = NULL,
      removed_at = NULL,
      removed_by_id = NULL
    WHERE id = v_existing_member.id;
  ELSE
    INSERT INTO public.group_members (group_id, user_id, role, status, joined_at)
    VALUES (v_group.id, v_caller_id, 'member', 'active', now());
  END IF;

  UPDATE public.group_invites
  SET status = 'accepted', responded_at = now()
  WHERE id = p_invite_id;

  UPDATE public.group_join_requests
  SET status = 'approved', reviewed_at = now()
  WHERE group_id = v_group.id AND user_id = v_caller_id AND status = 'pending';

  RETURN jsonb_build_object(
    'success', true,
    'group_id', v_group.id,
    'status', 'accepted',
    'member_count', v_active_count + 1
  );
END;
$$;

-- Grants
GRANT EXECUTE ON FUNCTION public.create_group_invite_link(UUID, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_group_invite_links(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_group_invite_link(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_invite_preview(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_with_invite(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_invite_candidates(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_connections_to_group(UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_group_invites() TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_group_invite(UUID, BOOLEAN) TO authenticated;
