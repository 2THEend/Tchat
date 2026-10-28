import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Inbox, 
  ArrowRight, 
  Sparkles,
  Phone
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { TchatProfile, TchatAccount } from '../../domains/identity/types';
import { TchatConversation } from '../../domains/conversations/types';
import { UserActiveGroupItem } from '../../domains/groups/types';
import { ConnectionsActiveTab } from '../../domains/connections/types';
import { TodayConversationsList } from '../conversations/TodayConversationsList';
import { HomeActionBar } from './HomeActionBar';
import { ActivePresenceStrip } from './ActivePresenceStrip';
import { ActiveContactActionModal } from './ActiveContactActionModal';
import { GroupPullTab } from './GroupPullTab';
import { GroupSpaceDrawer } from './GroupSpaceDrawer';
import { CallRequestModal } from '../conversations/calls/CallRequestModal';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import { 
  startTrackingPresence, 
  subscribeToActivePresences, 
  filterMutualActiveConnections 
} from '../../domains/presence/presenceService';
import { TchatPresenceUser } from '../../domains/presence/types';
import { getConnections } from '../../domains/connections/connectionsService';
import { getOrCreateConversation } from '../../domains/conversations/conversationsService';

export interface HomeViewProps {
  user: User;
  profile: TchatProfile;
  account: TchatAccount | null;
  onSignOut?: () => void;
  isSigningOut?: boolean;
  onOpenConnections?: (tab?: ConnectionsActiveTab) => void;
  onFindPeople?: () => void;
  incomingRequestsCount?: number;
  connectionsCount?: number;
  conversations?: TchatConversation[];
  isLoadingConversations?: boolean;
  onSelectConversation?: (conversation: TchatConversation) => void;
  onCreateGroup?: () => void;
  activeGroups?: UserActiveGroupItem[];
  isLoadingActiveGroups?: boolean;
  onSelectGroup?: (groupId: string) => void;
  onFindGroups?: () => void;
}

export function HomeView({
  user,
  profile,
  onOpenConnections,
  onFindPeople,
  incomingRequestsCount = 0,
  connectionsCount = 0,
  conversations = [],
  isLoadingConversations = false,
  onSelectConversation,
  onCreateGroup,
  activeGroups = [],
  isLoadingActiveGroups = false,
  onSelectGroup,
  onFindGroups,
}: HomeViewProps) {
  // Format today's human-friendly date
  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  // Action Bar & Search State
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalMode, setModalMode] = useState<'history' | 'archive' | null>(null);

  // Group Space Drawer State
  const [isGroupDrawerOpen, setIsGroupDrawerOpen] = useState(false);

  // Presence State (Genuine Realtime Presence)
  const [rawActiveUsers, setRawActiveUsers] = useState<TchatPresenceUser[]>([]);
  const [connectionIds, setConnectionIds] = useState<Set<string>>(new Set());
  const [selectedActiveContact, setSelectedActiveContact] = useState<TchatPresenceUser | null>(null);

  // Action Modals triggered by presence sheet
  const [callingConversationId, setCallingConversationId] = useState<string | null>(null);
  const [callingPartnerName, setCallingPartnerName] = useState<string>('');
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  // Counts for Action Bar
  const historyCount = useMemo(
    () => conversations.filter((c) => !c.is_archived).length,
    [conversations]
  );
  const archiveCount = useMemo(
    () => conversations.filter((c) => Boolean(c.is_archived)).length,
    [conversations]
  );

  // Track user presence and subscribe to active presence
  useEffect(() => {
    if (!user || !profile) return;

    // 1. Start tracking own presence
    const stopTracking = startTrackingPresence({
      id: user.id,
      username: profile.username,
      displayName: profile.display_name,
      avatarUrl: profile.avatar_url,
    });

    // 2. Subscribe to all active presence updates
    const unsubPresence = subscribeToActivePresences((users) => {
      setRawActiveUsers(users);
    });

    return () => {
      stopTracking();
      unsubPresence();
    };
  }, [user, profile]);

  // Load mutual connection IDs to enforce presence privacy
  const refreshConnections = useCallback(async () => {
    if (!user) return;
    try {
      const res = await getConnections(user.id);
      if (res.data) {
        const ids = new Set<string>();
        for (const conn of res.data) {
          if (conn.other_user?.id) {
            ids.add(conn.other_user.id);
          }
        }
        setConnectionIds(ids);
      }
    } catch {
      // Gracefully ignore
    }
  }, [user]);

  useEffect(() => {
    refreshConnections();
  }, [refreshConnections]);

  // Derive genuine mutual active connections (strictly filtered)
  const activeMutualConnections = useMemo(() => {
    return filterMutualActiveConnections(rawActiveUsers, connectionIds, user.id);
  }, [rawActiveUsers, connectionIds, user.id]);

  // Handlers for active contact actions
  const handleOpenMessageForContact = async (contact: TchatPresenceUser) => {
    // Check if conversation already exists in memory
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
      id="home-authenticated-view" 
      className="flex-1 overflow-y-auto px-5 py-6 space-y-6 pb-24"
    >
      {/* 1. Today Day Header */}
      <header className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider uppercase text-stone-400 font-mono">
            {todayFormatted}
          </span>
          {activeMutualConnections.length > 0 && (
            <span className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeMutualConnections.length} online</span>
            </span>
          )}
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-stone-100">
          Today
        </h1>
        <p className="text-xs text-stone-400">
          Social activity and active conversations for your day.
        </p>
      </header>

      {/* 2. Genuine Active Presence Strip (Only when mutual connections are online) */}
      <ActivePresenceStrip
        activeUsers={activeMutualConnections}
        onSelectUser={(u) => setSelectedActiveContact(u)}
      />

      {/* 3. Contextual Notification: Incoming Connection Requests */}
      {incomingRequestsCount > 0 && onOpenConnections && (
        <div 
          id="home-incoming-requests-alert"
          role="alert"
          onClick={() => onOpenConnections('incoming')}
          className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-800/50 flex items-center justify-between gap-3 cursor-pointer hover:bg-amber-950/40 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-900/60 border border-amber-700/60 flex items-center justify-center text-amber-300 shrink-0">
              <Inbox className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                {incomingRequestsCount} new connection {incomingRequestsCount === 1 ? 'request' : 'requests'}
              </p>
              <p className="text-[11px] text-amber-300/70 truncate">
                Someone shared context to connect with you
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 text-xs font-medium text-amber-200 shrink-0">
            <span>Review</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>
      )}

      {/* 4. Compact Home Action Bar (History, Search / +, Archive) */}
      <HomeActionBar
        historyCount={historyCount}
        archiveCount={archiveCount}
        onOpenHistory={() => setModalMode('history')}
        onOpenArchive={() => setModalMode('archive')}
        onOpenFindPeople={() => onFindPeople?.()}
        onOpenConnections={() => onOpenConnections?.('connections')}
        isSearching={isSearching}
        onToggleSearch={() => {
          setIsSearching((prev) => !prev);
          if (isSearching) setSearchQuery('');
        }}
        searchQuery={searchQuery}
        onSearchQueryChange={(q) => setSearchQuery(q)}
      />

      {/* 5. Today's Conversations (Primary Living Social Activity) */}
      <TodayConversationsList
        conversations={conversations}
        isLoading={isLoadingConversations}
        onSelectConversation={(conv) => onSelectConversation?.(conv)}
        onOpenConnections={() => onOpenConnections?.('connections')}
        currentUserId={user.id}
        searchQuery={searchQuery}
        modalMode={modalMode}
        onCloseModal={() => setModalMode(null)}
        onOpenHistoryModal={() => setModalMode('history')}
        onOpenArchiveModal={() => setModalMode('archive')}
      />

      {/* 6. Right-Edge Group Pull Tab */}
      <GroupPullTab
        activeGroupsCount={activeGroups.length}
        onOpen={() => setIsGroupDrawerOpen(true)}
      />

      {/* 7. Full-Screen Group Space Drawer */}
      <GroupSpaceDrawer
        isOpen={isGroupDrawerOpen}
        onClose={() => setIsGroupDrawerOpen(false)}
        activeGroups={activeGroups}
        isLoading={isLoadingActiveGroups}
        onSelectGroup={(groupId) => onSelectGroup?.(groupId)}
        onCreateGroup={onCreateGroup}
        onFindGroups={onFindGroups}
      />

      {/* 8. Active Contact Contextual Action Modal */}
      <ActiveContactActionModal
        contact={selectedActiveContact}
        isOpen={selectedActiveContact !== null}
        onClose={() => setSelectedActiveContact(null)}
        onOpenMessage={handleOpenMessageForContact}
        onInitiateCall={handleInitiateCallForContact}
        onViewProfile={(targetUserId) => setViewingProfileUserId(targetUserId)}
      />

      {/* 9. Contextual Call Request Modal (Mandatory Intentional Reason) */}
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

      {/* 10. Other User Profile Modal */}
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
