import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Users, ChevronRight, Loader2, KeyRound } from 'lucide-react';
import { TchatGroup } from '../../domains/groups/types';
import { getDiscoverableGroups } from '../../domains/groups/groupsService';
import { extractInviteCodeFromInput } from '../../domains/groups/invitesService';
import { formatGroupError } from '../../domains/groups/validation';

interface DiscoverGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGroup: (groupId: string) => void;
  onSelectInviteCode?: (code: string) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatShortLifetime(lifetime: TchatGroup['lifetime']): string {
  if (lifetime === '1_day') return '1d';
  if (lifetime === '3_days') return '3d';
  return '1w';
}

export function DiscoverGroupsModal({
  isOpen,
  onClose,
  onSelectGroup,
  onSelectInviteCode,
}: DiscoverGroupsModalProps) {
  const [groups, setGroups] = useState<TchatGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsLoading(true);
    setError(null);
    setSearchQuery('');

    getDiscoverableGroups(50)
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setError(formatGroupError(res.error));
        } else {
          setGroups(res.data || []);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(formatGroupError(err?.message));
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmedQuery = searchQuery.trim();
  const isUuidQuery = UUID_REGEX.test(trimmedQuery);
  const parsedInviteCode = onSelectInviteCode ? extractInviteCodeFromInput(trimmedQuery) : null;
  const normalizedQuery = trimmedQuery.toLowerCase();

  const filteredGroups = normalizedQuery
    ? groups.filter(
        (grp) =>
          grp.name.toLowerCase().includes(normalizedQuery) ||
          (grp.reason && grp.reason.toLowerCase().includes(normalizedQuery))
      )
    : groups;

  const handleOpenById = () => {
    if (!isUuidQuery) return;
    onSelectGroup(trimmedQuery);
    onClose();
  };

  const handleOpenByInviteCode = () => {
    if (!parsedInviteCode || !onSelectInviteCode) return;
    onSelectInviteCode(parsedInviteCode);
    onClose();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedInviteCode) {
      handleOpenByInviteCode();
    } else if (isUuidQuery) {
      handleOpenById();
    } else if (filteredGroups.length === 1) {
      onSelectGroup(filteredGroups[0].id);
      onClose();
    }
  };

  const modal = (
    <div
      id="discover-groups-modal-backdrop"
      className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        id="discover-groups-modal-container"
        className="w-full sm:max-w-md h-[84vh] sm:h-[680px] bg-[#F2F2F5] text-neutral-900 rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="relative px-4 pt-3 pb-2.5 flex items-center justify-between shrink-0">
          <div
            className="sm:hidden w-9 h-1 rounded-full bg-black/[0.14] absolute left-1/2 -translate-x-1/2 top-2"
            aria-hidden="true"
          />
          <div className="w-8 shrink-0" aria-hidden="true" />
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900 pt-1 sm:pt-0">
            Find Groups
          </h2>
          <button
            id="btn-close-discover-modal"
            type="button"
            onClick={onClose}
            aria-label="Close find groups"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {/* Frosted Search / Invite ID Pill */}
          <form onSubmit={handleFormSubmit}>
            <div className="relative flex items-center gap-2.5 h-12 px-4 rounded-full ios-glass">
              <Search className="w-[18px] h-[18px] text-neutral-500 shrink-0 stroke-[2]" />
              <input
                id="input-direct-group-id"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search or paste invite link"
                aria-label="Search groups or paste invite link"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="flex-1 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-500 focus:outline-none min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>

          {/* Invite Link / Code Shortcut */}
          {parsedInviteCode && (
            <button
              id="btn-submit-invite-code"
              type="button"
              onClick={handleOpenByInviteCode}
              className="w-full p-3.5 rounded-[20px] ios-tile hover:bg-[#FAFAFC] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[11px] bg-[#007AFF]/[0.1] flex items-center justify-center text-[#007AFF] shrink-0">
                  <KeyRound className="w-[18px] h-[18px] stroke-[2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-neutral-900">
                    Open group invite
                  </div>
                  <div className="text-[12.5px] text-neutral-500 font-mono truncate">
                    {parsedInviteCode}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          )}

          {/* Valid UUID Invite Shortcut */}
          {isUuidQuery && (
            <button
              id="btn-submit-direct-group-id"
              type="button"
              onClick={handleOpenById}
              className="w-full p-3.5 rounded-[20px] ios-tile hover:bg-[#FAFAFC] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[11px] bg-[#007AFF]/[0.1] flex items-center justify-center text-[#007AFF] shrink-0">
                  <KeyRound className="w-[18px] h-[18px] stroke-[2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-neutral-900">
                    Open group by ID
                  </div>
                  <div className="text-[12.5px] text-neutral-500 truncate">
                    {trimmedQuery}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          )}

          {/* Discoverable Groups List */}
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-[13px]">Loading groups...</span>
            </div>
          ) : error ? (
            <div className="px-4 py-3 rounded-[18px] bg-rose-50 border border-rose-200/80 text-[13.5px] text-rose-700">
              {error}
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-1">
              <p className="text-[15.5px] font-semibold text-neutral-900">
                {normalizedQuery ? 'No matches' : 'No discoverable groups'}
              </p>
              <p className="text-[13.5px] text-neutral-500 leading-relaxed max-w-[260px] mx-auto">
                {normalizedQuery
                  ? `No discoverable groups found for "${trimmedQuery}". Paste a full invite ID to open a private group.`
                  : 'Create a group from the Groups tab to get started.'}
              </p>
            </div>
          ) : (
            <section className="space-y-1.5">
              <div className="flex items-center justify-between px-2">
                <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                  Discoverable Groups
                </h3>
                <span className="text-[12px] font-medium text-neutral-400 tabular-nums">
                  {filteredGroups.length}
                </span>
              </div>

              <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                {filteredGroups.map((grp) => (
                  <button
                    key={grp.id}
                    id={`discover-group-${grp.id}`}
                    type="button"
                    onClick={() => {
                      onSelectGroup(grp.id);
                      onClose();
                    }}
                    className="w-full px-4 py-3.5 hover:bg-black/[0.015] flex items-center gap-3 text-left transition-colors cursor-pointer active:bg-black/[0.03]"
                  >
                    <div className="w-[46px] h-[46px] rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-500">
                      {grp.cover_url ? (
                        <img
                          src={grp.cover_url}
                          alt={grp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Users className="w-5 h-5 stroke-[1.8]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate">
                          {grp.name}
                        </span>
                        <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                          {formatShortLifetime(grp.lifetime)}
                        </span>
                      </div>
                      <p className="text-[13px] text-neutral-500 truncate mt-0.5 leading-snug">
                        {grp.reason}
                      </p>
                    </div>

                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
