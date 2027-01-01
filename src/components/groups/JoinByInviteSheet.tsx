import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Users, Loader2, AlertCircle, Lock, Globe } from 'lucide-react';
import {
  GroupInvitePreview,
  getGroupInvitePreview,
  joinGroupWithInvite,
} from '../../domains/groups/invitesService';
import { formatGroupError } from '../../domains/groups/validation';

interface JoinByInviteSheetProps {
  inviteCode: string | null;
  onClose: () => void;
  onJoined: (groupId: string) => void;
}

function formatTimeLeft(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Ending soon';
  const totalHours = Math.floor(diffMs / 3600000);
  if (totalHours >= 24) return `${Math.floor(totalHours / 24)}d left`;
  if (totalHours >= 1) return `${totalHours}h left`;
  return `${Math.max(1, Math.floor(diffMs / 60000))}m left`;
}

export function JoinByInviteSheet({
  inviteCode,
  onClose,
  onJoined,
}: JoinByInviteSheetProps) {
  const [preview, setPreview] = useState<GroupInvitePreview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteCode) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    setPreview(null);

    getGroupInvitePreview(inviteCode).then((res) => {
      if (!active) return;
      if (res.error) {
        setError(formatGroupError(res.error, 'Could not load invite.'));
      } else if (res.data) {
        setPreview(res.data);
        if (!res.data.valid) {
          setError(res.data.error || 'This invite link is no longer valid.');
        }
      }
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [inviteCode]);

  if (!inviteCode) return null;

  const handleJoin = async () => {
    if (!inviteCode || isJoining) return;

    if (preview?.is_member && preview.group?.id) {
      onJoined(preview.group.id);
      return;
    }

    setIsJoining(true);
    setError(null);
    const res = await joinGroupWithInvite(inviteCode);
    setIsJoining(false);

    if (res.error || !res.data) {
      setError(formatGroupError(res.error, 'Could not join group.'));
      return;
    }

    onJoined(res.data.group_id);
  };

  const group = preview?.group;

  const modal = (
    <div
      id="join-by-invite-backdrop"
      className="fixed inset-0 z-[75] bg-black/35 backdrop-blur-[2px] flex items-end justify-center p-3 sm:items-center animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div className="w-full max-w-sm space-y-2.5" onClick={(e) => e.stopPropagation()}>
        <div className="rounded-[26px] bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.18)] space-y-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
              Group Invite
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 cursor-pointer"
              aria-label="Close invite preview"
            >
              <X className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
          </div>

          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Checking invite...</span>
            </div>
          ) : !preview?.valid || !group ? (
            <div className="py-4 text-center space-y-2">
              <div className="w-11 h-11 mx-auto rounded-[14px] bg-black/[0.05] text-neutral-500 flex items-center justify-center">
                <AlertCircle className="w-5 h-5 stroke-[2]" />
              </div>
              <p className="text-[15.5px] font-semibold text-neutral-900">
                Invite Unavailable
              </p>
              <p className="text-[13.5px] text-neutral-500 leading-relaxed">
                {error || 'This invite link is no longer valid.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-[16px] bg-neutral-100 ring-[0.5px] ring-black/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                  {group.cover_url ? (
                    <img
                      src={group.cover_url}
                      alt={group.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Users className="w-6 h-6 text-neutral-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
                    {group.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[12.5px] text-neutral-500">
                    {group.visibility === 'private' ? (
                      <Lock className="w-3 h-3 stroke-[2]" />
                    ) : (
                      <Globe className="w-3 h-3 stroke-[2]" />
                    )}
                    <span>{group.member_count}/{group.max_size} members</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimeLeft(group.expires_at)}</span>
                  </div>
                </div>
              </div>

              {group.reason && (
                <p className="text-[14px] text-neutral-600 leading-relaxed">
                  {group.reason}
                </p>
              )}

              <p className="text-[12.5px] text-neutral-400">
                Admin: {group.admin_name}
              </p>

              {error && (
                <div className="px-3 py-2 rounded-[12px] bg-rose-50 text-[13px] text-rose-700">
                  {error}
                </div>
              )}

              <button
                id="btn-confirm-join-by-invite"
                type="button"
                disabled={isJoining}
                onClick={handleJoin}
                className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-55 active:scale-[0.99]"
              >
                {isJoining && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{preview.is_member ? 'Open Chat' : 'Join Group'}</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-full bg-white text-[#007AFF] text-[16px] font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.12)] cursor-pointer active:scale-[0.99] transition-transform"
        >
          {preview?.valid ? 'Not now' : 'Done'}
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
