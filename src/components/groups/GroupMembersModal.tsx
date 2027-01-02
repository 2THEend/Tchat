import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Crown,
  Loader2,
  MoreHorizontal,
  Shield,
  Sparkles,
  UserMinus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TchatGroupMember, GroupRole } from '../../domains/groups/types';
import {
  assignMemberRole,
  banMember,
  listGroupMembers,
  removeMember,
  transferGroupAdmin,
  unbanMember,
} from '../../domains/groups/groupsService';
import {
  GroupBanEntry,
  getGroupMemberMutes,
  listGroupBans,
  muteGroupMember,
} from '../../domains/groups/adminControlsService';
import { formatGroupError } from '../../domains/groups/validation';
import { getFeedInitials } from '../../domains/feed/validation';

interface GroupMembersModalProps {
  groupId: string;
  groupName: string;
  isOpen: boolean;
  currentUserId?: string;
  currentUserRole?: GroupRole;
  isGroupActive?: boolean;
  onClose: () => void;
  onOpenProfile?: (userId: string) => void;
  onMembersChanged?: () => void;
}

export function GroupMembersModal({
  groupId,
  groupName,
  isOpen,
  currentUserId,
  currentUserRole = 'member',
  isGroupActive = true,
  onClose,
  onOpenProfile,
  onMembersChanged,
}: GroupMembersModalProps) {
  const [tab, setTab] = useState<'members' | 'banned'>('members');
  const [members, setMembers] = useState<TchatGroupMember[]>([]);
  const [mutes, setMutes] = useState<Record<string, string>>({});
  const [bans, setBans] = useState<GroupBanEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [managingMember, setManagingMember] = useState<TchatGroupMember | null>(null);
  const [confirmAction, setConfirmAction] = useState<'remove' | 'ban' | 'transfer' | null>(null);
  const [confirmRole, setConfirmRole] = useState<GroupRole | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const isAdmin = currentUserRole === 'admin';
  const isAdminOrMod = currentUserRole === 'admin' || currentUserRole === 'mod';

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setActionError(null);

    try {
      const [membersRes, mutesMap, bansRes] = await Promise.all([
        listGroupMembers(groupId),
        getGroupMemberMutes(groupId),
        isAdminOrMod ? listGroupBans(groupId) : Promise.resolve({ data: [], error: null }),
      ]);

      if (membersRes.error) {
        setError(formatGroupError(membersRes.error));
      } else {
        setMembers(membersRes.data || []);
      }
      setMutes(mutesMap);
      setBans(bansRes.data || []);
    } catch (err: unknown) {
      setError(formatGroupError(err instanceof Error ? err.message : undefined));
    } finally {
      setIsLoading(false);
    }
  }, [groupId, isAdminOrMod]);

  useEffect(() => {
    if (!isOpen) return;
    setTab('members');
    setManagingMember(null);
    setConfirmAction(null);
    setConfirmRole(null);
    void loadData();
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  const canManageMember = (member: TchatGroupMember): boolean => {
    if (!isAdminOrMod || !isGroupActive) return false;
    if (currentUserId && member.user_id === currentUserId) return false;
    if (member.role === 'admin') return false;
    if (currentUserRole === 'mod' && member.role === 'mod') return false;
    return true;
  };

  const runAction = async (fn: () => Promise<{ error: string | null }>) => {
    setIsBusy(true);
    setActionError(null);
    const res = await fn();
    setIsBusy(false);
    if (res.error) {
      setActionError(formatGroupError(res.error));
      return;
    }
    setManagingMember(null);
    setConfirmAction(null);
    setConfirmRole(null);
    await loadData();
    onMembersChanged?.();
  };

  const handleUnban = async (userId: string) => {
    setIsBusy(true);
    setActionError(null);
    const res = await unbanMember(groupId, userId);
    setIsBusy(false);
    if (res.error) {
      setActionError(formatGroupError(res.error));
      return;
    }
    await loadData();
    onMembersChanged?.();
  };

  const renderRoleBadge = (role: GroupRole) => {
    switch (role) {
      case 'admin':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#007AFF]/10 text-[11.5px] font-semibold text-[#007AFF]">
            Admin
          </span>
        );
      case 'mod':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-black/[0.06] text-[11.5px] font-semibold text-neutral-700">
            Mod
          </span>
        );
      case 'special':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-[11.5px] font-semibold text-amber-700">
            Special
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/[0.04] text-[11.5px] font-medium text-neutral-500">
            Member
          </span>
        );
    }
  };

  const formatMuteRemaining = (iso: string): string => {
    const mins = Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 60000));
    if (mins >= 60) return `${Math.ceil(mins / 60)}h`;
    return `${mins}m`;
  };

  const activeMuteUntil = managingMember ? mutes[managingMember.user_id] : undefined;

  const modal = (
    <div
      id="group-members-modal-backdrop"
      className="fixed inset-0 z-[70] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        id="group-members-modal-container"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        <header className="px-5 pt-3 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
              {managingMember
                ? managingMember.display_name || managingMember.username || 'Member'
                : 'Members'}
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate tabular-nums">
              {managingMember
                ? `@${managingMember.username || 'member'} · ${managingMember.role}`
                : `${groupName} · ${members.length}`}
            </p>
          </div>

          <button
            id="btn-close-members-modal"
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (managingMember) {
                setManagingMember(null);
                setConfirmAction(null);
                setConfirmRole(null);
                setActionError(null);
              } else {
                onClose();
              }
            }}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
            aria-label={managingMember ? 'Back to members' : 'Close member list'}
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        {/* Admin/Mod Segmented Switcher */}
        {isAdminOrMod && !managingMember && (
          <div className="px-4 pb-3 shrink-0">
            <div className="p-1 rounded-[14px] bg-black/[0.05] grid grid-cols-2 gap-1 text-[13px] font-semibold">
              <button
                type="button"
                onClick={() => setTab('members')}
                className={`h-8 rounded-[10px] transition-colors cursor-pointer ${
                  tab === 'members'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-500'
                }`}
              >
                Active ({members.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('banned')}
                className={`h-8 rounded-[10px] transition-colors cursor-pointer ${
                  tab === 'banned'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-500'
                }`}
              >
                Banned ({bans.length})
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-3">
          {actionError && (
            <div className="p-3 rounded-[14px] bg-rose-50 text-[13px] text-rose-700">
              {actionError}
            </div>
          )}

          {managingMember ? (
            <div className="space-y-3">
              {/* Role Management (Admin only) */}
              {isAdmin && (
                <div className="rounded-[20px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                  <p className="px-4 py-2 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-neutral-500 bg-black/[0.015]">
                    Role
                  </p>
                  {(
                    [
                      { role: 'mod', label: 'Moderator', Icon: Shield },
                      { role: 'special', label: 'Special member', Icon: Sparkles },
                      { role: 'member', label: 'Member', Icon: UsersIconPlaceholder },
                    ] as const
                  ).map(({ role, label, Icon }) => {
                    const isCurrent = managingMember.role === role;
                    const isConfirmingRole = confirmRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        disabled={isBusy || isCurrent}
                        onClick={() => {
                          setConfirmAction(null);
                          if (isConfirmingRole) {
                            void runAction(() =>
                              assignMemberRole(groupId, managingMember.user_id, role)
                            );
                          } else {
                            setConfirmRole(role);
                          }
                        }}
                        className={`w-full px-4 py-3 flex items-center justify-between text-[14.5px] disabled:opacity-55 cursor-pointer transition-colors ${
                          isConfirmingRole
                            ? 'bg-[#007AFF]/[0.08] text-[#007AFF] font-semibold'
                            : 'text-neutral-900 hover:bg-black/[0.02]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon
                            className={`w-4 h-4 ${
                              isConfirmingRole ? 'text-[#007AFF]' : 'text-neutral-500'
                            }`}
                          />
                          <span>
                            {isConfirmingRole ? `Tap again to set ${label}` : label}
                          </span>
                        </span>
                        {isCurrent && (
                          <span className="text-[12px] font-semibold text-[#007AFF]">Current</span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setConfirmRole(null);
                      if (confirmAction === 'transfer') {
                        void runAction(() =>
                          transferGroupAdmin(groupId, managingMember.user_id)
                        );
                      } else {
                        setConfirmAction('transfer');
                      }
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-[14.5px] text-[#007AFF] font-medium hover:bg-[#007AFF]/[0.05] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Crown className="w-4 h-4" />
                      <span>
                        {confirmAction === 'transfer'
                          ? 'Tap again to transfer Admin'
                          : 'Make Admin'}
                      </span>
                    </span>
                  </button>
                </div>
              )}

              {/* Mute Controls (Admin & Mod) */}
              <div className="rounded-[20px] ios-tile p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.05em] text-neutral-500 inline-flex items-center gap-1.5">
                    {activeMuteUntil ? (
                      <VolumeX className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                    <span>
                      {activeMuteUntil
                        ? `Muted (${formatMuteRemaining(activeMuteUntil)} left)`
                        : 'Mute member'}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {activeMuteUntil ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(() =>
                          muteGroupMember(groupId, managingMember.user_id, 0)
                        )
                      }
                      className="col-span-4 h-9 rounded-[12px] bg-[#007AFF] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Unmute
                    </button>
                  ) : (
                    [
                      { mins: 15, label: '15m' },
                      { mins: 60, label: '1h' },
                      { mins: 1440, label: '24h' },
                      { mins: 10080, label: '7d' },
                    ].map(({ mins, label }) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(() =>
                            muteGroupMember(groupId, managingMember.user_id, mins)
                          )
                        }
                        className="h-9 rounded-[12px] bg-black/[0.05] hover:bg-black/[0.09] text-[13px] font-semibold text-neutral-800 cursor-pointer disabled:opacity-50"
                      >
                        {label}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Remove / Ban */}
              <div className="rounded-[20px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    confirmAction === 'remove'
                      ? void runAction(() =>
                          removeMember(groupId, managingMember.user_id)
                        )
                      : setConfirmAction('remove')
                  }
                  className="w-full px-4 py-3 flex items-center gap-2.5 text-[14.5px] font-medium text-neutral-800 hover:bg-black/[0.03] cursor-pointer"
                >
                  <UserMinus className="w-4 h-4 text-neutral-500" />
                  <span>
                    {confirmAction === 'remove'
                      ? 'Tap again to remove from group'
                      : 'Remove from group'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    confirmAction === 'ban'
                      ? void runAction(() =>
                          banMember(groupId, managingMember.user_id)
                        )
                      : setConfirmAction('ban')
                  }
                  className="w-full px-4 py-3 flex items-center gap-2.5 text-[14.5px] font-medium text-[#FF3B30] hover:bg-rose-50/70 cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>
                    {confirmAction === 'ban'
                      ? 'Tap again to permanently ban'
                      : 'Ban from group'}
                  </span>
                </button>
              </div>
            </div>
          ) : isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <span className="text-[13.5px]">Loading…</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[20px] bg-rose-50 text-[13.5px] text-rose-700 space-y-1">
              <p className="font-semibold">Unable to load members</p>
              <p className="text-[12.5px] text-rose-600">{error}</p>
            </div>
          ) : tab === 'banned' ? (
            bans.length === 0 ? (
              <div className="py-12 text-center text-neutral-500 text-[13.5px]">
                No banned users.
              </div>
            ) : (
              <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                {bans.map((b) => (
                  <div key={b.user_id} className="px-4 py-3 flex items-center gap-3">
                    {b.avatar_url ? (
                      <img
                        src={b.avatar_url}
                        alt={b.display_name || b.username}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-[12px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] flex items-center justify-center text-[13px] font-semibold uppercase text-neutral-600 shrink-0">
                        {getFeedInitials(b.display_name, b.username)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-semibold text-neutral-900 truncate">
                        {b.display_name || b.username || 'User'}
                      </p>
                      <p className="text-[12px] text-neutral-500 truncate">
                        @{b.username}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUnban(b.user_id)}
                      className="h-8 px-3 rounded-full bg-[#007AFF]/10 text-[#007AFF] text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Unban
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : members.length === 0 ? (
            <div className="py-12 text-center text-neutral-500 text-[13.5px]">
              No active members found.
            </div>
          ) : (
            <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
              {members.map((member) => {
                const displayName = member.display_name || member.username || 'Member';
                const initials = getFeedInitials(member.display_name, member.username);
                const joinedFormatted = member.joined_at
                  ? new Date(member.joined_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })
                  : null;
                const muteUntil = mutes[member.user_id];
                const manageable = canManageMember(member);

                return (
                  <div
                    key={member.user_id}
                    id={`member-row-${member.user_id}`}
                    className="px-4 py-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(member.user_id)}
                      className={`flex items-center gap-3 min-w-0 text-left flex-1 ${
                        onOpenProfile ? 'cursor-pointer active:opacity-75 transition-opacity' : 'cursor-default'
                      }`}
                      title={onOpenProfile ? `View ${displayName}'s profile` : undefined}
                    >
                      {member.avatar_url ? (
                        <img
                          src={member.avatar_url}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-[12px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] flex items-center justify-center text-[13px] font-semibold uppercase text-neutral-600 shrink-0">
                          {initials}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[15px] font-semibold text-neutral-900 truncate">
                            {displayName}
                          </p>
                          {muteUntil && (
                            <span
                              title={`Muted for ${formatMuteRemaining(muteUntil)}`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-700 text-[10px] font-semibold shrink-0"
                            >
                              <VolumeX className="w-2.5 h-2.5" />
                              {formatMuteRemaining(muteUntil)}
                            </span>
                          )}
                        </div>
                        {member.username && (
                          <p className="text-[12.5px] text-neutral-500 truncate">
                            @{member.username}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex flex-col items-end gap-0.5">
                        {renderRoleBadge(member.role)}
                        {joinedFormatted && (
                          <span className="text-[11px] text-neutral-400 tabular-nums">
                            {joinedFormatted}
                          </span>
                        )}
                      </div>
                      {manageable && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmAction(null);
                            setConfirmRole(null);
                            setActionError(null);
                            setManagingMember(member);
                          }}
                          aria-label={`Manage ${displayName}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

function UsersIconPlaceholder({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" strokeLinecap="round" />
    </svg>
  );
}
