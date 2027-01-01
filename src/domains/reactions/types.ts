export type ReactionScope = 'dm' | 'group' | 'circle';

export interface MessageReactionSummary {
  emoji: string;
  count: number;
  reacted_by_me: boolean;
}

export interface MessageReactionRow {
  id: string;
  scope: ReactionScope;
  container_id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export type ReactionsByMessageId = Record<string, MessageReactionSummary[]>;

export interface ReactionServiceResult<T> {
  data?: T;
  error?: string;
  isSchemaPending?: boolean;
}
