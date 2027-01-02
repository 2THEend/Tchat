import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

const DISMISS_STORAGE_KEY = 'tchat_pwa_prompt_dismissed_v1';
const DISMISS_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function recordDismissed(): void {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

interface PWAInstallPromptProps {
  /** Only display when resting on a calm top-level view (never over calls/chats) */
  enabled?: boolean;
  /** Offset slightly higher when the bottom navigation dock is visible */
  aboveDock?: boolean;
}

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({
  enabled = true,
  aboveDock = true,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [isVisible, setIsVisible] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  const canPrompt = !isInstalled && (isInstallable || isIOS);

  useEffect(() => {
    if (!enabled || !canPrompt) {
      setIsVisible(false);
      return;
    }
    if (isDismissedRecently()) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!isDismissedRecently()) {
        setIsVisible(true);
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [enabled, canPrompt]);

  if (!isVisible || !canPrompt || isInstalled) {
    return null;
  }

  const handleDismiss = () => {
    recordDismissed();
    setIsVisible(false);
  };

  const handleInstall = async () => {
    setIsInstalling(true);
    const accepted = await install();
    setIsInstalling(false);
    if (accepted) {
      setIsVisible(false);
    } else {
      handleDismiss();
    }
  };

  const showIOSGuide = isIOS && !isInstallable;

  return (
    <div
      role="dialog"
      aria-label="Install Tchat"
      className={`fixed left-0 right-0 z-40 px-4 flex justify-center pointer-events-none ${
        aboveDock
          ? 'bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]'
      }`}
    >
      <div className="pointer-events-auto w-full max-w-sm rounded-[24px] ios-glass p-4 shadow-[0_12px_36px_rgba(0,0,0,0.14)] border border-white/70 text-neutral-900">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-[13px] bg-neutral-900 text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.16)] font-serif text-[22px] leading-none">
            T
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[15.5px] font-semibold tracking-[-0.02em] text-neutral-900 leading-snug">
                {showIOSGuide ? 'Add Tchat to Home Screen' : 'Install Tchat'}
              </h2>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss install prompt"
                className="w-6 h-6 -mt-0.5 -mr-1 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {showIOSGuide ? (
              <div className="mt-2 space-y-2">
                <p className="text-[12.5px] text-neutral-600 leading-relaxed">
                  Install Tchat on your iPhone or iPad for a full-screen app experience:
                </p>
                <ol className="space-y-1.5 text-[12.5px] text-neutral-800">
                  <li className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-white/80 text-[#007AFF] flex items-center justify-center shrink-0">
                      <Share className="w-3 h-3" />
                    </span>
                    <span>
                      Tap <strong>Share</strong> in Safari&apos;s toolbar
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-white/80 text-[#007AFF] flex items-center justify-center shrink-0">
                      <PlusSquare className="w-3 h-3" />
                    </span>
                    <span>
                      Tap <strong>Add to Home Screen</strong>
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-white/80 text-neutral-700 text-[11px] font-semibold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      Tap <strong>Add</strong> in the top right
                    </span>
                  </li>
                </ol>
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="h-9 px-4 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold active:scale-95 transition-transform cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-1 space-y-3">
                <p className="text-[12.5px] text-neutral-600 leading-relaxed">
                  Keep Tchat on your home screen for quicker access and a full-screen feel.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isInstalling}
                    onClick={() => void handleInstall()}
                    className="flex-1 h-9 px-4 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-95 transition-transform cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isInstalling ? 'Installing…' : 'Install'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="h-9 px-3.5 rounded-full bg-black/[0.06] text-neutral-700 text-[13.5px] font-medium hover:bg-black/[0.1] cursor-pointer"
                  >
                    Not now
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
