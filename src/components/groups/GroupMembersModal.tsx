import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { TchatGroupMember, GroupRole } from '../../domains/groups/types';
import { listGroupMembers } from '../../domains/groups/groupsService';
import { formatGroupError } from '../../domains/groups/validation';
import { getFeedInitials } from '../../domains/feed/validation';

interface GroupMembersModalProps {
  groupId: string;
  groupName: string;
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile?: (userId: string) => void;
}

export function GroupMembersModal({
  groupId,
  groupName,
  isOpen,
  onClose,
  onOpenProfile,
}: GroupMembersModalProps) {
  const [members, setMembers] = useState<TchatGroupMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    listGroupMembers(groupId)
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setError(formatGroupError(res.error));
        } else {
          setMembers(res.data || []);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(formatGroupError(err?.message));
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [groupId, isOpen]);

  if (!isOpen) return null;

  const renderRoleBadge = (role: GroupRole) => {
    switch (role) {
      case 'admin':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#007AFF]/10 text-[11.5px] font-semibold text-[#007AFF]">
            Admin
          </span>
        );
      case 'mod':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-black/[0.06] text-[11.5px] font-semibold text-neutral-700">
            Mod
          </span>
        );
      case 'special':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-[11.5px] font-semibold text-amber-700">
            Special
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/[0.04] text-[11.5px] font-medium text-neutral-500">
            Member
          </span>
        );
    }
  };

  const modal = (
    <div
      id="group-members-modal-backdrop"
      className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="group-members-modal-container"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[82vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        {/* Header */}
        <header className="px-5 pt-3 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
              Members
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate tabular-nums">
              {groupName} · {members.length}
            </p>
          </div>

          <button
            id="btn-close-members-modal"
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
            aria-label="Close member list"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Loading members...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[20px] bg-rose-50 text-[13.5px] text-rose-700 space-y-1">
              <p className="font-semibold">Unable to load members</p>
              <p className="text-[12.5px] text-rose-600">{error}</p>
            </div>
          ) : members.length === 0 ? (
            <div className="py-12 text-center text-neutral-500 text-[13.5px]">
              No active members found.
            </div>
          ) : (
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {members.map((member) => {
                const displayName = member.display_name || member.username || 'Member';
                const initials = getFeedInitials(member.display_name, member.username);
                const joinedFormatted = member.joined_at
                  ? new Date(member.joined_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })
                  : null;

                return (
                  <div
                    key={member.user_id}
                    id={`member-row-${member.user_id}`}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(member.user_id)}
                      className={`flex items-center gap-3 min-w-0 text-left flex-1 ${
                        onOpenProfile ? 'cursor-pointer active:opacity-75 transition-opacity' : 'cursor-default'
                      }`}
                      title={onOpenProfile ? `View ${displayName}'s profile` : undefined}
                    >
                      {member.avatar_url ? (
                        <img
                          src={member.avatar_url}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-[12px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] flex items-center justify-center text-[13px] font-semibold uppercase text-neutral-600 shrink-0">
                          {initials}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-neutral-900 truncate">
                          {displayName}
                        </p>
                        {member.username && (
                          <p className="text-[12.5px] text-neutral-500 truncate">
                            @{member.username}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      {renderRoleBadge(member.role)}
                      {joinedFormatted && (
                        <span className="text-[11px] text-neutral-400 tabular-nums">
                          Joined {joinedFormatted}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
