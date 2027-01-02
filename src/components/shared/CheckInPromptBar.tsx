import React from 'react';
import { Sparkles, X } from 'lucide-react';

interface CheckInPromptBarProps {
  prompts: string[];
  onSelectPrompt: (prompt: string) => void;
  onDismiss: () => void;
}

export const CheckInPromptBar: React.FC<CheckInPromptBarProps> = ({
  prompts,
  onSelectPrompt,
  onDismiss,
}) => {
  if (prompts.length === 0) return null;

  return (
    <div
      id="checkin-prompt-bar"
      className="shrink-0 px-3 py-1.5 bg-[#F2F2F5]/95 border-t border-black/[0.05] flex items-center gap-1.5"
    >
      <Sparkles className="w-3.5 h-3.5 text-neutral-400 shrink-0 ml-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelectPrompt(prompt)}
            className="h-7 px-3 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FAFAFC] hover:text-[#007AFF] text-[12px] font-medium text-neutral-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-[0.97]"
          >
            {prompt}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Hide check-in prompts"
        className="w-6 h-6 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
