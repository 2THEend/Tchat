/**
 * Local manual "marked unread" state for 1:1 conversations.
 * Scoped per authenticated user in localStorage and synced across views
 * via an in-memory subscriber set + storage events.
 *
 * Note: Never fabricates numeric unread counts; UI renders a quiet blue dot
 * when a conversation is manually marked unread with 0 real unread messages.
 */

const STORAGE_PREFIX = 'tchat_manual_unread_';
const listeners = new Set<() => void>();

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function readSet(userId?: string): Set<string> {
  if (!userId || typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

function writeSet(userId: string, set: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const values = Array.from(set);
    if (values.length === 0) {
      window.localStorage.removeItem(storageKey(userId));
    } else {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(values));
    }
  } catch {
    // Ignore storage quota errors
  }
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function getManualUnreadIds(userId?: string): Set<string> {
  return readSet(userId);
}

export function setConversationManualUnread(
  userId: string | undefined,
  conversationId: string,
  isUnread: boolean
): void {
  if (!userId || !conversationId) return;
  const set = readSet(userId);
  const had = set.has(conversationId);
  if (isUnread && !had) {
    set.add(conversationId);
    writeSet(userId, set);
  } else if (!isUnread && had) {
    set.delete(conversationId);
    writeSet(userId, set);
  }
}

export function clearConversationManualUnread(
  userId: string | undefined,
  conversationId: string
): void {
  setConversationManualUnread(userId, conversationId, false);
}

export function subscribeManualUnread(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith(STORAGE_PREFIX)) {
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
