/**
 * Presence & Signals Domain Types
 * Realtime Presence representing actual active usage of Tchat, plus
 * lightweight transient 3-colour Signals (Yellow / Green / Red).
 *
 * Invariants:
 * 1. Presence means currently using Tchat right now (not availability to respond).
 * 2. Realtime only: users disappear immediately when disconnected.
 * 3. Never display static green dots or fabricated online states.
 * 4. Mutual connections only: presence and signals are only revealed to confirmed connections.
 * 5. Signals are strictly transient (~5 min), never persisted, and never send push notifications.
 */

export interface TchatPresenceUser {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  onlineAt: string;
}

export type PresenceChangeHandler = (activeUsers: TchatPresenceUser[]) => void;

export type SignalColor = 'yellow' | 'green' | 'red';

export const SIGNAL_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const SIGNAL_NUDGE_COOLDOWN_MS = 60 * 1000; // 1 minute per recipient

export interface TchatSignal {
  fromUserId: string;
  toUserId: string;
  color: SignalColor;
  sentAt: number;
  expiresAt: number;
}

export interface SignalsState {
  /** Signals received from others (keyed by sender userId) */
  incoming: Record<string, TchatSignal>;
  /** Signals sent by current user (keyed by recipient userId) */
  outgoing: Record<string, TchatSignal>;
}

export type SignalsChangeHandler = (state: SignalsState) => void;
