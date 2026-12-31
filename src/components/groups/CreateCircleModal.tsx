import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { createCircle } from '../../domains/groups/circlesService';
import { validateCreateCircleInput } from '../../domains/groups/validation';
import { TchatCircle } from '../../domains/groups/types';

interface CreateCircleModalProps {
  groupId: string;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (circle: TchatCircle) => void;
}

export function CreateCircleModal({
  groupId,
  isOpen,
  onClose,
  onCreated,
}: CreateCircleModalProps) {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const canCreate = Boolean(name.trim()) && !isSubmitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    const validation = validateCreateCircleInput({ name, reason: reason || undefined });
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Please enter valid circle details.');
      return;
    }

    setIsSubmitting(true);
    const res = await createCircle(groupId, {
      name: name.trim(),
      reason: reason.trim() || undefined,
    });
    setIsSubmitting(false);

    if (res.error) {
      setErrorMessage(res.error);
      return;
    }

    if (res.data) {
      setName('');
      setReason('');
      onCreated(res.data);
      onClose();
    }
  };

  const modal = (
    <div
      id="create-circle-modal-overlay"
      className="fixed inset-0 z-[80] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        id="create-circle-modal-container"
        className="w-full sm:max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-[0_12px_40px_rgba(0,0,0,0.18)] text-neutral-900 overflow-hidden animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        {/* iOS Sheet Nav Bar */}
        <header className="px-4 pt-2 pb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-w-[64px] text-left text-[15.5px] font-normal text-[#007AFF] hover:opacity-75 transition-opacity cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>

          <h2 className="text-[16.5px] font-semibold tracking-[-0.015em] text-neutral-900">
            New Circle
          </h2>

          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={!canCreate}
            className={`min-w-[64px] flex items-center justify-end gap-1.5 text-[15.5px] font-semibold transition-opacity ${
              canCreate
                ? 'text-[#007AFF] hover:opacity-75 cursor-pointer'
                : 'text-neutral-400 cursor-not-allowed'
            }`}
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" /> : 'Create'}
          </button>
        </header>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="px-4 pt-1 space-y-2.5">
          {errorMessage && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 text-[13px] text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            <div className="px-4 py-3 flex items-center gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Circle name"
                maxLength={60}
                disabled={isSubmitting}
                autoFocus
                className="flex-1 min-w-0 bg-transparent text-[15.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
              {name.length >= 45 && (
                <span className="text-[11.5px] text-neutral-400 tabular-nums shrink-0">
                  {name.length}/60
                </span>
              )}
            </div>

            <div className="px-4 py-3 flex flex-col gap-1">
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Topic (optional)"
                maxLength={200}
                rows={2}
                disabled={isSubmitting}
                className="w-full bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none leading-snug"
              />
              {reason.length >= 160 && (
                <span className="text-right text-[11.5px] text-neutral-400 tabular-nums">
                  {reason.length}/200
                </span>
              )}
            </div>
          </div>

          <p className="px-2 pt-0.5 text-[12.5px] text-neutral-500">
            Circles last 24 hours.
          </p>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
