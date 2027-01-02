import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  deleteStreakSet,
  getMyStreakSets,
  getStreakEligibleConversations,
  MultiSendItemResult,
  MultiSendRecipient,
  saveStreakSet,
  sendToMultipleConversations,
  StreakEligibleConversation,
  StreakSet,
  StreakSummaryItem,
} from '../../domains/streaks/streakSetsService';
import { getFeedInitials } from '../../domains/feed/validation';
import { validateMediaFile } from '../../domains/media/validation';
import { InAppCameraModal } from '../shared/InAppCameraModal';
import { StreakMark } from './StreakMark';

interface StreakSetsViewProps {
  onBack: () => void;
  onSetsCountChange?: (count: number) => void;
}

function AvatarBox({
  url,
  displayName,
  username,
  size = 'md',
}: {
  url?: string | null;
  displayName?: string | null;
  username?: string;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'w-8 h-8 rounded-[10px] text-[10.5px]' : 'w-11 h-11 rounded-[13px] text-[13px]';
  if (url) {
    return (
      <img
        src={url}
        alt={displayName || username || 'Friend'}
        referrerPolicy="no-referrer"
        className={`${dim} object-cover ring-[0.5px] ring-black/10 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} bg-neutral-100 text-neutral-600 font-semibold uppercase flex items-center justify-center shrink-0`}
    >
      {getFeedInitials(displayName || null, username || '')}
    </div>
  );
}

function StreakSummaryChips({ streaks }: { streaks: StreakSummaryItem[] }) {
  if (!streaks || streaks.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      {streaks.map((s) => {
        const Icon =
          s.type === 'photo' ? Camera : s.type === 'video' ? Video : MessageCircle;
        const isDormant = s.state === 'dormant';
        const doneToday = s.has_qualifying_today && !isDormant;
        return (
          <span
            key={s.id}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium tabular-nums ${
              isDormant
                ? 'bg-amber-500/12 text-amber-700'
                : doneToday
                  ? 'bg-[#34C759]/12 text-[#248A3D]'
                  : 'bg-[#007AFF]/10 text-[#007AFF]'
            }`}
          >
            <Icon className="w-2.5 h-2.5" />
            <span>{s.progress_count}</span>
          </span>
        );
      })}
    </div>
  );
}

export const StreakSetsView: React.FC<StreakSetsViewProps> = ({
  onBack,
  onSetsCountChange,
}) => {
  const [sets, setSets] = useState<StreakSet[]>([]);
  const [conversations, setConversations] = useState<StreakEligibleConversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Quick manual multi-select on main list
  const [selectedConvIds, setSelectedConvIds] = useState<Set<string>>(new Set());

  // Confirm delete set state (inline, never window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  // Set Editor modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<StreakSet | null>(null);
  const [draftSetName, setDraftSetName] = useState('');
  const [draftMemberIds, setDraftMemberIds] = useState<Set<string>>(new Set());
  const [editorSearch, setEditorSearch] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [isSavingSet, setIsSavingSet] = useState(false);

  // Multi-send Composer modal state
  const [composerRecipients, setComposerRecipients] = useState<MultiSendRecipient[]>([]);
  const [composerTitle, setComposerTitle] = useState<string>('');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [composerFile, setComposerFile] = useState<File | null>(null);
  const [composerPreviewUrl, setComposerPreviewUrl] = useState<string | null>(null);
  const [composerFileError, setComposerFileError] = useState<string | null>(null);
  const [allowRecipientSave, setAllowRecipientSave] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [sendResults, setSendResults] = useState<Record<string, MultiSendItemResult> | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const [setsRes, convsRes] = await Promise.all([
      getMyStreakSets(),
      getStreakEligibleConversations(),
    ]);
    if (setsRes.error && convsRes.error) {
      setLoadError(setsRes.error || convsRes.error || 'Could not load Streak Sets.');
    } else {
      const nextSets = setsRes.data || [];
      setSets(nextSets);
      setConversations(convsRes.data || []);
      onSetsCountChange?.(nextSets.length);
    }
    setIsLoading(false);
  }, [onSetsCountChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Clean up preview blob URL
  useEffect(() => {
    return () => {
      if (composerPreviewUrl) {
        URL.revokeObjectURL(composerPreviewUrl);
      }
    };
  }, [composerPreviewUrl]);

  const toggleMainSelection = (conversationId: string) => {
    setSelectedConvIds((prev) => {
      const next = new Set(prev);
      if (next.has(conversationId)) next.delete(conversationId);
      else if (next.size < 25) next.add(conversationId);
      return next;
    });
  };

  const openCreateSet = () => {
    setEditingSet(null);
    setDraftSetName('');
    setDraftMemberIds(new Set(selectedConvIds));
    setEditorSearch('');
    setEditorError(null);
    setIsEditorOpen(true);
  };

  const openEditSet = (set: StreakSet) => {
    setEditingSet(set);
    setDraftSetName(set.name);
    setDraftMemberIds(
      new Set(set.members.filter((m) => m.is_available).map((m) => m.conversation_id))
    );
    setEditorSearch('');
    setEditorError(null);
    setIsEditorOpen(true);
  };

  const handleSaveSet = async () => {
    setEditorError(null);
    const cleanName = draftSetName.trim();
    if (!cleanName) {
      setEditorError('Give this set a short name.');
      return;
    }
    if (draftMemberIds.size === 0) {
      setEditorError('Select at least one friend.');
      return;
    }
    setIsSavingSet(true);
    const res = await saveStreakSet(
      editingSet ? editingSet.id : null,
      cleanName,
      Array.from(draftMemberIds)
    );
    setIsSavingSet(false);
    if (res.error) {
      setEditorError(res.error);
      return;
    }
    setIsEditorOpen(false);
    await loadData();
  };

  const handleDeleteSet = async (setId: string) => {
    setIsDeletingId(setId);
    const res = await deleteStreakSet(setId);
    setIsDeletingId(null);
    setConfirmDeleteId(null);
    if (!res.error) {
      const nextSets = sets.filter((s) => s.id !== setId);
      setSets(nextSets);
      onSetsCountChange?.(nextSets.length);
    }
  };

  const openComposerWithRecipients = (recipients: MultiSendRecipient[], title: string) => {
    if (recipients.length === 0) return;
    if (composerPreviewUrl) {
      URL.revokeObjectURL(composerPreviewUrl);
      setComposerPreviewUrl(null);
    }
    setComposerRecipients(recipients);
    setComposerTitle(title);
    setComposerText('');
    setComposerFile(null);
    setComposerFileError(null);
    setAllowRecipientSave(true);
    setSendResults(null);
    setIsSending(false);
    setIsComposerOpen(true);
  };

  const openComposerForSet = (set: StreakSet) => {
    const available = set.members
      .filter((m) => m.is_available)
      .map((m) => ({
        conversationId: m.conversation_id,
        name: m.display_name || m.username || 'Friend',
        username: m.username,
        avatarUrl: m.avatar_url,
      }));
    if (available.length === 0) return;
    openComposerWithRecipients(available, set.name);
  };

  const openComposerForSelection = () => {
    const recipients = conversations
      .filter((c) => selectedConvIds.has(c.conversation_id))
      .map((c) => ({
        conversationId: c.conversation_id,
        name: c.display_name || c.username || 'Friend',
        username: c.username,
        avatarUrl: c.avatar_url,
      }));
    if (recipients.length === 0) return;
    openComposerWithRecipients(
      recipients,
      recipients.length === 1 ? recipients[0].name : `${recipients.length} selected friends`
    );
  };

  const applyComposerFile = (file: File) => {
    setComposerFileError(null);
    const validation = validateMediaFile(file);
    if (!validation.isValid) {
      setComposerFileError(validation.error || 'Unsupported file.');
      return;
    }
    if (validation.mediaType !== 'image' && validation.mediaType !== 'video') {
      setComposerFileError('Choose a photo or video for Streak Sets.');
      return;
    }
    if (composerPreviewUrl) URL.revokeObjectURL(composerPreviewUrl);
    setComposerFile(file);
    setComposerPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    applyComposerFile(file);
  };

  const clearComposerFile = () => {
    if (composerPreviewUrl) URL.revokeObjectURL(composerPreviewUrl);
    setComposerPreviewUrl(null);
    setComposerFile(null);
    setComposerFileError(null);
  };

  const runMultiSend = async (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setIsSending(true);
    setSendResults((prev) => {
      const next: Record<string, MultiSendItemResult> = { ...(prev || {}) };
      if (!prev) {
        for (const r of composerRecipients) {
          next[r.conversationId] = { conversationId: r.conversationId, status: 'pending' };
        }
      }
      for (const id of targetIds) {
        next[id] = { conversationId: id, status: 'pending' };
      }
      return next;
    });

    await sendToMultipleConversations({
      conversationIds: targetIds,
      text: composerText,
      file: composerFile,
      allowRecipientSave,
      onProgress: (result) => {
        setSendResults((prev) => ({
          ...(prev || {}),
          [result.conversationId]: result,
        }));
      },
    });

    setIsSending(false);
    // Refresh streak check-in dots after sending
    void loadData();
  };

  const handleSendAll = async () => {
    if (isSending) return;
    if (!composerFile && !composerText.trim()) return;
    await runMultiSend(composerRecipients.map((r) => r.conversationId));
  };

  const closeComposer = () => {
    if (isSending) return;
    clearComposerFile();
    setIsComposerOpen(false);
    if (sendResults) {
      setSelectedConvIds(new Set());
    }
    setSendResults(null);
  };

  const filteredEditorConversations = useMemo(() => {
    const q = editorSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.display_name || '').toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q)
    );
  }, [conversations, editorSearch]);

  const sendSummary = useMemo(() => {
    if (!sendResults) return null;
    const values = Object.values(sendResults);
    const sent = values.filter((v) => v.status === 'sent').length;
    const failed = values.filter((v) => v.status === 'failed').length;
    const pendingOrSending = values.filter(
      (v) => v.status === 'pending' || v.status === 'sending'
    ).length;
    return { sent, failed, pendingOrSending, total: values.length };
  }, [sendResults]);

  const failedRecipientIds = useMemo(() => {
    if (!sendResults) return [];
    return Object.values(sendResults)
      .filter((v) => v.status === 'failed')
      .map((v) => v.conversationId);
  }, [sendResults]);

  const isVideoFile = composerFile?.type?.startsWith('video/');

  return (
    <div
      id="streak-sets-view"
      className="flex-1 flex flex-col min-h-0 bg-[#F2F2F5] text-neutral-900 relative"
    >
      {/* Top Bar */}
      <header className="shrink-0 flex items-center justify-between px-4 pt-3 pb-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 active:scale-95 transition-transform cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
        </button>

        <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          Streak Sets
        </h1>

        <button
          type="button"
          onClick={openCreateSet}
          className="h-10 px-3.5 rounded-full ios-glass flex items-center gap-1.5 text-[14px] font-semibold text-[#007AFF] active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New</span>
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-28 space-y-5">
        <p className="text-[13px] leading-relaxed text-neutral-500 px-1">
          Send one private photo, video, or note to a saved list or selected friends.
          Each person receives a normal 1:1 message.
        </p>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-neutral-400">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-[13px]">Loading your sets…</span>
          </div>
        ) : loadError ? (
          <div className="p-5 rounded-[22px] ios-tile text-center space-y-3">
            <p className="text-[14px] text-neutral-700">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-4 py-2 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {/* Saved Sets */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-neutral-500">
                  Saved Sets
                </h2>
                {sets.length > 0 && (
                  <span className="text-[12px] text-neutral-400 tabular-nums">
                    {sets.length}
                  </span>
                )}
              </div>

              {sets.length === 0 ? (
                <div className="p-5 rounded-[22px] ios-tile flex flex-col items-center text-center gap-2.5">
                  <div className="w-11 h-11 rounded-[14px] bg-amber-500/12 text-amber-600 flex items-center justify-center">
                    <StreakMark className="w-6 h-4 text-amber-600" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-[15px] font-semibold text-neutral-900">
                      No Streak Sets yet
                    </p>
                    <p className="text-[12.5px] text-neutral-500 max-w-[260px]">
                      Group friends you check in with often into a private list for one-tap sending.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateSet}
                    className="mt-1 px-4 py-2 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    Create a set
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sets.map((set) => {
                    const availableMembers = set.members.filter((m) => m.is_available);
                    const isConfirming = confirmDeleteId === set.id;
                    const activeStreakFriends = availableMembers.filter(
                      (m) => m.active_streaks.length > 0
                    ).length;

                    return (
                      <div
                        key={set.id}
                        className="p-4 rounded-[22px] ios-tile space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[15.5px] font-semibold text-neutral-900 truncate">
                              {set.name}
                            </p>
                            <p className="text-[12.5px] text-neutral-500 mt-0.5 tabular-nums">
                              {availableMembers.length}{' '}
                              {availableMembers.length === 1 ? 'friend' : 'friends'}
                              {activeStreakFriends > 0
                                ? ` · ${activeStreakFriends} active ${activeStreakFriends === 1 ? 'streak' : 'streaks'}`
                                : ''}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={availableMembers.length === 0}
                            onClick={() => openComposerForSet(set)}
                            className="h-9 px-3.5 rounded-full bg-[#007AFF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 active:scale-95 transition-transform shrink-0 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center -space-x-2 overflow-hidden">
                            {availableMembers.slice(0, 5).map((m) => (
                              <div
                                key={m.conversation_id}
                                className="rounded-[10px] ring-2 ring-white"
                              >
                                <AvatarBox
                                  url={m.avatar_url}
                                  displayName={m.display_name}
                                  username={m.username}
                                  size="sm"
                                />
                              </div>
                            ))}
                            {availableMembers.length > 5 && (
                              <div className="w-8 h-8 rounded-[10px] bg-neutral-100 ring-2 ring-white text-[11px] font-semibold text-neutral-600 flex items-center justify-center tabular-nums">
                                +{availableMembers.length - 5}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1 rounded-full text-[12px] font-medium text-neutral-600 hover:bg-black/5 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeletingId === set.id}
                                  onClick={() => void handleDeleteSet(set.id)}
                                  className="px-2.5 py-1 rounded-full bg-[#FF3B30] text-white text-[12px] font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  {isDeletingId === set.id ? 'Removing…' : 'Delete'}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditSet(set)}
                                  aria-label={`Edit ${set.name}`}
                                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.05] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(set.id)}
                                  aria-label={`Delete ${set.name}`}
                                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Quick Select Friends */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-neutral-500">
                  Quick Multi-Send
                </h2>
                {selectedConvIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedConvIds(new Set())}
                    className="text-[12px] font-medium text-[#007AFF] cursor-pointer"
                  >
                    Clear ({selectedConvIds.size})
                  </button>
                )}
              </div>

              {conversations.length === 0 ? (
                <div className="p-5 rounded-[22px] ios-tile text-center text-[13.5px] text-neutral-500">
                  Start a 1:1 chat with a connection to include them here.
                </div>
              ) : (
                <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.05]">
                  {conversations.map((conv) => {
                    const isSelected = selectedConvIds.has(conv.conversation_id);
                    const name = conv.display_name || conv.username || 'Friend';
                    return (
                      <button
                        key={conv.conversation_id}
                        type="button"
                        onClick={() => toggleMainSelection(conv.conversation_id)}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
                      >
                        <AvatarBox
                          url={conv.avatar_url}
                          displayName={conv.display_name}
                          username={conv.username}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[15px] font-medium text-neutral-900 truncate">
                            {name}
                          </p>
                          <p className="text-[12px] text-neutral-500 truncate">
                            @{conv.username}
                          </p>
                          <StreakSummaryChips streaks={conv.active_streaks} />
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-[#007AFF] text-white'
                              : 'border-[1.5px] border-neutral-300 bg-transparent'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Sticky Bottom Multi-Send Action Pill when friends are checked */}
      {selectedConvIds.size > 0 && (
        <div className="absolute left-0 right-0 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] px-4 z-20 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 p-1.5 pl-4 rounded-full ios-glass">
            <span className="text-[13.5px] font-medium text-neutral-800 tabular-nums">
              {selectedConvIds.size} selected
            </span>
            <button
              type="button"
              onClick={openCreateSet}
              className="h-9 px-3 rounded-full text-[13px] font-medium text-neutral-700 hover:bg-black/[0.06] cursor-pointer"
            >
              Save set
            </button>
            <button
              type="button"
              onClick={openComposerForSelection}
              className="h-9 px-4 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>
        </div>
      )}

      {/* Set Editor Sheet */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[88vh] flex flex-col bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-black/[0.06]">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="text-[15px] text-neutral-600 px-1 py-0.5 cursor-pointer"
              >
                Cancel
              </button>
              <h3 className="text-[16px] font-semibold text-neutral-900">
                {editingSet ? 'Edit Set' : 'New Streak Set'}
              </h3>
              <button
                type="button"
                disabled={isSavingSet}
                onClick={() => void handleSaveSet()}
                className="text-[15px] font-semibold text-[#007AFF] px-1 py-0.5 disabled:opacity-50 cursor-pointer"
              >
                {isSavingSet ? 'Saving…' : 'Save'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="streak-set-name"
                  className="text-[12px] font-semibold uppercase tracking-[0.06em] text-neutral-500 px-1"
                >
                  Set Name
                </label>
                <input
                  id="streak-set-name"
                  type="text"
                  maxLength={40}
                  value={draftSetName}
                  onChange={(e) => setDraftSetName(e.target.value)}
                  placeholder="e.g. Daily Crew, Family, Close Friends"
                  className="w-full h-12 px-4 rounded-[16px] ios-tile text-[15px] text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/30"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-neutral-500">
                    Friends ({draftMemberIds.size}/25)
                  </span>
                </div>

                <input
                  type="text"
                  value={editorSearch}
                  onChange={(e) => setEditorSearch(e.target.value)}
                  placeholder="Search connections…"
                  className="w-full h-10 px-3.5 rounded-[14px] ios-tile text-[14px] text-neutral-900 placeholder-neutral-400 focus:outline-none"
                />

                <div className="rounded-[20px] ios-tile overflow-hidden divide-y divide-black/[0.05]">
                  {filteredEditorConversations.map((conv) => {
                    const checked = draftMemberIds.has(conv.conversation_id);
                    const name = conv.display_name || conv.username || 'Friend';
                    return (
                      <button
                        key={conv.conversation_id}
                        type="button"
                        onClick={() =>
                          setDraftMemberIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(conv.conversation_id)) next.delete(conv.conversation_id);
                            else if (next.size < 25) next.add(conv.conversation_id);
                            return next;
                          })
                        }
                        className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <AvatarBox
                          url={conv.avatar_url}
                          displayName={conv.display_name}
                          username={conv.username}
                          size="sm"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[14.5px] font-medium text-neutral-900 truncate">
                            {name}
                          </p>
                          <StreakSummaryChips streaks={conv.active_streaks} />
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#007AFF] text-white'
                              : 'border-[1.5px] border-neutral-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })}
                  {filteredEditorConversations.length === 0 && (
                    <div className="p-4 text-center text-[13px] text-neutral-500">
                      No matching conversations.
                    </div>
                  )}
                </div>
              </div>

              {editorError && (
                <p className="text-[13px] text-[#FF3B30] px-1">{editorError}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Send Composer Sheet */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[90vh] flex flex-col bg-[#F2F2F5] rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-4 py-3.5 border-b border-black/[0.06]">
              <button
                type="button"
                disabled={isSending}
                onClick={closeComposer}
                aria-label="Close composer"
                className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:bg-black/[0.06] disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="text-center min-w-0 px-2">
                <h3 className="text-[15.5px] font-semibold text-neutral-900 truncate">
                  {composerTitle}
                </h3>
                <p className="text-[11.5px] text-neutral-500 tabular-nums">
                  Private 1:1 to {composerRecipients.length}{' '}
                  {composerRecipients.length === 1 ? 'person' : 'people'}
                </p>
              </div>
              <div className="w-8" />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!sendResults ? (
                <>
                  {/* Recipients strip */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {composerRecipients.map((r) => (
                      <div
                        key={r.conversationId}
                        className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-white text-[12.5px] font-medium text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                      >
                        <AvatarBox
                          url={r.avatarUrl}
                          displayName={r.name}
                          username={r.username}
                          size="sm"
                        />
                        <span className="truncate max-w-[110px]">{r.name}</span>
                      </div>
                    ))}
                  </div>

                  {/* Attachment picker or preview */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  {composerPreviewUrl ? (
                    <div className="relative rounded-[20px] overflow-hidden bg-black/5">
                      {isVideoFile ? (
                        <video
                          src={composerPreviewUrl}
                          controls
                          className="w-full max-h-[260px] object-contain bg-black"
                        />
                      ) : (
                        <img
                          src={composerPreviewUrl}
                          alt="Attachment preview"
                          className="w-full max-h-[260px] object-contain bg-black/5"
                        />
                      )}
                      <button
                        type="button"
                        onClick={clearComposerFile}
                        aria-label="Remove attachment"
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsCameraOpen(true)}
                        className="py-5 rounded-[20px] ios-tile flex flex-col items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#007AFF] active:scale-[0.98] transition-transform cursor-pointer"
                      >
                        <Camera className="w-5 h-5" />
                        <span>Take photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-5 rounded-[20px] ios-tile flex flex-col items-center justify-center gap-1.5 text-[13.5px] font-medium text-neutral-700 active:scale-[0.98] transition-transform cursor-pointer"
                      >
                        <ImageIcon className="w-5 h-5 text-neutral-500" />
                        <span>Gallery</span>
                      </button>
                    </div>
                  )}

                  {composerFileError && (
                    <p className="text-[12.5px] text-[#FF3B30] px-1">{composerFileError}</p>
                  )}

                  {/* Privacy toggle for media */}
                  {composerFile && (
                    <button
                      type="button"
                      onClick={() => setAllowRecipientSave((v) => !v)}
                      className="w-full px-4 py-3 rounded-[18px] ios-tile flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 text-left">
                        <Lock className="w-4 h-4 text-neutral-600 shrink-0" />
                        <div>
                          <p className="text-[14px] font-medium text-neutral-900">
                            Don&apos;t allow saving
                          </p>
                          <p className="text-[11.5px] text-neutral-500">
                            Media still expires after 24 hours
                          </p>
                        </div>
                      </div>
                      <div
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                          !allowRecipientSave ? 'bg-[#34C759]' : 'bg-neutral-300'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            !allowRecipientSave ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  )}

                  {/* Short note / caption */}
                  <div className="rounded-[20px] ios-tile p-3.5">
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder={
                        composerFile ? 'Add an optional caption…' : 'Write a quick check-in…'
                      }
                      className="w-full bg-transparent text-[15px] text-neutral-900 placeholder-neutral-400 resize-none focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                /* Per-recipient calm send progress */
                <div className="space-y-3">
                  {sendSummary && (
                    <div className="p-3.5 rounded-[18px] ios-tile flex items-center justify-between text-[13.5px]">
                      <span className="font-medium text-neutral-800">
                        {isSending
                          ? `Sending (${sendSummary.sent}/${sendSummary.total})…`
                          : sendSummary.failed > 0
                            ? `${sendSummary.sent} sent · ${sendSummary.failed} failed`
                            : `Sent to ${sendSummary.sent} ${sendSummary.sent === 1 ? 'friend' : 'friends'}`}
                      </span>
                      {isSending ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                      ) : sendSummary.failed === 0 ? (
                        <Check className="w-4 h-4 text-[#34C759]" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-[#FF3B30]" />
                      )}
                    </div>
                  )}

                  <div className="rounded-[20px] ios-tile overflow-hidden divide-y divide-black/[0.05]">
                    {composerRecipients.map((r) => {
                      const item = sendResults[r.conversationId];
                      return (
                        <div
                          key={r.conversationId}
                          className="px-4 py-3 flex items-center gap-3"
                        >
                          <AvatarBox
                            url={r.avatarUrl}
                            displayName={r.name}
                            username={r.username}
                            size="sm"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[14.5px] font-medium text-neutral-900 truncate">
                              {r.name}
                            </p>
                            {item?.status === 'failed' && (
                              <p className="text-[11.5px] text-[#FF3B30] truncate">
                                {item.error || 'Could not send'}
                              </p>
                            )}
                          </div>
                          {item?.status === 'sending' && (
                            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF] shrink-0" />
                          )}
                          {item?.status === 'sent' && (
                            <span className="text-[12.5px] font-semibold text-[#248A3D] shrink-0">
                              Sent
                            </span>
                          )}
                          {item?.status === 'pending' && (
                            <span className="text-[12px] text-neutral-400 shrink-0">
                              Waiting
                            </span>
                          )}
                          {item?.status === 'failed' && (
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => void runMultiSend([r.conversationId])}
                              className="px-2.5 py-1 rounded-full bg-[#FF3B30]/10 text-[#FF3B30] text-[12px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 p-4 pt-2 border-t border-black/[0.06] bg-[#F2F2F5]">
              {!sendResults ? (
                <button
                  type="button"
                  disabled={isSending || (!composerFile && !composerText.trim())}
                  onClick={() => void handleSendAll()}
                  className="w-full h-12 rounded-full bg-[#007AFF] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    Send to {composerRecipients.length}{' '}
                    {composerRecipients.length === 1 ? 'friend' : 'friends'}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5">
                  {failedRecipientIds.length > 0 && !isSending && (
                    <button
                      type="button"
                      onClick={() => void runMultiSend(failedRecipientIds)}
                      className="flex-1 h-12 rounded-full bg-white text-[#FF3B30] text-[14.5px] font-semibold cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    >
                      Retry failed ({failedRecipientIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={closeComposer}
                    className="flex-1 h-12 rounded-full bg-[#007AFF] text-white text-[15px] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {isSending ? 'Sending…' : 'Done'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <InAppCameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={applyComposerFile}
      />
    </div>
  );
};
