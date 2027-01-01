import { supabase } from '../../lib/supabase';

export type RoomScope = 'group' | 'circle';

export const SLOW_MODE_OPTIONS = [0, 10, 30, 60, 300] as const;
export type SlowModeSeconds = (typeof SLOW_MODE_OPTIONS)[number];

export interface RoomSettings {
  pinned_note: string | null;
  pinned_note_updated_at: string | null;
  slow_mode_seconds: SlowModeSeconds;
  cooldown_remaining_seconds: number;
}

export function formatSlowModeLabel(seconds: number): string {
  if (seconds <= 0) return 'Off';
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)}m`;
}

export async function getRoomSettings(
  scope: RoomScope,
  id: string
): Promise<{ data?: RoomSettings; error?: string }> {
  if (!supabase || !id) return { error: 'Not connected.' };

  try {
    const { data, error } = await supabase.rpc('get_room_settings', {
      p_scope: scope,
      p_id: id,
    });

    if (error) {
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return {
        data: {
          pinned_note: null,
          pinned_note_updated_at: null,
          slow_mode_seconds: 0,
          cooldown_remaining_seconds: 0,
        },
      };
    }

    const rawSlow = Number(row.slow_mode_seconds) || 0;
    const slow: SlowModeSeconds = (SLOW_MODE_OPTIONS as readonly number[]).includes(rawSlow)
      ? (rawSlow as SlowModeSeconds)
      : 0;

    return {
      data: {
        pinned_note: row.pinned_note || null,
        pinned_note_updated_at: row.pinned_note_updated_at || null,
        slow_mode_seconds: slow,
        cooldown_remaining_seconds: Math.max(0, Number(row.cooldown_remaining_seconds) || 0),
      },
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not load room settings.' };
  }
}

export async function updateRoomSettings(
  scope: RoomScope,
  id: string,
  patch: { pinnedNote?: string | null; updateNote?: boolean; slowModeSeconds?: SlowModeSeconds }
): Promise<{ data?: Omit<RoomSettings, 'cooldown_remaining_seconds'>; error?: string }> {
  if (!supabase || !id) return { error: 'Not connected.' };

  try {
    const rpcName =
      scope === 'group' ? 'update_group_room_settings' : 'update_circle_room_settings';
    const idParam = scope === 'group' ? 'p_group_id' : 'p_circle_id';

    const { data, error } = await supabase.rpc(rpcName, {
      [idParam]: id,
      p_pinned_note: patch.updateNote ? patch.pinnedNote ?? '' : null,
      p_update_note: Boolean(patch.updateNote),
      p_slow_mode_seconds:
        patch.slowModeSeconds !== undefined ? patch.slowModeSeconds : null,
    });

    if (error) {
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    const rawSlow = Number(row?.slow_mode_seconds) || 0;
    const slow: SlowModeSeconds = (SLOW_MODE_OPTIONS as readonly number[]).includes(rawSlow)
      ? (rawSlow as SlowModeSeconds)
      : 0;

    return {
      data: {
        pinned_note: row?.pinned_note || null,
        pinned_note_updated_at: row?.pinned_note_updated_at || null,
        slow_mode_seconds: slow,
      },
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Could not save settings.' };
  }
}
