/**
 * Presence & Signals Domain Service
 * Realtime tracking of authenticated user activity in Tchat, plus transient
 * person-to-person 3-colour Signals (Yellow / Green / Red) over Broadcast.
 *
 * Invariants:
 * - Realtime presence strictly reflects active socket connections.
 * - Disconnected or offline users are immediately removed.
 * - No fake or cached presence states are ever presented as active.
 * - Mutual connection privacy: only mutual connections are displayed in UI surfaces.
 * - Signals are ephemeral (~5 min), never stored in the database, and never trigger push pings.
 */

import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import {
  TchatPresenceUser,
  PresenceChangeHandler,
  SignalColor,
  TchatSignal,
  SignalsState,
  SignalsChangeHandler,
  SIGNAL_TTL_MS,
  SIGNAL_NUDGE_COOLDOWN_MS,
} from './types';
import {
  isPresenceSharingEnabled,
  savePresenceSharingEnabled,
} from '../settings/preferencesService';

let presenceChannel: RealtimeChannel | null = null;
let currentTrackingUser: TchatPresenceUser | null = null;
const subscribers = new Set<PresenceChangeHandler>();
let activeUsersCache: TchatPresenceUser[] = [];

// Ephemeral in-memory Signals state
const signalSubscribers = new Set<SignalsChangeHandler>();
const incomingSignals = new Map<string, TchatSignal>();
const outgoingSignals = new Map<string, TchatSignal>();
const lastNudgeSentAt = new Map<string, number>();
let signalPruneTimer: number | null = null;

function isValidSignalColor(value: unknown): value is SignalColor {
  return value === 'yellow' || value === 'green' || value === 'red';
}

function buildSignalsSnapshot(): SignalsState {
  pruneExpiredSignals(false);
  const incoming: Record<string, TchatSignal> = {};
  const outgoing: Record<string, TchatSignal> = {};
  incomingSignals.forEach((sig, key) => {
    incoming[key] = sig;
  });
  outgoingSignals.forEach((sig, key) => {
    outgoing[key] = sig;
  });
  return { incoming, outgoing };
}

function notifySignalSubscribers() {
  const snapshot = buildSignalsSnapshot();
  for (const handler of signalSubscribers) {
    try {
      handler(snapshot);
    } catch (err) {
      console.error('Error in signal subscriber callback:', err);
    }
  }
}

function pruneExpiredSignals(notify: boolean): boolean {
  const now = Date.now();
  let changed = false;

  for (const [key, sig] of incomingSignals.entries()) {
    if (sig.expiresAt <= now) {
      incomingSignals.delete(key);
      changed = true;
    }
  }
  for (const [key, sig] of outgoingSignals.entries()) {
    if (sig.expiresAt <= now) {
      outgoingSignals.delete(key);
      changed = true;
    }
  }

  if (changed && notify) {
    notifySignalSubscribers();
  }
  return changed;
}

function ensurePruneTimer() {
  if (signalPruneTimer !== null || typeof window === 'undefined') return;
  signalPruneTimer = window.setInterval(() => {
    pruneExpiredSignals(true);
  }, 15_000);
}

function clearPruneTimer() {
  if (signalPruneTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(signalPruneTimer);
    signalPruneTimer = null;
  }
}

function handleIncomingSignalBroadcast(payload: unknown) {
  if (!currentTrackingUser || !payload || typeof payload !== 'object') return;
  const raw = payload as Record<string, unknown>;
  const fromUserId = typeof raw.fromUserId === 'string' ? raw.fromUserId : '';
  const toUserId = typeof raw.toUserId === 'string' ? raw.toUserId : '';
  const color = raw.color;
  const sentAt = typeof raw.sentAt === 'number' && Number.isFinite(raw.sentAt) ? raw.sentAt : Date.now();
  const rawExpiresAt = typeof raw.expiresAt === 'number' && Number.isFinite(raw.expiresAt) ? raw.expiresAt : sentAt + SIGNAL_TTL_MS;

  if (!fromUserId || !toUserId || !isValidSignalColor(color)) return;
  if (toUserId !== currentTrackingUser.userId) return;
  if (fromUserId === currentTrackingUser.userId) return;

  const now = Date.now();
  const clampedExpiresAt = Math.min(rawExpiresAt, now + SIGNAL_TTL_MS);
  if (clampedExpiresAt <= now) return;

  const signal: TchatSignal = {
    fromUserId,
    toUserId,
    color,
    sentAt,
    expiresAt: clampedExpiresAt,
  };

  incomingSignals.set(fromUserId, signal);

  // If the other person responded with Green or Red, clear our pending Yellow nudge to them
  if (color === 'green' || color === 'red') {
    const prevOut = outgoingSignals.get(fromUserId);
    if (prevOut && prevOut.color === 'yellow') {
      outgoingSignals.delete(fromUserId);
    }
  }

  notifySignalSubscribers();
}

function extractActiveUsersFromPresenceState(state: Record<string, any[]>): TchatPresenceUser[] {
  const usersMap = new Map<string, TchatPresenceUser>();

  for (const [, presences] of Object.entries(state)) {
    if (!Array.isArray(presences) || presences.length === 0) continue;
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

  // Drop signals from users who went offline so outlines never stick around stale
  const activeIds = new Set(users.map((u) => u.userId));
  let signalsChanged = false;
  for (const key of incomingSignals.keys()) {
    if (!activeIds.has(key)) {
      incomingSignals.delete(key);
      signalsChanged = true;
    }
  }
  for (const key of outgoingSignals.keys()) {
    if (!activeIds.has(key)) {
      outgoingSignals.delete(key);
      signalsChanged = true;
    }
  }
  if (signalsChanged) {
    notifySignalSubscribers();
  }

  for (const handler of subscribers) {
    try {
      handler(users);
    } catch (err) {
      console.error('Error in presence subscriber callback:', err);
    }
  }
}

/**
 * Initializes and joins the shared presence + signals channel for the authenticated user.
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

  ensurePruneTimer();

  if (!presenceChannel) {
    presenceChannel = supabase.channel('tchat:global_presence', {
      config: {
        presence: {
          key: user.id,
        },
        broadcast: {
          self: false,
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
      .on('broadcast', { event: 'tchat_signal' }, (msg) => {
        handleIncomingSignalBroadcast(msg?.payload);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && currentTrackingUser && presenceChannel) {
          if (isPresenceSharingEnabled()) {
            try {
              await presenceChannel.track(currentTrackingUser);
            } catch (err) {
              console.error('Failed to track user presence:', err);
            }
          }
        }
      });
  } else if (presenceChannel.state === 'joined' && isPresenceSharingEnabled()) {
    presenceChannel.track(currentTrackingUser).catch(() => {});
  }

  return () => {
    stopTrackingPresence(user.id);
  };
}

/**
 * Stops tracking and tears down presence and signals on logout or account switch.
 */
export function stopTrackingPresence(userId: string) {
  if (currentTrackingUser && currentTrackingUser.userId !== userId) {
    return;
  }
  currentTrackingUser = null;
  clearPruneTimer();
  incomingSignals.clear();
  outgoingSignals.clear();
  lastNudgeSentAt.clear();
  notifySignalSubscribers();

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
 * Toggles broadcasting the current user's online presence status live.
 */
export async function setPresenceSharingEnabled(enabled: boolean): Promise<void> {
  savePresenceSharingEnabled(enabled);
  if (!presenceChannel || presenceChannel.state !== 'joined') return;
  try {
    if (enabled && currentTrackingUser) {
      await presenceChannel.track({
        ...currentTrackingUser,
        onlineAt: new Date().toISOString(),
      });
    } else if (!enabled) {
      await presenceChannel.untrack();
    }
  } catch {
    // Best-effort live sync; preference is already persisted
  }
}

/**
 * Subscribes to changes in active users.
 * Returns an unsubscribe callback.
 */
export function subscribeToActivePresences(handler: PresenceChangeHandler): () => void {
  subscribers.add(handler);
  handler(activeUsersCache);

  return () => {
    subscribers.delete(handler);
  };
}

/**
 * Subscribes to transient incoming/outgoing Signals state.
 */
export function subscribeToSignals(handler: SignalsChangeHandler): () => void {
  signalSubscribers.add(handler);
  handler(buildSignalsSnapshot());

  return () => {
    signalSubscribers.delete(handler);
  };
}

/**
 * Clears any active signals involving a specific user (e.g. after disconnect/block).
 */
export function clearSignalsForUser(userId: string): void {
  let changed = false;
  if (incomingSignals.delete(userId)) changed = true;
  if (outgoingSignals.delete(userId)) changed = true;
  lastNudgeSentAt.delete(userId);
  if (changed) notifySignalSubscribers();
}

/**
 * Sends a transient 5-minute Signal (yellow = nudge, green = free, red = not now)
 * to a confirmed active mutual connection via Realtime Broadcast.
 */
export async function sendSignal(
  toUserId: string,
  color: SignalColor
): Promise<{ ok: boolean; error?: string }> {
  if (!currentTrackingUser || !presenceChannel) {
    return { ok: false, error: 'Not connected right now. Try again in a moment.' };
  }
  if (!toUserId || toUserId === currentTrackingUser.userId) {
    return { ok: false, error: 'Invalid recipient.' };
  }

  const now = Date.now();
  if (color === 'yellow') {
    const prevNudge = lastNudgeSentAt.get(toUserId) || 0;
    const waitMs = SIGNAL_NUDGE_COOLDOWN_MS - (now - prevNudge);
    if (waitMs > 0) {
      const waitSecs = Math.ceil(waitMs / 1000);
      return { ok: false, error: `Wait ${waitSecs}s before nudging again.` };
    }
  }

  const payload: TchatSignal = {
    fromUserId: currentTrackingUser.userId,
    toUserId,
    color,
    sentAt: now,
    expiresAt: now + SIGNAL_TTL_MS,
  };

  try {
    const status = await presenceChannel.send({
      type: 'broadcast',
      event: 'tchat_signal',
      payload,
    });
    if (status !== 'ok') {
      return { ok: false, error: 'Could not send signal right now.' };
    }

    outgoingSignals.set(toUserId, payload);
    if (color === 'yellow') {
      lastNudgeSentAt.set(toUserId, now);
    } else {
      // Responding Green or Red clears an incoming nudge from that person
      const prevIn = incomingSignals.get(toUserId);
      if (prevIn && prevIn.color === 'yellow') {
        incomingSignals.delete(toUserId);
      }
    }

    notifySignalSubscribers();
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not send signal right now.' };
  }
}

/**
 * Returns the single unambiguous active signal for a mutual connection.
 * Incoming signals take display priority over outgoing signals.
 */
export function getActiveSignalForContact(
  contactUserId: string,
  state: SignalsState,
  connectionIds: Set<string>,
  now: number = Date.now()
): { direction: 'incoming' | 'outgoing'; signal: TchatSignal } | null {
  if (!connectionIds.has(contactUserId)) return null;

  const incoming = state.incoming[contactUserId];
  if (incoming && incoming.expiresAt > now) {
    return { direction: 'incoming', signal: incoming };
  }

  const outgoing = state.outgoing[contactUserId];
  if (outgoing && outgoing.expiresAt > now) {
    return { direction: 'outgoing', signal: outgoing };
  }

  return null;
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
