import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff, Loader2, Trash2 } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

interface DeleteAccountSheetProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
  onDeleted: () => Promise<void> | void;
}

function clearLocalTchatData() {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('tchat_')) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    window.sessionStorage.removeItem('tchat_active_conv_id');
  } catch {
    // Ignore storage cleanup errors
  }
}

export function DeleteAccountSheet({
  isOpen,
  user,
  onClose,
  onDeleted,
}: DeleteAccountSheetProps) {
  const [confirmWord, setConfirmWord] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPasswordProvider = Boolean(
    user.email &&
      (user.app_metadata?.provider === 'email' ||
        user.identities?.some((id) => id.provider === 'email'))
  );

  useEffect(() => {
    if (!isOpen) return;
    setConfirmWord('');
    setPassword('');
    setShowPassword(false);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  const isConfirmReady =
    confirmWord.trim() === 'DELETE' && (!hasPasswordProvider || password.length > 0);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (confirmWord.trim() !== 'DELETE') {
      setError('Type DELETE to confirm permanent removal.');
      return;
    }
    if (!supabase) {
      setError('Account service is unavailable.');
      return;
    }

    setIsDeleting(true);

    try {
      // Re-verify account owner password before permanent deletion (for email/password accounts)
      if (hasPasswordProvider && user.email) {
        if (!password) {
          setError('Enter your current password to confirm.');
          setIsDeleting(false);
          return;
        }
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password,
        });
        if (reauthError) {
          setError('Incorrect password. Account was not deleted.');
          setIsDeleting(false);
          return;
        }
      }

      // Caller-scoped server RPC deletes auth.uid() only and safely transfers/cleans groups
      const { error: rpcError } = await supabase.rpc('delete_my_account');
      if (rpcError) {
        setError(rpcError.message || 'Could not delete your account. Please try again.');
        setIsDeleting(false);
        return;
      }

      clearLocalTchatData();
      await supabase.auth.signOut().catch(() => {});
      await onDeleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong while deleting your account.');
      setIsDeleting(false);
    }
  };

  const sheet = (
    <div
      id="delete-account-sheet-backdrop"
      className="fixed inset-0 z-[75] flex flex-col justify-end p-3 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <div
        className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={handleDelete}
          className="rounded-[26px] bg-white p-5 shadow-[0_14px_40px_rgba(0,0,0,0.2)] space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#FF3B30]/12 text-[#FF3B30] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[17px] font-bold tracking-[-0.02em] text-neutral-900">
                  Delete Account
                </h2>
                <p className="text-[12.5px] text-neutral-500">
                  This action is permanent
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 cursor-pointer shrink-0"
              aria-label="Close delete account"
            >
              <X className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>

          <p className="text-[13.5px] text-neutral-600 leading-relaxed">
            Your profile, sign-in account, connections, posts, and drafts will be permanently deleted. Any groups you created will transfer to the next active member (or close if you are the only member).
          </p>

          {error && (
            <div className="px-3.5 py-2.5 rounded-[14px] bg-rose-50 text-[13px] text-rose-700">
              {error}
            </div>
          )}

          <div className="space-y-3">
            {hasPasswordProvider && (
              <div className="relative">
                <input
                  id="input-delete-account-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Current password"
                  autoComplete="current-password"
                  disabled={isDeleting}
                  className="w-full h-11 pl-4 pr-11 rounded-[14px] bg-black/[0.05] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FF3B30]/25"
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
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="input-delete-account-confirm"
                className="block text-[12px] font-medium text-neutral-500 px-1"
              >
                Type <span className="font-semibold text-neutral-800">DELETE</span> to confirm
              </label>
              <input
                id="input-delete-account-confirm"
                type="text"
                value={confirmWord}
                onChange={(e) => {
                  setConfirmWord(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="DELETE"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                disabled={isDeleting}
                className="w-full h-11 px-4 rounded-[14px] bg-black/[0.05] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FF3B30]/25"
              />
            </div>

            <button
              id="btn-confirm-delete-account"
              type="submit"
              disabled={isDeleting || !isConfirmReady}
              className="w-full h-11 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:bg-black/[0.08] disabled:text-neutral-400"
            >
              {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isDeleting ? 'Deleting account…' : 'Permanently delete account'}</span>
            </button>
          </div>
        </form>

        <button
          type="button"
          disabled={isDeleting}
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
