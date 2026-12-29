import { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  RotateCw,
  Database,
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
}

export function ConnectionsView({
  currentUserId,
  onBackToHome,
  initialTab = 'connections',
  onOpenConversation,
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

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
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
    setStatusMessage({ type: 'success', text: 'Request declined.' });
    await loadData();
  };

  // 4. Ignore Request
  const handleIgnoreRequest = async (requestId: string) => {
    setStatusMessage(null);
    const res = await ignoreConnectionRequest(requestId, currentUserId);
    if (!res.success) {
      throw new Error(res.error || 'Failed to ignore request.');
    }
    setStatusMessage({ type: 'success', text: 'Request ignored.' });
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

  const incomingCount = incoming.length;
  const sentCount = sent.length;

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

        <button
          id="btn-refresh-connections"
          type="button"
          onClick={handleRefresh}
          disabled={isLoading || isRefreshing}
          aria-label={`Refresh ${headerTitle.toLowerCase()}`}
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-700 transition-transform duration-[120ms] cursor-pointer active:scale-95 disabled:opacity-50"
        >
          <RotateCw className={`w-[17px] h-[17px] stroke-[2] ${isRefreshing ? 'animate-spin text-neutral-900' : ''}`} />
        </button>
      </header>

      {/* Database Schema Notification if tables need remote execution */}
      {isSchemaPending && (
        <div className="mx-4 mt-2 p-3.5 rounded-[18px] bg-amber-50 border border-amber-200/80 text-xs text-amber-950 space-y-1.5 shrink-0">
          <div className="flex items-center gap-2 font-medium text-amber-800">
            <Database className="w-4 h-4 shrink-0" />
            <span>Remote Database Migration Ready</span>
          </div>
          <p className="text-[11px] text-amber-900/80 leading-relaxed">
            The SQL migration for Connections, Requests, and Blocks is generated at:
          </p>
          <code className="block p-1.5 rounded-lg bg-white/80 font-mono text-[10px] text-amber-900 break-all border border-amber-200">
            supabase/migrations/20260913010000_create_tchat_connections_and_blocks.sql
          </code>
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
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3B30] text-white font-semibold text-[11px] flex items-center justify-center tabular-nums">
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

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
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
            requests={sent}
            onCancel={handleCancelSentRequest}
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
