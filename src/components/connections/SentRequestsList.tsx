import { useState } from 'react';
import { User, X, AlertCircle } from 'lucide-react';
import { TchatConnectionRequest } from '../../domains/connections/types';

interface SentRequestsListProps {
  requests: TchatConnectionRequest[];
  onCancel: (requestId: string, recipientId: string) => Promise<void>;
  isLoading: boolean;
  onOpenProfile?: (userId: string) => void;
}

export function SentRequestsList({
  requests,
  onCancel,
  isLoading,
  onOpenProfile,
}: SentRequestsListProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCancel = async (requestId: string, recipientId: string) => {
    setCancellingId(requestId);
    setError(null);
    try {
      await onCancel(requestId, recipientId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel request.';
      setError(msg);
    } finally {
      setCancellingId(null);
    }
  };

  if (requests.length === 0 && !isLoading) {
    return (
      <div
        id="sent-requests-empty"
        className="px-6 py-12 text-center rounded-[22px] ios-tile space-y-1.5"
      >
        <p className="text-[15px] font-semibold text-neutral-900">No sent requests</p>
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
        const name = recipient?.display_name || recipient?.username || 'Tchat Member';
        const isBusy = cancellingId === req.id;
        const dateFormatted = new Date(req.created_at).toLocaleDateString(undefined, {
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
                <div className="w-[46px] h-[46px] rounded-[13px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-400 overflow-hidden shrink-0">
                  {recipient?.avatar_url ? (
                    <img
                      src={recipient.avatar_url}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
                    {name}
                  </div>
                  <div className="text-[13px] text-neutral-500">
                    @{recipient?.username || 'member'}
                  </div>
                </div>
              </button>

              <span className="text-[12px] text-neutral-400 shrink-0 tabular-nums pt-0.5">
                {dateFormatted}
              </span>
            </div>

            <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F2F2F5]">
              <p className="text-[13.5px] text-neutral-700 italic leading-relaxed break-words">
                &ldquo;{req.context}&rdquo;
              </p>
            </div>

            <div className="flex justify-end">
              <button
                id={`btn-cancel-sent-${req.id}`}
                type="button"
                disabled={isBusy}
                onClick={() => handleCancel(req.id, req.recipient_id)}
                className="inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-black/[0.05] hover:bg-rose-50 hover:text-[#FF3B30] text-neutral-600 text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isBusy ? 'Cancelling...' : 'Cancel Request'}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
