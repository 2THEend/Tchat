import React from 'react';
import { X, MessageSquare, Phone, User, Info } from 'lucide-react';
import { TchatPresenceUser } from '../../domains/presence/types';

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
  if (!isOpen || !contact) return null;

  return (
    <div
      id="active-contact-action-backdrop"
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        id="active-contact-action-sheet"
        className="w-full max-w-sm bg-[#F2F2F5] border border-black/[0.06] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl shadow-black/20 animate-slide-up text-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle for mobile pull/touch */}
        <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto -mt-1 sm:hidden" />

        {/* Contact Identity Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-white border border-black/[0.06] flex items-center justify-center overflow-hidden shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              {contact.avatarUrl ? (
                <img
                  src={contact.avatarUrl}
                  alt={contact.displayName || contact.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-stone-400" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-stone-900 truncate">
                {contact.displayName || contact.username}
              </h3>
              <p className="text-xs text-stone-500 truncate">
                @{contact.username}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-[11px] text-stone-500 font-medium">
                  Using Tchat now
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-black/[0.06] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-50 transition-colors cursor-pointer"
            aria-label="Close action sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presence Intentionality Notice */}
        <div className="p-3 rounded-2xl bg-white border border-black/[0.05] flex items-start gap-2.5 text-[11px] text-stone-600">
          <Info className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
          <p className="leading-snug">
            Presence means currently using Tchat. It does not indicate willingness or obligation to answer calls immediately.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          {/* Action: Message */}
          <button
            id="btn-active-contact-message"
            type="button"
            onClick={() => {
              onClose();
              onOpenMessage(contact);
            }}
            className="w-full p-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Open Conversation</span>
          </button>

          {/* Action: Call (with intentional reason requirement) */}
          <button
            id="btn-active-contact-call"
            type="button"
            onClick={() => {
              onClose();
              onInitiateCall(contact);
            }}
            className="w-full p-3.5 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.07] text-stone-900 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_1px_4px_rgba(0,0,0,0.03)]"
          >
            <Phone className="w-4 h-4 text-emerald-600" />
            <span>Call (Select Reason)</span>
          </button>

          {/* Action: View Profile */}
          <button
            id="btn-active-contact-profile"
            type="button"
            onClick={() => {
              onClose();
              onViewProfile(contact.userId);
            }}
            className="w-full p-3 rounded-2xl bg-transparent hover:bg-stone-200/60 text-stone-600 hover:text-stone-900 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <User className="w-3.5 h-3.5" />
            <span>View Full Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
};
