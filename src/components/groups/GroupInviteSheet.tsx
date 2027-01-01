import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Link2,
  Copy,
  Check,
  Share2,
  Trash2,
  Search,
  Loader2,
  UserPlus,
} from 'lucide-react';
import {
  GroupInviteCandidate,
  GroupInviteLink,
  buildGroupInviteUrl,
  createGroupInviteLink,
  getGroupInviteCandidates,
  inviteConnectionsToGroup,
  listGroupInviteLinks,
  revokeGroupInviteLink,
} from '../../domains/groups/invitesService';
import { formatGroupError } from '../../domains/groups/validation';
import { getFeedInitials } from '../../domains/feed/validation';

interface GroupInviteSheetProps {
  groupId: string;
  groupName: string;
  isOpen: boolean;
  onClose: () => void;
  onInvited?: (count: number) => void;
}

type InviteTab = 'link' | 'connections';

const EXPIRY_OPTIONS: Array<{ label: string; hours: number | null }> = [
  { label: '1h', hours: 1 },
  { label: '24h', hours: 24 },
  { label: '3d', hours: 72 },
  { label: 'Group end', hours: null },
];

const MAX_USES_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: 'Any', value: null },
  { label: '5', value: 5 },
  { label: '10', value: 10 },
  { label: '25', value: 25 },
];

function formatExpiryRemaining(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalMins = Math.floor(diffMs / 60000);
  if (totalMins < 60) return `${Math.max(1, totalMins)}m left`;
  const totalHours = Math.floor(totalMins / 60);
  if (totalHours < 24) return `${totalHours}h left`;
  const days = Math.floor(totalHours / 24);
  return `${days}d left`;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      textarea.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function GroupInviteSheet({
  groupId,
  groupName,
  isOpen,
  onClose,
  onInvited,
}: GroupInviteSheetProps) {
  const [activeTab, setActiveTab] = useState<InviteTab>('link');

  // Invite link state
  const [links, setLinks] = useState<GroupInviteLink[]>([]);
  const [isLoadingLinks, setIsLoadingLinks] = useState(false);
  const [expiryHours, setExpiryHours] = useState<number | null>(24);
  const [maxUses, setMaxUses] = useState<number | null>(null);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Connections picker state
  const [candidates, setCandidates] = useState<GroupInviteCandidate[]>([]);
  const [isLoadingCandidates, setIsLoadingCandidates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isSendingInvites, setIsSendingInvites] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNotice(null);
    setSelectedIds(new Set());
    setSearchQuery('');
    loadLinks();
    loadCandidates();
  }, [isOpen, groupId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const loadLinks = async () => {
    setIsLoadingLinks(true);
    const res = await listGroupInviteLinks(groupId);
    if (res.error) {
      setError(formatGroupError(res.error));
    } else {
      setLinks(res.data || []);
    }
    setIsLoadingLinks(false);
  };

  const loadCandidates = async () => {
    setIsLoadingCandidates(true);
    const res = await getGroupInviteCandidates(groupId);
    if (res.error) {
      setError(formatGroupError(res.error));
    } else {
      setCandidates(res.data || []);
    }
    setIsLoadingCandidates(false);
  };

  const handleCreateLink = async () => {
    if (isCreatingLink) return;
    setIsCreatingLink(true);
    setError(null);
    setNotice(null);

    const res = await createGroupInviteLink(groupId, expiryHours, maxUses);
    setIsCreatingLink(false);

    if (res.error || !res.data) {
      setError(formatGroupError(res.error, 'Could not create invite link.'));
      return;
    }

    const created = res.data;
    setLinks((prev) => [created, ...prev]);

    const ok = await copyTextSafe(buildGroupInviteUrl(created.code));
    if (ok) {
      setCopiedId(created.id);
      setNotice('Invite link created and copied.');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === created.id ? null : cur));
      }, 2000);
    } else {
      setNotice('Invite link created.');
    }
  };

  const handleCopyLink = async (link: GroupInviteLink) => {
    setError(null);
    const ok = await copyTextSafe(buildGroupInviteUrl(link.code));
    if (!ok) {
      setError('Could not copy link.');
      return;
    }
    setCopiedId(link.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === link.id ? null : cur));
    }, 1800);
  };

  const handleShareLink = async (link: GroupInviteLink) => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `Join ${groupName} on Tchat`,
        text: `You're invited to join ${groupName} on Tchat.`,
        url: buildGroupInviteUrl(link.code),
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleRevokeLink = async (linkId: string) => {
    if (revokingId) return;
    setRevokingId(linkId);
    setError(null);
    setNotice(null);

    const res = await revokeGroupInviteLink(linkId);
    setRevokingId(null);

    if (res.error) {
      setError(formatGroupError(res.error, 'Could not revoke link.'));
      return;
    }
    setLinks((prev) => prev.filter((l) => l.id !== linkId));
  };

  const toggleCandidate = (userId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else if (next.size < 20) {
        next.add(userId);
      }
      return next;
    });
  };

  const handleSendInvites = async () => {
    if (selectedIds.size === 0 || isSendingInvites) return;
    setIsSendingInvites(true);
    setError(null);
    setNotice(null);

    const ids = Array.from(selectedIds);
    const res = await inviteConnectionsToGroup(groupId, ids);
    setIsSendingInvites(false);

    if (res.error || !res.data) {
      setError(formatGroupError(res.error, 'Could not send invites.'));
      return;
    }

    const { sent_count } = res.data;
    setSelectedIds(new Set());
    setCandidates((prev) =>
      prev.map((c) => (ids.includes(c.user_id) && c.candidate_status === 'available' ? { ...c, candidate_status: 'invited' } : c))
    );
    setNotice(sent_count === 1 ? 'Invite sent.' : `${sent_count} invites sent.`);
    onInvited?.(sent_count);
  };

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        (c.display_name || '').toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q)
    );
  }, [candidates, searchQuery]);

  if (!isOpen) return null;

  const modal = (
    <div
      id="group-invite-sheet-backdrop"
      className="fixed inset-0 z-[72] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="group-invite-sheet"
        className="w-full max-w-md bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] flex flex-col overflow-hidden text-neutral-900 shadow-[0_12px_40px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0 sm:hidden" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/[0.16]" />
        </div>

        <header className="px-5 pt-3 pb-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900 truncate">
              Invite People
            </h2>
            <p className="text-[12.5px] text-neutral-500 truncate">{groupName}</p>
          </div>

          <button
            id="btn-close-group-invite-sheet"
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 transition-colors cursor-pointer shrink-0 active:scale-95"
            aria-label="Close invite sheet"
          >
            <X className="w-4 h-4 stroke-[2.2]" />
          </button>
        </header>

        {/* Segmented Control */}
        <div className="px-4 pb-3 shrink-0">
          <div className="grid grid-cols-2 p-1 rounded-[14px] bg-black/[0.06]">
            <button
              id="tab-group-invite-link"
              type="button"
              onClick={() => {
                setActiveTab('link');
                setError(null);
                setNotice(null);
              }}
              className={`h-8 rounded-[10px] text-[13.5px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'link'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 stroke-[2.1]" />
              <span>Invite Link</span>
            </button>

            <button
              id="tab-group-invite-connections"
              type="button"
              onClick={() => {
                setActiveTab('connections');
                setError(null);
                setNotice(null);
              }}
              className={`h-8 rounded-[10px] text-[13.5px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'connections'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 stroke-[2.1]" />
              <span>Connections</span>
            </button>
          </div>
        </div>

        {/* Notices */}
        {(error || notice) && (
          <div className="px-4 pb-2 shrink-0">
            {error && (
              <div className="px-3.5 py-2.5 rounded-[14px] bg-rose-50 text-[13px] text-rose-700">
                {error}
              </div>
            )}
            {notice && !error && (
              <div className="px-3.5 py-2 rounded-[14px] bg-[#007AFF]/[0.09] text-[13px] font-medium text-[#007AFF]">
                {notice}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {activeTab === 'link' ? (
            <>
              {/* Create Link Card */}
              <div className="p-4 rounded-[22px] ios-tile space-y-3.5">
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Expires in
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {EXPIRY_OPTIONS.map((opt) => {
                      const active = expiryHours === opt.hours;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setExpiryHours(opt.hours)}
                          className={`h-9 rounded-[12px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#007AFF] text-white'
                              : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.08]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Max uses
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MAX_USES_OPTIONS.map((opt) => {
                      const active = maxUses === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setMaxUses(opt.value)}
                          className={`h-9 rounded-[12px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#007AFF] text-white'
                              : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.08]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  id="btn-create-group-invite-link"
                  type="button"
                  disabled={isCreatingLink}
                  onClick={handleCreateLink}
                  className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-55 active:scale-[0.99]"
                >
                  {isCreatingLink ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4 stroke-[2.2]" />
                  )}
                  <span>Create & Copy Link</span>
                </button>
              </div>

              {/* Active Links */}
              <section className="space-y-1.5">
                <div className="flex items-center justify-between px-2">
                  <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
                    Active Links
                  </h3>
                  <span className="text-[12px] text-neutral-400 tabular-nums">
                    {links.length}
                  </span>
                </div>

                {isLoadingLinks ? (
                  <div className="py-8 flex justify-center text-neutral-400">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : links.length === 0 ? (
                  <div className="p-5 rounded-[22px] ios-tile text-center text-[13.5px] text-neutral-500">
                    No active links yet. Create one to invite anyone, even to a private group.
                  </div>
                ) : (
                  <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                    {links.map((link) => {
                      const isCopied = copiedId === link.id;
                      const isRevoking = revokingId === link.id;
                      const usesText = link.max_uses
                        ? `${link.uses_count}/${link.max_uses} used`
                        : `${link.uses_count} used`;

                      return (
                        <div key={link.id} className="px-4 py-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[13px] font-semibold text-neutral-900 truncate">
                              ?invite={link.code}
                            </span>
                            <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                              {formatExpiryRemaining(link.expires_at)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] text-neutral-500 tabular-nums">
                              {usesText}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyLink(link)}
                                className={`h-8 px-3 rounded-full text-[12.5px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                  isCopied
                                    ? 'bg-[#007AFF]/10 text-[#007AFF]'
                                    : 'bg-black/[0.05] hover:bg-black/[0.09] text-neutral-800'
                                }`}
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 stroke-[2.4]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 stroke-[2]" />
                                )}
                                <span>{isCopied ? 'Copied' : 'Copy'}</span>
                              </button>

                              {canNativeShare && (
                                <button
                                  type="button"
                                  onClick={() => handleShareLink(link)}
                                  className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-neutral-700 flex items-center justify-center cursor-pointer transition-colors"
                                  aria-label="Share invite link"
                                >
                                  <Share2 className="w-3.5 h-3.5 stroke-[2]" />
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isRevoking}
                                onClick={() => handleRevokeLink(link.id)}
                                className="w-8 h-8 rounded-full bg-rose-50 hover:bg-rose-100 text-[#FF3B30] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                                aria-label="Revoke invite link"
                                title="Revoke link"
                              >
                                {isRevoking ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5 stroke-[2]" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="space-y-3">
              {/* Search Bar */}
              <div className="flex items-center gap-2 h-11 px-3.5 rounded-full bg-white ring-[0.5px] ring-black/[0.08]">
                <Search className="w-4 h-4 text-neutral-400 shrink-0" />
                <input
                  id="input-search-invite-connections"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search connections"
                  className="flex-1 bg-transparent text-[14.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none min-w-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-400 hover:bg-black/[0.05] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isLoadingCandidates ? (
                <div className="py-10 flex justify-center text-neutral-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="p-6 rounded-[22px] ios-tile text-center text-[13.5px] text-neutral-500">
                  {searchQuery.trim()
                    ? 'No matching connections.'
                    : 'No connections yet. Share an invite link instead.'}
                </div>
              ) : (
                <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                  {filteredCandidates.map((person) => {
                    const isAvailable = person.candidate_status === 'available';
                    const isSelected = selectedIds.has(person.user_id);
                    const name = person.display_name || person.username || 'Connection';
                    const initials = getFeedInitials(person.display_name, person.username);
                    const statusLabel =
                      person.candidate_status === 'member'
                        ? 'Member'
                        : person.candidate_status === 'invited'
                        ? 'Invited'
                        : person.candidate_status === 'available'
                        ? null
                        : 'Unavailable';

                    return (
                      <button
                        key={person.user_id}
                        id={`invite-candidate-${person.user_id}`}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => toggleCandidate(person.user_id)}
                        className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                          isAvailable
                            ? 'hover:bg-black/[0.02] cursor-pointer active:bg-black/[0.04]'
                            : 'opacity-55 cursor-default'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {person.avatar_url ? (
                            <img
                              src={person.avatar_url}
                              alt={name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-[12px] object-cover ring-[0.5px] ring-black/[0.08] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-[12px] bg-black/[0.06] flex items-center justify-center text-[13px] font-semibold uppercase text-neutral-600 shrink-0">
                              {initials}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-semibold text-neutral-900 truncate">
                              {name}
                            </p>
                            {person.username && (
                              <p className="text-[12.5px] text-neutral-500 truncate">
                                @{person.username}
                              </p>
                            )}
                          </div>
                        </div>

                        {statusLabel ? (
                          <span className="text-[12px] font-medium text-neutral-500 shrink-0">
                            {statusLabel}
                          </span>
                        ) : (
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#007AFF] text-white'
                                : 'border-[1.5px] border-black/[0.2]'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Send Button for Connections Tab */}
        {activeTab === 'connections' && (
          <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-black/[0.06] bg-[#F2F2F5]/95 shrink-0">
            <button
              id="btn-send-group-connection-invites"
              type="button"
              disabled={selectedIds.size === 0 || isSendingInvites}
              onClick={handleSendInvites}
              className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:bg-black/[0.08] disabled:text-neutral-400 active:scale-[0.99]"
            >
              {isSendingInvites && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {selectedIds.size === 0
                  ? 'Select connections to invite'
                  : selectedIds.size === 1
                  ? 'Invite 1 connection'
                  : `Invite ${selectedIds.size} connections`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
