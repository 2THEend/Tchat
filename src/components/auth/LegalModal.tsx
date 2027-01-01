import { createPortal } from 'react-dom';
import { X, FileText, Lock } from 'lucide-react';
import { LegalDocumentType } from '../../domains/auth/types';

interface LegalModalProps {
  type: LegalDocumentType;
  onClose: () => void;
}

export function LegalModal({ type, onClose }: LegalModalProps) {
  const isTerms = type === 'terms';

  const sections = isTerms
    ? [
        {
          title: 'Intentional communication',
          body: 'Tchat is built for calm, direct conversations with people you know and temporary circles you choose to join. Feed posts follow a clear chronological flow with daily sharing limits.',
        },
        {
          title: 'Temporary media & circles',
          body: 'Shared media, temporary groups, and circles expire according to their own lifecycle rules rather than piling up forever.',
        },
        {
          title: 'Your account',
          body: 'Please keep your login details safe and maintain a valid recovery email address. Choose a respectful, unique username.',
        },
        {
          title: 'Safety & respect',
          body: 'Harassment, spam, automated scraping, or attempts to bypass blocks and privacy controls can result in account restriction.',
        },
      ]
    : [
        {
          title: 'Only what is needed',
          body: 'We store only what is required to run your account and chats: your private email address, public username, display name, and any optional profile details you add.',
        },
        {
          title: 'Private email address',
          body: 'Your email is used only for signing in and recovering your account. It is never shown on your profile or in people search.',
        },
        {
          title: 'Media & expiry',
          body: 'Temporary media, posts, and group spaces expire automatically based on their configured lifetimes.',
        },
        {
          title: 'Google sign-in',
          body: 'When you continue with Google, Tchat receives only your verified email address and basic profile info to set up your account.',
        },
      ];

  const modal = (
    <div
      id="legal-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-[80] bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        id="legal-modal-content"
        className="w-full sm:max-w-md max-h-[85vh] bg-[#F2F2F5] border border-black/[0.06] rounded-t-[30px] sm:rounded-[28px] flex flex-col overflow-hidden text-stone-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle on mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="w-9 h-1 rounded-full bg-stone-300" aria-hidden="true" />
        </div>

        {/* Header */}
        <header className="px-5 pt-3.5 pb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#007AFF]/10 flex items-center justify-center text-[#007AFF]">
              {isTerms ? (
                <FileText className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <h2 id="legal-modal-title" className="text-[17px] font-semibold tracking-tight text-stone-900">
              {isTerms ? 'Terms of Service' : 'Privacy Policy'}
            </h2>
          </div>
          <button
            id="btn-close-legal-modal"
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-stone-600 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Content Body */}
        <div className="px-5 pb-4 overflow-y-auto space-y-3.5">
          <div
            id="legal-status-banner"
            className="p-4 rounded-2xl bg-white border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <p className="text-[13px] font-semibold text-stone-900">How Tchat works</p>
            <p className="mt-1 text-[13px] text-stone-500 leading-relaxed">
              The basics behind keeping Tchat calm, private, and respectful for everyone.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-black/[0.06]">
            {sections.map((section) => (
              <section key={section.title} className="p-4 space-y-1">
                <h3 className="text-[13px] font-semibold text-stone-900">{section.title}</h3>
                <p className="text-[13px] text-stone-500 leading-relaxed">{section.body}</p>
              </section>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="px-5 pt-2 pb-5 safe-bottom">
          <button
            id="btn-understand-legal"
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white text-[14px] font-semibold transition-all shadow-[0_2px_8px_rgba(0,122,255,0.22)] cursor-pointer"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modal;
  }

  return createPortal(modal, document.body);
}
