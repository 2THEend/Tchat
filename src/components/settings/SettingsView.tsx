import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Ban,
  Mail,
  Smartphone,
  LogOut,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { TchatProfile } from '../../domains/identity/types';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { usePWAInstall } from '../pwa/usePWAInstall';

interface SettingsViewProps {
  user: User;
  profile: TchatProfile;
  blockedCount: number;
  onBack: () => void;
  onOpenProfile: () => void;
  onOpenBlocked: () => void;
  onSignOut: () => void;
  isSigningOut: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  blockedCount,
  onBack,
  onOpenProfile,
  onOpenBlocked,
  onSignOut,
  isSigningOut,
}) => {
  const [showConfirmSignOut, setShowConfirmSignOut] = useState(false);
  const { isInstalled } = usePWAInstall();

  const displayName = profile.display_name || profile.username;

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
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          Settings
        </h1>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Scrollable Grouped Settings */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-5">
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
                {profile.username.slice(0, 2)}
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

        {/* Privacy Section */}
        <section className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Privacy
          </h2>
          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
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
        </section>

        {/* Account Section */}
        <section className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Account
          </h2>
          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center text-neutral-600">
                  <Mail className="w-4 h-4 stroke-[2]" />
                </div>
                <span className="text-[15.5px] font-medium text-neutral-900">
                  Email
                </span>
              </div>
              <span className="text-[14px] text-neutral-500 truncate max-w-[190px]">
                {user.email || 'Not linked'}
              </span>
            </div>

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
        </section>

        {/* Sign Out */}
        <section className="pt-1">
          {showConfirmSignOut ? (
            <div className="p-4 rounded-[22px] ios-tile space-y-3">
              <p className="text-[14.5px] font-semibold text-neutral-900 text-center">
                Sign out of Tchat?
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isSigningOut}
                  onClick={() => setShowConfirmSignOut(false)}
                  className="flex-1 h-10 rounded-full bg-transparent hover:bg-black/[0.05] text-[14.5px] font-medium text-neutral-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-signout"
                  type="button"
                  disabled={isSigningOut}
                  onClick={onSignOut}
                  className="flex-1 h-10 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[14.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSigningOut ? 'Signing out...' : 'Sign Out'}
                </button>
              </div>
            </div>
          ) : (
            <button
              id="btn-settings-signout"
              type="button"
              onClick={() => setShowConfirmSignOut(true)}
              className="w-full h-12 rounded-[22px] ios-tile hover:bg-rose-50/60 flex items-center justify-center gap-2 text-[15.5px] font-semibold text-[#FF3B30] transition-colors cursor-pointer active:scale-[0.99]"
            >
              <LogOut className="w-[17px] h-[17px] stroke-[2]" />
              <span>Sign Out</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
