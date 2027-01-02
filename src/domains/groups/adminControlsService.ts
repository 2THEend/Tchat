/**
 * Tchat: Expanded Group Admin Controls Service Layer
 * Wraps update_group_details, mute_group_member, get_group_member_mutes, and list_group_bans.
 */

import { supabase } from '../../lib/supabase';
import { GroupAccessMode, GroupServiceResult, GroupVisibility } from './types';
import { emitGroupEvent } from './events';

export interface UpdateGroupDetailsInput {
  groupId: string;
  currentUserId: string;
  name: string;
  reason: string;
  visibility: GroupVisibility;
  accessMode: GroupAccessMode;
  joiningQuestion?: string | null;
  coverFile?: File | null;
  clearCover?: boolean;
}

export interface GroupBanEntry {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  reason: string | null;
  created_at: string;
}

export interface GroupMuteEntry {
  user_id: string;
  muted_until: string;
}

export async function updateGroupDetails(
  input: UpdateGroupDetailsInput
): Promise<GroupServiceResult<{ id: string; cover_url: string | null }>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  let uploadedCoverUrl: string | null = null;

  try {
    if (input.coverFile) {
      const ext = input.coverFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const cleanExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'jpg';
      const filePath = `${input.currentUserId}/groups/cover-${Date.now()}.${cleanExt}`;

      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(filePath, input.coverFile, {
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadErr) {
        return { data: null, error: `Could not upload cover photo: ${uploadErr.message}` };
      }

      const { data: publicData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);
      uploadedCoverUrl = publicData?.publicUrl || null;
    }

    const { data, error } = await supabase.rpc('update_group_details', {
      p_group_id: input.groupId,
      p_name: input.name.trim(),
      p_reason: input.reason.trim(),
      p_cover_url: uploadedCoverUrl,
      p_clear_cover: Boolean(input.clearCover && !uploadedCoverUrl),
      p_visibility: input.visibility,
      p_access_mode: input.accessMode,
      p_joining_question:
        input.accessMode === 'question' ? input.joiningQuestion?.trim() || null : null,
    });

    if (error) {
      return { data: null, error: error.message };
    }

    emitGroupEvent('group:updated', input.groupId, { name: input.name.trim() });
    return { data: data as { id: string; cover_url: string | null }, error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to update group.',
    };
  }
}

export async function muteGroupMember(
  groupId: string,
  targetUserId: string,
  durationMinutes: number
): Promise<GroupServiceResult<{ success: boolean; muted_until: string | null }>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('mute_group_member', {
      p_group_id: groupId,
      p_target_user_id: targetUserId,
      p_duration_minutes: durationMinutes,
    });

    if (error) {
      return { data: null, error: error.message };
    }

    return {
      data: data as { success: boolean; muted_until: string | null },
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to update mute status.',
    };
  }
}

export async function getGroupMemberMutes(
  groupId: string
): Promise<Record<string, string>> {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase.rpc('get_group_member_mutes', {
      p_group_id: groupId,
    });
    if (error || !Array.isArray(data)) return {};
    const map: Record<string, string> = {};
    for (const row of data as GroupMuteEntry[]) {
      if (row.user_id && row.muted_until) {
        map[row.user_id] = row.muted_until;
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function listGroupBans(
  groupId: string
): Promise<GroupServiceResult<GroupBanEntry[]>> {
  if (!supabase) {
    return { data: [], error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('list_group_bans', {
      p_group_id: groupId,
    });
    if (error) {
      return { data: [], error: error.message };
    }
    return {
      data: Array.isArray(data) ? (data as GroupBanEntry[]) : [],
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: [],
      error: err instanceof Error ? err.message : 'Failed to load banned users.',
    };
  }
}
