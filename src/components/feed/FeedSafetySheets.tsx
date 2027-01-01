import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { FeedReportReason } from '../../domains/feed/types';
import { FEED_REPORT_REASONS } from '../../domains/feed/validation';

interface FeedDeleteSheetProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  isDeleting?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const FeedDeleteSheet: React.FC<FeedDeleteSheetProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Delete',
  isDeleting = false,
  onConfirm,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-xs p-3 sm:p-4"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <div
        className="w-full max-w-sm pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] space-y-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-[24px] bg-white/95 backdrop-blur-xl border border-black/[0.06] shadow-2xl overflow-hidden">
          <div className="text-center space-y-1 px-5 pt-5 pb-4">
            <h3 className="text-[16px] font-semibold tracking-tight text-neutral-900">
              {title}
            </h3>
            <p className="text-[13px] text-neutral-500 leading-relaxed">
              {description}
            </p>
          </div>
          <div className="border-t border-black/[0.06]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onConfirm}
              className="w-full h-12 text-[#FF3B30] hover:bg-red-50/70 active:bg-red-50 text-[16px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isDeleting ? 'Deleting...' : confirmLabel}
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={isDeleting}
          onClick={onClose}
          className="w-full h-12 rounded-[18px] bg-white hover:bg-neutral-50 active:bg-neutral-100 text-[#007AFF] text-[16px] font-semibold shadow-lg transition-colors disabled:opacity-50 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
};

interface FeedReportSheetProps {
  isOpen: boolean;
  isSubmitting?: boolean;
  error?: string | null;
  onSubmit: (reason: FeedReportReason, details: string) => void;
  onClose: () => void;
}

export const FeedReportSheet: React.FC<FeedReportSheetProps> = ({
  isOpen,
  isSubmitting = false,
  error = null,
  onSubmit,
  onClose,
}) => {
  const [reason, setReason] = useState<FeedReportReason>('harassment');
  const [details, setDetails] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setReason('harassment');
    setDetails('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#F2F2F5] border border-black/[0.06] shadow-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-black/15 mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-semibold tracking-tight text-neutral-900">
            Report
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close report sheet"
            className="w-8 h-8 rounded-full bg-white border border-black/[0.06] flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-black/[0.05] divide-y divide-black/[0.06] overflow-hidden">
          {FEED_REPORT_REASONS.map((opt) => {
            const selected = reason === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setReason(opt.value)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <span className="text-[14px] text-neutral-900">{opt.label}</span>
                {selected && <Check className="w-4 h-4 text-[#007AFF] shrink-0" />}
              </button>
            );
          })}
        </div>

        <textarea
          rows={2}
          maxLength={500}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Optional note..."
          className="w-full rounded-2xl bg-white border border-black/[0.08] px-3.5 py-2.5 text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#007AFF]/50 focus:shadow-[0_0_0_2px_rgba(0,122,255,0.14)] resize-none transition-shadow"
        />

        {error && (
          <p className="text-[12.5px] text-[#FF3B30] text-center bg-red-50 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => onSubmit(reason, details)}
          className="w-full h-12 rounded-2xl bg-[#FF3B30] hover:bg-[#E0342A] text-white text-[15px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? 'Submitting...' : 'Submit Report'}
        </button>
      </div>
    </div>,
    document.body
  );
};
