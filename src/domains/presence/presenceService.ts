/**
 * Presence Domain Service
 * Realtime tracking of authenticated user activity in Tchat.
 * 
 * Invariants:
 * - Realtime presence strictly reflects active socket connections.
 * - Disconnected or offline users are immediately removed.
 * - No fake or cached presence states are ever presented as active.
 * - Mutual connection privacy: only mutual connections are displayed in UI surfaces.
 */

import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { TchatPresenceUser, PresenceChangeHandler } from './types';

let presenceChannel: RealtimeChannel | null = null;
let currentTrackingUser: TchatPresenceUser | null = null;
const subscribers = new Set<PresenceChangeHandler>();
let activeUsersCache: TchatPresenceUser[] = [];

function extractActiveUsersFromPresenceState(state: Record<string, any[]>): TchatPresenceUser[] {
  const usersMap = new Map<string, TchatPresenceUser>();

  for (const [key, presences] of Object.entries(state)) {
    if (!Array.isArray(presences) || presences.length === 0) continue;
    // Pick the latest presence record for this user key
    const latest = presences[presences.length - 1];
    if (latest && latest.userId) {
      usersMap.set(latest.userId, {
        userId: latest.userId,
        username: latest.username || '',
        displayName: latest.displayName || null,
        avatarUrl: latest.avatarUrl || null,
        onlineAt: latest.onlineAt || new Date().toISOString(),
      });
    }
  }

  return Array.from(usersMap.values());
}

function notifySubscribers(users: TchatPresenceUser[]) {
  activeUsersCache = users;
  for (const handler of subscribers) {
    try {
      handler(users);
    } catch (err) {
      console.error('Error in presence subscriber callback:', err);
    }
  }
}

/**
 * Initializes and joins the shared presence channel for the authenticated user.
 */
export function startTrackingPresence(user: {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}): () => void {
  if (!supabase) {
    return () => {};
  }

  currentTrackingUser = {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    onlineAt: new Date().toISOString(),
  };

  if (!presenceChannel) {
    presenceChannel = supabase.channel('tchat:global_presence', {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        if (!presenceChannel) return;
        const state = presenceChannel.presenceState();
        const activeList = extractActiveUsersFromPresenceState(state);
        notifySubscribers(activeList);
      })
      .on('presence', { event: 'join' }, () => {
        if (!presenceChannel) return;
        const state = presenceChannel.presenceState();
        const activeList = extractActiveUsersFromPresenceState(state);
        notifySubscribers(activeList);
      })
      .on('presence', { event: 'leave' }, () => {
        if (!presenceChannel) return;
        const state = presenceChannel.presenceState();
        const activeList = extractActiveUsersFromPresenceState(state);
        notifySubscribers(activeList);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && currentTrackingUser && presenceChannel) {
          try {
            await presenceChannel.track(currentTrackingUser);
          } catch (err) {
            console.error('Failed to track user presence:', err);
          }
        }
      });
  } else if (presenceChannel.state === 'joined') {
    presenceChannel.track(currentTrackingUser).catch(() => {});
  }

  return () => {
    stopTrackingPresence(user.id);
  };
}

/**
 * Stops tracking and tears down presence on logout or account switch.
 */
export function stopTrackingPresence(userId: string) {
  if (currentTrackingUser && currentTrackingUser.userId !== userId) {
    return;
  }
  currentTrackingUser = null;

  if (presenceChannel) {
    const channelToClose = presenceChannel;
    presenceChannel = null;
    try {
      channelToClose.untrack().catch(() => {});
      supabase?.removeChannel(channelToClose).catch(() => {});
    } catch {
      // Gracefully ignore
    }
    activeUsersCache = [];
    notifySubscribers([]);
  }
}

/**
 * Subscribes to changes in active users.
 * Returns an unsubscribe callback.
 */
export function subscribeToActivePresences(handler: PresenceChangeHandler): () => void {
  subscribers.add(handler);
  // Send initial cached state immediately
  handler(activeUsersCache);

  return () => {
    subscribers.delete(handler);
  };
}

/**
 * Filters all active users against a set of confirmed mutual connection IDs.
 * Ensures that users are only visible in Home presence if they are genuine mutual connections.
 * Excludes self.
 */
export function filterMutualActiveConnections(
  activeUsers: TchatPresenceUser[],
  connectionIds: Set<string>,
  currentUserId: string
): TchatPresenceUser[] {
  return activeUsers.filter(
    (u) => u.userId !== currentUserId && connectionIds.has(u.userId)
  );
}
