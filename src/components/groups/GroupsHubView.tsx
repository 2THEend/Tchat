import React from 'react';
import { ChevronRight, Compass, Loader2, Users } from 'lucide-react';
import { UserActiveGroupItem } from '../../domains/groups/types';

interface GroupsHubViewProps {
  activeGroups: UserActiveGroupItem[];
  isLoading: boolean;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: () => void;
  onFindGroups: () => void;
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

export const GroupsHubView: React.FC<GroupsHubViewProps> = ({
  activeGroups,
  isLoading,
  onSelectGroup,
  onCreateGroup,
  onFindGroups,
}) => {
  const nowMs = Date.now();
  const currentActiveGroups = activeGroups.filter(
    (item) =>
      item.group.lifecycle_status === 'active' &&
      new Date(item.group.expires_at).getTime() > nowMs
  );

  return (
    <div
      id="groups-hub-view"
      className="flex-1 overflow-y-auto bg-[#F2F2F5] text-neutral-900 px-5 pt-4 pb-28 space-y-6"
    >
      {/* Heading */}
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold tracking-tight text-stone-900 leading-tight">
          Groups
        </h1>
        <p className="text-sm text-stone-500">
          Temporary spaces with defined lifetimes. Circles live inside each group.
        </p>
      </header>

      {/* Active Groups List */}
      {isLoading ? (
        <div className="space-y-3" aria-label="Loading active groups">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-20 rounded-2xl bg-white/70 border border-stone-200/70 animate-pulse"
            />
          ))}
          <div className="flex items-center justify-center gap-2 pt-1 text-xs text-stone-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading groups</span>
          </div>
        </div>
      ) : currentActiveGroups.length === 0 ? (
        <div
          id="groups-hub-empty"
          className="p-6 rounded-3xl bg-white border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-stone-100 border border-stone-200/70 flex items-center justify-center mx-auto text-stone-500">
            <Users className="w-5 h-5" />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold text-stone-900">
              No active groups
            </p>
            <p className="text-xs text-stone-500 leading-relaxed max-w-[260px] mx-auto">
              Start a temporary gathering or browse open groups. Use the + button anytime to create one.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              id="btn-groups-empty-browse"
              type="button"
              onClick={onFindGroups}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Browse</span>
            </button>

            <button
              id="btn-groups-empty-create"
              type="button"
              onClick={onCreateGroup}
              className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Create group
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1 text-xs text-stone-500">
            <span className="font-medium text-stone-700">Your active groups</span>
            <span className="tabular-nums">{currentActiveGroups.length}</span>
          </div>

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
                className="w-full p-4 rounded-2xl bg-white hover:bg-stone-50 border border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center gap-3.5 text-left transition-colors cursor-pointer active:scale-[0.99]"
              >
                <div className="w-12 h-12 rounded-xl bg-stone-100 border border-stone-200/70 overflow-hidden shrink-0 flex items-center justify-center text-stone-500">
                  {grp.cover_url ? (
                    <img
                      src={grp.cover_url}
                      alt={grp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Users className="w-5 h-5" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-stone-900 truncate">
                      {grp.name}
                    </span>
                    <span className="text-[11px] text-stone-500 tabular-nums shrink-0">
                      {remaining}
                    </span>
                  </div>

                  <p className="text-xs text-stone-500 truncate mt-0.5">
                    {grp.reason}
                  </p>

                  <div className="flex items-center gap-1.5 mt-1 text-[11px] text-stone-400">
                    <span>{formatLifetimeLabel(grp.lifetime)}</span>
                    {roleText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-stone-600 font-medium">{roleText}</span>
                      </>
                    )}
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
              </button>
            );
          })}

          <div className="pt-2">
            <button
              id="btn-groups-hub-discover"
              type="button"
              onClick={onFindGroups}
              className="w-full p-3.5 rounded-2xl bg-stone-200/55 hover:bg-stone-200/80 text-stone-700 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Browse discoverable groups</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
