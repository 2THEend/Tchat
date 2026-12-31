import React from 'react';
import { ChevronDown } from 'lucide-react';

interface JumpToBottomButtonProps {
  visible: boolean;
  newCount?: number;
  onClick: () => void;
}

/**
 * Quiet iOS-glass floating button pinned inside chat scroll wrappers
 * when the user scrolls up away from the latest message.
 */
export const JumpToBottomButton: React.FC<JumpToBottomButtonProps> = ({
  visible,
  newCount = 0,
  onClick,
}) => {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        newCount > 0
          ? `Jump to bottom (${newCount} new)`
          : 'Jump to latest messages'
      }
      className="absolute bottom-3 right-3.5 z-20 w-9 h-9 rounded-full ios-glass text-neutral-700 hover:text-neutral-950 flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.12)] transition-transform active:scale-95 cursor-pointer"
    >
      <ChevronDown className="w-[18px] h-[18px] stroke-[2.2]" />
      {newCount > 0 && (
        <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#007AFF] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums shadow-sm">
          {newCount > 99 ? '99+' : newCount}
        </span>
      )}
    </button>
  );
};

/**
 * Quiet centered hairline divider marking where unread/new messages start.
 */
export const NewMessagesDivider: React.FC = () => (
  <div className="flex items-center gap-2.5 py-2 px-1 select-none" role="separator">
    <div className="flex-1 h-[0.5px] bg-[#007AFF]/35" />
    <span className="text-[11px] font-semibold text-[#007AFF] shrink-0">
      New messages
    </span>
    <div className="flex-1 h-[0.5px] bg-[#007AFF]/35" />
  </div>
);
