import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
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
      const res = await sendConnectionRequest(recipientId, currentUserId, context);
      if (!res.success) {
        setSendError(res.error || 'Failed to send connection request.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send request.';
      setSendError(msg);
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
        className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[3px] flex items-center justify-center p-4 animate-fade-in"
        onClick={onClose}
      >
        <div
          id="find-people-modal"
          className="w-full max-w-md max-h-[85vh] bg-[#F2F2F5] text-neutral-900 rounded-[26px] flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/10 flex items-center justify-center text-[#189E68]">
                <UserPlus className="w-[18px] h-[18px]" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-neutral-900">Find People</h2>
                <p className="text-[12px] text-neutral-500">Connect with a short note</p>
              </div>
            </div>
            <button
              id="btn-close-find-people-modal"
              type="button"
              onClick={onClose}
              aria-label="Close find people modal"
              className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Global Error Banner if any */}
          {sendError && (
            <div className="mx-4 mb-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700 shrink-0">
              {sendError}
            </div>
          )}

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto px-4 pb-5 pt-1">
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
