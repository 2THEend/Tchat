import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { CircleMember } from '../../domains/groups/types';
import { listCircleMembers } from '../../domains/groups/circlesService';
import { getFeedInitials } from '../../domains/feed/validation';

interface CircleMembersModalProps {
  circleId: string;
  circleName: string;
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile?: (userId: string) => void;
  onCountLoaded?: (count: number) => void;
}

export function CircleMembersModal({
  circleId,
  circleName,
  isOpen,
  onClose,
  onOpenProfile,
  onCountLoaded,
}: CircleMembersModalProps) {
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    listCircleMembers(circleId).then((res) => {
      if (!isMounted) return;
      setIsLoading(false);
      if (res.data) {
        setMembers(res.data);
        onCountLoaded?.(res.data.length);
      }
      if (res.error) setError(res.error);
    });

    return () => {
      isMounted = false;
    };
  }, [circleId, isOpen, onCountLoaded]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modal = (
    <div
      id="circle-members-modal-overlay"
      className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="circle-members-modal-container"
        className="w-full sm:max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[80vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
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
              {circleName} · {members.length}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
            aria-label="Close"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-10 text-neutral-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Loading members...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[20px] bg-rose-50 text-rose-700 text-[13px]">
              {error}
            </div>
          ) : members.length === 0 ? (
            <p className="text-[13.5px] text-neutral-500 text-center py-10">
              No members yet.
            </p>
          ) : (
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {members.map((m) => {
                const displayName = m.display_name || m.username || 'Member';
                const initials = getFeedInitials(m.display_name, m.username);

                return (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => onOpenProfile?.(m.user_id)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] overflow-hidden flex items-center justify-center shrink-0 ring-[0.5px] ring-black/[0.08]">
                      {m.avatar_url ? (
                        <img
                          src={m.avatar_url}
                          alt={displayName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="text-[13px] font-semibold uppercase text-neutral-600">
                          {initials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-semibold text-neutral-900 truncate">
                        {displayName}
                      </div>
                      {m.username && (
                        <div className="text-[12.5px] text-neutral-500 truncate">
                          @{m.username}
                        </div>
                      )}
                    </div>
                  </button>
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
