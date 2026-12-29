import { useState } from 'react';
import { MoreHorizontal, AlertCircle } from 'lucide-react';
import { TchatConnectionRequest } from '../../domains/connections/types';

interface IncomingRequestsListProps {
  requests: TchatConnectionRequest[];
  onAccept: (requestId: string, senderId?: string) => Promise<void>;
  onDecline: (requestId: string, senderId?: string) => Promise<void>;
  onIgnore: (requestId: string) => Promise<void>;
  isLoading: boolean;
  onOpenProfile?: (userId: string) => void;
}

export function IncomingRequestsList({
  requests,
  onAccept,
  onDecline,
  onIgnore,
  isLoading,
  onOpenProfile,
}: IncomingRequestsListProps) {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{ id: string; mode: 'decline' | 'ignore' } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleAction = async (
    requestId: string,
    action: () => Promise<void>
  ) => {
    setProcessingId(requestId);
    setActionError(null);
    try {
      await action();
      setConfirmState(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setActionError(msg);
    } finally {
      setProcessingId(null);
    }
  };

  if (requests.length === 0 && !isLoading) {
    return (
      <div id="incoming-requests-empty" className="px-6 py-14 text-center space-y-1">
        <p className="text-[15px] font-semibold text-neutral-800">No incoming requests</p>
        <p className="text-[13px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
          When someone asks to connect with a short note, it will appear here.
        </p>
      </div>
    );
  }

  return (
    <div id="incoming-requests-list" className="space-y-3">
      {actionError && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {requests.map((req) => {
        const sender = req.sender;
        const username = sender?.username || 'member';
        const name = sender?.display_name || username;
        const isBusy = processingId === req.id;
        const activeConfirm = confirmState?.id === req.id ? confirmState.mode : null;
        const dateFormatted = new Date(req.created_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        });

        return (
          <div
            key={req.id}
            id={`incoming-request-${req.id}`}
            className="p-4 rounded-[22px] ios-tile space-y-3.5"
          >
            {/* Sender Identity */}
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => sender?.id && onOpenProfile?.(sender.id)}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer active:opacity-75 transition-opacity"
                title={`View ${name}'s profile`}
              >
                <div className="w-[46px] h-[46px] rounded-[13px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                  {sender?.avatar_url ? (
                    <img
                      src={sender.avatar_url}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[13px] font-semibold uppercase">
                      {username.slice(0, 2)}
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
                    {name}
                  </div>
                  <div className="text-[13px] text-neutral-500">
                    @{username}
                  </div>
                </div>
              </button>

              <span className="text-[12px] text-neutral-400 shrink-0 tabular-nums pt-0.5">
                {dateFormatted}
              </span>
            </div>

            {/* Sender Context Note */}
            <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F2F2F5]">
              <p className="text-[14px] text-neutral-800 leading-relaxed break-words">
                {req.context}
              </p>
            </div>

            {/* Confirmation Panel or Actions */}
            {activeConfirm === 'decline' ? (
              <div className="p-3 rounded-[16px] bg-[#F2F2F5] space-y-2.5">
                <p className="text-[13px] text-neutral-700 leading-snug">
                  Decline <span className="font-semibold text-neutral-900">@{username}</span>&apos;s request? They&apos;ll see it was declined (no reason shown).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmState(null)}
                    className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Keep
                  </button>
                  <button
                    id={`btn-confirm-decline-${req.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(req.id, () => onDecline(req.id, req.sender_id))}
                    className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? 'Declining...' : 'Decline'}
                  </button>
                </div>
              </div>
            ) : activeConfirm === 'ignore' ? (
              <div className="p-3 rounded-[16px] bg-[#F2F2F5] space-y-2.5">
                <p className="text-[13px] text-neutral-700 leading-snug">
                  Quietly remove <span className="font-semibold text-neutral-900">@{username}</span>&apos;s request? They won&apos;t get any update.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmState(null)}
                    className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Keep
                  </button>
                  <button
                    id={`btn-confirm-ignore-${req.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(req.id, () => onIgnore(req.id))}
                    className="flex-1 h-9 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? 'Removing...' : 'Ignore Quietly'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  id={`btn-accept-${req.id}`}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleAction(req.id, () => onAccept(req.id, req.sender_id))}
                  className="flex-1 h-10 px-4 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.98]"
                >
                  {isBusy ? 'Accepting...' : 'Accept'}
                </button>

                <button
                  id={`btn-decline-${req.id}`}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmState({ id: req.id, mode: 'decline' })}
                  className="flex-1 h-10 px-4 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.98]"
                >
                  Decline
                </button>

                <button
                  id={`btn-ignore-${req.id}`}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmState({ id: req.id, mode: 'ignore' })}
                  aria-label="Ignore quietly"
                  title="Ignore quietly (doesn't notify them)"
                  className="w-10 h-10 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-neutral-500 hover:text-neutral-800 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer active:scale-95 shrink-0"
                >
                  <MoreHorizontal className="w-[18px] h-[18px]" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
