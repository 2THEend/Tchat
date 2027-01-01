import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff, Loader2, Check } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface ChangePasswordSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordSheet({ isOpen, onClose }: ChangePasswordSheetProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setSaved(false);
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

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!supabase) {
      setError('Auth service is unavailable.');
      return;
    }

    setIsSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setIsSaving(false);

    if (updateError) {
      setError(updateError.message || 'Could not update password.');
      return;
    }

    setSaved(true);
    window.setTimeout(() => {
      onClose();
    }, 1100);
  };

  const sheet = (
    <div
      id="change-password-sheet-backdrop"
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
                Change Password
              </h2>
              <p className="text-[12.5px] text-neutral-500">
                At least 8 characters
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 cursor-pointer"
              aria-label="Close change password"
            >
              <X className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-[14px] bg-rose-50 text-[13px] text-rose-700">
              {error}
            </div>
          )}

          {saved ? (
            <div className="py-5 flex flex-col items-center gap-2 text-center">
              <div className="w-11 h-11 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                <Check className="w-5 h-5 stroke-[2.5]" />
              </div>
              <p className="text-[15px] font-semibold text-neutral-900">
                Password updated
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <input
                  id="input-new-password"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="New password"
                  autoComplete="new-password"
                  className="w-full h-11 pl-4 pr-11 rounded-[14px] bg-black/[0.05] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-800 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <input
                id="input-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Confirm new password"
                autoComplete="new-password"
                className="w-full h-11 px-4 rounded-[14px] bg-black/[0.05] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
              />

              <button
                id="btn-save-new-password"
                type="submit"
                disabled={isSaving || !newPassword || !confirmPassword}
                className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:bg-black/[0.08] disabled:text-neutral-400"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </div>
          )}
        </form>

        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
