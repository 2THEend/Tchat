/**
 * Group Invite Links & Direct Connection Invites Service
 * Handles revocable/expiring shareable links and in-app invites to connections.
 */

import { supabase } from '../../lib/supabase';
import { GroupLifetime, GroupServiceResult, GroupVisibility } from './types';

export interface GroupInviteLink {
  id: string;
  group_id: string;
  code: string;
  max_uses: number | null;
  uses_count: number;
  expires_at: string;
  created_at: string;
  created_by_name?: string;
}

export interface GroupInvitePreview {
  valid: boolean;
  error?: string;
  code?: string;
  link_expires_at?: string;
  max_uses?: number | null;
  uses_count?: number;
  is_member?: boolean;
  group?: {
    id: string;
    name: string;
    reason: string;
    cover_url: string | null;
    lifetime: GroupLifetime;
    expires_at: string;
    visibility: GroupVisibility;
    max_size: number;
    member_count: number;
    lifecycle_status: string;
    admin_name: string;
  };
}

export type InviteCandidateStatus =
  | 'available'
  | 'invited'
  | 'member'
  | 'removed'
  | 'banned'
  | 'blocked';

export interface GroupInviteCandidate {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  candidate_status: InviteCandidateStatus;
}

export interface MyGroupInvite {
  id: string;
  group_id: string;
  group_name: string;
  group_reason: string;
  group_cover_url: string | null;
  group_lifetime: GroupLifetime;
  group_expires_at: string;
  group_member_count: number;
  group_max_size: number;
  inviter_id: string;
  inviter_name: string;
  inviter_username: string;
  inviter_avatar_url: string | null;
  created_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITE_CODE_REGEX = /^[a-f0-9]{12,24}$/i;

export function buildGroupInviteUrl(code: string): string {
  if (typeof window === 'undefined') {
    return `?invite=${encodeURIComponent(code)}`;
  }
  const url = new URL(window.location.origin);
  url.pathname = '/';
  url.searchParams.set('invite', code);
  return url.toString();
}

export function extractInviteCodeFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || UUID_REGEX.test(trimmed)) return null;

  try {
    if (trimmed.includes('://') || trimmed.includes('?invite=')) {
      const parsed = new URL(trimmed.includes('://') ? trimmed : `https://tchat.app/${trimmed.replace(/^\//, '')}`);
      const code = parsed.searchParams.get('invite')?.trim();
      if (code && /^[a-z0-9_-]{8,32}$/i.test(code)) {
        return code.toLowerCase();
      }
      return null;
    }
  } catch {
    // Fall through to raw code check
  }

  if (INVITE_CODE_REGEX.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  return null;
}

export async function createGroupInviteLink(
  groupId: string,
  expiresInHours: number | null,
  maxUses: number | null
): Promise<GroupServiceResult<GroupInviteLink>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('create_group_invite_link', {
    p_group_id: groupId,
    p_expires_in_hours: expiresInHours,
    p_max_uses: maxUses,
  });
  if (error) return { data: null, error: error.message };
  return { data: data as GroupInviteLink, error: null };
}

export async function listGroupInviteLinks(
  groupId: string
): Promise<GroupServiceResult<GroupInviteLink[]>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('list_group_invite_links', {
    p_group_id: groupId,
  });
  if (error) return { data: null, error: error.message };
  return { data: (data || []) as GroupInviteLink[], error: null };
}

export async function revokeGroupInviteLink(
  linkId: string
): Promise<GroupServiceResult<{ success: boolean }>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('revoke_group_invite_link', {
    p_link_id: linkId,
  });
  if (error) return { data: null, error: error.message };
  return { data: data as { success: boolean }, error: null };
}

export async function getGroupInvitePreview(
  code: string
): Promise<GroupServiceResult<GroupInvitePreview>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('get_group_invite_preview', {
    p_code: code.trim(),
  });
  if (error) return { data: null, error: error.message };
  return { data: data as GroupInvitePreview, error: null };
}

export async function joinGroupWithInvite(
  code: string
): Promise<GroupServiceResult<{ group_id: string; already_member: boolean; member_count: number }>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('join_group_with_invite', {
    p_code: code.trim(),
  });
  if (error) return { data: null, error: error.message };
  return {
    data: data as { group_id: string; already_member: boolean; member_count: number },
    error: null,
  };
}

export async function getGroupInviteCandidates(
  groupId: string
): Promise<GroupServiceResult<GroupInviteCandidate[]>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('get_group_invite_candidates', {
    p_group_id: groupId,
  });
  if (error) return { data: null, error: error.message };
  return { data: (data || []) as GroupInviteCandidate[], error: null };
}

export async function inviteConnectionsToGroup(
  groupId: string,
  inviteeIds: string[]
): Promise<GroupServiceResult<{ sent_count: number; skipped_count: number }>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('invite_connections_to_group', {
    p_group_id: groupId,
    p_invitee_ids: inviteeIds,
  });
  if (error) return { data: null, error: error.message };
  return {
    data: data as { sent_count: number; skipped_count: number },
    error: null,
  };
}

export async function getMyGroupInvites(): Promise<GroupServiceResult<MyGroupInvite[]>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('get_my_group_invites');
  if (error) return { data: null, error: error.message };
  return { data: (data || []) as MyGroupInvite[], error: null };
}

export async function respondToGroupInvite(
  inviteId: string,
  accept: boolean
): Promise<GroupServiceResult<{ success: boolean; group_id: string; status: string }>> {
  if (!supabase) return { data: null, error: 'Database unavailable.' };
  const { data, error } = await supabase.rpc('respond_to_group_invite', {
    p_invite_id: inviteId,
    p_accept: accept,
  });
  if (error) return { data: null, error: error.message };
  return {
    data: data as { success: boolean; group_id: string; status: string },
    error: null,
  };
}
