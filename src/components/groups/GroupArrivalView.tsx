import React from 'react';
import { ChevronLeft, Users, Lock, Globe, Plus } from 'lucide-react';
import { GroupDetails } from '../../domains/groups/types';

interface GroupArrivalViewProps {
  group: GroupDetails;
  onBack: () => void;
  onCreateAnother?: () => void;
}

export function GroupArrivalView({
  group,
  onBack,
  onCreateAnother,
}: GroupArrivalViewProps) {
  const expiresFormatted = new Date(group.expires_at).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const lifetimeLabel =
    group.lifetime === '1_day'
      ? '1 day'
      : group.lifetime === '3_days'
      ? '3 days'
      : '1 week';

  return (
    <div
      id="group-arrival-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900"
    >
      <header className="shrink-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2 flex items-center justify-between">
        <button
          id="btn-back-from-group-arrival"
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <span className="text-[15px] font-semibold text-neutral-900">
          Group Created
        </span>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-4">
        <div className="rounded-[24px] ios-tile overflow-hidden">
          <div className="relative w-full h-40 bg-neutral-100 flex items-center justify-center">
            {group.cover_url ? (
              <img
                src={group.cover_url}
                alt={group.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Users className="w-10 h-10 text-neutral-400 stroke-[1.5]" />
            )}

            <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md ring-[0.5px] ring-black/10 text-[12px] font-medium text-neutral-800">
              {group.visibility === 'private' ? (
                <Lock className="w-3 h-3 stroke-[2]" />
              ) : (
                <Globe className="w-3 h-3 stroke-[2]" />
              )}
              <span className="capitalize">{group.visibility}</span>
            </span>
          </div>

          <div className="px-4 py-4 space-y-1">
            <h1 className="text-[22px] font-bold tracking-[-0.025em] text-neutral-900">
              {group.name}
            </h1>
            {group.reason && (
              <p className="text-[14.5px] text-neutral-600 leading-relaxed">
                {group.reason}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06] text-[15px]">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-neutral-500">Joining</span>
            <span className="font-medium text-neutral-900 capitalize">
              {group.access_mode}
            </span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-neutral-500">Members</span>
            <span className="font-medium text-neutral-900 tabular-nums">
              {group.member_count} / {group.max_size}
            </span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-neutral-500">Lifetime</span>
            <span className="font-medium text-neutral-900">{lifetimeLabel}</span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-neutral-500">Ends</span>
            <span className="font-medium text-neutral-900 tabular-nums">
              {expiresFormatted}
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <button
            id="btn-return-home"
            type="button"
            onClick={onBack}
            className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer active:scale-[0.99]"
          >
            Done
          </button>

          {onCreateAnother && (
            <button
              id="btn-create-another-group"
              type="button"
              onClick={onCreateAnother}
              className="w-full h-12 rounded-full bg-white ring-[0.5px] ring-black/[0.08] hover:bg-[#FAFAFC] text-neutral-900 text-[15px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Create Another</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
