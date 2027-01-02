import React, { useState } from 'react';
import { BookmarkCheck, Check, CircleDot, Copy, MessageCircle, Mic, Image as ImageIcon, Users } from 'lucide-react';
import {
  CircleRecapData,
  formatCircleRecapSummaryText,
} from '../../domains/prompts/checkInPrompts';
import { getFeedInitials } from '../../domains/feed/validation';

interface CircleRecapCardProps {
  recap: CircleRecapData;
  onBackToGroup: () => void;
}

export const CircleRecapCard: React.FC<CircleRecapCardProps> = ({
  recap,
  onBackToGroup,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const summary = formatCircleRecapSummaryText(recap);
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      id="circle-recap-card"
      className="my-3 mx-auto w-full max-w-sm rounded-[24px] ios-tile p-4 space-y-4 select-none animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-[13px] bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
            <CircleDot className="w-5 h-5 stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-neutral-400">
              Circle Recap
            </p>
            <h3 className="text-[16px] font-bold tracking-[-0.02em] text-neutral-900 truncate leading-tight">
              {recap.circleName}
            </h3>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-black/[0.05] text-[11.5px] font-semibold text-neutral-600 tabular-nums shrink-0">
          {recap.durationLabel}
        </span>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-[14px] bg-black/[0.035] px-2.5 py-2.5 text-center space-y-0.5">
          <MessageCircle className="w-3.5 h-3.5 text-neutral-500 mx-auto" />
          <p className="text-[17px] font-bold text-neutral-900 tabular-nums leading-tight">
            {recap.totalMessages}
          </p>
          <p className="text-[10.5px] text-neutral-500">
            {recap.totalMessages === 1 ? 'Message' : 'Messages'}
          </p>
        </div>

        <div className="rounded-[14px] bg-black/[0.035] px-2.5 py-2.5 text-center space-y-0.5">
          <Users className="w-3.5 h-3.5 text-neutral-500 mx-auto" />
          <p className="text-[17px] font-bold text-neutral-900 tabular-nums leading-tight">
            {recap.participantCount}
          </p>
          <p className="text-[10.5px] text-neutral-500">
            {recap.participantCount === 1 ? 'Member' : 'Members'}
          </p>
        </div>

        <div className="rounded-[14px] bg-black/[0.035] px-2.5 py-2.5 text-center space-y-0.5">
          {recap.savedCount > 0 ? (
            <BookmarkCheck className="w-3.5 h-3.5 text-[#007AFF] mx-auto" />
          ) : (
            <ImageIcon className="w-3.5 h-3.5 text-neutral-500 mx-auto" />
          )}
          <p className="text-[17px] font-bold text-neutral-900 tabular-nums leading-tight">
            {recap.savedCount > 0 ? recap.savedCount : recap.mediaCount + recap.voiceCount}
          </p>
          <p className="text-[10.5px] text-neutral-500">
            {recap.savedCount > 0 ? 'Saved' : 'Media'}
          </p>
        </div>
      </div>

      {/* Subtle Media Breakdown */}
      {(recap.mediaCount > 0 || recap.voiceCount > 0) && (
        <div className="flex items-center justify-center gap-3 text-[12px] text-neutral-500 tabular-nums">
          {recap.mediaCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" />
              {recap.mediaCount} {recap.mediaCount === 1 ? 'photo/video' : 'photos/videos'}
            </span>
          )}
          {recap.voiceCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Mic className="w-3.5 h-3.5" />
              {recap.voiceCount} {recap.voiceCount === 1 ? 'voice note' : 'voice notes'}
            </span>
          )}
        </div>
      )}

      {/* Contributors */}
      {recap.contributors.length > 0 ? (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.06]">
          <div className="flex items-center -space-x-1.5">
            {recap.contributors.map((person) => (
              <div
                key={person.id}
                title={`${person.name} (${person.count})`}
                className="w-7 h-7 rounded-[9px] bg-white ring-2 ring-white overflow-hidden flex items-center justify-center shadow-xs"
              >
                {person.avatarUrl ? (
                  <img
                    src={person.avatarUrl}
                    alt={person.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[9.5px] font-semibold uppercase text-neutral-600 bg-black/[0.05] w-full h-full flex items-center justify-center">
                    {getFeedInitials(person.name, undefined)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <span className="text-[11.5px] text-neutral-500 truncate">
            Shared in {recap.parentGroupName}
          </span>
        </div>
      ) : (
        <p className="text-[12.5px] text-neutral-500 text-center pt-1 border-t border-black/[0.06]">
          This circle wrapped up quietly.
        </p>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-0.5">
        <button
          id="btn-copy-circle-recap"
          type="button"
          onClick={handleCopy}
          className="flex-1 h-9 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-900 text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#007AFF]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy recap</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onBackToGroup}
          className="flex-1 h-9 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13px] font-semibold flex items-center justify-center cursor-pointer transition-colors"
        >
          Back to group
        </button>
      </div>
    </div>
  );
};
