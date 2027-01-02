import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Ban,
  Mail,
  Smartphone,
  LogOut,
  Search,
  UserPlus,
  AlertCircle,
  Sun,
  Moon,
  Monitor,
  Check,
  Radio,
  Bell,
  Vibrate,
  KeyRound,
  FileText,
  Shield,
  Info,
  CheckCheck,
  Palette,
  Lock,
  UserRound,
  Trash2,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { TchatProfile } from '../../domains/identity/types';
import { LegalDocumentType } from '../../domains/auth/types';
import { updateOwnPrivacySettings } from '../../domains/identity/identityService';
import {
  CHAT_TINT_OPTIONS,
  ThemeMode,
  useThemePreferences,
} from '../../domains/theme/themeService';
import {
  BrowserNotificationState,
  areCallHapticsEnabled,
  areMessageAlertsEnabled,
  getBrowserNotificationPermission,
  isPresenceSharingEnabled,
  requestBrowserNotificationPermission,
  saveCallHapticsEnabled,
  saveMessageAlertsEnabled,
} from '../../domains/settings/preferencesService';
import { setPresenceSharingEnabled } from '../../domains/presence/presenceService';
import { LegalModal } from '../auth/LegalModal';
import { ChangePasswordSheet } from './ChangePasswordSheet';
import { ChangeEmailSheet } from './ChangeEmailSheet';
import { DeleteAccountSheet } from './DeleteAccountSheet';
import { FocusModeSheet } from './FocusModeSheet';
import { formatFocusUntilLabel, useFocusMode } from '../../domains/focus/focusService';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { usePWAInstall } from '../pwa/usePWAInstall';
import { getFeedInitials } from '../../domains/feed/validation';

export type SettingsSection =
  | 'appearance'
  | 'privacy'
  | 'notifications'
  | 'account'
  | 'about';

interface SettingsViewProps {
  user: User;
  profile: TchatProfile;
  blockedCount: number;
  activeSection?: SettingsSection | null;
  onChangeSection?: (section: SettingsSection | null) => void;
  onBack: () => void;
  onOpenProfile: () => void;
  onOpenBlocked: () => void;
  onSignOut: () => void;
  isSigningOut: boolean;
  onProfileUpdated?: (updatedProfile: TchatProfile) => void;
}

interface IOSToggleProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}

const IOSToggle: React.FC<IOSToggleProps> = ({
  id,
  checked,
  disabled,
  label,
  onChange,
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={`relative w-[51px] h-[31px] rounded-full transition-colors duration-200 shrink-0 ${
      checked ? 'bg-[#34C759]' : 'bg-black/[0.14]'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      className={`block w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.18)] transition-transform duration-200 ${
        checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);

const SECTION_TITLES: Record<SettingsSection, string> = {
  appearance: 'Appearance',
  privacy: 'Privacy',
  notifications: 'Notifications',
  account: 'Account',
  about: 'About',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  blockedCount,
  activeSection: controlledSection,
  onChangeSection,
  onBack,
  onOpenProfile,
  onOpenBlocked,
  onSignOut,
  isSigningOut,
  onProfileUpdated,
}) => {
  const [internalSection, setInternalSection] = useState<SettingsSection | null>(null);
  const activeSection = controlledSection !== undefined ? controlledSection : internalSection;
  const setActiveSection = (next: SettingsSection | null) => {
    if (onChangeSection) {
      onChangeSection(next);
    } else {
      setInternalSection(next);
    }
  };

  const [showConfirmSignOut, setShowConfirmSignOut] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [showFocusMode, setShowFocusMode] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType | null>(null);
  const { focus } = useFocusMode();
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [sharePresence, setSharePresence] = useState<boolean>(() => isPresenceSharingEnabled());
  const [messageAlerts, setMessageAlerts] = useState<boolean>(() => areMessageAlertsEnabled());
  const [callHaptics, setCallHaptics] = useState<boolean>(() => areCallHapticsEnabled());
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationPermission()
  );
  const { isInstalled } = usePWAInstall();
  const { themeMode, chatTint, effectiveTheme, setThemeMode, setChatTint } = useThemePreferences();

  const handleToggleSharePresence = () => {
    const next = !sharePresence;
    setSharePresence(next);
    setPresenceSharingEnabled(next);
  };

  const handleToggleMessageAlerts = () => {
    const next = !messageAlerts;
    setMessageAlerts(next);
    saveMessageAlertsEnabled(next);
  };

  const handleToggleCallHaptics = () => {
    const next = !callHaptics;
    setCallHaptics(next);
    saveCallHapticsEnabled(next);
  };

  const handleEnableBrowserNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
  };

  const hasPrivacyColumns =
    typeof profile.is_searchable === 'boolean' &&
    typeof profile.allow_connection_requests === 'boolean';
  const hasReadReceiptsColumn = typeof profile.read_receipts_enabled === 'boolean';

  const isSearchable = profile.is_searchable ?? true;
  const allowRequests = profile.allow_connection_requests ?? true;
  const readReceiptsEnabled = profile.read_receipts_enabled ?? true;

  const displayName = profile.display_name || profile.username;

  const handleTogglePrivacy = async (
    field: 'is_searchable' | 'allow_connection_requests' | 'read_receipts_enabled'
  ) => {
    if (isSavingPrivacy) return;
    setPrivacyError(null);

    const payload =
      field === 'is_searchable'
        ? { is_searchable: !isSearchable }
        : field === 'allow_connection_requests'
        ? { allow_connection_requests: !allowRequests }
        : { read_receipts_enabled: !readReceiptsEnabled };

    setIsSavingPrivacy(true);
    const res = await updateOwnPrivacySettings(payload);
    setIsSavingPrivacy(false);

    if (!res.success || !res.profile) {
      setPrivacyError(
        res.isSchemaPending
          ? 'Privacy settings are temporarily unavailable.'
          : res.error || 'Could not update setting. Please try again.'
      );
      return;
    }

    onProfileUpdated?.(res.profile);
  };

  const themeSummary =
    themeMode === 'dark' ? 'Dark' : themeMode === 'system' ? 'System' : 'Light';
  const notificationsSummary = focus.enabled
    ? 'Focus on'
    : messageAlerts
    ? 'On'
    : 'Muted';

  const handleHeaderBack = () => {
    if (activeSection) {
      setActiveSection(null);
    } else {
      onBack();
    }
  };

  return (
    <div
      id="settings-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900"
    >
      {/* Floating iOS Header */}
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 flex items-center justify-between shrink-0">
        <button
          id="btn-settings-back"
          type="button"
          onClick={handleHeaderBack}
          aria-label={activeSection ? 'Back to Settings' : 'Go back'}
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          {activeSection ? SECTION_TITLES[activeSection] : 'Settings'}
        </h1>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Scrollable Body: Root Index OR Focused Sub-Screen */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-5">
        {!activeSection && (
          <>
            {/* Profile Shortcut Card */}
            <button
              id="btn-settings-open-profile"
              type="button"
              onClick={onOpenProfile}
              className="w-full p-3.5 rounded-[22px] ios-tile hover:bg-[#FAFAFC] flex items-center gap-3.5 text-left transition-colors cursor-pointer active:scale-[0.99]"
            >
              <div className="w-[52px] h-[52px] rounded-[14px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[15px] font-semibold uppercase">
                    {getFeedInitials(profile.display_name, profile.username)}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[16px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
                  {displayName}
                </div>
                <div className="text-[13px] text-neutral-500 truncate">
                  @{profile.username}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            {/* Compact Category Index */}
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              <button
                id="btn-settings-nav-appearance"
                type="button"
                onClick={() => setActiveSection('appearance')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer active:bg-black/[0.03]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-[#007AFF]/12 flex items-center justify-center text-[#007AFF] shrink-0">
                    <Palette className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Appearance
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[14px] text-neutral-400">{themeSummary}</span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>

              <button
                id="btn-settings-nav-privacy"
                type="button"
                onClick={() => setActiveSection('privacy')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer active:bg-black/[0.03]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-[#34C759]/14 flex items-center justify-center text-[#28A745] shrink-0">
                    <Lock className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Privacy
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {blockedCount > 0 && (
                    <span className="text-[14px] text-neutral-400 tabular-nums">
                      {blockedCount} blocked
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>

              <button
                id="btn-settings-nav-notifications"
                type="button"
                onClick={() => setActiveSection('notifications')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer active:bg-black/[0.03]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-indigo-500/12 flex items-center justify-center text-indigo-500 shrink-0">
                    <Bell className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Notifications
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[14px] ${
                      focus.enabled ? 'text-indigo-500 font-medium' : 'text-neutral-400'
                    }`}
                  >
                    {notificationsSummary}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>

              <button
                id="btn-settings-nav-account"
                type="button"
                onClick={() => setActiveSection('account')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer active:bg-black/[0.03]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-500/12 flex items-center justify-center text-neutral-600 shrink-0">
                    <UserRound className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Account
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>

              <button
                id="btn-settings-nav-about"
                type="button"
                onClick={() => setActiveSection('about')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer active:bg-black/[0.03]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-500/12 flex items-center justify-center text-neutral-600 shrink-0">
                    <Info className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    About
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[14px] text-neutral-400 tabular-nums">1.0</span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>
            </div>

            {/* Detached Sign Out */}
            <section className="pt-1">
              <button
                id="btn-settings-signout"
                type="button"
                onClick={() => setShowConfirmSignOut(true)}
                className="w-full h-12 rounded-[22px] ios-tile hover:bg-rose-50/60 flex items-center justify-center gap-2 text-[15.5px] font-semibold text-[#FF3B30] transition-colors cursor-pointer active:scale-[0.99]"
              >
                <LogOut className="w-[17px] h-[17px] stroke-[2]" />
                <span>Sign Out</span>
              </button>
            </section>
          </>
        )}

        {/* Sub-screen: Appearance */}
        {activeSection === 'appearance' && (
          <section className="space-y-1.5">
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {/* Light / Dark / System */}
              <div className="px-4 py-3.5 space-y-2.5">
                <div className="text-[15.5px] font-medium text-neutral-900">
                  Theme
                </div>
                <div
                  className="grid grid-cols-3 p-1 rounded-[14px] bg-black/[0.06]"
                  role="radiogroup"
                  aria-label="Theme mode"
                >
                  {([
                    { id: 'light', label: 'Light', Icon: Sun },
                    { id: 'dark', label: 'Dark', Icon: Moon },
                    { id: 'system', label: 'System', Icon: Monitor },
                  ] as Array<{ id: ThemeMode; label: string; Icon: React.ComponentType<{ className?: string }> }>).map(
                    ({ id, label, Icon }) => {
                      const active = themeMode === id;
                      return (
                        <button
                          key={id}
                          id={`btn-theme-${id}`}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setThemeMode(id)}
                          className={`h-8 rounded-[10px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 stroke-[2.1]" />
                          <span>{label}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Muted Chat Tint */}
              <div className="px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[15.5px] font-medium text-neutral-900">
                    Chat Tint
                  </div>
                  <span className="text-[13px] text-neutral-500">
                    {CHAT_TINT_OPTIONS.find((t) => t.id === chatTint)?.label || 'Blue'}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between gap-2"
                  role="radiogroup"
                  aria-label="Muted chat tint"
                >
                  {CHAT_TINT_OPTIONS.map((opt) => {
                    const active = chatTint === opt.id;
                    const swatch = effectiveTheme === 'dark' ? opt.swatchDark : opt.swatchLight;
                    const canvas = effectiveTheme === 'dark' ? opt.canvasDark : opt.canvasLight;
                    return (
                      <button
                        key={opt.id}
                        id={`btn-chat-tint-${opt.id}`}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`${opt.label} chat tint`}
                        onClick={() => setChatTint(opt.id)}
                        className={`flex-1 flex flex-col items-center gap-1.5 py-2 rounded-[14px] transition-colors cursor-pointer ${
                          active ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03]'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-95"
                          style={{
                            backgroundColor: swatch,
                            boxShadow: active
                              ? `inset 0 0 0 2px ${canvas}, 0 0 0 2px ${swatch}`
                              : `0 0 0 1px rgba(128,128,128,0.18)`,
                          }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white stroke-[2.8]" />}
                        </span>
                        <span
                          className={`text-[11.5px] font-medium ${
                            active ? 'text-neutral-900' : 'text-neutral-500'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Sub-screen: Privacy */}
        {activeSection === 'privacy' && (
          <section className="space-y-4">
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {/* Read Receipts (Mutual Disclosure) */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0 mt-0.5">
                    <CheckCheck className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Read receipts
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug mt-0.5">
                      When off, others won&apos;t see when you&apos;ve read their messages, and you won&apos;t see theirs.
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-read-receipts"
                  checked={readReceiptsEnabled}
                  disabled={isSavingPrivacy || !hasReadReceiptsColumn}
                  label="Read receipts"
                  onChange={() => handleTogglePrivacy('read_receipts_enabled')}
                />
              </div>

              {/* Appear in Find People */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Search className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Appear in Find People
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Let others find your @username
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-is-searchable"
                  checked={isSearchable}
                  disabled={isSavingPrivacy || !hasPrivacyColumns}
                  label="Appear in Find People"
                  onChange={() => handleTogglePrivacy('is_searchable')}
                />
              </div>

              {/* Allow Connection Requests */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <UserPlus className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Allow connection requests
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Receive new requests with a note
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-allow-requests"
                  checked={allowRequests}
                  disabled={isSavingPrivacy || !hasPrivacyColumns}
                  label="Allow connection requests"
                  onChange={() => handleTogglePrivacy('allow_connection_requests')}
                />
              </div>

              {/* Share Online Status (Presence) */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Radio className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Share online status
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Show connections when you&apos;re active
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-share-presence"
                  checked={sharePresence}
                  label="Share online status"
                  onChange={handleToggleSharePresence}
                />
              </div>

              {/* Blocked Users */}
              <button
                id="btn-settings-blocked"
                type="button"
                onClick={onOpenBlocked}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Ban className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Blocked
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[14px] text-neutral-400 tabular-nums">
                    {blockedCount === 0 ? 'None' : blockedCount}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>
            </div>

            {!hasPrivacyColumns && (
              <p className="px-2 text-[12px] text-neutral-500 leading-snug">
                Privacy settings are temporarily unavailable right now.
              </p>
            )}

            {privacyError && (
              <div className="mx-1 px-3.5 py-2.5 rounded-[14px] bg-rose-50 border border-rose-200/80 text-[12.5px] text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{privacyError}</span>
              </div>
            )}
          </section>
        )}

        {/* Sub-screen: Notifications */}
        {activeSection === 'notifications' && (
          <section className="space-y-1.5">
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {/* Focus Mode */}
              <button
                id="btn-settings-focus-mode"
                type="button"
                onClick={() => setShowFocusMode(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 ${
                      focus.enabled
                        ? 'bg-indigo-500/15 text-indigo-500'
                        : 'bg-neutral-100 text-neutral-600'
                    }`}
                  >
                    <Moon className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Focus Mode
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Quiet alerts except selected friends
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[13px] font-medium tabular-nums ${
                      focus.enabled ? 'text-indigo-500' : 'text-neutral-400'
                    }`}
                  >
                    {focus.enabled ? formatFocusUntilLabel(focus.untilTimestamp) : 'Off'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </button>

              {/* Browser Permission Row */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Bell className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Device alerts
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      {notifPermission === 'granted'
                        ? 'Allowed by browser'
                        : notifPermission === 'denied'
                        ? 'Blocked in browser settings'
                        : notifPermission === 'unsupported'
                        ? 'Not supported on this browser'
                        : 'Allow alerts when tab is hidden'}
                    </div>
                  </div>
                </div>
                {notifPermission === 'default' ? (
                  <button
                    id="btn-enable-browser-notifications"
                    type="button"
                    onClick={handleEnableBrowserNotifications}
                    className="h-8 px-3.5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13px] font-semibold cursor-pointer shrink-0 transition-colors"
                  >
                    Allow
                  </button>
                ) : (
                  <span className="text-[13px] font-medium text-neutral-400 shrink-0">
                    {notifPermission === 'granted'
                      ? 'On'
                      : notifPermission === 'denied'
                      ? 'Blocked'
                      : 'N/A'}
                  </span>
                )}
              </div>

              {/* Message Alerts */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Bell className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Message alerts
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Notify for incoming DMs and invites
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-message-alerts"
                  checked={messageAlerts}
                  label="Message alerts"
                  onChange={handleToggleMessageAlerts}
                />
              </div>

              {/* Call Haptics */}
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Vibrate className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-neutral-900 leading-snug">
                      Call vibration
                    </div>
                    <div className="text-[12.5px] text-neutral-500 leading-snug">
                      Vibrate gently for incoming calls
                    </div>
                  </div>
                </div>
                <IOSToggle
                  id="toggle-call-haptics"
                  checked={callHaptics}
                  label="Call vibration"
                  onChange={handleToggleCallHaptics}
                />
              </div>
            </div>
          </section>
        )}

        {/* Sub-screen: Account */}
        {activeSection === 'account' && (
          <section className="space-y-4">
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              <button
                id="btn-settings-change-email"
                type="button"
                onClick={() => setShowChangeEmail(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600">
                    <Mail className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Email
                  </span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[14px] text-neutral-500 truncate min-w-0 text-right">
                    {user.email || 'Not linked'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </div>
              </button>

              <button
                id="btn-settings-change-password"
                type="button"
                onClick={() => setShowChangePassword(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <KeyRound className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Change password
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>

              {!isInstalled && (
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                      <Smartphone className="w-4 h-4 stroke-[2]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15.5px] font-medium text-neutral-900">
                        Install App
                      </div>
                      <div className="text-[12.5px] text-neutral-500 truncate">
                        Add to home screen
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <PWAInstallButton variant="badge" tone="light" />
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-[22px] ios-tile overflow-hidden">
              <button
                id="btn-settings-delete-account"
                type="button"
                onClick={() => setShowDeleteAccount(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-rose-50/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-[#FF3B30]/12 flex items-center justify-center text-[#FF3B30] shrink-0">
                    <Trash2 className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15.5px] font-medium text-[#FF3B30]">
                      Delete account
                    </div>
                    <div className="text-[12.5px] text-neutral-500 truncate">
                      Permanently remove your profile and data
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#FF3B30]/60 shrink-0" />
              </button>
            </div>
          </section>
        )}

        {/* Sub-screen: About */}
        {activeSection === 'about' && (
          <section className="space-y-1.5">
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              <button
                id="btn-settings-terms"
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <FileText className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Terms of Service
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>

              <button
                id="btn-settings-privacy-policy"
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.015] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600 shrink-0">
                    <Shield className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Privacy Policy
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600">
                    <Info className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="text-[15.5px] font-medium text-neutral-900">
                    Tchat
                  </span>
                </div>
                <span className="text-[14px] text-neutral-400 tabular-nums">
                  Version 1.0
                </span>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Portaled iOS Sign Out Confirmation Sheet */}
      {showConfirmSignOut && (() => {
        const sheet = (
          <div
            id="settings-signout-sheet"
            className="fixed inset-0 z-[70] flex flex-col justify-end p-3 bg-black/28 backdrop-blur-[2px]"
            onClick={() => {
              if (!isSigningOut) setShowConfirmSignOut(false);
            }}
          >
            <div
              className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[24px] bg-white/95 backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.16)] overflow-hidden">
                <div className="px-5 py-4 space-y-3 text-center">
                  <p className="text-[15.5px] font-semibold text-neutral-900">
                    Sign out of Tchat?
                  </p>
                  <p className="text-[13px] text-neutral-500 leading-relaxed">
                    You can sign back in anytime with your email and password.
                  </p>
                  <button
                    id="btn-confirm-signout"
                    type="button"
                    disabled={isSigningOut}
                    onClick={onSignOut}
                    className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-all cursor-pointer disabled:opacity-50 active:scale-[0.985]"
                  >
                    {isSigningOut ? 'Signing out...' : 'Sign Out'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => setShowConfirmSignOut(false)}
                className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        );

        return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
      })()}

      {/* Change Password Sheet */}
      <ChangePasswordSheet
        isOpen={showChangePassword}
        onClose={() => setShowChangePassword(false)}
      />

      {/* Change Email Sheet */}
      <ChangeEmailSheet
        isOpen={showChangeEmail}
        currentEmail={user.email}
        onClose={() => setShowChangeEmail(false)}
      />

      {/* Delete Account Sheet */}
      <DeleteAccountSheet
        isOpen={showDeleteAccount}
        user={user}
        onClose={() => setShowDeleteAccount(false)}
        onDeleted={onSignOut}
      />

      {/* Focus Mode Sheet */}
      <FocusModeSheet
        isOpen={showFocusMode}
        currentUserId={user.id}
        onClose={() => setShowFocusMode(false)}
      />

      {/* Legal Modal (Terms of Service / Privacy Policy) */}
      {legalDoc && (
        <LegalModal
          type={legalDoc}
          onClose={() => setLegalDoc(null)}
        />
      )}
    </div>
  );
};
