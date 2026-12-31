import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, MessageSquare, Phone, User } from 'lucide-react';
import { TchatPresenceUser } from '../../domains/presence/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface ActiveContactActionModalProps {
  contact: TchatPresenceUser | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenMessage: (contact: TchatPresenceUser) => void;
  onInitiateCall: (contact: TchatPresenceUser) => void;
  onViewProfile: (userId: string) => void;
}

export const ActiveContactActionModal: React.FC<ActiveContactActionModalProps> = ({
  contact,
  isOpen,
  onClose,
  onOpenMessage,
  onInitiateCall,
  onViewProfile,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !contact || typeof document === 'undefined') return null;

  const displayName = contact.displayName || contact.username;
  const initials = getFeedInitials(contact.displayName, contact.username);

  return createPortal(
    <div
      id="active-contact-action-backdrop"
      className="fixed inset-0 z-[105] bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="active-contact-action-sheet"
        className="w-full sm:max-w-sm bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-2xl text-neutral-900 animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-neutral-300 mx-auto -mt-1 sm:hidden" />

        {/* Contact Identity Header */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-neutral-200/80 ring-[0.5px] ring-black/[0.06] flex items-center justify-center text-[14px] font-semibold text-neutral-700 overflow-hidden shrink-0">
              {contact.avatarUrl ? (
                <img
                  src={contact.avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-neutral-900 truncate leading-tight">
                {displayName}
              </h3>
              <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
                @{contact.username}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-[11.5px] text-emerald-700 font-medium">
                  Active now
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Actions */}
        <div className="space-y-2">
          <button
            id="btn-active-contact-message"
            type="button"
            onClick={() => {
              onClose();
              onOpenMessage(contact);
            }}
            className="w-full h-12 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Message</span>
          </button>

          <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
            <button
              id="btn-active-contact-call"
              type="button"
              onClick={() => {
                onClose();
                onInitiateCall(contact);
              }}
              className="w-full px-4 py-3 text-left text-[15px] font-medium text-neutral-900 hover:bg-black/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Phone className="w-4 h-4 text-[#007AFF]" />
              <span>Request call</span>
            </button>

            <button
              id="btn-active-contact-profile"
              type="button"
              onClick={() => {
                onClose();
                onViewProfile(contact.userId);
              }}
              className="w-full px-4 py-3 text-left text-[15px] font-medium text-neutral-900 hover:bg-black/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
            >
              <User className="w-4 h-4 text-neutral-500" />
              <span>View profile</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
