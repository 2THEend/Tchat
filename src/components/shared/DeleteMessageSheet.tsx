import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

interface DeleteMessageSheetProps {
  isOpen: boolean;
  mode: 'unsend' | 'delete';
  isPending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteMessageSheet: React.FC<DeleteMessageSheetProps> = ({
  isOpen,
  mode,
  isPending = false,
  error = null,
  onConfirm,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPending, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isUnsend = mode === 'unsend';

  return createPortal(
    <div
      id="delete-message-sheet-overlay"
      className="fixed inset-0 z-[110] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] animate-in fade-in duration-150"
      onClick={() => {
        if (!isPending) onClose();
      }}
    >
      <div
        id="delete-message-sheet-container"
        className="w-full max-w-md space-y-2.5 animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-[24px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.18)] p-4 space-y-4">
          <div className="px-2 pt-1 text-center space-y-1">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900">
              {isUnsend ? 'Unsend message?' : 'Delete message?'}
            </h2>
            <p className="text-[13.5px] text-neutral-500">
              {isUnsend
                ? 'This removes it for everyone in this chat.'
                : 'This removes the message for everyone.'}
            </p>
          </div>

          {error && (
            <p className="text-[12.5px] text-[#FF3B30] text-center bg-red-50 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            id="btn-confirm-delete-message"
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E6352B] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isUnsend ? 'Unsend' : 'Delete'}</span>
          </button>
        </div>

        <button
          id="btn-cancel-delete-message"
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="w-full h-[54px] rounded-[20px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.12)] text-[#007AFF] text-[16.5px] font-semibold hover:bg-white transition-colors cursor-pointer active:scale-[0.99]"
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
};
