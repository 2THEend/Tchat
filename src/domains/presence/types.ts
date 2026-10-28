/**
 * Presence Domain Types
 * Realtime Presence representing actual active usage of Tchat.
 * 
 * Invariants:
 * 1. Presence means currently using Tchat right now (not availability to respond).
 * 2. Realtime only: users disappear immediately when disconnected.
 * 3. Never display static green dots or fabricated online states.
 * 4. Mutual connections only: a user's presence is only revealed to confirmed connections.
 */

export interface TchatPresenceUser {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  onlineAt: string;
}

export type PresenceChangeHandler = (activeUsers: TchatPresenceUser[]) => void;
