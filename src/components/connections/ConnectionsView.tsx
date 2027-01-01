import { useState, useEffect, useCallback, useRef, type TouchEvent } from 'react';
import {
  ChevronLeft,
  Loader2,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  TchatConnection,
  TchatConnectionRequest,
  TchatBlock,
  ConnectionsActiveTab,
} from '../../domains/connections/types';
import {
  getConnections,
  getIncomingRequests,
  getSentRequests,
  getBlockedUsers,
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  ignoreConnectionRequest,
  cancelConnectionRequest,
  unfriendUser,
  blockUser,
  unblockUser,
  syncIncomingRequestsSeen,
  updateSentRequestNote,
} from '../../domains/connections/connectionsService';
import { ConnectionsList } from './ConnectionsList';
import { IncomingRequestsList } from './IncomingRequestsList';
import { SentRequestsList } from './SentRequestsList';
import { FindPeople } from './FindPeople';
import { BlockedUsersList } from './BlockedUsersList';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';

interface ConnectionsViewProps {
  currentUserId: string;
  onBackToHome: () => void;
  initialTab?: ConnectionsActiveTab;
  onOpenConversation?: (targetUserId: string, partnerProfile?: any) => void;
  onIncomingSeen?: () => void;
}

export function ConnectionsView({
  currentUserId,
  onBackToHome,
  initialTab = 'connections',
  onOpenConversation,
  onIncomingSeen,
}: ConnectionsViewProps) {
  const [activeTab, setActiveTab] = useState<ConnectionsActiveTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [connections, setConnections] = useState<TchatConnection[]>([]);
  const [incoming, setIncoming] = useState<TchatConnectionRequest[]>([]);
  const [sent, setSent] = useState<TchatConnectionRequest[]>([]);
  const [blocks, setBlocks] = useState<TchatBlock[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isSendingRequest, setIsSendingRequest] = useState<boolean>(false);
  const [isSchemaPending, setIsSchemaPending] = useState<boolean>(false);
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pullDistance, setPullDistance] = useState<number>(0);
  const [dismissedDeclinedIds, setDismissedDeclinedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`tchat_dismissed_declined_requests_${currentUserId}`);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((id): id is string => typeof id === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didTriggerHapticRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`tchat_dismissed_declined_requests_${currentUserId}`);
      if (!raw) {
        setDismissedDeclinedIds(new Set());
        return;
      }
      const parsed = JSON.parse(raw);
      setDismissedDeclinedIds(
        Array.isArray(parsed) ? new Set(parsed.filter((id): id is string => typeof id === 'string')) : new Set()
      );
    } catch {
      setDismissedDeclinedIds(new Set());
    }
  }, [currentUserId]);

  const handleDismissDeclined = useCallback(
    (requestId: string) => {
      setDismissedDeclinedIds((prev) => {
        const next = new Set(prev);
        next.add(requestId);
        try {
          localStorage.setItem(
            `tchat_dismissed_declined_requests_${currentUserId}`,
            JSON.stringify(Array.from(next))
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [currentUserId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const [connRes, inRes, sentRes, blockRes] = await Promise.all([
        getConnections(currentUserId),
        getIncomingRequests(currentUserId),
        getSentRequests(currentUserId),
        getBlockedUsers(currentUserId),
      ]);

      if (connRes.isSchemaPending || inRes.isSchemaPending || sentRes.isSchemaPending || blockRes.isSchemaPending) {
        setIsSchemaPending(true);
      } else {
        setIsSchemaPending(false);
      }

      setConnections(connRes.data || []);
      setIncoming(inRes.data || []);
      setSent(sentRes.data || []);
      setBlocks(blockRes.data || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error loading connections data.';
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeTab === 'incoming' && !isLoading && incoming.length > 0) {
      const unseenIds = incoming.filter((r) => !r.recipient_seen_at).map((r) => r.id);
      if (unseenIds.length > 0) {
        syncIncomingRequestsSeen(currentUserId, unseenIds).then(() => {
          onIncomingSeen?.();
        });
      } else {
        onIncomingSeen?.();
      }
    }
  }, [activeTab, isLoading, incoming, currentUserId, onIncomingSeen]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    loadData();
  }, [loadData]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (isRefreshing) return;
    const container = scrollContainerRef.current;
    if (container && container.scrollTop <= 0 && e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
      didTriggerHapticRef.current = false;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || isRefreshing) return;
    const container = scrollContainerRef.current;
    if (container && container.scrollTop > 0) {
      touchStartYRef.current = null;
      setPullDistance(0);
      return;
    }
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY <= 0) {
      setPullDistance(0);
      return;
    }
    const dampened = Math.min(68, deltaY * 0.45);
    setPullDistance(dampened);
    if (dampened >= 52 && !didTriggerHapticRef.current) {
      didTriggerHapticRef.current = true;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(18);
        }
      } catch {
        // Ignore browsers that block vibration
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullDistance >= 52 && !isRefreshing) {
      setPullDistance(0);
      handleRefresh();
    } else {
      setPullDistance(0);
    }
    didTriggerHapticRef.current = false;
  };

  // 1. Send Request
  const handleSendRequest = async (recipientId: string, context: string) => {
    setIsSendingRequest(true);
    setStatusMessage(null);
    try {
      const res = await sendConnectionRequest(recipientId, context, currentUserId);
      if (!res.success) {
        throw new Error(res.error || 'Failed to send request.');
      }
      setStatusMessage({ type: 'success', text: 'Connection request sent.' });
      await loadData();
    } finally {
      setIsSendingRequest(false);
    }
  };

  // 2. Accept Incoming Request
  const handleAcceptRequest = async (requestId: string, senderId?: string) => {
    setStatusMessage(null);
    const res = await acceptConnectionRequest(requestId, currentUserId, senderId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to accept request.');
    }
    setStatusMessage({ type: 'success', text: 'Connection established.' });
    await loadData();
  };

  // 3. Decline Request
  const handleDeclineRequest = async (requestId: string, senderId?: string) => {
    setStatusMessage(null);
    const res = await declineConnectionRequest(requestId, currentUserId, senderId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to decline request.');
    }
    setStatusMessage({ type: 'success', text: "Request declined. They'll see it was declined." });
    await loadData();
  };

  // 4. Ignore Request
  const handleIgnoreRequest = async (requestId: string) => {
    setStatusMessage(null);
    const res = await ignoreConnectionRequest(requestId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to ignore request.');
    }
    setStatusMessage({ type: 'success', text: 'Request ignored quietly.' });
    await loadData();
  };

  // 5. Cancel Sent Request
  const handleCancelSentRequest = async (requestId: string, recipientId: string) => {
    setStatusMessage(null);
    const res = await cancelConnectionRequest(requestId, recipientId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to cancel request.');
    }
    setStatusMessage({ type: 'success', text: 'Request cancelled.' });
    await loadData();
  };

  // 5b. Edit Sent Request Note
  const handleEditSentNote = async (requestId: string, newContext: string) => {
    setStatusMessage(null);
    const res = await updateSentRequestNote(requestId, newContext);
    if (!res.success) {
      throw new Error(res.error || 'Failed to update note.');
    }
    setSent((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              context: res.request?.context || newContext,
              updated_at: res.request?.updated_at || new Date().toISOString(),
            }
          : r
      )
    );
    setStatusMessage({ type: 'success', text: 'Note updated.' });
  };

  // 6. Unfriend User
  const handleUnfriend = async (targetUserId: string) => {
    setStatusMessage(null);
    const res = await unfriendUser(targetUserId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to unfriend user.');
    }
    setStatusMessage({ type: 'success', text: 'Connection removed.' });
    await loadData();
  };

  // 7. Block User
  const handleBlock = async (targetUserId: string) => {
    setStatusMessage(null);
    const res = await blockUser(targetUserId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to block user.');
    }
    setStatusMessage({ type: 'success', text: 'User blocked.' });
    await loadData();
  };

  // 8. Unblock User
  const handleUnblock = async (targetUserId: string) => {
    setStatusMessage(null);
    const res = await unblockUser(targetUserId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to unblock user.');
    }
    setStatusMessage({ type: 'success', text: 'User unblocked.' });
    await loadData();
  };

  const visibleSent = sent.filter(
    (r) => r.status !== 'declined' || !dismissedDeclinedIds.has(r.id)
  );
  const incomingCount = incoming.length;
  const sentCount = visibleSent.length;

  const isRequestsMode = initialTab === 'incoming' || initialTab === 'sent';
  const isBlockedMode = initialTab === 'blocked';
  const isFindMode = initialTab === 'find';

  const headerTitle = isRequestsMode
    ? 'Requests'
    : isBlockedMode
    ? 'Blocked'
    : isFindMode
    ? 'Find People'
    : 'Connections';

  return (
    <div
      id="connections-view"
      className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F2F2F5] text-neutral-900 relative"
    >
      {/* Clean iOS Floating Header */}
      <header className="px-4 pt-3 pb-2.5 flex items-center justify-between shrink-0">
        <button
          id="btn-connections-back"
          type="button"
          onClick={onBackToHome}
          aria-label="Go back"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          {headerTitle}
        </h1>

        <div className="w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Calm unavailable banner if connections data cannot be loaded yet */}
      {isSchemaPending && (
        <div className="mx-4 mt-2 px-3.5 py-3 rounded-[18px] bg-amber-50 border border-amber-200/80 text-[13px] text-amber-900 flex items-center justify-between gap-3 shrink-0">
          <span>Connections are temporarily unavailable.</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white hover:bg-amber-100/60 border border-amber-200/80 text-[12.5px] font-semibold text-amber-900 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Quiet Status Toast */}
      {statusMessage && (
        <div
          className={`mx-4 mt-2 px-3.5 py-2.5 rounded-[16px] flex items-center gap-2 text-[13px] font-medium shrink-0 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200/80 text-emerald-800'
              : 'bg-rose-50 border border-rose-200/80 text-rose-700'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Native iOS Segmented Control when viewing Requests (Incoming | Sent) */}
      {isRequestsMode && (
        <div className="px-4 pt-2 pb-1 shrink-0">
          <div className="grid grid-cols-2 p-[3px] rounded-full bg-black/[0.06]">
            <button
              id="tab-incoming"
              type="button"
              onClick={() => setActiveTab('incoming')}
              className={`flex items-center justify-center gap-1.5 h-[34px] rounded-full text-[13px] font-semibold transition-all duration-150 cursor-pointer ${
                activeTab === 'incoming'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <span>Incoming</span>
              {incomingCount > 0 && (
                <span className="text-[12px] font-medium text-neutral-400 tabular-nums">
                  {incomingCount}
                </span>
              )}
            </button>

            <button
              id="tab-sent"
              type="button"
              onClick={() => setActiveTab('sent')}
              className={`flex items-center justify-center gap-1.5 h-[34px] rounded-full text-[13px] font-semibold transition-all duration-150 cursor-pointer ${
                activeTab === 'sent'
                  ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <span>Sent</span>
              {sentCount > 0 && (
                <span className="text-[12px] font-medium text-neutral-400 tabular-nums">
                  {sentCount}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area with quiet in-place pull-to-refresh */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className="flex-1 overflow-y-auto overscroll-y-contain px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))]"
      >
        {(pullDistance > 0 || isRefreshing) && (
          <div
            aria-live="polite"
            className="flex items-center justify-center overflow-hidden transition-all duration-150"
            style={{ height: isRefreshing ? 44 : Math.round(pullDistance) }}
          >
            <div className="w-8 h-8 rounded-full ios-glass flex items-center justify-center text-neutral-600">
              <Loader2
                className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-neutral-900' : ''}`}
                style={
                  isRefreshing
                    ? undefined
                    : {
                        transform: `rotate(${Math.round(pullDistance * 4.5)}deg)`,
                        opacity: Math.min(1, pullDistance / 42),
                      }
                }
              />
            </div>
          </div>
        )}
        {activeTab === 'connections' && (
          <ConnectionsList
            connections={connections}
            onUnfriend={handleUnfriend}
            onBlock={handleBlock}
            isLoading={isLoading}
            onOpenConversation={onOpenConversation}
            onOpenProfile={setViewingProfileUserId}
          />
        )}

        {activeTab === 'incoming' && (
          <IncomingRequestsList
            requests={incoming}
            onAccept={handleAcceptRequest}
            onDecline={handleDeclineRequest}
            onIgnore={handleIgnoreRequest}
            isLoading={isLoading}
            onOpenProfile={setViewingProfileUserId}
          />
        )}

        {activeTab === 'find' && (
          <FindPeople
            currentUserId={currentUserId}
            onSendRequest={handleSendRequest}
            isSendingRequest={isSendingRequest}
            onOpenProfile={setViewingProfileUserId}
          />
        )}

        {activeTab === 'sent' && (
          <SentRequestsList
            requests={visibleSent}
            onCancel={handleCancelSentRequest}
            onEditNote={handleEditSentNote}
            onDismissDeclined={handleDismissDeclined}
            isLoading={isLoading}
            onOpenProfile={setViewingProfileUserId}
          />
        )}

        {activeTab === 'blocked' && (
          <BlockedUsersList
            blocks={blocks}
            onUnblock={handleUnblock}
            isLoading={isLoading}
          />
        )}
      </div>

      {/* Other User Profile Modal */}
      <OtherUserProfileModal
        targetUserId={viewingProfileUserId}
        currentUserId={currentUserId}
        isOpen={Boolean(viewingProfileUserId)}
        onClose={() => setViewingProfileUserId(null)}
        onOpenConversation={onOpenConversation}
        onRelationshipChange={loadData}
      />
    </div>
  );
}
