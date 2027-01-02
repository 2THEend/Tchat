import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Check, Mail } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface ChangeEmailSheetProps {
  isOpen: boolean;
  currentEmail?: string | null;
  onClose: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ChangeEmailSheet({ isOpen, currentEmail, onClose }: ChangeEmailSheetProps) {
  const [newEmail, setNewEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNewEmail('');
    setError(null);
    setSentToEmail(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = newEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }
    if (currentEmail && trimmed === currentEmail.trim().toLowerCase()) {
      setError('That is already your current email.');
      return;
    }
    if (!supabase) {
      setError('Auth service is unavailable.');
      return;
    }

    setIsSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({
      email: trimmed,
    });
    setIsSaving(false);

    if (updateError) {
      setError(updateError.message || 'Could not start email change.');
      return;
    }

    setSentToEmail(trimmed);
  };

  const sheet = (
    <div
      id="change-email-sheet-backdrop"
      className="fixed inset-0 z-[75] flex flex-col justify-end p-3 bg-black/35 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={handleSubmit}
          className="rounded-[26px] bg-white p-5 shadow-[0_14px_40px_rgba(0,0,0,0.18)] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-neutral-900">
                Change Email
              </h2>
              <p className="text-[12.5px] text-neutral-500">
                Confirmation required before it updates
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 cursor-pointer"
              aria-label="Close change email"
            >
              <X className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-[14px] bg-rose-50 text-[13px] text-rose-700">
              {error}
            </div>
          )}

          {sentToEmail ? (
            <div className="py-4 flex flex-col items-center gap-2.5 text-center">
              <div className="w-11 h-11 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                <Check className="w-5 h-5 stroke-[2.5]" />
              </div>
              <p className="text-[15.5px] font-semibold text-neutral-900">
                Check your email
              </p>
              <p className="text-[13px] text-neutral-500 leading-relaxed max-w-xs">
                We sent a confirmation link to <span className="font-medium text-neutral-800">{sentToEmail}</span>
                {currentEmail ? ' (and your current address if required)' : ''}. Your sign-in email updates once confirmed.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 h-10 px-6 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14.5px] font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {currentEmail && (
                <div className="px-3.5 py-2.5 rounded-[14px] bg-black/[0.03] flex items-center gap-2.5 text-[13px] text-neutral-500">
                  <Mail className="w-4 h-4 shrink-0 text-neutral-400" />
                  <span className="truncate">Current: {currentEmail}</span>
                </div>
              )}

              <input
                id="input-new-email"
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="New email address"
                autoComplete="email"
                inputMode="email"
                className="w-full h-11 px-4 rounded-[14px] bg-black/[0.05] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />

              <button
                id="btn-send-email-change"
                type="submit"
                disabled={isSaving || !newEmail.trim()}
                className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:bg-black/[0.08] disabled:text-neutral-400"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Send confirmation link</span>
              </button>
            </div>
          )}
        </form>

        {!sentToEmail && (
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
