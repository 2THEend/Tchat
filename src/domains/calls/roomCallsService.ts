/**
 * Tchat #21: Group & Circle Room Calls Service
 * Authoritative RPC wrappers + Realtime Postgres change subscriptions.
 */

import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

export type RoomCallScope = 'group' | 'circle';
export type RoomCallMode = 'audio' | 'video';

export interface RoomCallParticipant {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_muted: boolean;
  is_camera_on: boolean;
  joined_at: string;
  last_seen_at: string;
}

export interface RoomCall {
  id: string;
  scope_type: RoomCallScope;
  scope_id: string;
  group_id: string;
  circle_id: string | null;
  started_by: string;
  title: string | null;
  mode: RoomCallMode;
  status: 'active' | 'ended';
  created_at: string;
  ended_at: string | null;
  participants: RoomCallParticipant[];
}

export interface RoomCallResult<T> {
  data?: T;
  error?: string;
}

function normalizeRoomCall(raw: unknown): RoomCall | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    scope_type: r.scope_type === 'circle' ? 'circle' : 'group',
    scope_id: String(r.scope_id || ''),
    group_id: String(r.group_id || ''),
    circle_id: typeof r.circle_id === 'string' ? r.circle_id : null,
    started_by: String(r.started_by || ''),
    title: typeof r.title === 'string' ? r.title : null,
    mode: r.mode === 'video' ? 'video' : 'audio',
    status: r.status === 'ended' ? 'ended' : 'active',
    created_at: String(r.created_at || new Date().toISOString()),
    ended_at: typeof r.ended_at === 'string' ? r.ended_at : null,
    participants: Array.isArray(r.participants)
      ? (r.participants as RoomCallParticipant[])
      : [],
  };
}

export async function getActiveRoomCall(
  scopeType: RoomCallScope,
  scopeId: string
): Promise<RoomCallResult<RoomCall | null>> {
  if (!supabase) return { data: null, error: 'Supabase client is not initialized.' };
  try {
    const { data, error } = await supabase.rpc('get_active_room_call', {
      p_scope_type: scopeType,
      p_scope_id: scopeId,
    });
    if (error) return { data: null, error: error.message };
    return { data: normalizeRoomCall(data) };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to load room call.',
    };
  }
}

export async function startRoomCall(
  scopeType: RoomCallScope,
  scopeId: string,
  mode: RoomCallMode = 'audio',
  title?: string | null
): Promise<RoomCallResult<RoomCall>> {
  if (!supabase) return { error: 'Supabase client is not initialized.' };
  try {
    const { data, error } = await supabase.rpc('start_room_call', {
      p_scope_type: scopeType,
      p_scope_id: scopeId,
      p_mode: mode,
      p_title: title?.trim() || null,
    });
    if (error) return { error: error.message };
    const call = normalizeRoomCall(data);
    if (!call) return { error: 'Could not start room call.' };
    return { data: call };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to start room call.',
    };
  }
}

export async function joinRoomCall(
  callId: string,
  isCameraOn = false
): Promise<RoomCallResult<RoomCall>> {
  if (!supabase) return { error: 'Supabase client is not initialized.' };
  try {
    const { data, error } = await supabase.rpc('join_room_call', {
      p_call_id: callId,
      p_is_camera_on: isCameraOn,
    });
    if (error) return { error: error.message };
    const call = normalizeRoomCall(data);
    if (!call) return { error: 'Could not join room call.' };
    return { data: call };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to join room call.',
    };
  }
}

export async function updateRoomCallParticipantState(
  callId: string,
  isMuted: boolean,
  isCameraOn: boolean
): Promise<RoomCallResult<RoomCall | null>> {
  if (!supabase) return { error: 'Supabase client is not initialized.' };
  try {
    const { data, error } = await supabase.rpc('update_room_call_participant_state', {
      p_call_id: callId,
      p_is_muted: isMuted,
      p_is_camera_on: isCameraOn,
    });
    if (error) return { error: error.message };
    return { data: normalizeRoomCall(data) };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to update call state.',
    };
  }
}

export async function heartbeatRoomCallParticipant(callId: string): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.rpc('heartbeat_room_call_participant', { p_call_id: callId });
  } catch {
    // Non-fatal heartbeat failure
  }
}

export async function leaveRoomCall(callId: string): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.rpc('leave_room_call', { p_call_id: callId });
  } catch {
    // Best-effort leave
  }
}

export async function endRoomCallForAll(
  callId: string
): Promise<RoomCallResult<{ success: boolean }>> {
  if (!supabase) return { error: 'Supabase client is not initialized.' };
  try {
    const { error } = await supabase.rpc('end_room_call', { p_call_id: callId });
    if (error) return { error: error.message };
    return { data: { success: true } };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to end room call.',
    };
  }
}

/**
 * Subscribes to live start/end/participant changes for a Group or Circle room call.
 * Triggers `onChange` whenever the active call should be refetched from the server.
 */
export function subscribeToRoomCallUpdates(
  scopeType: RoomCallScope,
  scopeId: string,
  activeCallId: string | null,
  onChange: () => void
): () => void {
  if (!supabase) return () => {};

  const channelName = `room-call-watch:${scopeType}:${scopeId}:${activeCallId || 'none'}`;
  const channel: RealtimeChannel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_calls',
        filter: `scope_id=eq.${scopeId}`,
      },
      () => onChange()
    );

  if (activeCallId) {
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_call_participants',
        filter: `call_id=eq.${activeCallId}`,
      },
      () => onChange()
    );
  }

  channel.subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
