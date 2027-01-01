/**
 * Local Device Settings Preferences (Presence Visibility & Notifications)
 * Stored strictly on-device in localStorage so changes apply immediately.
 */

import { shouldQuietAlertForUser } from '../focus/focusService';

const SHARE_PRESENCE_KEY = 'tchat_share_presence';
const MESSAGE_ALERTS_KEY = 'tchat_message_alerts';
const CALL_HAPTICS_KEY = 'tchat_call_haptics';

function readBool(key: string, fallback: boolean): boolean {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function writeBool(key: string, value: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    // Ignore storage write errors
  }
}

export function isPresenceSharingEnabled(): boolean {
  return readBool(SHARE_PRESENCE_KEY, true);
}

export function savePresenceSharingEnabled(enabled: boolean): void {
  writeBool(SHARE_PRESENCE_KEY, enabled);
}

export function areMessageAlertsEnabled(): boolean {
  return readBool(MESSAGE_ALERTS_KEY, true);
}

export function saveMessageAlertsEnabled(enabled: boolean): void {
  writeBool(MESSAGE_ALERTS_KEY, enabled);
}

export function areCallHapticsEnabled(): boolean {
  return readBool(CALL_HAPTICS_KEY, true);
}

export function saveCallHapticsEnabled(enabled: boolean): void {
  writeBool(CALL_HAPTICS_KEY, enabled);
}

export type BrowserNotificationState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function triggerBrowserAlert(
  title: string,
  body: string,
  tag?: string,
  senderUserId?: string | null
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!areMessageAlertsEnabled()) return;
  if (shouldQuietAlertForUser(senderUserId)) return;
  if (!document.hidden) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, tag, icon: '/icon.svg' });
  } catch {
    // Gracefully ignore restricted notification contexts
  }
}
