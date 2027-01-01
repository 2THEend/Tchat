import { supabase } from '../../lib/supabase';
import {
  MessageReactionRow,
  MessageReactionSummary,
  ReactionScope,
  ReactionServiceResult,
  ReactionsByMessageId,
} from './types';

function isSchemaMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42P01' ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function normalizeReactionSummaries(raw: unknown): MessageReactionSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is { emoji: string; count?: number; reacted_by_me?: boolean } =>
      Boolean(item && typeof (item as { emoji?: unknown }).emoji === 'string')
    )
    .map((item) => ({
      emoji: item.emoji,
      count: Number(item.count) || 0,
      reacted_by_me: Boolean(item.reacted_by_me),
    }))
    .filter((item) => item.count > 0);
}

export function aggregateReactionRows(
  rows: MessageReactionRow[],
  currentUserId: string
): ReactionsByMessageId {
  const byMessage = new Map<
    string,
    Map<string, { emoji: string; count: number; reacted_by_me: boolean; firstAt: string }>
  >();

  for (const row of rows) {
    let emojiMap = byMessage.get(row.message_id);
    if (!emojiMap) {
      emojiMap = new Map();
      byMessage.set(row.message_id, emojiMap);
    }

    const existing = emojiMap.get(row.emoji);
    if (existing) {
      existing.count += 1;
      if (row.user_id === currentUserId) existing.reacted_by_me = true;
      if (row.created_at < existing.firstAt) existing.firstAt = row.created_at;
    } else {
      emojiMap.set(row.emoji, {
        emoji: row.emoji,
        count: 1,
        reacted_by_me: row.user_id === currentUserId,
        firstAt: row.created_at,
      });
    }
  }

  const result: ReactionsByMessageId = {};
  for (const [messageId, emojiMap] of byMessage.entries()) {
    result[messageId] = Array.from(emojiMap.values())
      .sort((a, b) => b.count - a.count || a.firstAt.localeCompare(b.firstAt))
      .map(({ emoji, count, reacted_by_me }) => ({ emoji, count, reacted_by_me }));
  }
  return result;
}

export function applyOptimisticReaction(
  current: MessageReactionSummary[] | undefined,
  emoji: string
): MessageReactionSummary[] {
  const list = current ? current.map((item) => ({ ...item })) : [];
  const idx = list.findIndex((item) => item.emoji === emoji);

  if (idx === -1) {
    list.push({ emoji, count: 1, reacted_by_me: true });
    return list;
  }

  const target = list[idx];
  if (target.reacted_by_me) {
    if (target.count <= 1) {
      list.splice(idx, 1);
    } else {
      target.count -= 1;
      target.reacted_by_me = false;
    }
  } else {
    target.count += 1;
    target.reacted_by_me = true;
  }

  return list.sort((a, b) => b.count - a.count);
}

export async function getContainerReactions(
  scope: ReactionScope,
  containerId: string,
  currentUserId: string
): Promise<ReactionServiceResult<ReactionsByMessageId>> {
  if (!supabase || !containerId) {
    return { data: {} };
  }

  try {
    const { data, error } = await supabase
      .from('message_reactions')
      .select('id, scope, container_id, message_id, user_id, emoji, created_at')
      .eq('scope', scope)
      .eq('container_id', containerId);

    if (error) {
      if (isSchemaMissingError(error)) {
        return { data: {}, isSchemaPending: true };
      }
      return { data: {}, error: error.message };
    }

    return {
      data: aggregateReactionRows((data || []) as MessageReactionRow[], currentUserId),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Could not load reactions.';
    return { data: {}, error: message };
  }
}

export async function toggleMessageReaction(
  scope: ReactionScope,
  containerId: string,
  messageId: string,
  emoji: string
): Promise<ReactionServiceResult<{ reacted: boolean; reactions: MessageReactionSummary[] }>> {
  if (!supabase) return { error: 'Not connected.' };

  const cleanEmoji = emoji.trim();
  if (!cleanEmoji || cleanEmoji.length > 8) {
    return { error: 'Invalid reaction.' };
  }

  try {
    const { data, error } = await supabase.rpc('toggle_message_reaction', {
      p_scope: scope,
      p_container_id: containerId,
      p_message_id: messageId,
      p_emoji: cleanEmoji,
    });

    if (error) {
      if (isSchemaMissingError(error)) {
        return {
          isSchemaPending: true,
          error: 'Reactions will activate once the database migration runs.',
        };
      }
      return { error: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    return {
      data: {
        reacted: Boolean(row?.reacted),
        reactions: normalizeReactionSummaries(row?.reactions),
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Could not update reaction.';
    return { error: message };
  }
}

export function subscribeToContainerReactions(
  scope: ReactionScope,
  containerId: string,
  onChange: () => void
): () => void {
  if (!supabase || !containerId) return () => {};

  const channel = supabase
    .channel(`message_reactions:${scope}:${containerId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'message_reactions',
        filter: `container_id=eq.${containerId}`,
      },
      (payload) => {
        const nextRow = payload.new as Partial<MessageReactionRow> | null;
        const oldRow = payload.old as Partial<MessageReactionRow> | null;
        const rowScope = nextRow?.scope || oldRow?.scope;
        if (!rowScope || rowScope === scope) {
          onChange();
        }
      }
    )
    .subscribe();

  return () => {
    supabase?.removeChannel(channel);
  };
}
