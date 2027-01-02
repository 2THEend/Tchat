-- #17: Library tile in More
-- Provides authorized cross-surface access to permanently saved media assets
-- across 1:1 conversations, active/read-only Groups, and active/read-only Circles.

CREATE OR REPLACE FUNCTION public.get_my_library_items(
  p_media_type text DEFAULT NULL,
  p_limit integer DEFAULT 120
)
RETURNS TABLE(
  id uuid,
  storage_path text,
  media_type text,
  mime_type text,
  file_size_bytes bigint,
  original_filename text,
  allow_recipient_save boolean,
  is_saved boolean,
  saved_at timestamp with time zone,
  saved_by_id uuid,
  uploader_id uuid,
  uploader_name text,
  uploader_username text,
  source_kind text,
  source_id uuid,
  group_id uuid,
  source_name text,
  parent_group_name text,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 120), 1), 200);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT
    ma.id,
    ma.storage_path,
    ma.media_type,
    ma.mime_type,
    ma.file_size_bytes,
    ma.original_filename,
    ma.allow_recipient_save,
    ma.is_saved,
    COALESCE(ma.saved_at, ma.updated_at, ma.created_at) AS saved_at,
    ma.saved_by_id,
    ma.uploader_id,
    COALESCE(NULLIF(trim(up.display_name), ''), up.username, 'Member') AS uploader_name,
    COALESCE(up.username, '') AS uploader_username,
    CASE
      WHEN ma.circle_id IS NOT NULL THEN 'circle'
      WHEN ma.group_id IS NOT NULL THEN 'group'
      ELSE 'dm'
    END AS source_kind,
    CASE
      WHEN ma.circle_id IS NOT NULL THEN ma.circle_id
      WHEN ma.group_id IS NOT NULL THEN ma.group_id
      ELSE ma.conversation_id
    END AS source_id,
    COALESCE(ma.group_id, ci.group_id) AS group_id,
    CASE
      WHEN ma.circle_id IS NOT NULL THEN COALESCE(ci.name, 'Circle')
      WHEN ma.group_id IS NOT NULL THEN COALESCE(gr.name, 'Group')
      ELSE COALESCE(NULLIF(trim(other_p.display_name), ''), other_p.username, 'Chat')
    END AS source_name,
    CASE
      WHEN ma.circle_id IS NOT NULL THEN cgr.name
      ELSE NULL
    END AS parent_group_name,
    ma.created_at
  FROM public.media_assets ma
  LEFT JOIN public.profiles up ON up.id = ma.uploader_id
  -- 1:1 DM joins
  LEFT JOIN public.conversations conv ON conv.id = ma.conversation_id
  LEFT JOIN public.profiles other_p ON (
    ma.conversation_id IS NOT NULL
    AND other_p.id = CASE WHEN conv.user_a_id = v_user_id THEN conv.user_b_id ELSE conv.user_a_id END
  )
  -- Group joins
  LEFT JOIN public.groups gr ON (ma.group_id IS NOT NULL AND ma.circle_id IS NULL AND gr.id = ma.group_id)
  -- Circle joins
  LEFT JOIN public.circles ci ON (ma.circle_id IS NOT NULL AND ci.id = ma.circle_id)
  LEFT JOIN public.groups cgr ON (ci.group_id IS NOT NULL AND cgr.id = ci.group_id)
  WHERE ma.is_saved = true
    AND ma.storage_path IS NOT NULL
    AND (
      p_media_type IS NULL
      OR (p_media_type = 'visual' AND ma.media_type IN ('image', 'video'))
      OR ma.media_type = p_media_type
    )
    AND (
      -- Authorized 1:1 DM media
      (
        ma.conversation_id IS NOT NULL
        AND conv.id IS NOT NULL
        AND (conv.user_a_id = v_user_id OR conv.user_b_id = v_user_id)
        AND NOT public.are_users_blocked(conv.user_a_id, conv.user_b_id)
      )
      -- Authorized Group media
      OR (
        ma.group_id IS NOT NULL
        AND ma.circle_id IS NULL
        AND gr.id IS NOT NULL
        AND gr.lifecycle_status IN ('active', 'read_only')
        AND gr.grace_expires_at > now()
        AND EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = ma.group_id
            AND gm.user_id = v_user_id
            AND gm.status = 'active'
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.group_bans gb
          WHERE gb.group_id = ma.group_id
            AND gb.user_id = v_user_id
        )
      )
      -- Authorized Circle media
      OR (
        ma.circle_id IS NOT NULL
        AND ci.id IS NOT NULL
        AND ci.lifecycle_status <> 'deleted'
        AND cgr.id IS NOT NULL
        AND cgr.lifecycle_status IN ('active', 'read_only')
        AND cgr.grace_expires_at > now()
        AND EXISTS (
          SELECT 1 FROM public.circle_members cm
          WHERE cm.circle_id = ma.circle_id
            AND cm.user_id = v_user_id
            AND cm.status = 'active'
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.group_bans gb
          WHERE gb.group_id = ci.group_id
            AND gb.user_id = v_user_id
        )
      )
    )
  ORDER BY COALESCE(ma.saved_at, ma.updated_at, ma.created_at) DESC
  LIMIT v_limit;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_my_library_items(text, integer) TO authenticated;

-- Fast lightweight count for the Library tile in More
CREATE OR REPLACE FUNCTION public.get_my_library_count()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_count bigint := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.get_my_library_items(NULL, 200);

  RETURN COALESCE(v_count, 0);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_my_library_count() TO authenticated;
