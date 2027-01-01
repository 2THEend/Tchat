import { supabase } from '../../lib/supabase';
import { ReactionScope } from '../reactions/types';
import { clearSignedUrlCache } from '../media/mediaService';
import { emitConversationEvent } from '../conversations/events';

export interface DeleteMessageResult {
  deleted: boolean;
  error?: string;
}

export async function deleteChatMessage(
  scope: ReactionScope,
  containerId: string,
  messageId: string
): Promise<DeleteMessageResult> {
  if (!supabase) {
    return { deleted: false, error: 'Not connected.' };
  }

  try {
    const { data, error } = await supabase.rpc('delete_chat_message', {
      p_scope: scope,
      p_container_id: containerId,
      p_message_id: messageId,
    });

    if (error) {
      return { deleted: false, error: error.message || 'Could not remove message.' };
    }

    const row = Array.isArray(data) ? data[0] : data;
    const storagePath: string | null = row?.media_storage_path || null;

    if (storagePath) {
      clearSignedUrlCache(storagePath);
      supabase.storage
        .from('conversation-media')
        .remove([storagePath])
        .catch(() => {
          // Best-effort storage cleanup
        });
    }

    if (scope === 'dm') {
      emitConversationEvent({
        type: 'conversation:activity_updated',
        conversationId: containerId,
        lastActivityAt: row?.last_activity_at || new Date().toISOString(),
      });
    }

    return { deleted: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Could not remove message.';
    return { deleted: false, error: message };
  }
}
