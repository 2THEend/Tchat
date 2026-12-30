import React, { useEffect, useState } from 'react';
import { Plus, Users, Loader2 } from 'lucide-react';
import { TchatCircle } from '../../domains/groups/types';
import { getGroupCircles } from '../../domains/groups/circlesService';
import { onGroupEvent } from '../../domains/groups/events';

interface GroupCirclesContextBarProps {
  groupId: string;
  isGroupActive: boolean;
  onOpenCreateCircle: () => void;
  onSelectCircle: (circle: TchatCircle) => void;
}

export function GroupCirclesContextBar({
  groupId,
  isGroupActive,
  onOpenCreateCircle,
  onSelectCircle,
}: GroupCirclesContextBarProps) {
  const [circles, setCircles] = useState<TchatCircle[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchCircles = async () => {
    const res = await getGroupCircles(groupId);
    if (res.data) {
      setCircles(res.data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchCircles();

    const unsub = onGroupEvent((evt) => {
      if (evt.groupId === groupId && (evt.type === 'group:circle_created' || evt.type === 'group:refreshed')) {
        fetchCircles();
      }
    });

    return unsub;
  }, [groupId]);

  const formatRemaining = (expiresAt: string) => {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    if (diffMs <= 0) return 'ended';
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h`;
    return `${Math.max(1, mins)}m`;
  };

  return (
    <div
      id="group-circles-context-bar"
      className="shrink-0 bg-white/75 backdrop-blur-md border-b border-black/[0.06] px-4 py-2 flex items-center justify-between gap-2.5 select-none"
    >
      <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar py-0.5 flex-1">
        <span className="text-[12px] font-semibold text-neutral-500 uppercase tracking-[0.03em] shrink-0">
          Circles
        </span>

        {isLoading ? (
          <div className="flex items-center gap-1.5 text-[12px] text-neutral-400 px-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Loading...</span>
          </div>
        ) : circles.length === 0 ? (
          <span className="text-[12.5px] text-neutral-400 shrink-0">
            None active
          </span>
        ) : (
          circles.map((circle) => {
            const remainingLabel = formatRemaining(circle.expires_at);
            return (
              <button
                key={circle.id}
                type="button"
                onClick={() => onSelectCircle(circle)}
                className={`h-7 flex items-center gap-1.5 px-2.5 rounded-full text-[12.5px] font-medium transition-colors shrink-0 cursor-pointer active:scale-[0.97] ${
                  circle.is_member
                    ? 'bg-[#007AFF]/12 text-[#007AFF] hover:bg-[#007AFF]/18'
                    : 'bg-black/[0.05] text-neutral-800 hover:bg-black/[0.09]'
                }`}
                title={circle.reason || circle.name}
              >
                <span className="truncate max-w-[112px]">{circle.name}</span>
                <span className={`flex items-center gap-0.5 text-[11px] tabular-nums ${
                  circle.is_member ? 'text-[#007AFF]/80' : 'text-neutral-500'
                }`}>
                  <Users className="w-2.5 h-2.5" />
                  <span>{circle.member_count}</span>
                </span>
                <span className={`text-[11px] tabular-nums ${
                  circle.is_member ? 'text-[#007AFF]/70' : 'text-neutral-400'
                }`}>
                  {remainingLabel}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Start Circle Button */}
      {isGroupActive && (
        <button
          type="button"
          onClick={onOpenCreateCircle}
          className="h-7 flex items-center gap-1 px-3 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-900 text-[12.5px] font-semibold transition-colors shrink-0 cursor-pointer active:scale-[0.97]"
          title="Start a temporary circle"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
          <span>New Circle</span>
        </button>
      )}
    </div>
  );
}
