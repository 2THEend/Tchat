import { useState } from 'react';
import { Download, Share2, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'badge' | 'full';
  tone?: 'dark' | 'light';
  className?: string;
}

export function PWAInstallButton({ variant = 'compact', tone = 'dark', className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState<boolean>(false);

  // Do not render anything if already installed as standalone PWA
  if (isInstalled) {
    return null;
  }

  // Neither Android/desktop beforeinstallprompt fired, nor iOS
  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleAction = () => {
    if (isInstallable) {
      install();
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          id="btn-pwa-install-compact"
          type="button"
          onClick={handleAction}
          title="Install Tchat"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
            tone === 'light'
              ? 'bg-white/90 hover:bg-white text-stone-800 border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.05)]'
              : 'bg-stone-900/90 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800'
          } ${className}`}
        >
          {isIOS ? (
            <Share2 className={`w-3 h-3 ${tone === 'light' ? 'text-stone-500' : 'text-stone-400'}`} />
          ) : (
            <Download className={`w-3 h-3 ${tone === 'light' ? 'text-stone-500' : 'text-stone-400'}`} />
          )}
          <span>Install</span>
        </button>
      ) : variant === 'badge' ? (
        <button
          id="btn-pwa-install-badge"
          type="button"
          onClick={handleAction}
          className={`w-full flex items-center justify-between p-3 rounded-2xl text-left transition-colors cursor-pointer ${
            tone === 'light'
              ? 'bg-stone-50 hover:bg-stone-100 border border-black/[0.06]'
              : 'bg-stone-900/60 border border-stone-800/80 hover:border-stone-700'
          } ${className}`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              tone === 'light' ? 'bg-white border border-black/[0.05] text-stone-700' : 'bg-stone-800/80 text-stone-300'
            }`}>
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <p className={`text-xs font-medium ${tone === 'light' ? 'text-stone-900' : 'text-stone-200'}`}>
                Install Tchat App
              </p>
              <p className="text-[11px] text-stone-500">Add to home screen for full standalone experience</p>
            </div>
          </div>
          <div className={`px-3 py-1 rounded-full text-[11px] font-medium ${
            tone === 'light' ? 'bg-stone-900 text-white' : 'bg-stone-800 text-stone-300'
          }`}>
            Install
          </div>
        </button>
      ) : (
        <button
          id="btn-pwa-install-full"
          type="button"
          onClick={handleAction}
          className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
            tone === 'light'
              ? 'bg-white hover:bg-stone-50 text-stone-800 border border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.04)]'
              : 'bg-stone-800 hover:bg-stone-700 text-stone-200'
          } ${className}`}
        >
          {isIOS ? <Share2 className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
          <span>Install Tchat to Home Screen</span>
        </button>
      )}

      {/* iOS Safari Guided Install Sheet */}
      {showIOSModal && (
        <div
          id="modal-ios-install"
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            tone === 'light' ? 'bg-black/35' : 'bg-black/75'
          }`}
          onClick={() => setShowIOSModal(false)}
        >
          <div
            className={`w-full max-w-sm rounded-[24px] p-5 shadow-2xl relative ${
              tone === 'light'
                ? 'bg-[#F2F2F5] text-stone-900 border border-black/[0.06]'
                : 'bg-stone-900 border border-stone-800 text-stone-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    tone === 'light'
                      ? 'bg-[#007AFF]/10 text-[#007AFF]'
                      : 'bg-stone-950 border border-stone-800 text-amber-500/90'
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-sm font-semibold ${tone === 'light' ? 'text-stone-900' : 'text-stone-100'}`}>
                    Install Tchat
                  </h3>
                  <p className={`text-[11px] ${tone === 'light' ? 'text-stone-500' : 'text-stone-400'}`}>
                    Add to your iPhone or iPad Home Screen
                  </p>
                </div>
              </div>
              <button
                id="btn-close-ios-modal"
                type="button"
                onClick={() => setShowIOSModal(false)}
                aria-label="Close"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  tone === 'light'
                    ? 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
                    : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`rounded-2xl overflow-hidden text-xs ${
                tone === 'light'
                  ? 'bg-white border border-black/[0.04] divide-y divide-black/[0.06] text-stone-700'
                  : 'space-y-3 py-2 text-stone-300'
              }`}
            >
              <div
                className={`flex items-start gap-3 ${
                  tone === 'light'
                    ? 'p-3.5'
                    : 'p-2.5 rounded-xl bg-stone-950/60 border border-stone-800/60'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                    tone === 'light' ? 'bg-[#007AFF]/10 text-[#007AFF]' : 'bg-stone-800 text-stone-300 font-mono text-[10px]'
                  }`}
                >
                  1
                </span>
                <p>
                  Tap the <strong className={tone === 'light' ? 'text-stone-900 font-semibold' : 'text-stone-100 font-semibold'}>Share</strong> button in the bottom Safari toolbar.
                </p>
              </div>
              <div
                className={`flex items-start gap-3 ${
                  tone === 'light'
                    ? 'p-3.5'
                    : 'p-2.5 rounded-xl bg-stone-950/60 border border-stone-800/60'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                    tone === 'light' ? 'bg-[#007AFF]/10 text-[#007AFF]' : 'bg-stone-800 text-stone-300 font-mono text-[10px]'
                  }`}
                >
                  2
                </span>
                <p>
                  Scroll down and tap <strong className={tone === 'light' ? 'text-stone-900 font-semibold' : 'text-stone-100 font-semibold'}>Add to Home Screen</strong>.
                </p>
              </div>
              <div
                className={`flex items-start gap-3 ${
                  tone === 'light'
                    ? 'p-3.5'
                    : 'p-2.5 rounded-xl bg-stone-950/60 border border-stone-800/60'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                    tone === 'light' ? 'bg-[#007AFF]/10 text-[#007AFF]' : 'bg-stone-800 text-stone-300 font-mono text-[10px]'
                  }`}
                >
                  3
                </span>
                <p>
                  Tap <strong className={tone === 'light' ? 'text-stone-900 font-semibold' : 'text-stone-100 font-semibold'}>Add</strong> in the top corner to open Tchat standalone.
                </p>
              </div>
            </div>

            <button
              id="btn-dismiss-ios-guide"
              type="button"
              onClick={() => setShowIOSModal(false)}
              className={`mt-4 w-full h-11 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                tone === 'light'
                  ? 'bg-[#007AFF] hover:bg-[#0066D6] text-white'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-200'
              }`}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
