import React, { useEffect, useState } from 'react';
import { Loader2, Check } from 'lucide-react';
import { GroupRole, TchatGroupMember } from '../../domains/groups/types';
import { listGroupMembers, leaveGroup } from '../../domains/groups/groupsService';
import { formatGroupError } from '../../domains/groups/validation';

interface GroupLeaveModalProps {
  groupId: string;
  groupName: string;
  userRole: GroupRole;
  memberCount: number;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onLeaveSuccess: () => void;
}

export function GroupLeaveModal({
  groupId,
  groupName,
  userRole,
  memberCount,
  currentUserId,
  isOpen,
  onClose,
  onLeaveSuccess,
}: GroupLeaveModalProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [potentialSuccessors, setPotentialSuccessors] = useState<TchatGroupMember[]>([]);
  const [selectedSuccessorId, setSelectedSuccessorId] = useState<string | null>(null);
  const [isLoadingSuccessors, setIsLoadingSuccessors] = useState(false);

  const isAdmin = userRole === 'admin';
  const hasMultipleMembers = memberCount > 1;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLeaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isLeaving, onClose]);

  useEffect(() => {
    if (!isOpen || !isAdmin || !hasMultipleMembers) return;

    let isMounted = true;
    setIsLoadingSuccessors(true);
    setError(null);

    listGroupMembers(groupId)
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setError(formatGroupError(res.error));
        } else {
          const others = (res.data || []).filter((m) => m.user_id !== currentUserId);
          setPotentialSuccessors(others);
          if (others.length > 0) {
            setSelectedSuccessorId(others[0].user_id);
          }
        }
        setIsLoadingSuccessors(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(formatGroupError(err?.message));
        setIsLoadingSuccessors(false);
      });

    return () => {
      isMounted = false;
    };
  }, [groupId, isOpen, isAdmin, hasMultipleMembers, currentUserId]);

  if (!isOpen) return null;

  const handleConfirmLeave = async () => {
    setIsLeaving(true);
    setError(null);

    let successorId: string | undefined = undefined;
    if (isAdmin && hasMultipleMembers) {
      if (!selectedSuccessorId) {
        setError('Choose a member to become the new admin.');
        setIsLeaving(false);
        return;
      }
      successorId = selectedSuccessorId;
    }

    const res = await leaveGroup(groupId, successorId);
    if (res.error) {
      setError(formatGroupError(res.error));
      setIsLeaving(false);
    } else {
      setIsLeaving(false);
      onLeaveSuccess();
    }
  };

  const title =
    isAdmin && !hasMultipleMembers
      ? `Delete ${groupName}?`
      : `Leave ${groupName}?`;

  const description =
    isAdmin && hasMultipleMembers
      ? 'Choose a new admin before you leave.'
      : isAdmin && !hasMultipleMembers
      ? "You're the only member here. Leaving will permanently delete this group."
      : "You can request to join again while it's still active.";

  const confirmLabel =
    isAdmin && hasMultipleMembers
      ? 'Transfer & Leave'
      : isAdmin && !hasMultipleMembers
      ? 'Delete Group'
      : 'Leave Group';

  return (
    <div
      id="group-leave-modal-backdrop"
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isLeaving) onClose();
      }}
    >
      <div
        id="group-leave-modal-container"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[82vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        {/* Header Copy */}
        <div className="px-6 pt-4 pb-3 text-center space-y-1.5 shrink-0">
          <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
            {title}
          </h2>
          <p className="text-[13.5px] text-neutral-500 leading-snug">
            {description}
          </p>
        </div>

        {/* Error & Optional Successor Picker */}
        {(error || (isAdmin && hasMultipleMembers)) && (
          <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
            {error && (
              <div className="px-3.5 py-2.5 rounded-[16px] bg-rose-50 text-[13px] text-rose-700 text-center">
                {error}
              </div>
            )}

            {isAdmin && hasMultipleMembers && (
              <div className="space-y-1.5">
                <p className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                  New Admin
                </p>

                {isLoadingSuccessors ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-neutral-500 text-[13px]">
                    <Loader2 className="w-4 h-4 animate-spin text-neutral-400" />
                    <span>Loading members...</span>
                  </div>
                ) : potentialSuccessors.length === 0 ? (
                  <p className="text-[13px] text-neutral-500 text-center py-4">
                    No other members found.
                  </p>
                ) : (
                  <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06] max-h-52 overflow-y-auto">
                    {potentialSuccessors.map((member) => {
                      const isSelected = selectedSuccessorId === member.user_id;
                      const displayName = member.display_name || member.username || 'Member';
                      const initials = (member.username || member.display_name || 'M').slice(0, 2);

                      return (
                        <button
                          key={member.user_id}
                          id={`successor-option-${member.user_id}`}
                          type="button"
                          onClick={() => setSelectedSuccessorId(member.user_id)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {member.avatar_url ? (
                              <img
                                src={member.avatar_url}
                                alt={displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-black/[0.06] flex items-center justify-center text-[12px] font-semibold uppercase text-neutral-600 shrink-0">
                                {initials}
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="text-[15px] font-medium text-neutral-900 truncate">
                                {displayName}
                              </p>
                              {member.username && (
                                <p className="text-[12.5px] text-neutral-500 truncate">
                                  @{member.username}
                                </p>
                              )}
                            </div>
                          </div>

                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#007AFF] text-white'
                                : 'ring-1 ring-black/[0.2] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Stacked iOS Action Buttons */}
        <div className="px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-2 shrink-0">
          <button
            id="btn-confirm-leave-group"
            type="button"
            disabled={isLeaving || (isAdmin && hasMultipleMembers && !selectedSuccessorId)}
            onClick={handleConfirmLeave}
            className="w-full h-12 rounded-full bg-[#FF3B30] hover:bg-[#E6352B] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            {isLeaving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>

          <button
            id="btn-cancel-leave-group"
            type="button"
            disabled={isLeaving}
            onClick={onClose}
            className="w-full h-12 rounded-full bg-white ring-[0.5px] ring-black/[0.08] hover:bg-[#FAFAFC] text-neutral-900 text-[15.5px] font-medium transition-colors cursor-pointer active:scale-[0.99]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
