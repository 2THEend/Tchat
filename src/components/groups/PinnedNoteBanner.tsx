import React, { useState } from 'react';
import { Pin, Clock, ChevronDown, ChevronUp } from 'lucide-react';
import { formatSlowModeLabel } from '../../domains/groups/roomSettingsService';

interface PinnedNoteBannerProps {
  note: string | null;
  slowModeSeconds: number;
  canManage: boolean;
  onEdit?: () => void;
}

export const PinnedNoteBanner: React.FC<PinnedNoteBannerProps> = ({
  note,
  slowModeSeconds,
  canManage,
  onEdit,
}) => {
  const [expanded, setExpanded] = useState(false);

  const hasNote = Boolean(note && note.trim().length > 0);
  const hasSlowMode = slowModeSeconds > 0;

  if (!hasNote && !hasSlowMode) return null;

  return (
    <div
      id="room-pinned-note-banner"
      className="shrink-0 px-3.5 py-2 bg-white/85 backdrop-blur-md border-b border-black/[0.06] flex items-start gap-2.5 text-left"
    >
      <div className="w-6 h-6 rounded-[8px] bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center shrink-0 mt-0.5">
        {hasNote ? <Pin className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
      </div>

      <button
        type="button"
        onClick={() => {
          if (hasNote) setExpanded((v) => !v);
          else if (canManage && onEdit) onEdit();
        }}
        className="flex-1 min-w-0 text-left cursor-pointer"
      >
        {hasNote ? (
          <p
            className={`text-[13px] text-neutral-800 leading-snug break-words ${
              expanded ? '' : 'line-clamp-1'
            }`}
          >
            {note}
          </p>
        ) : (
          <p className="text-[12.5px] font-medium text-neutral-600 leading-snug">
            Slow mode · {formatSlowModeLabel(slowModeSeconds)} between messages
          </p>
        )}

        {hasNote && hasSlowMode && (
          <p className="inline-flex items-center gap-1 text-[11px] text-neutral-500 mt-0.5 tabular-nums">
            <Clock className="w-3 h-3" />
            <span>Slow mode {formatSlowModeLabel(slowModeSeconds)}</span>
          </p>
        )}
      </button>

      <div className="flex items-center gap-1 shrink-0 mt-0.5">
        {hasNote && note!.length > 60 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse pinned note' : 'Expand pinned note'}
            className="w-6 h-6 rounded-full hover:bg-black/[0.05] text-neutral-400 flex items-center justify-center cursor-pointer"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
        {canManage && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="h-6 px-2.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-[11.5px] font-semibold text-neutral-700 cursor-pointer"
          >
            Edit
          </button>
        )}
      </div>
    </div>
  );
};
