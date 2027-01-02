import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  Users,
  Clock,
  Lock,
  Globe,
  HelpCircle,
  LogOut,
  Inbox,
  AlertCircle,
  Loader2,
  Send,
  AlertTriangle,
  RotateCcw,
  ChevronRight,
  Copy,
  Check,
  UserPlus,
  Pencil,
} from 'lucide-react';
import {
  GroupDetails,
  GroupRole,
  TchatGroupJoinRequest,
} from '../../domains/groups/types';
import {
  getGroupDetails,
  joinGroup,
  requestToJoinGroup,
  cancelGroupJoinRequest,
  getMyPendingJoinRequest,
  checkGroupBanStatus,
  getGroupJoinRequests,
} from '../../domains/groups/groupsService';
import {
  formatGroupError,
  validateJoinQuestionAnswer,
} from '../../domains/groups/validation';
import { GroupMembersModal } from './GroupMembersModal';
import { GroupJoinRequestsModal } from './GroupJoinRequestsModal';
import { GroupLeaveModal } from './GroupLeaveModal';
import { GroupInviteSheet } from './GroupInviteSheet';
import { EditGroupModal } from './EditGroupModal';

interface GroupDetailViewProps {
  groupId: string;
  currentUserId: string;
  initialGroup?: GroupDetails | null;
  hideEnterButton?: boolean;
  onBack: () => void;
  onEnterGroup: (group: GroupDetails) => void;
  onLeaveSuccess: () => void;
}

function humanizeGroupLoadError(rawError: string): string {
  const lower = rawError.toLowerCase();
  if (lower.includes('invalid input syntax for type uuid') || lower.includes('uuid')) {
    return "We couldn't find that group. Check the name or invite ID and try again.";
  }
  return formatGroupError(rawError);
}

export function GroupDetailView({
  groupId,
  currentUserId,
  initialGroup = null,
  hideEnterButton = false,
  onBack,
  onEnterGroup,
  onLeaveSuccess,
}: GroupDetailViewProps) {
  const [group, setGroup] = useState<GroupDetails | null>(initialGroup);
  const [isLoading, setIsLoading] = useState(!initialGroup);
  const [error, setError] = useState<string | null>(null);

  // Membership & auxiliary state
  const [pendingRequest, setPendingRequest] = useState<TchatGroupJoinRequest | null>(null);
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [adminRequestsCount, setAdminRequestsCount] = useState(0);

  // Question answer form state
  const [questionAnswer, setQuestionAnswer] = useState('');
  const [answerError, setAnswerError] = useState<string | null>(null);

  // Modal open states
  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
  const [isRequestsModalOpen, setIsRequestsModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isInviteSheetOpen, setIsInviteSheetOpen] = useState(false);
  const [isEditGroupOpen, setIsEditGroupOpen] = useState(false);

  // Action busy states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const handleCopyInviteId = async () => {
    try {
      await navigator.clipboard.writeText(groupId);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 1800);
    } catch {
      try {
        const input = document.createElement('textarea');
        input.value = groupId;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.focus();
        input.select();
        document.execCommand('copy');
        input.remove();
        setInviteCopied(true);
        window.setTimeout(() => setInviteCopied(false), 1800);
      } catch {
        setActionError('Could not copy invite ID.');
      }
    }
  };

  const loadGroupData = async () => {
    setError(null);
    setActionError(null);

    try {
      const detailsRes = await getGroupDetails(groupId);
      if (detailsRes.error) {
        const isInvalidUuid = detailsRes.error.toLowerCase().includes('uuid');
        if (!isInvalidUuid) {
          const banCheck = await checkGroupBanStatus(groupId);
          if (banCheck.data?.isBanned) {
            setIsBanned(true);
            setBanReason(banCheck.data.reason || null);
            setIsLoading(false);
            return;
          }
        }

        setError(humanizeGroupLoadError(detailsRes.error));
        setIsLoading(false);
        return;
      }

      if (detailsRes.data) {
        setGroup(detailsRes.data);

        if (!detailsRes.data.membership || detailsRes.data.membership.status !== 'active') {
          const reqRes = await getMyPendingJoinRequest(groupId);
          setPendingRequest(reqRes.data || null);
        } else {
          setPendingRequest(null);
        }

        const role = detailsRes.data.membership?.role;
        if (role === 'admin' || role === 'mod') {
          const requestsRes = await getGroupJoinRequests(groupId);
          if (requestsRes.data) {
            setAdminRequestsCount(requestsRes.data.length);
          }
        }
      }
    } catch (err: any) {
      setError(humanizeGroupLoadError(err?.message || 'Unable to load group.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadGroupData();
  }, [groupId]);

  const handleDirectJoin = async () => {
    setIsSubmitting(true);
    setActionError(null);
    const res = await joinGroup(groupId);
    if (res.error) {
      setActionError(formatGroupError(res.error));
    } else {
      await loadGroupData();
    }
    setIsSubmitting(false);
  };

  const handleRequestToJoin = async () => {
    setIsSubmitting(true);
    setActionError(null);
    const res = await requestToJoinGroup(groupId);
    if (res.error) {
      setActionError(formatGroupError(res.error));
    } else {
      await loadGroupData();
    }
    setIsSubmitting(false);
  };

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = validateJoinQuestionAnswer(questionAnswer);
    if (!val.isValid) {
      setAnswerError(val.error || 'Please enter a valid answer (2–500 characters).');
      return;
    }

    setAnswerError(null);
    setIsSubmitting(true);
    setActionError(null);

    const res = await requestToJoinGroup(groupId, questionAnswer.trim());
    if (res.error) {
      setActionError(formatGroupError(res.error));
    } else {
      setQuestionAnswer('');
      await loadGroupData();
    }
    setIsSubmitting(false);
  };

  const handleCancelRequest = async () => {
    if (!pendingRequest) return;
    setIsSubmitting(true);
    setActionError(null);

    const res = await cancelGroupJoinRequest(pendingRequest.id, groupId);
    if (res.error) {
      setActionError(formatGroupError(res.error));
    } else {
      setPendingRequest(null);
      await loadGroupData();
    }
    setIsSubmitting(false);
  };

  const BackHeader = (
    <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 flex items-center justify-between shrink-0">
      <button
        id="btn-back-from-group-detail"
        type="button"
        onClick={onBack}
        aria-label="Go back"
        className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
      >
        <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
      </button>
      <div className="w-10 shrink-0" aria-hidden="true" />
    </header>
  );

  // Loading State
  if (isLoading) {
    return (
      <div
        id="group-detail-loading"
        className="flex-1 flex flex-col bg-[#F2F2F5] text-neutral-900"
      >
        {BackHeader}
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-2.5 text-neutral-500">
          <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
          <span className="text-[13.5px]">Loading group...</span>
        </div>
      </div>
    );
  }

  // Banned State
  if (isBanned) {
    return (
      <div
        id="group-banned-view"
        className="flex-1 flex flex-col bg-[#F2F2F5] text-neutral-900"
      >
        {BackHeader}
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-[16px] bg-rose-50 text-[#FF3B30] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 stroke-[1.9]" />
          </div>
          <h1 className="text-[17px] font-semibold text-neutral-900">
            Access Restricted
          </h1>
          <p className="text-[13.5px] text-neutral-500 max-w-[260px] leading-relaxed">
            You can&apos;t access this group right now.
          </p>
          {banReason && (
            <p className="text-[13px] text-rose-700 bg-rose-50 px-3.5 py-2 rounded-[14px]">
              {banReason}
            </p>
          )}
          <button
            type="button"
            onClick={onBack}
            className="mt-2 h-10 px-5 rounded-full bg-black/[0.07] hover:bg-black/[0.11] text-neutral-900 text-[14px] font-semibold transition-colors cursor-pointer"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // Unavailable / Error State
  if (error || !group) {
    return (
      <div
        id="group-unavailable-view"
        className="flex-1 flex flex-col bg-[#F2F2F5] text-neutral-900"
      >
        {BackHeader}
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-[16px] bg-black/[0.05] text-neutral-500 flex items-center justify-center">
            <AlertCircle className="w-6 h-6 stroke-[1.9]" />
          </div>
          <h1 className="text-[17px] font-semibold text-neutral-900">
            Group Unavailable
          </h1>
          <p className="text-[13.5px] text-neutral-500 max-w-[280px] leading-relaxed">
            {error || "This group couldn't be found or isn't accessible."}
          </p>
          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={loadGroupData}
              className="h-10 px-4 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14px] font-medium transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isMember = group.membership?.status === 'active';
  const isRemoved = group.membership?.status === 'removed';
  const userRole: GroupRole = group.membership?.role || 'member';
  const isAdminOrMod = userRole === 'admin' || userRole === 'mod';
  const isFull = group.member_count >= group.max_size;
  const isExpired =
    new Date(group.expires_at).getTime() <= Date.now() ||
    group.lifecycle_status !== 'active';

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

  const effectiveMode = group.effective_access_mode || group.access_mode;
  const isSurged = group.access_mode === 'open' && effectiveMode === 'request';
  const roleLabel =
    userRole === 'admin' ? 'Admin' : userRole === 'mod' ? 'Mod' : null;
  const joinMethodLabel = isSurged
    ? 'Request (surge)'
    : group.access_mode.charAt(0).toUpperCase() + group.access_mode.slice(1);

  return (
    <div
      id="group-detail-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900"
    >
      {/* Clean Floating Glass Back Header */}
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2 flex items-center justify-between shrink-0">
        <button
          id="btn-back-from-group-detail"
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom,0px))] space-y-4">
        {/* Action Error Notice */}
        {actionError && (
          <div className="px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700 flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-500 hover:text-rose-800 text-[12px] font-medium cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Group Identity Card */}
        <div className="rounded-[24px] ios-tile overflow-hidden">
          <div className="relative w-full h-44 bg-neutral-100 flex items-center justify-center">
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

          <div className="px-4 py-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-[22px] font-bold tracking-[-0.025em] text-neutral-900 truncate">
                {group.name}
              </h1>
              {isMember && roleLabel && (
                <span className="px-2.5 py-0.5 rounded-full bg-black/[0.06] text-neutral-700 text-[12px] font-semibold shrink-0">
                  {roleLabel}
                </span>
              )}
            </div>

            {group.reason && (
              <p className="text-[14.5px] text-neutral-600 leading-relaxed">
                {group.reason}
              </p>
            )}
          </div>
        </div>

        {/* Admin / Mod Pending Join Requests Bar */}
        {isAdminOrMod && adminRequestsCount > 0 && (
          <button
            id="btn-open-join-requests-banner"
            type="button"
            onClick={() => setIsRequestsModalOpen(true)}
            className="w-full px-4 py-3.5 rounded-[22px] ios-tile hover:bg-[#FAFAFC] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                <Inbox className="w-[18px] h-[18px] stroke-[2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-neutral-900">
                  {adminRequestsCount} join {adminRequestsCount === 1 ? 'request' : 'requests'}
                </p>
                <p className="text-[12.5px] text-neutral-500">
                  Tap to review
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>
        )}

        {/* Primary Membership Action Area */}
        {(!isMember || !hideEnterButton) && (
        <div className="space-y-2.5">
          {isMember ? (
            <button
              id="btn-enter-group-space"
              type="button"
              onClick={() => onEnterGroup(group)}
              className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99]"
            >
              <span>Open Chat</span>
            </button>
          ) : pendingRequest ? (
            <div className="p-4 rounded-[22px] ios-tile space-y-3">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-neutral-900">
                <Clock className="w-4 h-4 text-neutral-500" />
                <span>Request pending</span>
              </div>
              <p className="text-[13.5px] text-neutral-500 leading-relaxed">
                Waiting for the admin to review your request.
              </p>

              {pendingRequest.question_answer && (
                <p className="text-[13.5px] text-neutral-700 bg-black/[0.04] px-3 py-2.5 rounded-[14px] leading-relaxed">
                  &ldquo;{pendingRequest.question_answer}&rdquo;
                </p>
              )}

              <button
                id="btn-cancel-join-request"
                type="button"
                disabled={isSubmitting}
                onClick={handleCancelRequest}
                className="w-full h-10 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14px] font-medium transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Cancel Request</span>
              </button>
            </div>
          ) : isRemoved ? (
            <div className="p-4 rounded-[22px] ios-tile text-center space-y-1">
              <p className="text-[15px] font-semibold text-neutral-900">
                Removed from group
              </p>
              <p className="text-[13px] text-neutral-500">
                Removed members can&apos;t rejoin this group.
              </p>
            </div>
          ) : isExpired ? (
            <div className="p-4 rounded-[22px] ios-tile text-center space-y-1">
              <p className="text-[15px] font-semibold text-neutral-900">
                This group has ended
              </p>
              <p className="text-[13px] text-neutral-500">
                Its lifetime has expired.
              </p>
            </div>
          ) : isFull ? (
            <div className="p-4 rounded-[22px] ios-tile text-center space-y-1">
              <p className="text-[15px] font-semibold text-neutral-900">
                Group is full
              </p>
              <p className="text-[13px] text-neutral-500">
                All {group.max_size} spots are taken.
              </p>
            </div>
          ) : effectiveMode === 'open' ? (
            <button
              id="btn-join-group-direct"
              type="button"
              disabled={isSubmitting}
              onClick={handleDirectJoin}
              className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Join Group</span>
            </button>
          ) : effectiveMode === 'request' ? (
            <div className="space-y-2">
              <button
                id="btn-request-to-join"
                type="button"
                disabled={isSubmitting}
                onClick={handleRequestToJoin}
                className="w-full h-12 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15.5px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Request to Join</span>
              </button>
              {isSurged && (
                <p className="px-2 text-[12.5px] text-neutral-500 text-center leading-snug">
                  Over half full, so new joins are reviewed by an admin.
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleQuestionSubmit} className="p-4 rounded-[22px] ios-tile space-y-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-500 uppercase tracking-[0.04em]">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Joining Question</span>
                </div>
                <p className="text-[15px] text-neutral-900 leading-relaxed">
                  {group.joining_question || 'Why do you want to join this group?'}
                </p>
              </div>

              <div className="space-y-1">
                <textarea
                  id="input-join-question-answer"
                  value={questionAnswer}
                  onChange={(e) => {
                    setQuestionAnswer(e.target.value);
                    if (answerError) setAnswerError(null);
                  }}
                  placeholder="Write your answer"
                  rows={3}
                  maxLength={500}
                  className="w-full px-3.5 py-2.5 rounded-[16px] bg-black/[0.04] border border-black/[0.06] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#007AFF]/45 focus:ring-2 focus:ring-[#007AFF]/12 resize-none transition-shadow"
                />
                <div className="flex items-center justify-between px-1 text-[12px]">
                  <span className="text-[#FF3B30]">{answerError || ''}</span>
                  <span className="text-neutral-400 tabular-nums">
                    {questionAnswer.length}/500
                  </span>
                </div>
              </div>

              <button
                id="btn-submit-question-answer"
                type="submit"
                disabled={isSubmitting || questionAnswer.trim().length < 2}
                className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:bg-black/[0.07] disabled:text-neutral-400"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Send Answer</span>
              </button>
            </form>
          )}
        </div>
        )}

        {/* Clean Grouped Details */}
        <section className="space-y-1.5">
          <h2 className="px-2 text-[12px] font-medium uppercase tracking-[0.04em] text-neutral-500">
            Details
          </h2>
          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06] text-[15px]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-500">Admin</span>
              <span className="font-medium text-neutral-900 truncate">
                {group.admin?.display_name || group.admin?.username || 'Admin'}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-500">Members</span>
              <span className="font-medium text-neutral-900 tabular-nums">
                {group.member_count} / {group.max_size}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-neutral-500">Joining</span>
              <span className="font-medium text-neutral-900">{joinMethodLabel}</span>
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
        </section>

        {/* Member Actions List */}
        {isMember && (
          <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
            <button
              id="btn-open-members-modal"
              type="button"
              onClick={() => setIsMembersModalOpen(true)}
              className="w-full h-12 px-4 flex items-center justify-between text-[15px] font-medium text-neutral-900 hover:bg-black/[0.02] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Users className="w-[17px] h-[17px] text-neutral-500 stroke-[2]" />
                <span>Members</span>
              </div>
              <div className="flex items-center gap-1.5 text-neutral-400">
                <span className="text-[14px] tabular-nums">{group.member_count}</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>

            {userRole === 'admin' && !isExpired && (
              <button
                id="btn-edit-group-details"
                type="button"
                onClick={() => setIsEditGroupOpen(true)}
                className="w-full h-12 px-4 flex items-center justify-between text-[15px] font-medium text-neutral-900 hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Pencil className="w-[17px] h-[17px] text-[#007AFF] stroke-[2]" />
                  <span>Edit Group</span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-400">
                  <span className="text-[13px]">Photo & details</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            )}

            {isAdminOrMod && !isExpired ? (
              <button
                id="btn-open-group-invite-sheet"
                type="button"
                onClick={() => setIsInviteSheetOpen(true)}
                className="w-full h-12 px-4 flex items-center justify-between text-[15px] font-medium text-neutral-900 hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <UserPlus className="w-[17px] h-[17px] text-[#007AFF] stroke-[2]" />
                  <span>Invite People</span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-400">
                  <span className="text-[13px]">Link & friends</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ) : (
              <button
                id="btn-copy-group-invite-id"
                type="button"
                onClick={handleCopyInviteId}
                className="w-full h-12 px-4 flex items-center justify-between text-[15px] font-medium text-neutral-900 hover:bg-black/[0.02] active:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {inviteCopied ? (
                    <Check className="w-[17px] h-[17px] text-[#007AFF] stroke-[2.2]" />
                  ) : (
                    <Copy className="w-[17px] h-[17px] text-neutral-500 stroke-[2]" />
                  )}
                  <span className={inviteCopied ? 'text-[#007AFF]' : ''}>
                    {inviteCopied ? 'Group ID Copied' : 'Copy Group ID'}
                  </span>
                </div>
                <span className="text-[12.5px] text-neutral-400 font-mono truncate max-w-[110px]">
                  {group.id.slice(0, 8)}…
                </span>
              </button>
            )}

            <button
              id="btn-open-leave-modal"
              type="button"
              onClick={() => setIsLeaveModalOpen(true)}
              className="w-full h-12 px-4 flex items-center gap-3 text-[15px] font-medium text-[#FF3B30] hover:bg-rose-50/60 active:bg-rose-50 transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-[17px] h-[17px] stroke-[2]" />
              <span>Leave Group</span>
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      <GroupMembersModal
        groupId={group.id}
        groupName={group.name}
        isOpen={isMembersModalOpen}
        currentUserId={currentUserId}
        currentUserRole={userRole}
        isGroupActive={!isExpired}
        onClose={() => setIsMembersModalOpen(false)}
        onMembersChanged={() => {
          void loadGroupData();
        }}
      />

      <GroupJoinRequestsModal
        groupId={group.id}
        groupName={group.name}
        isOpen={isRequestsModalOpen}
        onClose={() => setIsRequestsModalOpen(false)}
        onRequestProcessed={() => {
          loadGroupData();
        }}
      />

      <GroupLeaveModal
        groupId={group.id}
        groupName={group.name}
        userRole={userRole}
        memberCount={group.member_count}
        currentUserId={currentUserId}
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        onLeaveSuccess={onLeaveSuccess}
      />

      <GroupInviteSheet
        groupId={group.id}
        groupName={group.name}
        isOpen={isInviteSheetOpen}
        onClose={() => setIsInviteSheetOpen(false)}
      />

      <EditGroupModal
        group={group}
        currentUserId={currentUserId}
        isOpen={isEditGroupOpen}
        onClose={() => setIsEditGroupOpen(false)}
        onSaved={() => {
          void loadGroupData();
        }}
      />
    </div>
  );
}
