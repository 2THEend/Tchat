import { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { TchatProfileSummary } from '../../domains/connections/types';
import { validateRequestContext } from '../../domains/connections/validation';
import { getFeedInitials } from '../../domains/feed/validation';

interface RequestModalProps {
  recipient: TchatProfileSummary;
  isOpen: boolean;
  onClose: () => void;
  onSend: (context: string) => Promise<void>;
  isSending: boolean;
}

export function RequestModal({
  recipient,
  isOpen,
  onClose,
  onSend,
  isSending,
}: RequestModalProps) {
  const [context, setContext] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClientError(null);

    const val = validateRequestContext(context);
    if (!val.isValid) {
      setClientError(val.error || 'Please write a short note.');
      return;
    }

    try {
      await onSend(val.cleaned!);
      setContext('');
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send request.';
      setClientError(msg);
    }
  };

  const charCount = context.trim().length;
  const recipientName = recipient.display_name || recipient.username;

  return (
    <div
      id="request-modal-backdrop"
      className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => {
        if (!isSending) onClose();
      }}
    >
      <div
        id="request-modal-dialog"
        className="w-full max-w-md bg-[#F2F2F5] text-neutral-900 rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="w-8 shrink-0" aria-hidden="true" />
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
            Add a note
          </h3>
          <button
            id="btn-close-request-modal"
            type="button"
            onClick={onClose}
            disabled={isSending}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        {/* Recipient Summary */}
        <div className="p-3 rounded-[18px] ios-tile flex items-center gap-3">
          <div className="w-11 h-11 rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
            {recipient.avatar_url ? (
              <img
                src={recipient.avatar_url}
                alt={recipientName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[13px] font-semibold uppercase">
                {getFeedInitials(recipient.display_name, recipient.username)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
              {recipientName}
            </div>
            <div className="text-[13px] text-neutral-500 truncate">
              @{recipient.username}
            </div>
          </div>
        </div>

        {/* Note Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <textarea
              id="input-request-context"
              value={context}
              onChange={(e) => {
                setContext(e.target.value);
                if (clientError) setClientError(null);
              }}
              placeholder="How do you know each other?"
              rows={3}
              maxLength={350}
              className="w-full px-4 py-3 rounded-[18px] bg-white border border-black/[0.08] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#007AFF]/45 focus:ring-2 focus:ring-[#007AFF]/12 resize-none transition-shadow leading-relaxed"
              autoFocus
            />
            <div className="flex items-center justify-between px-1 text-[12px] text-neutral-500">
              <span>They&apos;ll see this note before accepting.</span>
              <span
                className={`tabular-nums shrink-0 ${
                  charCount > 300 ? 'text-[#FF3B30] font-medium' : 'text-neutral-400'
                }`}
              >
                {charCount}/300
              </span>
            </div>
          </div>

          {clientError && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[14px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{clientError}</span>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-0.5">
            <button
              id="btn-cancel-request"
              type="button"
              onClick={onClose}
              disabled={isSending}
              className="flex-1 h-11 rounded-full bg-transparent hover:bg-black/[0.04] text-[15px] font-medium text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              id="btn-submit-request"
              type="submit"
              disabled={isSending || charCount < 3 || charCount > 300}
              className="flex-1 h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold transition-colors disabled:bg-black/[0.07] disabled:text-neutral-400 disabled:hover:bg-black/[0.07] disabled:cursor-not-allowed cursor-pointer active:scale-[0.98]"
            >
              {isSending ? 'Sending...' : 'Send Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
