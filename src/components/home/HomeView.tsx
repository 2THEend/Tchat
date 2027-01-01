import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { User } from '@supabase/supabase-js';
import { Loader2, Users, ChevronRight } from 'lucide-react';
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
import {
  getManualUnreadIds,
  subscribeManualUnread,
} from '../../domains/conversations/unreadMarks';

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

function formatGroupTimeLeft(expiresAt: string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Ending';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (totalHours >= 24) return `${Math.floor(totalHours / 24)}d left`;
  if (totalHours >= 1) return `${totalHours}h left`;
  return `${Math.max(1, Math.floor(diffMs / (1000 * 60)))}m left`;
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
  onCreateGroup,
  activeGroups = [],
  isLoadingActiveGroups = false,
  onSelectGroup,
  onFindGroups,
  onOpenHistoryDrawer,
}: HomeViewProps) {
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [manualUnreadIds, setManualUnreadIds] = useState<Set<string>>(() =>
    getManualUnreadIds(user?.id)
  );

  useEffect(() => {
    setManualUnreadIds(getManualUnreadIds(user?.id));
    return subscribeManualUnread(() => {
      setManualUnreadIds(getManualUnreadIds(user?.id));
    });
  }, [user?.id]);

  const hasAnyUnread = useMemo(
    () =>
      conversations.some(
        (c) =>
          !c.is_archived &&
          (Number(c.unread_count || 0) > 0 || manualUnreadIds.has(c.id))
      ),
    [conversations, manualUnreadIds]
  );

  const currentActiveGroups = useMemo(() => {
    const now = Date.now();
    return activeGroups.filter(
      (item) =>
        item.group.lifecycle_status === 'active' &&
        new Date(item.group.expires_at).getTime() > now
    );
  }, [activeGroups]);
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

      {/* 3. Quick Inbox Filters (All / Unread / Groups) */}
      <div
        role="tablist"
        aria-label="Inbox filter"
        className="flex items-center gap-1.5 px-0.5"
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'unread', label: 'Unread' },
            { id: 'groups', label: 'Groups' },
          ] as const
        ).map((tab) => {
          const isSelected = inboxFilter === tab.id;
          return (
            <button
              key={tab.id}
              id={`btn-home-filter-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setInboxFilter(tab.id)}
              className={`h-8 px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                isSelected
                  ? 'bg-neutral-900 text-white shadow-[0_1px_4px_rgba(0,0,0,0.12)]'
                  : 'bg-white/80 hover:bg-white text-neutral-600 ring-[0.5px] ring-black/[0.06]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'unread' && hasAnyUnread && (
                <span
                  aria-label="Has unread"
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSelected ? 'bg-[#60A5FA]' : 'bg-[#007AFF]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 4. Filtered Inbox Content */}
      {inboxFilter === 'groups' ? (
        <div id="home-groups-filter-section" className="space-y-2.5">
          {currentActiveGroups.length > 0 && (
            <div className="px-1 text-[12px] font-medium text-neutral-500">
              Active groups
            </div>
          )}

          {isLoadingActiveGroups ? (
            <div className="p-8 rounded-3xl ios-tile flex items-center justify-center">
              <div className="w-4 h-4 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
            </div>
          ) : currentActiveGroups.length === 0 ? (
            <div className="p-7 rounded-3xl ios-tile space-y-3.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-black/[0.04] flex items-center justify-center mx-auto text-neutral-500">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-[16px] text-neutral-900 font-semibold tracking-tight">
                  No active groups
                </p>
                <p className="text-[13px] text-neutral-500 max-w-xs mx-auto leading-relaxed">
                  Temporary groups you join or start appear here.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                {onCreateGroup && (
                  <button
                    type="button"
                    onClick={onCreateGroup}
                    className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold transition-colors cursor-pointer active:scale-95"
                  >
                    Create group
                  </button>
                )}
                {onFindGroups && (
                  <button
                    type="button"
                    onClick={onFindGroups}
                    className="h-10 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200/80 text-neutral-700 text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Browse groups
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-3xl ios-tile divide-y divide-black/[0.06] overflow-hidden">
              {currentActiveGroups.map((item) => (
                <button
                  key={item.group.id}
                  type="button"
                  onClick={() => onSelectGroup?.(item.group.id)}
                  className="w-full px-3.5 py-3 bg-white hover:bg-neutral-50 active:bg-neutral-100/80 flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-xl bg-neutral-200/80 border border-black/[0.05] overflow-hidden flex items-center justify-center text-neutral-600 shrink-0">
                    {item.group.cover_url ? (
                      <img
                        src={item.group.cover_url}
                        alt={item.group.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users className="w-5 h-5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-neutral-900 truncate">
                        {item.group.name}
                      </span>
                      <span className="text-[12px] text-neutral-400 tabular-nums shrink-0">
                        {formatGroupTimeLeft(item.group.expires_at)}
                      </span>
                    </div>
                    <p className="text-[13px] text-neutral-500 truncate mt-0.5">
                      {item.group.reason ||
                        (item.group.lifetime === '1_day'
                          ? '1d group'
                          : item.group.lifetime === '3_days'
                          ? '3d group'
                          : '1w group')}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-300 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <TodayConversationsList
          conversations={conversations}
          isLoading={isLoadingConversations}
          onSelectConversation={(conv) => onSelectConversation?.(conv)}
          onOpenConnections={() => onOpenConnections?.('connections')}
          onNewChat={onNewChat}
          currentUserId={user.id}
          mode={inboxFilter === 'unread' ? 'unread' : 'today'}
          refreshNonce={streaksRefreshNonce}
          onOpenHistoryModal={
            onOpenHistoryDrawer ? () => onOpenHistoryDrawer('chats') : undefined
          }
          onOpenArchiveModal={
            onOpenHistoryDrawer ? () => onOpenHistoryDrawer('archive') : undefined
          }
        />
      )}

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
