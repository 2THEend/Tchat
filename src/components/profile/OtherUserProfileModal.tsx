import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  MessageSquare,
  UserPlus,
  UserCheck,
  Clock,
  Ban,
  ShieldAlert,
  AlertCircle,
  Loader2,
  Check,
  CheckCircle2,
  Trash2,
  Plus,
  ChevronDown,
} from 'lucide-react';
import { OtherUserProfile } from '../../domains/identity/types';
import { AvatarLightbox } from './AvatarLightbox';
import { getOtherUserProfile } from '../../domains/identity/identityService';
import {
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  cancelConnectionRequest,
  unfriendUser,
  blockUser,
  unblockUser,
} from '../../domains/connections/connectionsService';
import { getConversationStreaks, initiateStreak } from '../../domains/streaks/streaksService';
import { TchatStreak, StreakType } from '../../domains/streaks/types';
import {
  getStreakTypeIcon,
  formatStreakType,
  formatStreakDays,
} from '../conversations/streaks/StreakBadges';

interface OtherUserProfileModalProps {
  targetUserId: string | null;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onOpenConversation?: (targetUserId: string, partnerProfile?: any) => void;
  onRelationshipChange?: () => void;
}

export const OtherUserProfileModal: React.FC<OtherUserProfileModalProps> = ({
  targetUserId,
  currentUserId,
  isOpen,
  onClose,
  onOpenConversation,
  onRelationshipChange,
}) => {
  const [profile, setProfile] = useState<OtherUserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Streaks state
  const [streaks, setStreaks] = useState<TchatStreak[]>([]);
  const [isLoadingStreaks, setIsLoadingStreaks] = useState<boolean>(false);
  const [showStartStreakPicker, setShowStartStreakPicker] = useState<boolean>(false);
  const [isStartingStreak, setIsStartingStreak] = useState<boolean>(false);
  const [showEndedStreaks, setShowEndedStreaks] = useState<boolean>(false);
  const [showAvatarLightbox, setShowAvatarLightbox] = useState<boolean>(false);

  // Connection request flow
  const [showConnectModal, setShowConnectModal] = useState<boolean>(false);
  const [connectContext, setConnectContext] = useState<string>('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);

  // Confirmation states
  const [isConfirmingDecline, setIsConfirmingDecline] = useState<boolean>(false);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState<boolean>(false);
  const [isConfirmingBlock, setIsConfirmingBlock] = useState<boolean>(false);
  const [isConfirmingUnfriend, setIsConfirmingUnfriend] = useState<boolean>(false);
  const [isActionInProgress, setIsActionInProgress] = useState<boolean>(false);

  const loadStreaks = async (conversationId: string) => {
    setIsLoadingStreaks(true);
    try {
      const res = await getConversationStreaks(conversationId);
      if (res.data) {
        setStreaks(res.data);
      }
    } catch {
      // Non-blocking streak load error
    } finally {
      setIsLoadingStreaks(false);
    }
  };

  const loadProfile = useCallback(async () => {
    if (!targetUserId) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await getOtherUserProfile(targetUserId, currentUserId);
      if (res.error) {
        setErrorMessage(res.error);
        setProfile(null);
      } else if (res.data) {
        setProfile(res.data);

        if (
          res.data.relationship.status === 'connected' &&
          res.data.relationship.conversation_id
        ) {
          loadStreaks(res.data.relationship.conversation_id);
        } else {
          setStreaks([]);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load profile.';
      setErrorMessage(msg);
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  }, [targetUserId, currentUserId]);

  useEffect(() => {
    if (isOpen && targetUserId) {
      loadProfile();
      setShowConnectModal(false);
      setIsConfirmingDecline(false);
      setIsConfirmingCancel(false);
      setIsConfirmingBlock(false);
      setIsConfirmingUnfriend(false);
      setShowStartStreakPicker(false);
      setShowEndedStreaks(false);
      setShowAvatarLightbox(false);
      setActionSuccess(null);
    } else {
      setProfile(null);
      setStreaks([]);
    }
  }, [isOpen, targetUserId, loadProfile]);

  if (!isOpen || !targetUserId) return null;

  const flashSuccess = (message: string) => {
    setActionSuccess(message);
    setTimeout(() => setActionSuccess(null), 3500);
  };

  const handleSendConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;

    const trimmed = connectContext.trim();
    if (trimmed.length < 3) {
      setConnectError('Please write at least 3 characters.');
      return;
    }
    if (trimmed.length > 300) {
      setConnectError('Note cannot exceed 300 characters.');
      return;
    }

    setIsConnecting(true);
    setConnectError(null);

    try {
      const res = await sendConnectionRequest(targetUserId, trimmed, currentUserId);
      if (!res.success) {
        setConnectError(res.error || 'Failed to send request.');
      } else {
        setShowConnectModal(false);
        setConnectContext('');
        flashSuccess('Request sent.');
        await loadProfile();
        onRelationshipChange?.();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error sending request.';
      setConnectError(msg);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await acceptConnectionRequest(requestId, currentUserId, targetUserId);
      if (res.success) {
        setIsConfirmingDecline(false);
        flashSuccess('Connection accepted.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to accept request.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleDeclineRequest = async (requestId: string) => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await declineConnectionRequest(requestId, currentUserId, targetUserId);
      if (res.success) {
        setIsConfirmingDecline(false);
        flashSuccess('Request declined.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to decline request.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await cancelConnectionRequest(requestId, targetUserId, currentUserId);
      if (res.success) {
        setIsConfirmingCancel(false);
        flashSuccess('Request cancelled.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to cancel request.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleUnfriend = async () => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await unfriendUser(targetUserId, currentUserId);
      if (res.success) {
        setIsConfirmingUnfriend(false);
        flashSuccess('Disconnected.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to disconnect.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleBlock = async () => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await blockUser(targetUserId, currentUserId);
      if (res.success) {
        setIsConfirmingBlock(false);
        flashSuccess('User blocked.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to block user.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleUnblock = async () => {
    if (!targetUserId) return;
    setIsActionInProgress(true);
    try {
      const res = await unblockUser(targetUserId, currentUserId);
      if (res.success) {
        flashSuccess('User unblocked.');
        await loadProfile();
        onRelationshipChange?.();
      } else {
        setErrorMessage(res.error || 'Failed to unblock user.');
      }
    } finally {
      setIsActionInProgress(false);
    }
  };

  const handleStartStreak = async (type: StreakType) => {
    if (!profile?.relationship.conversation_id) return;
    setIsStartingStreak(true);
    try {
      const res = await initiateStreak(profile.relationship.conversation_id, type);
      if (res.error) {
        setErrorMessage(res.error);
      } else {
        flashSuccess(`Requested ${formatStreakType(type)} Streak.`);
        setShowStartStreakPicker(false);
        loadStreaks(profile.relationship.conversation_id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to request streak.';
      setErrorMessage(msg);
    } finally {
      setIsStartingStreak(false);
    }
  };

  const handleMessage = () => {
    if (!targetUserId || !profile) return;
    onClose();
    if (onOpenConversation) {
      onOpenConversation(targetUserId, {
        id: profile.id,
        username: profile.username,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
      });
    }
  };

  const status = profile?.relationship.status || 'not_connected';
  const displayName = profile ? profile.display_name || profile.username : '';

  const activeOrDormantStreaks = streaks.filter(
    (s) => s.state === 'active' || s.state === 'dormant'
  );
  const endedStreaks = streaks.filter((s) => s.state === 'ended');
  const existingStreakTypes = new Set(
    streaks.filter((s) => s.state !== 'ended').map((s) => s.type)
  );
  const availableStreakTypes: StreakType[] = (
    ['chat', 'photo', 'video'] as StreakType[]
  ).filter((t) => !existingStreakTypes.has(t));

  const joinedDate = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div
      id="other-user-profile-backdrop"
      className="fixed inset-0 bg-black/35 backdrop-blur-[3px] z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="other-user-profile-sheet"
        className="w-full sm:max-w-md bg-[#F2F2F5] text-neutral-900 rounded-t-[28px] sm:rounded-[28px] flex flex-col max-h-[88vh] shadow-[0_24px_60px_rgba(0,0,0,0.22)] ring-[0.5px] ring-black/10 overflow-hidden"
      >
        {/* Mobile Grab Handle + Close */}
        <div className="relative pt-2.5 pb-1 px-4 flex items-center justify-end shrink-0">
          <div
            className="sm:hidden w-9 h-1 rounded-full bg-black/[0.14] absolute left-1/2 -translate-x-1/2 top-2.5"
            aria-hidden="true"
          />
          <button
            id="btn-close-other-profile"
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-8 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] flex items-center justify-center text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-4 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] space-y-3.5">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-2.5">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
              <p className="text-[13px] text-neutral-500">Loading profile...</p>
            </div>
          ) : errorMessage && !profile ? (
            <div className="p-4 rounded-[20px] bg-rose-50 border border-rose-200/80 text-[13.5px] text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : profile ? (
            <>
              {/* Quiet Success Notice */}
              {actionSuccess && (
                <div className="px-3.5 py-2.5 rounded-[16px] bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[13px] font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {/* Inline Error Notice */}
              {errorMessage && (
                <div className="px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Identity Card (matches own Profile aesthetic) */}
              <div
                id="other-profile-identity-card"
                className="px-5 pt-6 pb-5 rounded-[24px] ios-tile flex flex-col items-center text-center space-y-2.5"
              >
                {profile.avatar_url ? (
                  <button
                    type="button"
                    onClick={() => setShowAvatarLightbox(true)}
                    aria-label={`View ${displayName}'s photo`}
                    className="w-[80px] h-[80px] rounded-[22px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 cursor-pointer active:scale-[0.97] transition-transform"
                  >
                    <img
                      src={profile.avatar_url}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="w-[80px] h-[80px] rounded-[22px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-600 overflow-hidden shrink-0">
                    <span className="text-[22px] font-semibold uppercase">
                      {profile.username.slice(0, 2)}
                    </span>
                  </div>
                )}

                <div className="space-y-0.5 max-w-full">
                  <h2 className="text-[21px] font-semibold tracking-[-0.025em] text-neutral-900 truncate px-2">
                    {displayName}
                  </h2>
                  <p className="text-[14px] text-neutral-500">
                    @{profile.username}
                  </p>
                </div>

                {profile.bio && (
                  <p className="text-[14.5px] text-neutral-700 leading-relaxed max-w-[280px] pt-0.5">
                    {profile.bio}
                  </p>
                )}

                {joinedDate && (
                  <p className="text-[12.5px] text-neutral-400">
                    Joined {joinedDate}
                  </p>
                )}
              </div>

              {/* Contextual Relationship Actions */}
              {status === 'self' && (
                <div className="p-3.5 rounded-[20px] ios-tile text-[13.5px] text-neutral-500 text-center">
                  This is your profile.
                </div>
              )}

              {status === 'connected' && (
                <div className="flex items-center gap-2.5">
                  <button
                    id="btn-profile-message"
                    type="button"
                    onClick={handleMessage}
                    className="flex-1 h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.98]"
                  >
                    <MessageSquare className="w-[17px] h-[17px] stroke-[2]" />
                    <span>Message</span>
                  </button>

                  <span className="h-11 px-4 rounded-full bg-emerald-50 text-emerald-700 text-[13.5px] font-medium inline-flex items-center gap-1.5 shrink-0">
                    <UserCheck className="w-4 h-4 stroke-[2]" />
                    <span>Connected</span>
                  </span>
                </div>
              )}

              {status === 'not_connected' &&
                !showConnectModal &&
                profile.allow_connection_requests === false && (
                  <div className="p-3.5 rounded-[20px] ios-tile text-[13.5px] text-neutral-500 text-center">
                    Not accepting connection requests right now.
                  </div>
                )}

              {status === 'not_connected' &&
                !showConnectModal &&
                profile.allow_connection_requests !== false && (
                  <button
                    id="btn-profile-connect"
                    type="button"
                    onClick={() => setShowConnectModal(true)}
                    className="w-full h-11 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.98]"
                  >
                    <UserPlus className="w-[17px] h-[17px] stroke-[2]" />
                    <span>Connect</span>
                  </button>
                )}

              {/* Light Inline "Add a note" Form */}
              {showConnectModal && (
                <form
                  onSubmit={handleSendConnect}
                  className="p-4 rounded-[22px] ios-tile space-y-3"
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[14.5px] font-semibold text-neutral-900">
                      Add a note
                    </span>
                    <span
                      className={`text-[12px] tabular-nums ${
                        connectContext.trim().length > 300
                          ? 'text-[#FF3B30] font-medium'
                          : 'text-neutral-400'
                      }`}
                    >
                      {connectContext.trim().length}/300
                    </span>
                  </div>

                  <textarea
                    id="input-profile-connect-context"
                    value={connectContext}
                    onChange={(e) => {
                      setConnectContext(e.target.value);
                      if (connectError) setConnectError(null);
                    }}
                    placeholder="How do you know each other?"
                    rows={3}
                    maxLength={350}
                    disabled={isConnecting}
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-[16px] bg-black/[0.04] text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-black/[0.14] resize-none leading-relaxed"
                  />

                  {connectError && (
                    <p className="text-[12.5px] text-[#FF3B30] px-0.5">{connectError}</p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowConnectModal(false);
                        setConnectContext('');
                        setConnectError(null);
                      }}
                      disabled={isConnecting}
                      className="flex-1 h-10 rounded-full bg-transparent hover:bg-black/[0.05] text-[14.5px] font-medium text-neutral-600 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      id="btn-submit-profile-connect"
                      type="submit"
                      disabled={
                        isConnecting ||
                        connectContext.trim().length < 3 ||
                        connectContext.trim().length > 300
                      }
                      className="flex-1 h-10 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14.5px] font-semibold transition-colors disabled:bg-black/[0.07] disabled:text-neutral-400 cursor-pointer"
                    >
                      {isConnecting ? 'Sending...' : 'Send Request'}
                    </button>
                  </div>
                </form>
              )}

              {/* Quiet Outgoing Pending Shortcut */}
              {status === 'request_sent' && (
                <div className="p-3.5 rounded-[20px] ios-tile space-y-2.5">
                  {isConfirmingCancel && profile.relationship.pending_request_id ? (
                    <div className="space-y-2.5">
                      <p className="text-[13.5px] text-neutral-700 text-center">
                        Cancel your request to @{profile.username}?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsConfirmingCancel(false)}
                          disabled={isActionInProgress}
                          className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 cursor-pointer"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleCancelRequest(profile.relationship.pending_request_id!)
                          }
                          disabled={isActionInProgress}
                          className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isActionInProgress ? 'Cancelling...' : 'Cancel Request'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[14px] font-medium text-neutral-700">
                          <Clock className="w-4 h-4 text-neutral-400 stroke-[2]" />
                          <span>Request sent</span>
                        </div>
                        {profile.relationship.pending_request_id && (
                          <button
                            type="button"
                            onClick={() => setIsConfirmingCancel(true)}
                            disabled={isActionInProgress}
                            className="h-8 px-3.5 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-[13px] font-medium text-neutral-700 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      {profile.relationship.request_context && (
                        <p className="text-[13.5px] text-neutral-600 bg-black/[0.04] px-3 py-2 rounded-[12px] leading-relaxed">
                          &ldquo;{profile.relationship.request_context}&rdquo;
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Quiet Incoming Request Shortcut */}
              {status === 'request_received' && profile.relationship.pending_request_id && (
                <div className="p-3.5 rounded-[20px] ios-tile space-y-2.5">
                  {isConfirmingDecline ? (
                    <div className="space-y-2.5">
                      <p className="text-[13.5px] text-neutral-700 text-center">
                        Decline @{profile.username}&apos;s request? They&apos;ll see it was declined (no reason shown).
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsConfirmingDecline(false)}
                          disabled={isActionInProgress}
                          className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleDeclineRequest(profile.relationship.pending_request_id!)
                          }
                          disabled={isActionInProgress}
                          className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isActionInProgress ? 'Declining...' : 'Decline'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {profile.relationship.request_context && (
                        <p className="text-[13.5px] text-neutral-700 bg-black/[0.04] px-3 py-2 rounded-[12px] leading-relaxed">
                          &ldquo;{profile.relationship.request_context}&rdquo;
                        </p>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleAcceptRequest(profile.relationship.pending_request_id!)
                          }
                          disabled={isActionInProgress}
                          className="flex-1 h-10 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.98]"
                        >
                          {isActionInProgress ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <Check className="w-4 h-4 stroke-[2.2]" />
                              <span>Accept</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingDecline(true)}
                          disabled={isActionInProgress}
                          className="flex-1 h-10 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-800 text-[14.5px] font-medium transition-colors cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Blocked State (Caller blocked target) */}
              {status === 'blocked' && (
                <div className="px-4 py-3 rounded-[20px] ios-tile flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[14px] text-neutral-700">
                    <Ban className="w-4 h-4 text-[#FF3B30] shrink-0" />
                    <span>Blocked</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleUnblock}
                    disabled={isActionInProgress}
                    className="h-8 px-3.5 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-[13px] font-semibold text-neutral-800 transition-colors cursor-pointer shrink-0"
                  >
                    Unblock
                  </button>
                </div>
              )}

              {/* Viewer Blocked State */}
              {status === 'viewer_blocked' && (
                <div className="p-3.5 rounded-[20px] ios-tile text-neutral-500 text-[13.5px] flex items-center justify-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-neutral-400 shrink-0" />
                  <span>This profile is not available.</span>
                </div>
              )}

              {/* Streaks Section (Only shown when Connected) */}
              {status === 'connected' && (
                <div
                  id="other-profile-streaks-card"
                  className="p-4 rounded-[22px] ios-tile space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold text-neutral-500 uppercase tracking-[0.04em]">
                      Streaks
                    </h3>

                    {availableStreakTypes.length > 0 && !showStartStreakPicker && (
                      <button
                        type="button"
                        onClick={() => setShowStartStreakPicker(true)}
                        className="inline-flex items-center gap-1 text-[13px] text-[#007AFF] font-medium hover:opacity-80 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
                        <span>Start</span>
                      </button>
                    )}
                  </div>

                  {showStartStreakPicker && (
                    <div className="p-3 rounded-[16px] bg-black/[0.03] space-y-2">
                      <div className="flex items-center justify-between text-[12.5px] text-neutral-600 font-medium">
                        <span>Choose a streak</span>
                        <button
                          type="button"
                          onClick={() => setShowStartStreakPicker(false)}
                          className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {availableStreakTypes.map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => handleStartStreak(type)}
                            disabled={isStartingStreak}
                            className="flex flex-col items-center gap-1 p-2.5 rounded-[14px] bg-white ring-[0.5px] ring-black/[0.08] hover:bg-neutral-50 text-neutral-800 transition-colors cursor-pointer"
                          >
                            {getStreakTypeIcon(type, 'w-4 h-4 text-neutral-700')}
                            <span className="text-[12px] font-medium">
                              {formatStreakType(type)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {isLoadingStreaks ? (
                    <div className="py-3 text-center text-[13px] text-neutral-400">
                      Loading streaks...
                    </div>
                  ) : activeOrDormantStreaks.length === 0 && endedStreaks.length === 0 ? (
                    <div className="py-2 text-center text-neutral-400 text-[13px]">
                      No streaks with {displayName} yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeOrDormantStreaks.map((s) => {
                        const isDormant = s.state === 'dormant';
                        return (
                          <div
                            key={s.id}
                            className="p-3 rounded-[16px] bg-black/[0.03] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-[10px] bg-white ring-[0.5px] ring-black/[0.08] flex items-center justify-center text-neutral-700 shrink-0">
                                {getStreakTypeIcon(s.type, 'w-4 h-4')}
                              </div>
                              <div>
                                <div className="text-[14px] font-semibold text-neutral-900">
                                  {formatStreakType(s.type)}
                                </div>
                                <div className="text-[12px] text-neutral-500 tabular-nums">
                                  {formatStreakDays(s.progress_count)}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[12px] font-medium px-2.5 py-0.5 rounded-full ${
                                isDormant
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {isDormant ? 'Dormant' : 'Active'}
                            </span>
                          </div>
                        );
                      })}

                      {endedStreaks.length > 0 && (
                        <div className="pt-0.5 space-y-1.5">
                          <button
                            id="btn-toggle-ended-streaks"
                            type="button"
                            onClick={() => setShowEndedStreaks((prev) => !prev)}
                            className="w-full px-3 py-2 rounded-[14px] hover:bg-black/[0.03] flex items-center justify-between text-[13px] font-medium text-neutral-500 transition-colors cursor-pointer"
                          >
                            <span>Past streaks ({endedStreaks.length})</span>
                            <ChevronDown
                              className={`w-4 h-4 text-neutral-400 transition-transform duration-150 ${
                                showEndedStreaks ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {showEndedStreaks && (
                            <div className="space-y-1.5">
                              {endedStreaks.map((s) => (
                                <div
                                  key={s.id}
                                  className="px-3 py-2 rounded-[14px] bg-black/[0.025] flex items-center justify-between gap-2 text-neutral-500 text-[12.5px]"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {getStreakTypeIcon(s.type, 'w-3.5 h-3.5 text-neutral-400')}
                                    <span className="truncate">
                                      {formatStreakType(s.type)} · {formatStreakDays(s.progress_count)}
                                    </span>
                                  </div>
                                  <span className="text-[11.5px] text-neutral-400 shrink-0">
                                    Ended
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Disconnect & Block Actions (No dev-mode footer) */}
              {status !== 'self' && status !== 'viewer_blocked' && (
                <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
                  {status === 'connected' && (
                    <>
                      {isConfirmingUnfriend ? (
                        <div className="p-3.5 space-y-2.5">
                          <p className="text-[13.5px] text-neutral-700 text-center">
                            Disconnect from {displayName}?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setIsConfirmingUnfriend(false)}
                              disabled={isActionInProgress}
                              className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleUnfriend}
                              disabled={isActionInProgress}
                              className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Disconnect
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsConfirmingUnfriend(true)}
                          className="w-full h-12 px-4 flex items-center gap-3 text-[15px] font-medium text-neutral-800 hover:bg-black/[0.02] transition-colors cursor-pointer text-left"
                        >
                          <Trash2 className="w-[17px] h-[17px] text-neutral-500 stroke-[2]" />
                          <span>Disconnect</span>
                        </button>
                      )}
                    </>
                  )}

                  {status !== 'blocked' && (
                    <>
                      {isConfirmingBlock ? (
                        <div className="p-3.5 space-y-2.5">
                          <p className="text-[13.5px] text-neutral-700 text-center">
                            Block @{profile.username}? They won&apos;t be able to message, find, or send requests to you.
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setIsConfirmingBlock(false)}
                              disabled={isActionInProgress}
                              className="flex-1 h-9 rounded-full bg-transparent hover:bg-black/[0.05] text-[13.5px] font-medium text-neutral-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleBlock}
                              disabled={isActionInProgress}
                              className="flex-1 h-9 rounded-full bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Block
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsConfirmingBlock(true)}
                          className="w-full h-12 px-4 flex items-center gap-3 text-[15px] font-medium text-[#FF3B30] hover:bg-rose-50/60 transition-colors cursor-pointer text-left"
                        >
                          <Ban className="w-[17px] h-[17px] stroke-[2]" />
                          <span>Block @{profile.username}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {showAvatarLightbox && profile?.avatar_url && (
        <AvatarLightbox
          src={profile.avatar_url}
          alt={displayName}
          onClose={() => setShowAvatarLightbox(false)}
        />
      )}
    </div>
  );
};
