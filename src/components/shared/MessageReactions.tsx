import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { FEED_QUICK_REACTIONS } from '../../domains/feed/validation';
import { MessageReactionSummary } from '../../domains/reactions/types';

interface MessageReactionPillsProps {
  reactions: MessageReactionSummary[];
  isMine: boolean;
  onToggle: (emoji: string) => void;
}

export const MessageReactionPills: React.FC<MessageReactionPillsProps> = ({
  reactions,
  isMine,
  onToggle,
}) => {
  if (!reactions || reactions.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-1 mt-1 px-0.5 ${
        isMine ? 'justify-end' : 'justify-start'
      }`}
    >
      {reactions.map((reaction) => (
        <button
          key={reaction.emoji}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(reaction.emoji);
          }}
          aria-label={`Toggle ${reaction.emoji} reaction (${reaction.count})`}
          className={`h-[24px] px-2 rounded-full text-[12px] inline-flex items-center gap-1 ring-[0.5px] transition-all cursor-pointer active:scale-95 tabular-nums shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
            reaction.reacted_by_me
              ? 'bg-[#007AFF]/12 ring-[#007AFF]/35 text-[#007AFF] font-semibold'
              : 'bg-white ring-black/[0.08] text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <span className="text-[13px] leading-none">{reaction.emoji}</span>
          {reaction.count > 1 && <span className="leading-none">{reaction.count}</span>}
        </button>
      ))}
    </div>
  );
};

interface QuickReactionBarProps {
  activeEmojis?: string[];
  onSelect: (emoji: string) => void;
}

export const QuickReactionBar: React.FC<QuickReactionBarProps> = ({
  activeEmojis = [],
  onSelect,
}) => {
  const [customOpen, setCustomOpen] = useState(false);
  const [customValue, setCustomValue] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      className="px-1.5 py-1 rounded-full bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_10px_28px_rgba(0,0,0,0.14)] flex items-center gap-0.5 w-fit max-w-full"
      onClick={(e) => e.stopPropagation()}
    >
      {customOpen ? (
        <form
          className="flex items-center gap-1.5 pl-2.5 pr-1"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = customValue.trim();
            if (!trimmed) return;
            const picked = Array.from(trimmed).slice(0, 4).join('');
            setCustomOpen(false);
            setCustomValue('');
            onSelect(picked);
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            placeholder="Pick emoji"
            maxLength={8}
            aria-label="Choose custom emoji reaction"
            className="w-24 h-8 text-[15px] bg-transparent text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customValue.trim()}
            className="h-7 px-3 rounded-full bg-[#007AFF] text-white text-[12px] font-semibold disabled:opacity-40 cursor-pointer"
          >
            Add
          </button>
        </form>
      ) : (
        <>
          {FEED_QUICK_REACTIONS.map((emoji) => {
            const isActive = activeEmojis.includes(emoji);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelect(emoji)}
                aria-label={`React with ${emoji}`}
                className={`w-9 h-9 rounded-full text-[19px] flex items-center justify-center cursor-pointer active:scale-90 transition-all ${
                  isActive
                    ? 'bg-[#007AFF]/14 ring-1 ring-[#007AFF]/30 scale-105'
                    : 'hover:bg-black/[0.05]'
                }`}
              >
                {emoji}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setCustomOpen(true);
              window.setTimeout(() => inputRef.current?.focus(), 40);
            }}
            aria-label="More reactions"
            className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-neutral-600 flex items-center justify-center cursor-pointer active:scale-90 transition-colors ml-0.5"
          >
            <Plus className="w-4 h-4 stroke-[2.2]" />
          </button>
        </>
      )}
    </div>
  );
};
