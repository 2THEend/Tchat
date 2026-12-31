import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Inbox } from 'lucide-react';
import { TchatGroupJoinRequest } from '../../domains/groups/types';
import {
  getGroupJoinRequests,
  approveGroupJoinRequest,
  declineGroupJoinRequest,
} from '../../domains/groups/groupsService';
import { formatGroupError } from '../../domains/groups/validation';
import { getFeedInitials } from '../../domains/feed/validation';

interface GroupJoinRequestsModalProps {
  groupId: string;
  groupName: string;
  isOpen: boolean;
  onClose: () => void;
  onRequestProcessed: () => void;
}

export function GroupJoinRequestsModal({
  groupId,
  groupName,
  isOpen,
  onClose,
  onRequestProcessed,
}: GroupJoinRequestsModalProps) {
  const [requests, setRequests] = useState<TchatGroupJoinRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchRequests = async () => {
    setIsLoading(true);
    setError(null);

    const res = await getGroupJoinRequests(groupId);
    if (res.error) {
      setError(formatGroupError(res.error));
    } else {
      setRequests(res.data || []);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchRequests();
  }, [groupId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleApprove = async (requestId: string) => {
    if (!requestId) {
      setActionError('Invalid request.');
      return;
    }

    setProcessingId(requestId);
    setActionError(null);

    const res = await approveGroupJoinRequest(requestId, groupId);
    if (res.error) {
      setActionError(formatGroupError(res.error));
      setProcessingId(null);
    } else {
      setRequests((prev) => prev.filter((r) => r.id !== requestId && r.request_id !== requestId));
      setProcessingId(null);
      onRequestProcessed();
    }
  };

  const handleDecline = async (requestId: string) => {
    if (!requestId) {
      setActionError('Invalid request.');
      return;
    }

    setProcessingId(requestId);
    setActionError(null);

    const res = await declineGroupJoinRequest(requestId, groupId);
    if (res.error) {
      setActionError(formatGroupError(res.error));
      setProcessingId(null);
    } else {
      setRequests((prev) => prev.filter((r) => r.id !== requestId && r.request_id !== requestId));
      setProcessingId(null);
      onRequestProcessed();
    }
  };

  const modal = (
    <div
      id="group-join-requests-modal-backdrop"
      className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="group-join-requests-modal-container"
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
              Join Requests
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate tabular-nums">
              {groupName} · {requests.length} pending
            </p>
          </div>

          <button
            id="btn-close-requests-modal"
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
            aria-label="Close join requests"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        {/* Action Error Banner */}
        {actionError && (
          <div className="mx-4 mb-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 text-[13px] text-rose-700 flex items-center justify-between gap-2 shrink-0">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-500 hover:text-rose-800 cursor-pointer text-[12px] font-medium shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Loading requests...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[20px] bg-rose-50 text-[13.5px] text-rose-700 space-y-1">
              <p className="font-semibold">Unable to load requests</p>
              <p className="text-[12.5px] text-rose-600">{error}</p>
            </div>
          ) : requests.length === 0 ? (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-[15px] bg-white ring-[0.5px] ring-black/[0.07] shadow-sm flex items-center justify-center text-neutral-400 mb-3">
                <Inbox className="w-5 h-5 stroke-[1.8]" />
              </div>
              <p className="text-[15.5px] font-semibold text-neutral-900 mb-1">
                All caught up
              </p>
              <p className="text-[13.5px] text-neutral-500">
                No pending join requests.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => {
                const reqId = req.id || req.request_id || '';
                const isBusy = processingId === reqId;
                const displayName = req.display_name || req.username || 'Member';
                const initials = getFeedInitials(req.display_name, req.username);
                const createdFormatted = new Date(req.created_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <div
                    key={reqId}
                    id={`request-item-${reqId}`}
                    className="p-4 rounded-[22px] ios-tile space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {req.avatar_url ? (
                          <img
                            src={req.avatar_url}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-[12px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] flex items-center justify-center text-[13px] font-semibold uppercase text-neutral-600 shrink-0">
                            {initials}
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-neutral-900 truncate">
                            {displayName}
                          </p>
                          {req.username && (
                            <p className="text-[12.5px] text-neutral-500 truncate">
                              @{req.username}
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="text-[11.5px] text-neutral-400 shrink-0 tabular-nums">
                        {createdFormatted}
                      </span>
                    </div>

                    {req.question_answer && (
                      <p className="text-[13.5px] text-neutral-700 bg-black/[0.04] px-3.5 py-2.5 rounded-[14px] leading-relaxed">
                        {req.question_answer}
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        id={`btn-decline-request-${reqId}`}
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecline(reqId)}
                        className="flex-1 h-10 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14px] font-semibold transition-all cursor-pointer disabled:opacity-50 active:scale-[0.98]"
                      >
                        Decline
                      </button>

                      <button
                        id={`btn-approve-request-${reqId}`}
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(reqId)}
                        className="flex-1 h-10 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-[0.98]"
                      >
                        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Approve</span>
                      </button>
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
