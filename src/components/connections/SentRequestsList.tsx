import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';
import { TchatConnectionRequest } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface SentRequestsListProps {
  requests: TchatConnectionRequest[];
  onCancel: (requestId: string, recipientId: string) => Promise<void>;
  onEditNote?: (requestId: string, newContext: string) => Promise<void>;
  onDismissDeclined?: (requestId: string) => void;
  isLoading: boolean;
  onOpenProfile?: (userId: string) => void;
}

export function SentRequestsList({
  requests,
  onCancel,
  onEditNote,
  onDismissDeclined,
  isLoading,
  onOpenProfile,
}: SentRequestsListProps) {
  const [confirmCancelReq, setConfirmCancelReq] = useState<TchatConnectionRequest | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [editingReq, setEditingReq] = useState<TchatConnectionRequest | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingNote, setIsSavingNote] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const openEditNote = (req: TchatConnectionRequest) => {
    setEditingReq(req);
    setEditDraft(req.context || '');
    setEditError(null);
  };

  const handleSaveNote = async () => {
    if (!editingReq || !onEditNote || isSavingNote) return;
    const trimmed = editDraft.trim();
    if (trimmed.length < 3) {
      setEditError('Note must be at least 3 characters.');
      return;
    }
    if (trimmed.length > 300) {
      setEditError('Note cannot exceed 300 characters.');
      return;
    }
    setIsSavingNote(true);
    setEditError(null);
    try {
      await onEditNote(editingReq.id, trimmed);
      setEditingReq(null);
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'Could not update note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleCancelConfirm = async (requestId: string, recipientId: string) => {
    setCancellingId(requestId);
    setError(null);
    try {
      await onCancel(requestId, recipientId);
      setConfirmCancelReq(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel request.';
      setError(msg);
      setConfirmCancelReq(null);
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

  const sheetRecipient = confirmCancelReq?.recipient;
  const sheetUsername = sheetRecipient?.username || 'member';
  const sheetName = sheetRecipient?.display_name || sheetUsername;
  const sheetBusy = confirmCancelReq ? cancellingId === confirmCancelReq.id : false;

  const confirmSheet = confirmCancelReq ? (
    <div
      id="sent-request-cancel-sheet"
      className="fixed inset-0 z-[70] flex flex-col justify-end p-3 bg-black/28 backdrop-blur-[2px]"
      onClick={() => {
        if (!sheetBusy) setConfirmCancelReq(null);
      }}
    >
      <div
        className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-[22px] bg-white/95 backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.07]">
          <div className="px-5 py-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-[11px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-600">
              {sheetRecipient?.avatar_url ? (
                <img
                  src={sheetRecipient.avatar_url}
                  alt={sheetName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[12px] font-semibold uppercase">
                  {getFeedInitials(sheetRecipient?.display_name, sheetRecipient?.username)}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-neutral-900 truncate">
                {sheetName}
              </p>
              <p className="text-[12.5px] text-neutral-500 truncate">
                @{sheetUsername}
              </p>
            </div>
          </div>

          <div className="px-5 py-4 space-y-3 text-center">
            <p className="text-[15px] font-semibold text-neutral-900">
              Cancel request to @{sheetUsername}?
            </p>
            <p className="text-[13px] text-neutral-500 leading-relaxed">
              Your note will be removed. You can send another request later.
            </p>
            <button
              id={`btn-confirm-cancel-sent-${confirmCancelReq.id}`}
              type="button"
              disabled={sheetBusy}
              onClick={() =>
                handleCancelConfirm(confirmCancelReq.id, confirmCancelReq.recipient_id)
              }
              className="w-full py-3 rounded-[14px] bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {sheetBusy ? 'Cancelling...' : 'Cancel Request'}
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={sheetBusy}
          onClick={() => setConfirmCancelReq(null)}
          className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
        >
          Keep Request
        </button>
      </div>
    </div>
  ) : null;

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
                      {getFeedInitials(recipient?.display_name, recipient?.username)}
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

            <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F2F2F5] space-y-0.5">
              <span className="block text-[11px] font-medium text-neutral-400">
                Note
              </span>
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
            ) : (
              <div className="flex items-center justify-end gap-2">
                {onEditNote && (
                  <button
                    id={`btn-edit-sent-${req.id}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEditNote(req)}
                    className="h-9 px-4 rounded-full bg-[#007AFF]/10 hover:bg-[#007AFF]/16 text-[#007AFF] text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Edit note
                  </button>
                )}
                <button
                  id={`btn-cancel-sent-${req.id}`}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmCancelReq(req)}
                  className="h-9 px-4 rounded-full bg-black/[0.055] hover:bg-rose-50 hover:text-[#FF3B30] text-neutral-700 text-[13.5px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        );
      })}

      {confirmSheet &&
        (typeof document !== 'undefined' ? createPortal(confirmSheet, document.body) : confirmSheet)}

      {editingReq &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="sent-request-edit-sheet"
            className="fixed inset-0 z-[70] flex flex-col justify-end sm:justify-center p-3 bg-black/28 backdrop-blur-[2px]"
            onClick={() => {
              if (!isSavingNote) setEditingReq(null);
            }}
          >
            <div
              className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[24px] bg-white/95 backdrop-blur-2xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.16)] p-4 space-y-3">
                <div className="px-1 text-center space-y-0.5">
                  <p className="text-[16px] font-semibold text-neutral-900">
                    Edit note
                  </p>
                  <p className="text-[12.5px] text-neutral-500">
                    To @{editingReq.recipient?.username || 'member'}
                  </p>
                </div>

                <textarea
                  rows={3}
                  maxLength={300}
                  value={editDraft}
                  onChange={(e) => {
                    setEditDraft(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  placeholder="Why you want to connect..."
                  className="w-full rounded-[16px] bg-[#F2F2F5] px-3.5 py-2.5 text-[14.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/35 resize-none"
                />

                <div className="flex items-center justify-between px-1 text-[12px]">
                  <span className="text-[#FF3B30]">{editError || ''}</span>
                  <span className="text-neutral-400 tabular-nums">{editDraft.length}/300</span>
                </div>

                <button
                  id="btn-save-edited-note"
                  type="button"
                  disabled={isSavingNote || editDraft.trim().length < 3}
                  onClick={handleSaveNote}
                  className="w-full h-12 rounded-[14px] bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-45"
                >
                  {isSavingNote ? 'Saving...' : 'Save Note'}
                </button>
              </div>

              <button
                type="button"
                disabled={isSavingNote}
                onClick={() => setEditingReq(null)}
                className="w-full h-[52px] rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
