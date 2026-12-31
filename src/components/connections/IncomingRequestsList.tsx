import { useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, AlertCircle, User, EyeOff } from 'lucide-react';
import { TchatConnectionRequest } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface IncomingRequestsListProps {
  requests: TchatConnectionRequest[];
  onAccept: (requestId: string, senderId?: string) => Promise<void>;
  onDecline: (requestId: string, senderId?: string) => Promise<void>;
  onIgnore: (requestId: string) => Promise<void>;
  isLoading: boolean;
  onOpenProfile?: (userId: string) => void;
}

type SheetState =
  | { req: TchatConnectionRequest; step: 'menu' }
  | { req: TchatConnectionRequest; step: 'confirm_decline' }
  | { req: TchatConnectionRequest; step: 'confirm_ignore' };

export function IncomingRequestsList({
  requests,
  onAccept,
  onDecline,
  onIgnore,
  isLoading,
  onOpenProfile,
}: IncomingRequestsListProps) {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [sheetState, setSheetState] = useState<SheetState | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const closeSheet = () => {
    if (processingId) return;
    setSheetState(null);
  };

  const handleAction = async (
    requestId: string,
    action: () => Promise<void>
  ) => {
    setProcessingId(requestId);
    setActionError(null);
    try {
      await action();
      setSheetState(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setActionError(msg);
      setSheetState(null);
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

  const activeReq = sheetState?.req || null;
  const activeSender = activeReq?.sender;
  const activeUsername = activeSender?.username || 'member';
  const activeName = activeSender?.display_name || activeUsername;
  const activeBusy = activeReq ? processingId === activeReq.id : false;

  const sheetPortal =
    sheetState && activeReq ? (
      <div
        id="incoming-request-action-sheet"
        className="fixed inset-0 z-[70] flex flex-col justify-end p-3 bg-black/28 backdrop-blur-[2px]"
        onClick={closeSheet}
      >
        <div
          className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rounded-[24px] bg-white/95 backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.16)] overflow-hidden">
            {/* Person Header */}
            <div className="px-5 py-3.5 flex items-center gap-3 border-b border-black/[0.06]">
              <div className="w-10 h-10 rounded-[11px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-600">
                {activeSender?.avatar_url ? (
                  <img
                    src={activeSender.avatar_url}
                    alt={activeName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[12px] font-semibold uppercase">
                    {getFeedInitials(activeSender?.display_name, activeSender?.username)}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-neutral-900 truncate">
                  {activeName}
                </p>
                <p className="text-[12.5px] text-neutral-500 truncate">
                  @{activeUsername}
                </p>
              </div>
            </div>

            {sheetState.step === 'menu' && (
              <div className="p-3 space-y-2">
                {activeSender?.id && onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeSender.id;
                      setSheetState(null);
                      onOpenProfile(targetId);
                    }}
                    className="w-full h-12 px-4 rounded-[14px] bg-[#F2F2F5] hover:bg-[#E7E7EC] border border-black/[0.06] text-neutral-900 flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                  >
                    <User className="w-[18px] h-[18px] text-neutral-600 shrink-0" />
                    <span>View Profile</span>
                  </button>
                )}

                <button
                  id={`btn-menu-ignore-${activeReq.id}`}
                  type="button"
                  onClick={() => setSheetState({ req: activeReq, step: 'confirm_ignore' })}
                  className="w-full h-12 px-4 rounded-[14px] bg-[#F2F2F5] hover:bg-[#E7E7EC] text-neutral-700 flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                >
                  <EyeOff className="w-[18px] h-[18px] text-neutral-500 shrink-0" />
                  <span>Ignore Quietly</span>
                </button>
              </div>
            )}

            {sheetState.step === 'confirm_decline' && (
              <div className="px-5 py-4 space-y-3 text-center">
                <p className="text-[15px] font-semibold text-neutral-900">
                  Decline @{activeUsername}&apos;s request?
                </p>
                <p className="text-[13px] text-neutral-500 leading-relaxed">
                  They&apos;ll see it was declined, without any reason shown.
                </p>
                <button
                  id={`btn-confirm-decline-${activeReq.id}`}
                  type="button"
                  disabled={activeBusy}
                  onClick={() =>
                    handleAction(activeReq.id, () =>
                      onDecline(activeReq.id, activeReq.sender_id)
                    )
                  }
                  className="w-full py-3 rounded-[14px] bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {activeBusy ? 'Declining...' : 'Decline Request'}
                </button>
              </div>
            )}

            {sheetState.step === 'confirm_ignore' && (
              <div className="px-5 py-4 space-y-3 text-center">
                <p className="text-[15px] font-semibold text-neutral-900">
                  Ignore @{activeUsername}&apos;s request?
                </p>
                <p className="text-[13px] text-neutral-500 leading-relaxed">
                  It will be quietly removed and they won&apos;t get any update.
                </p>
                <button
                  id={`btn-confirm-ignore-${activeReq.id}`}
                  type="button"
                  disabled={activeBusy}
                  onClick={() =>
                    handleAction(activeReq.id, () => onIgnore(activeReq.id))
                  }
                  className="w-full py-3 rounded-[14px] bg-neutral-700 hover:bg-neutral-800 text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {activeBusy ? 'Removing...' : 'Ignore Quietly'}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={activeBusy}
            onClick={closeSheet}
            className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    ) : null;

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
                      {getFeedInitials(sender?.display_name, sender?.username)}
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
            <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F2F2F5] space-y-0.5">
              <span className="block text-[11px] font-medium text-neutral-400">
                Note
              </span>
              <p className="text-[14px] text-neutral-800 leading-relaxed break-words">
                {req.context}
              </p>
            </div>

            {/* Actions */}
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
                onClick={() => setSheetState({ req, step: 'confirm_decline' })}
                className="flex-1 h-10 px-4 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.98]"
              >
                Decline
              </button>

              <button
                id={`btn-ignore-${req.id}`}
                type="button"
                disabled={isBusy}
                onClick={() => setSheetState({ req, step: 'menu' })}
                aria-label={`More options for ${name}`}
                title="More options"
                className="w-10 h-10 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-neutral-500 hover:text-neutral-800 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer active:scale-95 shrink-0"
              >
                <MoreHorizontal className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        );
      })}

      {sheetPortal &&
        (typeof document !== 'undefined' ? createPortal(sheetPortal, document.body) : sheetPortal)}
    </div>
  );
}
