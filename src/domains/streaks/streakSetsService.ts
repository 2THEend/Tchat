/**
 * Streak Sets & Multi-Send Service Layer (#20)
 * Private owner-only lists of 1:1 chats for sending a single photo, video,
 * or short message privately to multiple friends at once.
 */

import { supabase } from '../../lib/supabase';
import { sendMessage } from '../conversations/conversationsService';
import { uploadMediaFile } from '../media/mediaService';

export interface StreakSummaryItem {
  id: string;
  type: 'chat' | 'photo' | 'video';
  state: 'active' | 'dormant';
  progress_count: number;
  has_qualifying_today: boolean;
}

export interface StreakEligibleConversation {
  conversation_id: string;
  other_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  last_activity_at: string | null;
  active_streaks: StreakSummaryItem[];
}

export interface StreakSetMember {
  conversation_id: string;
  other_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_available: boolean;
  active_streaks: StreakSummaryItem[];
}

export interface StreakSet {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  members: StreakSetMember[];
}

export interface MultiSendRecipient {
  conversationId: string;
  name: string;
  username: string;
  avatarUrl?: string | null;
}

export type MultiSendStatus = 'pending' | 'sending' | 'sent' | 'failed';

export interface MultiSendItemResult {
  conversationId: string;
  status: MultiSendStatus;
  error?: string;
}

export interface StreakSetsResult<T> {
  data?: T;
  error?: string;
}

export async function getMyStreakSets(): Promise<StreakSetsResult<StreakSet[]>> {
  if (!supabase) {
    return { data: [], error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('get_my_streak_sets');
    if (error) {
      return { data: [], error: error.message };
    }
    return { data: Array.isArray(data) ? (data as StreakSet[]) : [] };
  } catch (err: unknown) {
    return {
      data: [],
      error: err instanceof Error ? err.message : 'Failed to load streak sets.',
    };
  }
}

export async function getStreakEligibleConversations(): Promise<
  StreakSetsResult<StreakEligibleConversation[]>
> {
  if (!supabase) {
    return { data: [], error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('get_streak_eligible_conversations');
    if (error) {
      return { data: [], error: error.message };
    }
    return {
      data: Array.isArray(data) ? (data as StreakEligibleConversation[]) : [],
    };
  } catch (err: unknown) {
    return {
      data: [],
      error: err instanceof Error ? err.message : 'Failed to load conversations.',
    };
  }
}

export async function saveStreakSet(
  setId: string | null,
  name: string,
  conversationIds: string[]
): Promise<StreakSetsResult<{ id: string; name: string; conversation_ids: string[] }>> {
  if (!supabase) {
    return { error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('save_streak_set', {
      p_set_id: setId,
      p_name: name.trim(),
      p_conversation_ids: conversationIds,
    });
    if (error) {
      return { error: error.message };
    }
    return { data: data as { id: string; name: string; conversation_ids: string[] } };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to save streak set.',
    };
  }
}

export async function deleteStreakSet(
  setId: string
): Promise<StreakSetsResult<{ success: boolean }>> {
  if (!supabase) {
    return { error: 'Supabase client is not initialized.' };
  }

  try {
    const { error } = await supabase.rpc('delete_streak_set', {
      p_set_id: setId,
    });
    if (error) {
      return { error: error.message };
    }
    return { data: { success: true } };
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : 'Failed to delete streak set.',
    };
  }
}

/**
 * Sends a single text and/or media update as normal private 1:1 messages.
 * Uploads media separately per conversation to preserve existing 1:1 storage RLS
 * and 24-hour expiration rules.
 */
export async function sendToMultipleConversations(params: {
  conversationIds: string[];
  text: string;
  file: File | null;
  allowRecipientSave: boolean;
  onProgress?: (result: MultiSendItemResult) => void;
}): Promise<MultiSendItemResult[]> {
  const { conversationIds, text, file, allowRecipientSave, onProgress } = params;
  const trimmedText = text.trim();
  const results: MultiSendItemResult[] = [];

  for (const conversationId of conversationIds) {
    onProgress?.({ conversationId, status: 'sending' });

    try {
      if (file) {
        const uploadRes = await uploadMediaFile(conversationId, file, {
          allowRecipientSave,
        });
        if (uploadRes.error || !uploadRes.data) {
          const item: MultiSendItemResult = {
            conversationId,
            status: 'failed',
            error: uploadRes.error || 'Could not upload media.',
          };
          results.push(item);
          onProgress?.(item);
          continue;
        }

        const msgRes = await sendMessage(
          conversationId,
          trimmedText,
          'media',
          uploadRes.data.id
        );
        if (msgRes.error) {
          const item: MultiSendItemResult = {
            conversationId,
            status: 'failed',
            error: msgRes.error,
          };
          results.push(item);
          onProgress?.(item);
          continue;
        }
      } else {
        const msgRes = await sendMessage(conversationId, trimmedText, 'text');
        if (msgRes.error) {
          const item: MultiSendItemResult = {
            conversationId,
            status: 'failed',
            error: msgRes.error,
          };
          results.push(item);
          onProgress?.(item);
          continue;
        }
      }

      const item: MultiSendItemResult = { conversationId, status: 'sent' };
      results.push(item);
      onProgress?.(item);
    } catch (err: unknown) {
      const item: MultiSendItemResult = {
        conversationId,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Failed to send.',
      };
      results.push(item);
      onProgress?.(item);
    }
  }

  return results;
}
