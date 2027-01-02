-- Priority 1 (#1): Secure Account Deletion RPC & Safe FK Handling
-- Ensures authenticated users can permanently delete only their own account
-- without failing on RESTRICT foreign keys (group_bans, groups, streak_progress_days).

-- 1. Allow group_bans.banned_by_id to become NULL if a banning admin/mod deletes their account,
--    preserving active safety bans without blocking account deletion.
ALTER TABLE public.group_bans
  ALTER COLUMN banned_by_id DROP NOT NULL;

ALTER TABLE public.group_bans
  DROP CONSTRAINT IF EXISTS group_bans_banned_by_id_fkey;

ALTER TABLE public.group_bans
  ADD CONSTRAINT group_bans_banned_by_id_fkey
  FOREIGN KEY (banned_by_id)
  REFERENCES public.accounts(id)
  ON DELETE SET NULL;

-- 2. Atomic, caller-scoped self-deletion RPC.
--    Always operates strictly on auth.uid() — never accepts an arbitrary user id parameter.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_group record;
  v_next_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account';
  END IF;

  -- Clear streak progress rows linked to this user's participant-day records
  -- (satisfies RESTRICT constraints on participant_day_a_id / participant_day_b_id).
  DELETE FROM public.streak_progress_days
  WHERE user_a_id = v_uid
     OR user_b_id = v_uid
     OR participant_day_a_id IN (SELECT id FROM public.streak_participant_days WHERE user_id = v_uid)
     OR participant_day_b_id IN (SELECT id FROM public.streak_participant_days WHERE user_id = v_uid);

  -- Transfer ownership of groups created by this user to the highest-role active remaining member,
  -- or delete the group cleanly if no active remaining members exist.
  FOR v_group IN
    SELECT id
    FROM public.groups
    WHERE created_by_id = v_uid
  LOOP
    SELECT gm.user_id
    INTO v_next_owner
    FROM public.group_members gm
    WHERE gm.group_id = v_group.id
      AND gm.user_id <> v_uid
      AND gm.status = 'active'
    ORDER BY
      CASE gm.role
        WHEN 'admin' THEN 1
        WHEN 'mod' THEN 2
        WHEN 'special' THEN 3
        ELSE 4
      END,
      gm.joined_at ASC
    LIMIT 1;

    IF v_next_owner IS NOT NULL THEN
      UPDATE public.groups
      SET created_by_id = v_next_owner,
          updated_at = now()
      WHERE id = v_group.id;

      UPDATE public.group_members
      SET role = 'admin',
          updated_at = now()
      WHERE group_id = v_group.id
        AND user_id = v_next_owner;
    ELSE
      DELETE FROM public.groups
      WHERE id = v_group.id;
    END IF;
  END LOOP;

  -- Nullify ban attribution for bans issued by this user so safety bans stay intact.
  UPDATE public.group_bans
  SET banned_by_id = NULL
  WHERE banned_by_id = v_uid;

  -- Remove auth user (cascades to public.accounts, public.profiles, sessions, identities, etc.).
  DELETE FROM auth.users
  WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_my_account() FROM anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
