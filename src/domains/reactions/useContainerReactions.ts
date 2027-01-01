import { useCallback, useEffect, useRef, useState } from 'react';
import { ReactionScope, ReactionsByMessageId } from './types';
import {
  applyOptimisticReaction,
  getContainerReactions,
  subscribeToContainerReactions,
  toggleMessageReaction,
} from './reactionsService';

export function useContainerReactions(
  scope: ReactionScope,
  containerId: string,
  currentUserId: string
) {
  const [reactionsByMessage, setReactionsByMessage] = useState<ReactionsByMessageId>({});
  const [reactionNotice, setReactionNotice] = useState<string | null>(null);
  const [isSchemaPending, setIsSchemaPending] = useState(false);
  const isMountedRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = useCallback((text: string) => {
    if (!isMountedRef.current) return;
    setReactionNotice(text);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setReactionNotice(null);
    }, 3200);
  }, []);

  const loadReactions = useCallback(async () => {
    if (!containerId || !currentUserId) return;
    const res = await getContainerReactions(scope, containerId, currentUserId);
    if (!isMountedRef.current) return;
    if (res.isSchemaPending) {
      setIsSchemaPending(true);
      setReactionsByMessage({});
      return;
    }
    setIsSchemaPending(false);
    if (res.data) {
      setReactionsByMessage(res.data);
    }
  }, [scope, containerId, currentUserId]);

  useEffect(() => {
    setReactionsByMessage({});
    setIsSchemaPending(false);
    loadReactions();
  }, [loadReactions]);

  useEffect(() => {
    if (!containerId || isSchemaPending) return;
    return subscribeToContainerReactions(scope, containerId, () => {
      loadReactions();
    });
  }, [scope, containerId, isSchemaPending, loadReactions]);

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!containerId || !messageId || messageId.startsWith('temp-')) return;

      const prevList = reactionsByMessage[messageId] || [];
      const optimisticList = applyOptimisticReaction(prevList, emoji);

      setReactionsByMessage((prev) => ({
        ...prev,
        [messageId]: optimisticList,
      }));

      const res = await toggleMessageReaction(scope, containerId, messageId, emoji);
      if (!isMountedRef.current) return;

      if (res.error || !res.data) {
        // Roll back optimistic update — never fake persisted reactions
        setReactionsByMessage((prev) => {
          const next = { ...prev };
          if (prevList.length > 0) {
            next[messageId] = prevList;
          } else {
            delete next[messageId];
          }
          return next;
        });
        if (res.isSchemaPending) {
          setIsSchemaPending(true);
        }
        showNotice(res.error || 'Could not save reaction.');
        return;
      }

      setReactionsByMessage((prev) => {
        const next = { ...prev };
        if (res.data!.reactions.length > 0) {
          next[messageId] = res.data!.reactions;
        } else {
          delete next[messageId];
        }
        return next;
      });
    },
    [scope, containerId, reactionsByMessage, showNotice]
  );

  const removeMessageReactions = useCallback((messageId: string) => {
    setReactionsByMessage((prev) => {
      if (!(messageId in prev)) return prev;
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  return {
    reactionsByMessage,
    reactionNotice,
    isReactionsSchemaPending: isSchemaPending,
    toggleReaction,
    removeMessageReactions,
    reloadReactions: loadReactions,
  };
}
