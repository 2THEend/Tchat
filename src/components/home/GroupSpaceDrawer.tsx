import React, { useRef } from 'react';
import { 
  Users, 
  ArrowLeft, 
  Plus, 
  Compass, 
  Clock, 
  ArrowRight, 
  Loader2, 
  ShieldCheck, 
  Shield 
} from 'lucide-react';
import { UserActiveGroupItem } from '../../domains/groups/types';

interface GroupSpaceDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeGroups: UserActiveGroupItem[];
  isLoading: boolean;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup?: () => void;
  onFindGroups?: () => void;
}

export const GroupSpaceDrawer: React.FC<GroupSpaceDrawerProps> = ({
  isOpen,
  onClose,
  activeGroups,
  isLoading,
  onSelectGroup,
  onCreateGroup,
  onFindGroups,
}) => {
  const startXRef = useRef<number | null>(null);

  if (!isOpen) return null;

  const nowMs = Date.now();
  const currentActiveGroups = activeGroups.filter(
    (item) => item.group.lifecycle_status === 'active' && new Date(item.group.expires_at).getTime() > nowMs
  );

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (startXRef.current === null) return;
    const endX = e.changedTouches[0].clientX;
    const diffX = endX - startXRef.current;
    // Pulled right by at least 45px to close
    if (diffX > 45) {
      onClose();
    }
    startXRef.current = null;
  };

  return (
    <div
      id="group-space-drawer-backdrop"
      className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex justify-end animate-fade-in"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        id="group-space-drawer"
        className="w-full max-w-md h-full bg-stone-950 border-l border-stone-800 flex flex-col overflow-hidden animate-slide-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 safe-top border-b border-stone-800/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              id="btn-close-group-space"
              type="button"
              onClick={onClose}
              className="p-2 -ml-1 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-stone-900 transition-colors cursor-pointer flex items-center gap-1.5 text-xs"
              aria-label="Return to Home"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Home</span>
            </button>
            <div className="h-4 w-[1px] bg-stone-800" />
            <h2 className="text-sm font-semibold text-stone-100">
              Temporary Groups
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {onFindGroups && (
              <button
                id="btn-drawer-find-groups"
                type="button"
                onClick={() => {
                  onClose();
                  onFindGroups();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 text-xs font-medium transition-colors cursor-pointer"
                title="Discover groups"
              >
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span>Browse</span>
              </button>
            )}

            {onCreateGroup && (
              <button
                id="btn-drawer-create-group"
                type="button"
                onClick={() => {
                  onClose();
                  onCreateGroup();
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-white text-stone-950 text-xs font-semibold tracking-tight transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Create</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500">
              Active Spaces ({currentActiveGroups.length})
            </span>
            <p className="text-xs text-stone-400 leading-relaxed">
              Intentional temporary gatherings of up to 30 people with defined lifetimes.
            </p>
          </div>

          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-stone-400" />
              <span>Loading your active groups...</span>
            </div>
          ) : currentActiveGroups.length === 0 ? (
            <div className="p-6 rounded-2xl bg-stone-900/40 border border-stone-800/60 text-center space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-stone-850 border border-stone-800 flex items-center justify-center mx-auto text-stone-400">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-stone-200">
                  No active temporary groups
                </p>
                <p className="text-[11px] text-stone-400 max-w-xs mx-auto leading-relaxed">
                  Groups are temporary by default and expire unless intentionally renewed.
                </p>
              </div>
              {onFindGroups && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFindGroups();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-amber-400" />
                  <span>Discover Groups</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {currentActiveGroups.map((item) => {
                const grp = item.group;
                const lifetimeLabel =
                  grp.lifetime === '1_day' ? '1d' : grp.lifetime === '3_days' ? '3d' : '1w';

                return (
                  <div
                    key={item.group_id}
                    id={`drawer-group-item-${item.group_id}`}
                    onClick={() => {
                      onClose();
                      onSelectGroup(item.group_id);
                    }}
                    className="p-3.5 rounded-2xl bg-stone-900/70 border border-stone-800/80 hover:bg-stone-900 hover:border-stone-700/80 transition-all cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {grp.cover_url ? (
                        <img
                          src={grp.cover_url}
                          alt={grp.name}
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-stone-800"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-stone-800 border border-stone-700/60 flex items-center justify-center text-stone-300 shrink-0">
                          <Users className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold text-stone-100 truncate">
                            {grp.name}
                          </p>
                          {item.role === 'admin' ? (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-800/60 text-[9px] font-mono text-emerald-300">
                              admin
                            </span>
                          ) : item.role === 'mod' ? (
                            <span className="px-1.5 py-0.2 rounded bg-blue-950/80 border border-blue-800/60 text-[9px] font-mono text-blue-300">
                              mod
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-stone-400 truncate mt-0.5">
                          {grp.reason}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono text-amber-400 bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{lifetimeLabel}</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-500" />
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
};
