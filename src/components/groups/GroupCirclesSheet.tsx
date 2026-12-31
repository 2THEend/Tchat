import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Users, ChevronRight, CircleDot, Loader2 } from 'lucide-react';
import { TchatCircle } from '../../domains/groups/types';

interface GroupCirclesSheetProps {
  isOpen: boolean;
  groupName: string;
  circles: TchatCircle[];
  isLoading: boolean;
  isGroupActive: boolean;
  onClose: () => void;
  onSelectCircle: (circle: TchatCircle) => void;
  onOpenCreateCircle: () => void;
}

function formatRemaining(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Ended';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h left`;
  return `${Math.max(1, mins)}m left`;
}

export function GroupCirclesSheet({
  isOpen,
  groupName,
  circles,
  isLoading,
  isGroupActive,
  onClose,
  onSelectCircle,
  onOpenCreateCircle,
}: GroupCirclesSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sortedCircles = [...circles].sort((a, b) => {
    if (Boolean(a.is_member) !== Boolean(b.is_member)) {
      return a.is_member ? -1 : 1;
    }
    return new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime();
  });

  const sheet = (
    <div
      id="group-circles-sheet-backdrop"
      className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="group-circles-sheet-container"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[80vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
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
              Circles
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate">
              {groupName}
            </p>
          </div>

          <button
            id="btn-close-group-circles-sheet"
            type="button"
            onClick={onClose}
            aria-label="Close circles"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Loading circles...</span>
            </div>
          ) : sortedCircles.length === 0 ? (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-[15px] bg-white ring-[0.5px] ring-black/[0.07] shadow-sm flex items-center justify-center text-neutral-400 mb-3">
                <CircleDot className="w-5 h-5 stroke-[1.8]" />
              </div>
              <p className="text-[15.5px] font-semibold text-neutral-900 mb-1">
                No active circles
              </p>
              <p className="text-[13.5px] text-neutral-500 max-w-[240px] leading-snug">
                Start a short-lived side chat that disappears after 24 hours.
              </p>
            </div>
          ) : (
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {sortedCircles.map((circle) => (
                <button
                  key={circle.id}
                  id={`group-circle-row-${circle.id}`}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectCircle(circle);
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer active:bg-black/[0.04]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-neutral-900 truncate">
                        {circle.name}
                      </span>
                      {circle.is_member && (
                        <span className="px-2 py-0.5 rounded-full bg-[#007AFF]/10 text-[#007AFF] text-[11px] font-semibold shrink-0">
                          Joined
                        </span>
                      )}
                    </div>
                    {circle.reason && (
                      <p className="text-[13px] text-neutral-500 truncate mt-0.5">
                        {circle.reason}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-1 text-[12px] text-neutral-400 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>{circle.member_count}</span>
                      </span>
                      <span>·</span>
                      <span>{formatRemaining(circle.expires_at)}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer Action */}
        {isGroupActive && (
          <div className="px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] border-t border-black/[0.06] bg-[#F2F2F5]/95 shrink-0">
            <button
              id="btn-new-circle-from-sheet"
              type="button"
              onClick={() => {
                onClose();
                onOpenCreateCircle();
              }}
              className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <Plus className="w-4 h-4 stroke-[2.4]" />
              <span>New Circle</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
