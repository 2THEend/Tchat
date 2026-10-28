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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        id="active-contact-action-sheet"
        className="w-full max-w-sm bg-stone-900 border border-stone-800 rounded-t-3xl sm:rounded-3xl p-5 space-y-5 shadow-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle for mobile pull/touch */}
        <div className="w-10 h-1 rounded-full bg-stone-700/80 mx-auto -mt-1 sm:hidden" />

        {/* Contact Identity Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-stone-800 border border-stone-700/80 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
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
              <h3 className="text-sm font-semibold text-stone-100 truncate">
                {contact.displayName || contact.username}
              </h3>
              <p className="text-xs text-stone-400 truncate">
                @{contact.username}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="text-[10px] text-stone-400 font-medium">
                  Using Tchat now
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition-colors cursor-pointer"
            aria-label="Close action sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presence Intentionality Notice */}
        <div className="p-2.5 rounded-xl bg-stone-850/80 border border-stone-800/80 flex items-start gap-2 text-[11px] text-stone-400">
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
            className="w-full p-3.5 rounded-2xl bg-stone-100 hover:bg-white text-stone-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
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
            className="w-full p-3.5 rounded-2xl bg-stone-800 hover:bg-stone-750 border border-stone-700/80 text-stone-100 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Phone className="w-4 h-4 text-emerald-400" />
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
            className="w-full p-3 rounded-2xl bg-transparent hover:bg-stone-800/60 text-stone-400 hover:text-stone-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <User className="w-3.5 h-3.5" />
            <span>View Full Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
};
