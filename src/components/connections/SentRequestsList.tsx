import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { TchatConnectionRequest } from '../../domains/connections/types';

interface SentRequestsListProps {
  requests: TchatConnectionRequest[];
  onCancel: (requestId: string, recipientId: string) => Promise<void>;
  onDismissDeclined?: (requestId: string) => void;
  isLoading: boolean;
  onOpenProfile?: (userId: string) => void;
}

export function SentRequestsList({
  requests,
  onCancel,
  onDismissDeclined,
  isLoading,
  onOpenProfile,
}: SentRequestsListProps) {
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCancelConfirm = async (requestId: string, recipientId: string) => {
    setCancellingId(requestId);
    setError(null);
    try {
      await onCancel(requestId, recipientId);
      setConfirmCancelId(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel request.';
      setError(msg);
    } finally {
      setCancellingId(null);
    }
  };

  if (requests.length === 0 && !isLoading) {
    return (
      <div id="sent-requests-empty" className="px-6 py-14 text-center space-y-1">
        <p className="text-[15px] font-semibold text-neutral-800">No sent requests</p>
        <p className="text-[13px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
          Your pending outgoing requests will show up here.
        </p>
      </div>
    );
  }

  return (
    <div id="sent-requests-list" className="space-y-3">
      {error && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {requests.map((req) => {
        const recipient = req.recipient;
        const username = recipient?.username || 'member';
        const name = recipient?.display_name || username;
        const isDeclined = req.status === 'declined';
        const isBusy = cancellingId === req.id;
        const isConfirming = confirmCancelId === req.id;
        const dateFormatted = new Date(isDeclined ? req.updated_at : req.created_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        });

        return (
          <div
            key={req.id}
            id={`sent-request-${req.id}`}
            className="p-4 rounded-[22px] ios-tile space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => recipient?.id && onOpenProfile?.(recipient.id)}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer active:opacity-75 transition-opacity"
                title={`View ${name}'s profile`}
              >
                <div className="w-[46px] h-[46px] rounded-[13px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                  {recipient?.avatar_url ? (
                    <img
                      src={recipient.avatar_url}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${isDeclined ? 'opacity-70' : ''}`}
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

              {isDeclined ? (
                <span className="px-2.5 py-0.5 rounded-full bg-black/[0.06] text-neutral-600 text-[12px] font-medium shrink-0 mt-0.5">
                  Declined
                </span>
              ) : (
                <span className="text-[12px] text-neutral-400 shrink-0 tabular-nums pt-0.5">
                  {dateFormatted}
                </span>
              )}
            </div>

            <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F2F2F5]">
              <p className={`text-[14px] leading-relaxed break-words ${isDeclined ? 'text-neutral-600' : 'text-neutral-800'}`}>
                {req.context}
              </p>
            </div>

            {isDeclined ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12.5px] text-neutral-500">
                  Declined on {dateFormatted}
                </span>
                {onDismissDeclined && (
                  <button
                    id={`btn-dismiss-declined-${req.id}`}
                    type="button"
                    onClick={() => onDismissDeclined(req.id)}
                    className="h-9 px-4 rounded-full bg-black/[0.055] hover:bg-black/[0.1] text-neutral-700 text-[13.5px] font-medium transition-colors cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            ) : isConfirming ? (
              <div className="p-3 rounded-[16px] bg-[#F2F2F5] space-y-2.5">
                <p className="text-[13px] text-neutral-700 leading-snug">
                  Cancel your request to <span className="font-semibold text-neutral-900">@{username}</span>? Your note will be removed.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmCancelId(null)}
                    className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Keep
                  </button>
                  <button
                    id={`btn-confirm-cancel-sent-${req.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleCancelConfirm(req.id, req.recipient_id)}
                    className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? 'Cancelling...' : 'Cancel Request'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  id={`btn-cancel-sent-${req.id}`}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmCancelId(req.id)}
                  className="h-9 px-4 rounded-full bg-black/[0.055] hover:bg-rose-50 hover:text-[#FF3B30] text-neutral-700 text-[13.5px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
