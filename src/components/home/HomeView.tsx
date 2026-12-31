import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { User } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { TchatProfile, TchatAccount } from '../../domains/identity/types';
import { TchatConversation } from '../../domains/conversations/types';
import { TchatConnection, ConnectionsActiveTab } from '../../domains/connections/types';
import { UserActiveGroupItem } from '../../domains/groups/types';
import { TodayConversationsList } from '../conversations/TodayConversationsList';
import { ActivePresenceStrip } from './ActivePresenceStrip';
import { ActiveContactActionModal } from './ActiveContactActionModal';
import { CallRequestModal } from '../conversations/calls/CallRequestModal';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import {
  subscribeToActivePresences,
  subscribeToSignals,
  getActiveSignalForContact,
  filterMutualActiveConnections,
} from '../../domains/presence/presenceService';
import { TchatPresenceUser, SignalsState } from '../../domains/presence/types';
import { getConnections } from '../../domains/connections/connectionsService';
import { getOrCreateConversation } from '../../domains/conversations/conversationsService';

const PULL_THRESHOLD = 58;

function formatTodayLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export interface HomeViewProps {
  user: User;
  profile: TchatProfile;
  account: TchatAccount | null;
  onSignOut?: () => void;
  isSigningOut?: boolean;
  onOpenConnections?: (tab?: ConnectionsActiveTab) => void;
  onNewChat?: () => void;
  onFindPeople?: () => void;
  incomingRequestsCount?: number;
  connectionsCount?: number;
  connections?: TchatConnection[];
  conversations?: TchatConversation[];
  isLoadingConversations?: boolean;
  onRefreshConversations?: () => Promise<void> | void;
  onSelectConversation?: (conversation: TchatConversation) => void;
  onCreateGroup?: () => void;
  activeGroups?: UserActiveGroupItem[];
  isLoadingActiveGroups?: boolean;
  onSelectGroup?: (groupId: string) => void;
  onFindGroups?: () => void;
  onOpenHistoryDrawer?: (tab: 'chats' | 'archive') => void;
}

export function HomeView({
  user,
  profile,
  onOpenConnections,
  onNewChat,
  connections,
  conversations = [],
  isLoadingConversations = false,
  onRefreshConversations,
  onSelectConversation,
  onOpenHistoryDrawer,
}: HomeViewProps) {
  // Keep Today date label accurate if app stays open past midnight
  const [todayFormatted, setTodayFormatted] = useState<string>(() => formatTodayLabel());
  useEffect(() => {
    const syncDate = () => {
      const next = formatTodayLabel();
      setTodayFormatted((prev) => (prev === next ? prev : next));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncDate();
    };
    const interval = window.setInterval(syncDate, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Quiet pull-to-refresh matching Groups & Feed
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const hapticFiredRef = useRef(false);
  const [pullOffset, setPullOffset] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [streaksRefreshNonce, setStreaksRefreshNonce] = useState(0);

  // Presence & Signals State (Genuine Realtime, zero persistence)
  const [rawActiveUsers, setRawActiveUsers] = useState<TchatPresenceUser[]>([]);
  const [signalsState, setSignalsState] = useState<SignalsState>({ incoming: {}, outgoing: {} });
  const [fallbackConnectionIds, setFallbackConnectionIds] = useState<Set<string>>(new Set());
  const [selectedActiveContact, setSelectedActiveContact] = useState<TchatPresenceUser | null>(null);

  // Action Modals triggered by presence sheet
  const [callingConversationId, setCallingConversationId] = useState<string | null>(null);
  const [callingPartnerName, setCallingPartnerName] = useState<string>('');
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  // Subscribe to active presence & transient Signals (tracking lifecycle lives globally in AppShell)
  useEffect(() => {
    if (!user || !profile) return;

    const unsubPresence = subscribeToActivePresences((users) => {
      setRawActiveUsers(users);
    });
    const unsubSignals = subscribeToSignals((next) => {
      setSignalsState(next);
    });

    return () => {
      unsubPresence();
      unsubSignals();
    };
  }, [user, profile]);

  // Only fetch connections locally if AppShell didn't supply them
  const refreshConnectionsFallback = useCallback(async () => {
    if (!user || connections !== undefined) return;
    try {
      const res = await getConnections(user.id);
      if (res.data) {
        const ids = new Set<string>();
        for (const conn of res.data) {
          if (conn.other_user?.id) {
            ids.add(conn.other_user.id);
          }
        }
        setFallbackConnectionIds(ids);
      }
    } catch {
      // Gracefully ignore
    }
  }, [user, connections]);

  useEffect(() => {
    refreshConnectionsFallback();
  }, [refreshConnectionsFallback]);

  const connectionIds = useMemo(() => {
    if (connections === undefined) return fallbackConnectionIds;
    const ids = new Set<string>();
    for (const conn of connections) {
      if (conn.other_user?.id) {
        ids.add(conn.other_user.id);
      }
    }
    return ids;
  }, [connections, fallbackConnectionIds]);

  // Derive genuine mutual active connections (strictly filtered)
  const activeMutualConnections = useMemo(() => {
    return filterMutualActiveConnections(rawActiveUsers, connectionIds, user.id);
  }, [rawActiveUsers, connectionIds, user.id]);

  // Pull-to-refresh touch handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing) return;
    const el = scrollRef.current;
    if (!el || el.scrollTop > 0) return;
    touchStartYRef.current = e.touches[0].clientY;
    hapticFiredRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || isRefreshing) return;
    const el = scrollRef.current;
    if (el && el.scrollTop > 0) {
      touchStartYRef.current = null;
      setPullOffset(0);
      return;
    }
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy <= 0) {
      setPullOffset(0);
      return;
    }
    const damped = Math.min(72, dy * 0.45);
    setPullOffset(damped);
    if (damped >= PULL_THRESHOLD && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      try {
        navigator.vibrate?.(18);
      } catch {
        // Ignore on unsupported devices
      }
    }
  };

  const handleTouchEnd = async () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullOffset >= PULL_THRESHOLD && !isRefreshing) {
      setIsRefreshing(true);
      setPullOffset(40);
      try {
        await Promise.all([
          onRefreshConversations?.(),
          refreshConnectionsFallback(),
        ]);
        setStreaksRefreshNonce((n) => n + 1);
      } finally {
        setIsRefreshing(false);
        setPullOffset(0);
      }
    } else {
      setPullOffset(0);
    }
  };

  // Handlers for active contact actions
  const handleOpenMessageForContact = async (contact: TchatPresenceUser) => {
    const existing = conversations.find(
      (c) => c.other_participant?.id === contact.userId
    );
    if (existing && onSelectConversation) {
      onSelectConversation(existing);
      return;
    }

    try {
      const res = await getOrCreateConversation(contact.userId);
      if (res.data && onSelectConversation) {
        onSelectConversation(res.data);
      }
    } catch (err) {
      console.error('Failed to open conversation with contact:', err);
    }
  };

  const handleInitiateCallForContact = async (contact: TchatPresenceUser) => {
    try {
      let convId: string | null = null;
      const existing = conversations.find(
        (c) => c.other_participant?.id === contact.userId
      );
      if (existing) {
        convId = existing.id;
      } else {
        const res = await getOrCreateConversation(contact.userId);
        if (res.data) convId = res.data.id;
      }

      if (convId) {
        setCallingConversationId(convId);
        setCallingPartnerName(contact.displayName || contact.username);
      }
    } catch (err) {
      console.error('Failed to prepare call:', err);
    }
  };

  return (
    <div
      ref={scrollRef}
      id="home-authenticated-view"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="flex-1 overflow-y-auto overscroll-y-contain bg-[#F2F2F5] text-neutral-900 px-4 pt-2 pb-32 space-y-5"
    >
      {/* Quiet Pull-to-Refresh Spinner */}
      {(pullOffset > 6 || isRefreshing) && (
        <div
          className="flex items-center justify-center overflow-hidden transition-[height] duration-150 -mb-2"
          style={{ height: `${isRefreshing ? 36 : Math.min(44, pullOffset)}px` }}
          aria-hidden="true"
        >
          <Loader2
            className={`w-4 h-4 text-neutral-400 ${
              isRefreshing || pullOffset >= PULL_THRESHOLD ? 'animate-spin' : ''
            }`}
          />
        </div>
      )}

      {/* 1. Today Day Header */}
      <header className="space-y-0.5 px-0.5">
        <span className="block text-[13px] font-medium text-neutral-500">
          {todayFormatted}
        </span>
        <h1 className="text-[30px] font-semibold tracking-tight text-neutral-900 leading-tight">
          Today
        </h1>
      </header>

      {/* 2. Genuine Active Presence Strip (Only when mutual connections are online) */}
      <ActivePresenceStrip
        activeUsers={activeMutualConnections}
        onSelectUser={(u) => setSelectedActiveContact(u)}
        signalsState={signalsState}
        connectionIds={connectionIds}
      />

      {/* 3. Today's Conversations (Primary Living Social Activity) */}
      <TodayConversationsList
        conversations={conversations}
        isLoading={isLoadingConversations}
        onSelectConversation={(conv) => onSelectConversation?.(conv)}
        onOpenConnections={() => onOpenConnections?.('connections')}
        onNewChat={onNewChat}
        currentUserId={user.id}
        refreshNonce={streaksRefreshNonce}
        onOpenHistoryModal={
          onOpenHistoryDrawer ? () => onOpenHistoryDrawer('chats') : undefined
        }
        onOpenArchiveModal={
          onOpenHistoryDrawer ? () => onOpenHistoryDrawer('archive') : undefined
        }
      />

      {/* Active Contact Contextual Action Modal */}
      <ActiveContactActionModal
        contact={selectedActiveContact}
        isOpen={selectedActiveContact !== null}
        onClose={() => setSelectedActiveContact(null)}
        onOpenMessage={handleOpenMessageForContact}
        onInitiateCall={handleInitiateCallForContact}
        onViewProfile={(targetUserId) => setViewingProfileUserId(targetUserId)}
        activeSignal={
          selectedActiveContact
            ? getActiveSignalForContact(
                selectedActiveContact.userId,
                signalsState,
                connectionIds
              )
            : null
        }
      />

      {/* Contextual Call Request Modal */}
      {callingConversationId && (
        <CallRequestModal
          conversationId={callingConversationId}
          partnerName={callingPartnerName}
          isOpen={true}
          onClose={() => {
            setCallingConversationId(null);
            setCallingPartnerName('');
          }}
          onCallRequested={() => {
            setCallingConversationId(null);
            setCallingPartnerName('');
          }}
        />
      )}

      {/* Other User Profile Modal */}
      {viewingProfileUserId && (
        <OtherUserProfileModal
          isOpen={true}
          targetUserId={viewingProfileUserId}
          currentUserId={user.id}
          onClose={() => setViewingProfileUserId(null)}
          onOpenConversation={async (targetUserId, partnerProfile) => {
            setViewingProfileUserId(null);
            try {
              const res = await getOrCreateConversation(targetUserId);
              if (res.data) {
                const conv = res.data;
                if (partnerProfile && !conv.other_participant) {
                  conv.other_participant = {
                    id: partnerProfile.id,
                    username: partnerProfile.username,
                    display_name: partnerProfile.display_name,
                    avatar_url: partnerProfile.avatar_url,
                  };
                }
                onSelectConversation?.(conv);
              }
            } catch (err) {
              console.error('Failed to open conversation from profile:', err);
            }
          }}
        />
      )}
    </div>
  );
}
