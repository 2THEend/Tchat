/**
 * Conversation State, Persistent Drafts & Pinned Chats Layer for Tchat.
 *
 * Manages lightweight client-side persistence for:
 * 1. Active conversation ID (via sessionStorage and URL hash #c=<id>)
 *    to survive mobile browser tab reloads and background suspensions.
 * 2. In-progress text drafts (via localStorage keyed by scope & room id:
 *    dm / group / circle) so unsent text survives leaving chats and app restarts.
 * 3. Pinned 1:1 conversations (via localStorage keyed by userId, max 5)
 *    surfaced first on Home and in the Switcher tray.
 *
 * Rules:
 * - DO NOT serialize or store File/Blob objects in web storage.
 * - Supabase RLS and server-side authorization remain the source of truth.
 */

const ACTIVE_CONV_STORAGE_KEY = 'tchat_active_conv_id';
const DRAFT_STORAGE_PREFIX = 'tchat_draft_';
const PINNED_CONVS_PREFIX = 'tchat_pinned_convs_v1_';
const MAX_PINNED_CONVERSATIONS = 5;

export type DraftScope = 'dm' | 'group' | 'circle';

const draftListeners = new Set<() => void>();
const pinnedListeners = new Set<() => void>();

function notifyDraftListeners(): void {
  draftListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function notifyPinnedListeners(): void {
  pinnedListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function draftStorageKey(scope: DraftScope, roomId: string): string {
  // Keep DM key compatible with legacy prefix so existing logic stays simple
  return scope === 'dm'
    ? `${DRAFT_STORAGE_PREFIX}${roomId}`
    : `${DRAFT_STORAGE_PREFIX}${scope}_${roomId}`;
}

/**
 * Extracts conversation ID from the URL hash (e.g. #c=uuid or #conversation=uuid)
 */
export function getConversationIdFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash;
    if (!hash) return null;
    const match = hash.match(/^#(?:c|conv|conversation)=([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Retrieves the persisted active conversation ID from URL hash or sessionStorage.
 */
export function getStoredActiveConversationId(): string | null {
  const hashId = getConversationIdFromHash();
  if (hashId) return hashId;

  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(ACTIVE_CONV_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Persists the currently active conversation ID.
 */
export function storeActiveConversationId(conversationId: string): void {
  if (typeof window === 'undefined' || !conversationId) return;
  try {
    window.sessionStorage.setItem(ACTIVE_CONV_STORAGE_KEY, conversationId);
    const newHash = `#c=${encodeURIComponent(conversationId)}`;
    if (window.location.hash !== newHash) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search + newHash
      );
    }
  } catch {
    // Gracefully handle storage errors
  }
}

/**
 * Clears the stored active conversation ID when user leaves the conversation.
 */
export function clearStoredActiveConversationId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ACTIVE_CONV_STORAGE_KEY);
    if (window.location.hash && /^#(?:c|conv|conversation)=/.test(window.location.hash)) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search
      );
    }
  } catch {
    // Gracefully handle errors
  }
}

/**
 * Persists an unsent text draft for any room (dm / group / circle) in localStorage.
 * Strictly accepts string only. NEVER persists File objects.
 */
export function storeRoomDraft(scope: DraftScope, roomId: string, draftText: string): void {
  if (typeof window === 'undefined' || !roomId) return;
  try {
    const key = draftStorageKey(scope, roomId);
    if (draftText && draftText.trim().length > 0) {
      window.localStorage.setItem(key, draftText);
    } else {
      window.localStorage.removeItem(key);
    }
    notifyDraftListeners();
  } catch {
    // Gracefully ignore quota errors
  }
}

/**
 * Retrieves the saved unsent text draft for any room (dm / group / circle).
 */
export function getRoomDraft(scope: DraftScope, roomId: string): string {
  if (typeof window === 'undefined' || !roomId) return '';
  try {
    return window.localStorage.getItem(draftStorageKey(scope, roomId)) || '';
  } catch {
    return '';
  }
}

/**
 * Clears the saved text draft for any room upon successful send.
 */
export function clearRoomDraft(scope: DraftScope, roomId: string): void {
  if (typeof window === 'undefined' || !roomId) return;
  try {
    window.localStorage.removeItem(draftStorageKey(scope, roomId));
    notifyDraftListeners();
  } catch {
    // Gracefully ignore
  }
}

/**
 * DM draft helpers (preserve existing imports cleanly).
 */
export function storeConversationDraft(conversationId: string, draftText: string): void {
  storeRoomDraft('dm', conversationId, draftText);
}

export function getConversationDraft(conversationId: string): string {
  return getRoomDraft('dm', conversationId);
}

export function clearConversationDraft(conversationId: string): void {
  clearRoomDraft('dm', conversationId);
}

/**
 * Returns a snapshot map of all non-empty DM drafts (conversationId -> text).
 */
export function getAllConversationDrafts(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const map: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(DRAFT_STORAGE_PREFIX)) continue;
      const rest = key.slice(DRAFT_STORAGE_PREFIX.length);
      if (rest.startsWith('group_') || rest.startsWith('circle_')) continue;
      const val = window.localStorage.getItem(key);
      if (val && val.trim().length > 0) {
        map[rest] = val;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return map;
}

/**
 * Subscribes to draft changes (both in-tab and cross-tab storage events).
 */
export function subscribeDraftChanges(listener: () => void): () => void {
  draftListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith(DRAFT_STORAGE_PREFIX)) {
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    draftListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/* ------------------------------------------------------------------ */
/* Pinned 1:1 Conversations (localStorage per user, max 5)             */
/* ------------------------------------------------------------------ */

function pinnedStorageKey(userId?: string): string {
  return `${PINNED_CONVS_PREFIX}${userId || 'anon'}`;
}

export function getPinnedConversationIds(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(pinnedStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, MAX_PINNED_CONVERSATIONS)
      : [];
  } catch {
    return [];
  }
}

export function isConversationPinned(userId: string | undefined, conversationId: string): boolean {
  return getPinnedConversationIds(userId).includes(conversationId);
}

export function togglePinnedConversationId(
  userId: string | undefined,
  conversationId: string
): { pinned: boolean; limitReached?: boolean } {
  if (typeof window === 'undefined' || !conversationId) {
    return { pinned: false };
  }
  try {
    const current = getPinnedConversationIds(userId);
    const exists = current.includes(conversationId);
    let next: string[];
    if (exists) {
      next = current.filter((id) => id !== conversationId);
    } else {
      if (current.length >= MAX_PINNED_CONVERSATIONS) {
        return { pinned: false, limitReached: true };
      }
      next = [conversationId, ...current];
    }
    window.localStorage.setItem(pinnedStorageKey(userId), JSON.stringify(next));
    notifyPinnedListeners();
    return { pinned: !exists };
  } catch {
    return { pinned: false };
  }
}

export function subscribePinnedConversations(listener: () => void): () => void {
  pinnedListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith(PINNED_CONVS_PREFIX)) {
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    pinnedListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
