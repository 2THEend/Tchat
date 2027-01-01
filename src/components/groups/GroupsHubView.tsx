import React, { useState, useRef } from 'react';
import { ChevronRight, Search, Loader2, Users } from 'lucide-react';
import { UserActiveGroupItem } from '../../domains/groups/types';
import { MyGroupInvite } from '../../domains/groups/invitesService';

interface GroupsHubViewProps {
  activeGroups: UserActiveGroupItem[];
  pendingInvites?: MyGroupInvite[];
  busyInviteId?: string | null;
  isLoading: boolean;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: () => void;
  onFindGroups: () => void;
  onRespondInvite?: (inviteId: string, accept: boolean) => Promise<void> | void;
  onRefresh?: () => Promise<void> | void;
}

function formatLifetimeLabel(lifetime: string): string {
  if (lifetime === '1_day') return '1d lifetime';
  if (lifetime === '3_days') return '3d lifetime';
  return '1w lifetime';
}

function formatTimeRemaining(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Ending';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    return `${days}d left`;
  }
  if (totalHours >= 1) {
    return `${totalHours}h left`;
  }
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `${mins}m left`;
}

const PULL_THRESHOLD = 52;

export const GroupsHubView: React.FC<GroupsHubViewProps> = ({
  activeGroups,
  pendingInvites = [],
  busyInviteId = null,
  isLoading,
  onSelectGroup,
  onCreateGroup,
  onFindGroups,
  onRespondInvite,
  onRefresh,
}) => {
  const [pullOffset, setPullOffset] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const hapticFiredRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const nowMs = Date.now();
  const currentActiveGroups = activeGroups.filter(
    (item) =>
      item.group.lifecycle_status === 'active' &&
      new Date(item.group.expires_at).getTime() > nowMs
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onRefresh || isRefreshing) return;
    if ((scrollRef.current?.scrollTop ?? 0) <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
      hapticFiredRef.current = false;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || isRefreshing) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta <= 0) {
      setPullOffset(0);
      return;
    }
    const damped = Math.min(76, delta * 0.48);
    setPullOffset(damped);
    if (damped >= PULL_THRESHOLD && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      try {
        navigator.vibrate?.(18);
      } catch {
        // Ignore on unsupported devices
      }
    }
  };

  const handleTouchEnd = async () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullOffset >= PULL_THRESHOLD && onRefresh && !isRefreshing) {
      setIsRefreshing(true);
      setPullOffset(40);
      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
        setPullOffset(0);
      }
    } else {
      setPullOffset(0);
    }
  };

  return (
    <div
      ref={scrollRef}
      id="groups-hub-view"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="flex-1 overflow-y-auto overscroll-y-contain bg-[#F2F2F5] text-neutral-900 px-4 pt-2 pb-28 space-y-4"
    >
      {/* Quiet Pull-to-Refresh Spinner */}
      {(pullOffset > 6 || isRefreshing) && (
        <div
          className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
          style={{ height: `${isRefreshing ? 36 : Math.min(44, pullOffset)}px` }}
          aria-hidden="true"
        >
          <Loader2
            className={`w-4 h-4 text-neutral-400 ${
              isRefreshing || pullOffset >= PULL_THRESHOLD ? 'animate-spin' : ''
            }`}
          />
        </div>
      )}

      {/* Clean Heading (no dev-style subtitle) */}
      <header className="px-1">
        <h1 className="text-[30px] font-bold tracking-[-0.03em] text-neutral-900 leading-tight">
          Groups
        </h1>
      </header>

      {/* Frosted Browse Pill on top — always reachable even with 20+ groups */}
      <button
        id="btn-groups-hub-discover"
        type="button"
        onClick={onFindGroups}
        className="w-full h-12 px-4 rounded-full ios-glass flex items-center gap-2.5 text-left text-[15px] text-neutral-500 hover:text-neutral-800 transition-colors cursor-pointer active:scale-[0.99]"
      >
        <Search className="w-[18px] h-[18px] text-neutral-500 shrink-0 stroke-[2]" />
        <span>Browse groups</span>
      </button>

      {/* Pending Direct Group Invites */}
      {pendingInvites.length > 0 && onRespondInvite && (
        <section id="groups-hub-invites" className="space-y-1.5">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
              Invites
            </h2>
            <span className="text-[12px] font-medium text-[#007AFF] tabular-nums">
              {pendingInvites.length}
            </span>
          </div>

          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            {pendingInvites.map((invite) => {
              const isBusy = busyInviteId === invite.id;
              return (
                <div key={invite.id} className="px-4 py-3.5 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
                      {invite.group_cover_url ? (
                        <img
                          src={invite.group_cover_url}
                          alt={invite.group_name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Users className="w-5 h-5 stroke-[1.8]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15.5px] font-semibold text-neutral-900 truncate">
                          {invite.group_name}
                        </span>
                        <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                          {formatTimeRemaining(invite.group_expires_at)}
                        </span>
                      </div>
                      <p className="text-[13px] text-neutral-500 truncate">
                        Invited by {invite.inviter_name} · {invite.group_member_count}/{invite.group_max_size}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRespondInvite(invite.id, false)}
                      className="flex-1 h-9 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRespondInvite(invite.id, true)}
                      className="flex-1 h-9 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Join</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Groups List */}
      {isLoading ? (
        <div className="space-y-2.5" aria-label="Loading active groups">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-[78px] rounded-[22px] bg-white/70 animate-pulse"
            />
          ))}
        </div>
      ) : currentActiveGroups.length === 0 ? (
        <div
          id="groups-hub-empty"
          className="py-12 px-6 text-center space-y-4"
        >
          <div className="space-y-1">
            <p className="text-[16px] font-semibold text-neutral-900">
              No active groups
            </p>
            <p className="text-[13.5px] text-neutral-500 leading-relaxed max-w-[260px] mx-auto">
              Start a new group with + or browse groups above.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <button
              id="btn-groups-empty-create"
              type="button"
              onClick={onCreateGroup}
              className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
            >
              Create group
            </button>
          </div>
        </div>
      ) : (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
              Active Groups
            </h2>
            <span className="text-[12px] font-medium text-neutral-400 tabular-nums">
              {currentActiveGroups.length}
            </span>
          </div>

          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            {currentActiveGroups.map((item) => {
              const grp = item.group;
              const roleText =
                item.role === 'admin' ? 'Admin' : item.role === 'mod' ? 'Mod' : null;
              const remaining = formatTimeRemaining(grp.expires_at);

              return (
                <button
                  key={item.group_id}
                  id={`groups-hub-item-${item.group_id}`}
                  type="button"
                  onClick={() => onSelectGroup(item.group_id)}
                  className="w-full px-4 py-3.5 hover:bg-black/[0.015] flex items-center gap-3.5 text-left transition-colors cursor-pointer active:bg-black/[0.03]"
                >
                  <div className="w-[50px] h-[50px] rounded-[13px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
                    {grp.cover_url ? (
                      <img
                        src={grp.cover_url}
                        alt={grp.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users className="w-5 h-5 stroke-[1.8]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
                        {grp.name}
                      </span>
                      <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                        {remaining}
                      </span>
                    </div>

                    <p className="text-[13.5px] text-neutral-500 truncate mt-0.5 leading-snug">
                      {grp.reason}
                    </p>

                    <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-neutral-400">
                      <span>{formatLifetimeLabel(grp.lifetime)}</span>
                      {roleText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-neutral-600 font-medium">{roleText}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
