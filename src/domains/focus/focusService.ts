/**
 * Focus Mode Service — Selective Quiet Delivery
 * Lets users quiet non-urgent alerts, haptics, and unread badges while still
 * allowing selected connections through. Stored on-device in localStorage.
 */

import { useEffect, useState, useCallback } from 'react';

export interface FocusModeState {
  enabled: boolean;
  allowedUserIds: string[];
  silenceCalls: boolean;
  muteBadges: boolean;
  untilTimestamp: number | null;
}

const STORAGE_KEY = 'tchat_focus_mode';
const FOCUS_EVENT = 'tchat:focus-changed';

const DEFAULT_STATE: FocusModeState = {
  enabled: false,
  allowedUserIds: [],
  silenceCalls: true,
  muteBadges: false,
  untilTimestamp: null,
};

export function getFocusModeState(): FocusModeState {
  if (typeof localStorage === 'undefined') return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<FocusModeState>;
    const untilTimestamp =
      typeof parsed.untilTimestamp === 'number' && Number.isFinite(parsed.untilTimestamp)
        ? parsed.untilTimestamp
        : null;

    // Auto-expire if the scheduled focus window has ended
    if (parsed.enabled && untilTimestamp !== null && untilTimestamp <= Date.now()) {
      const expiredState: FocusModeState = {
        enabled: false,
        allowedUserIds: Array.isArray(parsed.allowedUserIds)
          ? parsed.allowedUserIds.filter((id): id is string => typeof id === 'string')
          : [],
        silenceCalls: parsed.silenceCalls !== false,
        muteBadges: Boolean(parsed.muteBadges),
        untilTimestamp: null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(expiredState));
      return expiredState;
    }

    return {
      enabled: Boolean(parsed.enabled),
      allowedUserIds: Array.isArray(parsed.allowedUserIds)
        ? parsed.allowedUserIds.filter((id): id is string => typeof id === 'string')
        : [],
      silenceCalls: parsed.silenceCalls !== false,
      muteBadges: Boolean(parsed.muteBadges),
      untilTimestamp,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveFocusModeState(next: FocusModeState): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FOCUS_EVENT, { detail: next }));
  }
}

export function isFocusModeActive(): boolean {
  return getFocusModeState().enabled;
}

export function shouldQuietAlertForUser(senderUserId?: string | null): boolean {
  const state = getFocusModeState();
  if (!state.enabled) return false;
  if (senderUserId && state.allowedUserIds.includes(senderUserId)) {
    return false;
  }
  return true;
}

export function shouldQuietCallForUser(callerUserId?: string | null): boolean {
  const state = getFocusModeState();
  if (!state.enabled || !state.silenceCalls) return false;
  if (callerUserId && state.allowedUserIds.includes(callerUserId)) {
    return false;
  }
  return true;
}

export function shouldHideUnreadBadgeForUser(otherUserId?: string | null): boolean {
  const state = getFocusModeState();
  if (!state.enabled || !state.muteBadges) return false;
  if (otherUserId && state.allowedUserIds.includes(otherUserId)) {
    return false;
  }
  return true;
}

export function formatFocusUntilLabel(untilTimestamp: number | null): string {
  if (!untilTimestamp) return 'On';
  const diffMs = untilTimestamp - Date.now();
  if (diffMs <= 0) return 'Off';
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `On · ${mins}m left`;
  const timeStr = new Date(untilTimestamp).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Until ${timeStr}`;
}

export function getTomorrowMorningTimestamp(): number {
  const next = new Date();
  next.setHours(8, 0, 0, 0);
  if (next.getTime() <= Date.now()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime();
}

export function useFocusMode() {
  const [state, setState] = useState<FocusModeState>(() => getFocusModeState());

  useEffect(() => {
    const sync = () => setState(getFocusModeState());
    window.addEventListener(FOCUS_EVENT, sync);
    window.addEventListener('storage', sync);

    const timer = window.setInterval(() => {
      const current = getFocusModeState();
      setState((prev) =>
        prev.enabled !== current.enabled || prev.untilTimestamp !== current.untilTimestamp
          ? current
          : prev
      );
    }, 30_000);

    return () => {
      window.removeEventListener(FOCUS_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.clearInterval(timer);
    };
  }, []);

  const updateFocus = useCallback((patch: Partial<FocusModeState>) => {
    const next: FocusModeState = {
      ...getFocusModeState(),
      ...patch,
    };
    saveFocusModeState(next);
    setState(next);
  }, []);

  const toggleAllowedUser = useCallback((userId: string) => {
    const current = getFocusModeState();
    const exists = current.allowedUserIds.includes(userId);
    const nextIds = exists
      ? current.allowedUserIds.filter((id) => id !== userId)
      : [...current.allowedUserIds, userId];
    const next: FocusModeState = { ...current, allowedUserIds: nextIds };
    saveFocusModeState(next);
    setState(next);
  }, []);

  return {
    focus: state,
    updateFocus,
    toggleAllowedUser,
  };
}
