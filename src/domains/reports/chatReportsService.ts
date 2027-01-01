import { supabase } from '../../lib/supabase';
import { FeedReportReason } from '../feed/types';
import { ReactionScope } from '../reactions/types';

export interface ChatReportResult {
  id?: string;
  error?: string;
}

export async function reportChatMessage(params: {
  scope: ReactionScope;
  containerId: string;
  messageId: string;
  reason: FeedReportReason;
  details?: string;
}): Promise<ChatReportResult> {
  if (!supabase) {
    return { error: 'Not connected.' };
  }

  try {
    const { data, error } = await supabase.rpc('report_chat_message', {
      p_scope: params.scope,
      p_container_id: params.containerId,
      p_message_id: params.messageId,
      p_reason: params.reason,
      p_details: params.details?.trim() || null,
    });

    if (error) {
      return { error: error.message || 'Could not submit report.' };
    }

    return { id: data as string };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Could not submit report.';
    return { error: message };
  }
}
