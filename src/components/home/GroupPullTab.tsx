import React, { useRef } from 'react';
import { Users, ChevronLeft } from 'lucide-react';

interface GroupPullTabProps {
  activeGroupsCount: number;
  onOpen: () => void;
}

export const GroupPullTab: React.FC<GroupPullTabProps> = ({
  activeGroupsCount,
  onOpen,
}) => {
  const startXRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (startXRef.current === null) return;
    const endX = e.changedTouches[0].clientX;
    const diffX = startXRef.current - endX;
    // Pulled left by at least 35px
    if (diffX > 35) {
      onOpen();
    }
    startXRef.current = null;
  };

  return (
    <div
      id="group-pull-tab-anchor"
      className="fixed right-0 top-1/2 -translate-y-1/2 z-30 select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <button
        id="btn-group-pull-tab"
        type="button"
        onClick={onOpen}
        aria-label={`Open temporary groups space (${activeGroupsCount} active)`}
        title="Pull or tap to open temporary groups space"
        className="group relative flex items-center justify-center w-4 sm:w-5 h-20 rounded-l-2xl bg-stone-900/90 hover:bg-stone-850 border-l border-y border-stone-800/90 hover:border-stone-700 text-stone-400 hover:text-stone-200 shadow-xl transition-all cursor-pointer focus:outline-none focus:ring-1 focus:ring-stone-600"
      >
        <div className="flex flex-col items-center gap-1.5 pointer-events-none">
          <ChevronLeft className="w-3 h-3 text-stone-400 group-hover:text-stone-200 group-hover:-translate-x-0.5 transition-transform" />
          {activeGroupsCount > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          )}
        </div>
      </button>
    </div>
  );
};
