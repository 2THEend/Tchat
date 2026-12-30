import React, { useEffect, useState } from 'react';
import { X, ChevronRight, Users, Loader2, CircleDot } from 'lucide-react';
import { TchatCircle, UserActiveGroupItem } from '../../domains/groups/types';
import { getGroupCircles } from '../../domains/groups/circlesService';

interface CrossGroupCircleItem {
  circle: TchatCircle;
  groupName: string;
  groupCoverUrl: string | null;
}

interface MyCirclesSheetProps {
  isOpen: boolean;
  activeGroups: UserActiveGroupItem[];
  onClose: () => void;
  onSelectCircle: (circle: TchatCircle) => void;
}

function formatTimeRemaining(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Ending';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (totalHours >= 24) {
    return `${Math.floor(totalHours / 24)}d left`;
  }
  if (totalHours >= 1) {
    return `${totalHours}h left`;
  }
  return `${Math.max(1, Math.floor(diffMs / (1000 * 60)))}m left`;
}

export const MyCirclesSheet: React.FC<MyCirclesSheetProps> = ({
  isOpen,
  activeGroups,
  onClose,
  onSelectCircle,
}) => {
  const [items, setItems] = useState<CrossGroupCircleItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const nowMs = Date.now();
    const liveGroups = activeGroups.filter(
      (g) =>
        g.group.lifecycle_status === 'active' &&
        new Date(g.group.expires_at).getTime() > nowMs
    );

    if (liveGroups.length === 0) {
      setItems([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    Promise.all(
      liveGroups.map(async (g) => {
        const res = await getGroupCircles(g.group_id);
        if (!res.data) return [];
        return res.data
          .filter(
            (c) =>
              c.lifecycle_status === 'active' &&
              new Date(c.expires_at).getTime() > Date.now()
          )
          .map((circle) => ({
            circle,
            groupName: g.group.name,
            groupCoverUrl: g.group.cover_url,
          }));
      })
    )
      .then((nested) => {
        if (cancelled) return;
        const flattened = nested.flat();
        // Joined circles first, then soonest-ending
        flattened.sort((a, b) => {
          if (a.circle.is_member !== b.circle.is_member) {
            return a.circle.is_member ? -1 : 1;
          }
          return (
            new Date(a.circle.expires_at).getTime() -
            new Date(b.circle.expires_at).getTime()
          );
        });
        setItems(flattened);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeGroups]);

  if (!isOpen) return null;

  const joined = items.filter((i) => i.circle.is_member);
  const others = items.filter((i) => !i.circle.is_member);

  const renderRow = (item: CrossGroupCircleItem) => (
    <button
      key={item.circle.id}
      id={`my-circle-item-${item.circle.id}`}
      type="button"
      onClick={() => onSelectCircle(item.circle)}
      className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-black/[0.02] transition-colors cursor-pointer active:bg-black/[0.04]"
    >
      <div className="w-11 h-11 rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
        {item.groupCoverUrl ? (
          <img
            src={item.groupCoverUrl}
            alt={item.groupName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <CircleDot className="w-5 h-5 stroke-[1.9]" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
            {item.circle.name}
          </span>
          <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
            {formatTimeRemaining(item.circle.expires_at)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[13px] text-neutral-500 mt-0.5 truncate">
          <span className="truncate">{item.groupName}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5 tabular-nums shrink-0">
            <Users className="w-3 h-3" />
            {item.circle.member_count}
          </span>
        </div>
      </div>

      <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
    </button>
  );

  return (
    <div
      id="my-circles-backdrop"
      className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="my-circles-sheet"
        className="w-full sm:max-w-md max-h-[82vh] bg-[#F2F2F5] text-neutral-900 rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10"
      >
        {/* Header */}
        <div className="relative px-4 pt-3 pb-2.5 flex items-center justify-between shrink-0">
          <div
            className="sm:hidden w-9 h-1 rounded-full bg-black/[0.14] absolute left-1/2 -translate-x-1/2 top-2"
            aria-hidden="true"
          />
          <div className="w-8 shrink-0" aria-hidden="true" />
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900 pt-1 sm:pt-0">
            Circles
          </h2>
          <button
            id="btn-close-my-circles"
            type="button"
            onClick={onClose}
            aria-label="Close circles"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-[13px]">Loading circles...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-1.5">
              <p className="text-[15.5px] font-semibold text-neutral-900">
                No active circles
              </p>
              <p className="text-[13.5px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
                Open any of your groups to join or start a temporary circle.
              </p>
            </div>
          ) : (
            <>
              {joined.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Joined
                  </h3>
                  <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                    {joined.map(renderRow)}
                  </div>
                </section>
              )}

              {others.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    In your groups
                  </h3>
                  <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                    {others.map(renderRow)}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
