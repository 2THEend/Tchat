import React, { useState } from 'react';
import { X } from 'lucide-react';
import { FindPeople } from './FindPeople';
import { sendConnectionRequest } from '../../domains/connections/connectionsService';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';

interface FindPeopleModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  onOpenProfile?: (userId: string) => void;
}

export const FindPeopleModal: React.FC<FindPeopleModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  onOpenProfile,
}) => {
  const [isSendingRequest, setIsSendingRequest] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [internalProfileUserId, setInternalProfileUserId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSendRequest = async (recipientId: string, context: string) => {
    setIsSendingRequest(true);
    setSendError(null);
    try {
      const res = await sendConnectionRequest(recipientId, context, currentUserId);
      if (!res.success) {
        const msg = res.error || 'Failed to send connection request.';
        setSendError(msg);
        throw new Error(msg);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send request.';
      setSendError(msg);
      throw new Error(msg);
    } finally {
      setIsSendingRequest(false);
    }
  };

  const handleProfileClick = (userId: string) => {
    if (onOpenProfile) {
      onOpenProfile(userId);
    } else {
      setInternalProfileUserId(userId);
    }
  };

  return (
    <>
      <div
        id="find-people-modal-backdrop"
        className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
        onClick={onClose}
      >
        <div
          id="find-people-modal"
          className="w-full max-w-md h-[88vh] sm:h-[740px] sm:max-h-[88vh] bg-[#F2F2F5] text-neutral-900 rounded-t-[30px] sm:rounded-[30px] flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Subtle iOS Sheet Grab Handle */}
          <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden" aria-hidden="true">
            <div className="w-9 h-1 rounded-full bg-black/[0.14]" />
          </div>

          {/* Clean Centered iOS Sheet Header */}
          <div className="flex items-center justify-between px-4 pt-2 pb-3 shrink-0">
            <div className="w-9 shrink-0" aria-hidden="true" />
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
              Find People
            </h2>
            <button
              id="btn-close-find-people-modal"
              type="button"
              onClick={onClose}
              aria-label="Close find people modal"
              className="w-9 h-9 rounded-full ios-glass flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
            >
              <X className="w-[17px] h-[17px] stroke-[2]" />
            </button>
          </div>

          {/* Global Error Banner if any */}
          {sendError && (
            <div className="mx-4 mb-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700 shrink-0">
              {sendError}
            </div>
          )}

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-1">
            <FindPeople
              currentUserId={currentUserId}
              onSendRequest={handleSendRequest}
              isSendingRequest={isSendingRequest}
              onOpenProfile={handleProfileClick}
            />
          </div>
        </div>
      </div>

      {internalProfileUserId && (
        <OtherUserProfileModal
          targetUserId={internalProfileUserId}
          currentUserId={currentUserId}
          isOpen={!!internalProfileUserId}
          onClose={() => setInternalProfileUserId(null)}
        />
      )}
    </>
  );
};
