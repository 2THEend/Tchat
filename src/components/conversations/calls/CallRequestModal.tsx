import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, AlertCircle } from 'lucide-react';
import {
  CallPresetReason,
  CALL_PRESET_LABELS,
} from '../../../domains/calls/types';
import { validateCallReason } from '../../../domains/calls/validation';
import { createCallRequest } from '../../../domains/calls/callsService';

interface CallRequestModalProps {
  conversationId: string;
  partnerName: string;
  isOpen: boolean;
  onClose: () => void;
  onCallRequested: () => void;
}

export const CallRequestModal: React.FC<CallRequestModalProps> = ({
  conversationId,
  partnerName,
  isOpen,
  onClose,
  onCallRequested,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<CallPresetReason | null>('quick_sync');
  const [customReason, setCustomReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedPreset('quick_sync');
    setCustomReason('');
    setFormError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, conversationId, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateCallReason(selectedPreset, customReason);
    if (!validation.isValid) {
      setFormError(validation.error || 'Please pick a reason or add a short note.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createCallRequest({
        conversationId,
        presetReason: validation.cleanPreset,
        customReason: validation.cleanCustom,
        mode: 'immediate',
      });

      if (res.error) {
        setFormError(res.error);
      } else {
        onCallRequested();
        onClose();
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to send call request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const presetEntries: Array<{ key: CallPresetReason; label: string }> = [
    { key: 'quick_sync', label: CALL_PRESET_LABELS.quick_sync },
    { key: 'question', label: CALL_PRESET_LABELS.question },
    { key: 'catch_up', label: CALL_PRESET_LABELS.catch_up },
    { key: 'planning', label: CALL_PRESET_LABELS.planning },
    { key: 'urgent', label: CALL_PRESET_LABELS.urgent },
  ];

  const canSubmit = !isSubmitting && (Boolean(selectedPreset) || customReason.trim().length >= 2);

  return createPortal(
    <div
      id="modal-call-request-backdrop"
      className="fixed inset-0 z-[105] bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-call-request-content"
        className="w-full sm:max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-4 duration-200"
      >
        {/* Sheet grabber */}
        <div className="pt-2.5 flex justify-center sm:hidden">
          <div className="w-9 h-1 rounded-full bg-neutral-300" />
        </div>

        {/* Clean iOS Sheet Header */}
        <div className="relative flex items-center justify-between px-4 py-3 border-b border-black/[0.06]">
          <button
            id="btn-cancel-call-modal"
            type="button"
            onClick={onClose}
            className="text-[15px] font-normal text-[#007AFF] hover:opacity-75 transition-opacity cursor-pointer py-1 px-1"
          >
            Cancel
          </button>

          <h2 className="absolute left-1/2 -translate-x-1/2 text-[16px] font-semibold text-neutral-900 tracking-tight pointer-events-none">
            Request Call
          </h2>

          <div className="w-12" aria-hidden="true" />
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="p-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] overflow-y-auto space-y-4"
        >
          {formError && (
            <div className="p-3 rounded-2xl bg-red-50 ring-[0.5px] ring-red-200 text-[13px] text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF3B30]" />
              <span>{formError}</span>
            </div>
          )}

          {/* Inset Grouped Reasons */}
          <div className="space-y-1.5">
            <p className="px-2 text-[12px] font-medium text-neutral-500">
              Reason for calling {partnerName}
            </p>
            <div className="rounded-2xl bg-white ring-[0.5px] ring-black/[0.06] overflow-hidden divide-y divide-black/[0.05] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
              {presetEntries.map(({ key, label }) => {
                const isSelected = selectedPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedPreset(isSelected ? null : key)}
                    className="w-full px-4 py-3 text-left text-[15px] text-neutral-900 hover:bg-black/[0.03] active:bg-black/[0.05] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className={isSelected ? 'font-medium' : 'font-normal'}>{label}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#007AFF] stroke-[2.5] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <p className="px-2 text-[12px] font-medium text-neutral-500">
              Note {selectedPreset ? '(optional)' : ''}
            </p>
            <textarea
              id="input-call-custom-reason"
              rows={2}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Add a short note..."
              maxLength={300}
              className="w-full px-4 py-3 bg-white ring-[0.5px] ring-black/[0.06] rounded-2xl text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-[#007AFF]/40 focus:shadow-[0_0_0_3px_rgba(0,122,255,0.12)] transition-all resize-none shadow-[0_1px_4px_rgba(0,0,0,0.03)]"
            />
          </div>

          <p className="px-2 text-[12.5px] text-neutral-500 text-center leading-relaxed">
            They have 2 minutes to accept — calls never ring automatically.
          </p>

          <button
            id="btn-submit-call-request"
            type="submit"
            disabled={!canSubmit}
            className="w-full h-12 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold text-[15px] transition-all disabled:opacity-40 cursor-pointer active:scale-[0.98] shadow-sm"
          >
            {isSubmitting ? 'Sending...' : 'Send Request'}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
};
