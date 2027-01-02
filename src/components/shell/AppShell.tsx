import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Database, RotateCcw, ShieldAlert, LogOut, Search, CircleDot, Settings, ChevronLeft } from 'lucide-react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { NavigationPlace } from '../../types/navigation';
import { Navigation } from './Navigation';
import { HistoryDrawer, HistoryDrawerTab } from './HistoryDrawer';
import { MoreView } from './MoreView';
import { AuthEntry } from '../auth/AuthEntry';
import { IdentitySetup } from '../identity/IdentitySetup';
import { HomeAuthenticatedView } from '../home/HomeAuthenticatedView';
import { ProfileView } from '../profile/ProfileView';
import { SettingsSection, SettingsView } from '../settings/SettingsView';
import { LibraryView } from '../library/LibraryView';
import { LibraryItem, getMyLibraryCount } from '../../domains/library/libraryService';
import { StreakSetsView } from '../streaks/StreakSetsView';
import { getMyStreakSets } from '../../domains/streaks/streakSetsService';
import { onMediaEvent } from '../../domains/media/events';
import { getGroupCircles } from '../../domains/groups/circlesService';
import { FeedView } from '../places/FeedView';
import { FeedPostDetailView } from '../feed/FeedPostDetailView';
import { FeedAudience, TchatFeedPost } from '../../domains/feed/types';
import { ReplyTarget } from '../../domains/groups/replyFormat';
import { ConnectionsView } from '../connections/ConnectionsView';
import { FindPeopleModal } from '../connections/FindPeopleModal';
import { NewChatSheet } from '../home/NewChatSheet';
import { checkIdentity } from '../../domains/identity/identityService';
import { signOut } from '../../domains/auth/authService';
import { TchatProfile, TchatAccount } from '../../domains/identity/types';
import { 
  getCachedIdentity, 
  saveCachedIdentity, 
  clearCachedIdentity 
} from '../../domains/identity/identityCache';
import { parseAuthUrlParams, formatAuthUrlError, clearAuthUrlParams, hasAuthUrlParams } from '../../domains/auth/urlHandler';
import {
  getIncomingRequests,
  getConnections,
  getBlockedUsers,
  getSeenIncomingRequestIds,
} from '../../domains/connections/connectionsService';
import { onConnectionEvent } from '../../domains/connections/events';
import { ConnectionsActiveTab, TchatConnection } from '../../domains/connections/types';
import { ConversationView } from '../conversations/ConversationView';
import { TchatConversation } from '../../domains/conversations/types';
import { 
  getUserConversations, 
  getOrCreateConversation,
  getConversationById 
} from '../../domains/conversations/conversationsService';
import { 
  getStoredActiveConversationId, 
  storeActiveConversationId, 
  clearStoredActiveConversationId 
} from '../../domains/conversations/conversationState';
import { onConversationEvent } from '../../domains/conversations/events';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { PWAInstallPrompt } from '../pwa/PWAInstallPrompt';
import { OfflineIndicator } from '../pwa/OfflineIndicator';
import { CreateGroupView } from '../groups/CreateGroupView';
import { GroupArrivalView } from '../groups/GroupArrivalView';
import { GroupDetailView } from '../groups/GroupDetailView';
import { ActiveGroupView } from '../groups/ActiveGroupView';
import { GroupsHubView } from '../groups/GroupsHubView';
import { DiscoverGroupsModal } from '../groups/DiscoverGroupsModal';
import { MyCirclesSheet } from '../groups/MyCirclesSheet';
import { JoinByInviteSheet } from '../groups/JoinByInviteSheet';
import { GroupDetails, TchatCircle, UserActiveGroupItem } from '../../domains/groups/types';
import { getUserActiveGroups, getGroupDetails } from '../../domains/groups/groupsService';
import {
  MyGroupInvite,
  getMyGroupInvites,
  respondToGroupInvite,
} from '../../domains/groups/invitesService';
import { onGroupEvent } from '../../domains/groups/events';
import { TchatCall, TchatIncomingCall, TchatCallerProfile } from '../../domains/calls/types';
import {
  getPendingIncomingCallForUser,
  getActiveOngoingCallForUser,
} from '../../domains/calls/callsService';
import {
  subscribeToUserIncomingCalls,
  subscribeToUserOutgoingCalls,
} from '../../domains/calls/realtime';
import { onCallEvent } from '../../domains/calls/events';
import { resolveGlobalIncomingCallState } from '../../domains/calls/validation';
import { startTrackingPresence } from '../../domains/presence/presenceService';
import { GlobalIncomingCallBanner } from '../conversations/calls/GlobalIncomingCallBanner';
import { ActiveCallSession } from '../conversations/calls/ActiveCallSession';

export function AppShell() {
  // Cached snapshot for instant authenticated resume without blocking screens
  const cachedIdentity = getCachedIdentity();

  // Navigation
  const [currentPlace, setCurrentPlace] = useState<NavigationPlace>('home');
  const [isViewingConnections, setIsViewingConnections] = useState<boolean>(false);
  const [connectionsActiveTab, setConnectionsActiveTab] = useState<ConnectionsActiveTab>('connections');
  const [isCreatingGroup, setIsCreatingGroup] = useState<boolean>(false);
  const [viewingGroup, setViewingGroup] = useState<GroupDetails | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [activeGroupSpace, setActiveGroupSpace] = useState<GroupDetails | null>(null);
  const [returnToGroupSpace, setReturnToGroupSpace] = useState<GroupDetails | null>(null);
  const [initialCircleToOpen, setInitialCircleToOpen] = useState<TchatCircle | null>(null);
  const [isMyCirclesOpen, setIsMyCirclesOpen] = useState<boolean>(false);
  const [isDiscoveringGroups, setIsDiscoveringGroups] = useState<boolean>(false);
  const [activeUserGroups, setActiveUserGroups] = useState<UserActiveGroupItem[]>([]);
  const [isLoadingActiveGroups, setIsLoadingActiveGroups] = useState<boolean>(false);
  const [pendingGroupInvites, setPendingGroupInvites] = useState<MyGroupInvite[]>([]);
  const [busyGroupInviteId, setBusyGroupInviteId] = useState<string | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [incomingCount, setIncomingCount] = useState<number>(0);
  const [connectionsCount, setConnectionsCount] = useState<number>(0);
  const [blockedCount, setBlockedCount] = useState<number>(0);
  const [connectionsList, setConnectionsList] = useState<TchatConnection[]>([]);
  const [isFindingPeople, setIsFindingPeople] = useState<boolean>(false);
  const [isNewChatOpen, setIsNewChatOpen] = useState<boolean>(false);
  const [isViewingSettings, setIsViewingSettings] = useState<boolean>(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const [isViewingLibrary, setIsViewingLibrary] = useState<boolean>(false);
  const [libraryCount, setLibraryCount] = useState<number>(0);
  const [isViewingStreakSets, setIsViewingStreakSets] = useState<boolean>(false);
  const [streakSetsCount, setStreakSetsCount] = useState<number>(0);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState<boolean>(false);
  const [historyDrawerTab, setHistoryDrawerTab] = useState<HistoryDrawerTab>('chats');
  const [historyDrawerSearchFocused, setHistoryDrawerSearchFocused] = useState<boolean>(false);
  const [feedAudience, setFeedAudience] = useState<FeedAudience>('yours');
  const [isFeedComposeOpen, setIsFeedComposeOpen] = useState<boolean>(false);
  const [isFeedSearchOpen, setIsFeedSearchOpen] = useState<boolean>(false);
  const [activeFeedPost, setActiveFeedPost] = useState<TchatFeedPost | null>(null);

  const openHistoryDrawer = useCallback((tab: HistoryDrawerTab = 'chats', focusSearch = false) => {
    setHistoryDrawerTab(tab);
    setHistoryDrawerSearchFocused(focusSearch);
    setIsHistoryDrawerOpen(true);
  }, []);

  const handleOpenConnections = useCallback((tab: ConnectionsActiveTab = 'connections') => {
    setIsViewingSettings(false);
    setSettingsSection(null);
    setConnectionsActiveTab(tab);
    setIsViewingConnections(true);
  }, []);

  // Conversations State
  const [conversations, setConversations] = useState<TchatConversation[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState<boolean>(false);
  const [activeConversation, setActiveConversation] = useState<TchatConversation | null>(null);
  const [pendingReplyTarget, setPendingReplyTarget] = useState<ReplyTarget | null>(null);

  // Global Incoming & Ongoing Call State (lives above all screens so calls never drop on navigation)
  const [incomingCall, setIncomingCall] = useState<TchatIncomingCall | null>(null);
  const [ongoingCall, setOngoingCall] = useState<TchatIncomingCall | null>(null);
  const incomingCallReqSeqRef = useRef<number>(0);
  const ongoingCallReqSeqRef = useRef<number>(0);

  // Auth State
  // If we already have a cached profile and account, we do not need to show the full-screen "Checking session..." loader
  const [isInitializing, setIsInitializing] = useState<boolean>(() => !cachedIdentity?.profile);
  const [isSessionResolved, setIsSessionResolved] = useState<boolean>(false);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(() => {
    if (cachedIdentity?.userId) {
      return { id: cachedIdentity.userId, email: cachedIdentity.userEmail || null } as User;
    }
    return null;
  });
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __TCHAT_MOUNTED__?: boolean }).__TCHAT_MOUNTED__ = true;
    }
  }, []);

  // Recovery & URL Error State
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [authInitialError, setAuthInitialError] = useState<string | null>(null);

  // Identity State
  const [isCheckingIdentity, setIsCheckingIdentity] = useState<boolean>(false);
  const [profile, setProfile] = useState<TchatProfile | null>(() => cachedIdentity?.profile || null);
  const [account, setAccount] = useState<TchatAccount | null>(() => cachedIdentity?.account || null);
  const [schemaPending, setSchemaPending] = useState<boolean>(false);

  // Ref to track latest profile in async callbacks without triggering re-subscriptions
  const profileRef = useRef<TchatProfile | null>(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Refresh Connection Counts
  const refreshConnectionCounts = useCallback(async (userId: string) => {
    try {
      const [inRes, connRes, blockRes] = await Promise.all([
        getIncomingRequests(userId),
        getConnections(userId),
        getBlockedUsers(userId),
      ]);
      const seenIds = getSeenIncomingRequestIds(userId);
      const unseenCount = (inRes.data || []).filter((r) =>
        'recipient_seen_at' in r ? !r.recipient_seen_at : !seenIds.has(r.id)
      ).length;
      setIncomingCount(unseenCount);
      setConnectionsList(connRes.data || []);
      setConnectionsCount(connRes.data?.length || 0);
      setBlockedCount(blockRes.data?.length || 0);
    } catch {
      // Gracefully ignore if tables pending
    }
  }, []);

  useEffect(() => {
    if (user && profile) {
      refreshConnectionCounts(user.id);
    }
  }, [user, profile, refreshConnectionCounts]);

  // Subscribe to connection domain events
  useEffect(() => {
    const unsub = onConnectionEvent(() => {
      if (user) {
        refreshConnectionCounts(user.id);
        refreshConversations(user.id);
      }
    });
    return unsub;
  }, [user, refreshConnectionCounts]);

  // Refresh Conversations
  const refreshConversations = useCallback(async (userId: string) => {
    setIsLoadingConversations(true);
    try {
      const res = await getUserConversations(userId);
      if (res.data) {
        setConversations(res.data);
        setActiveConversation((prev) => {
          if (!prev) return null;
          const updated = res.data?.find((c) => c.id === prev.id);
          return updated ? { ...prev, ...updated } : prev;
        });
      }
    } catch {
      // Gracefully ignore if schema pending
    } finally {
      setIsLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    if (user && profile) {
      refreshConversations(user.id);
    }
  }, [user, profile, refreshConversations]);

  // Subscribe to conversation domain events
  useEffect(() => {
    const unsub = onConversationEvent(() => {
      if (user) {
        refreshConversations(user.id);
      }
    });
    return unsub;
  }, [user, refreshConversations]);

  // Refresh User Active Groups & Pending Group Invites
  const refreshGroupInvites = useCallback(async () => {
    try {
      const res = await getMyGroupInvites();
      if (res.data) {
        setPendingGroupInvites(res.data);
      }
    } catch {
      // Gracefully ignore
    }
  }, []);

  const refreshUserGroups = useCallback(async (userId: string) => {
    setIsLoadingActiveGroups(true);
    try {
      const res = await getUserActiveGroups(userId);
      if (res.data) {
        setActiveUserGroups(res.data);
      }
    } catch {
      // Gracefully ignore
    } finally {
      setIsLoadingActiveGroups(false);
    }
    refreshGroupInvites();
  }, [refreshGroupInvites]);

  useEffect(() => {
    if (user && profile) {
      refreshUserGroups(user.id);
    }
  }, [user, profile, refreshUserGroups]);

  // Capture ?invite=<code> deep links once authenticated
  useEffect(() => {
    if (!user || !profile || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('invite')?.trim();
    if (!code) return;
    setPendingInviteCode(code.toLowerCase());
    params.delete('invite');
    const qs = params.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [user, profile]);

  // Realtime listener for incoming direct group invites
  useEffect(() => {
    if (!user || !profile || !supabase) return;
    const channel = supabase
      .channel(`group-invites:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_invites',
          filter: `invitee_id=eq.${user.id}`,
        },
        () => {
          refreshGroupInvites();
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [user, profile, refreshGroupInvites]);

  // Subscribe to group domain events
  useEffect(() => {
    const unsub = onGroupEvent((evt) => {
      if (user) {
        refreshUserGroups(user.id);
        if (evt.type === 'group:media_saved') {
          getMyLibraryCount().then(setLibraryCount).catch(() => {});
        }
      }
    });
    return unsub;
  }, [user, refreshUserGroups]);

  // Refresh saved Library item count
  useEffect(() => {
    if (!user || !profile) {
      setLibraryCount(0);
      return;
    }
    getMyLibraryCount().then(setLibraryCount).catch(() => {});
    const unsub = onMediaEvent((evt) => {
      if (evt.type === 'media:saved') {
        getMyLibraryCount().then(setLibraryCount).catch(() => {});
      }
    });
    return unsub;
  }, [user, profile]);

  // Refresh saved Streak Sets count for the More tile badge
  useEffect(() => {
    if (!user || !profile) {
      setStreakSetsCount(0);
      return;
    }
    getMyStreakSets()
      .then((res) => {
        setStreakSetsCount((res.data || []).length);
      })
      .catch(() => {});
  }, [user, profile]);

  // Open an already-joined group directly into its chat space
  const handleOpenJoinedGroup = useCallback(async (groupId: string) => {
    setReturnToGroupSpace(null);
    setInitialCircleToOpen(null);
    try {
      const res = await getGroupDetails(groupId);
      if (res.data && res.data.membership?.status === 'active') {
        setSelectedGroupId(null);
        setActiveGroupSpace(res.data);
        return;
      }
    } catch {
      // Fall back to detail view below
    }
    setActiveGroupSpace(null);
    setSelectedGroupId(groupId);
  }, []);

  const handleOpenConversation = useCallback((conv: TchatConversation, replyTarget?: ReplyTarget | null) => {
    setPendingReplyTarget(replyTarget ?? null);
    setActiveConversation(conv);
    storeActiveConversationId(conv.id);
  }, []);

  const handleCloseConversation = useCallback(() => {
    setPendingReplyTarget(null);
    setActiveConversation(null);
    clearStoredActiveConversationId();
  }, []);

  const handleOpenLibrarySource = useCallback(
    async (item: LibraryItem) => {
      if (!user) return;
      setIsViewingLibrary(false);
      if (item.source_kind === 'dm') {
        const existing = conversations.find((c) => c.id === item.source_id);
        if (existing && existing.other_participant) {
          handleOpenConversation(existing);
          return;
        }
        const convRes = await getConversationById(item.source_id, user.id);
        if (convRes.data && convRes.data.other_participant) {
          handleOpenConversation(convRes.data);
        }
        return;
      }
      if (item.source_kind === 'group') {
        handleOpenJoinedGroup(item.source_id);
        return;
      }
      if (item.source_kind === 'circle' && item.group_id) {
        const [detailsRes, circlesRes] = await Promise.all([
          getGroupDetails(item.group_id),
          getGroupCircles(item.group_id),
        ]);
        const targetCircle = (circlesRes.data || []).find((c) => c.id === item.source_id) || null;
        if (detailsRes.data) {
          setReturnToGroupSpace(null);
          setSelectedGroupId(null);
          setInitialCircleToOpen(targetCircle);
          setActiveGroupSpace(detailsRes.data);
        }
      }
    },
    [user, conversations, handleOpenConversation, handleOpenJoinedGroup]
  );

  // Native-style mobile swipe-back / system back navigation via single History API guard entry.
  // Swiping back steps out of the topmost sheet/sub-screen -> chat -> tab -> Home,
  // and only exits the app once already resting at Home root.
  const hasDismissibleLayer = Boolean(
    user &&
      profile &&
      (isHistoryDrawerOpen ||
        pendingInviteCode ||
        isFindingPeople ||
        isNewChatOpen ||
        isDiscoveringGroups ||
        isMyCirclesOpen ||
        activeConversation ||
        activeGroupSpace ||
        selectedGroupId ||
        isCreatingGroup ||
        viewingGroup ||
        isViewingConnections ||
        isViewingSettings ||
        isViewingLibrary ||
        isViewingStreakSets ||
        activeFeedPost ||
        currentPlace !== 'home')
  );

  const backSentinelActiveRef = useRef<boolean>(false);
  const [backPopTick, setBackPopTick] = useState<number>(0);
  const hasDismissibleLayerRef = useRef<boolean>(hasDismissibleLayer);
  useEffect(() => {
    hasDismissibleLayerRef.current = hasDismissibleLayer;
  }, [hasDismissibleLayer]);

  const dismissTopLayerRef = useRef<() => void>(() => {});
  useEffect(() => {
    dismissTopLayerRef.current = () => {
      if (isHistoryDrawerOpen) {
        setIsHistoryDrawerOpen(false);
        setHistoryDrawerSearchFocused(false);
        return;
      }
      if (pendingInviteCode) {
        setPendingInviteCode(null);
        return;
      }
      if (isFindingPeople) {
        setIsFindingPeople(false);
        if (user) refreshConnectionCounts(user.id);
        return;
      }
      if (isNewChatOpen) {
        setIsNewChatOpen(false);
        return;
      }
      if (isDiscoveringGroups) {
        setIsDiscoveringGroups(false);
        return;
      }
      if (isMyCirclesOpen) {
        setIsMyCirclesOpen(false);
        return;
      }
      if (activeConversation) {
        handleCloseConversation();
        return;
      }
      if (activeGroupSpace) {
        setActiveGroupSpace(null);
        setReturnToGroupSpace(null);
        setInitialCircleToOpen(null);
        if (user) refreshUserGroups(user.id);
        return;
      }
      if (selectedGroupId) {
        if (returnToGroupSpace && returnToGroupSpace.id === selectedGroupId) {
          const restored = returnToGroupSpace;
          setReturnToGroupSpace(null);
          setSelectedGroupId(null);
          setActiveGroupSpace(restored);
        } else {
          setReturnToGroupSpace(null);
          setSelectedGroupId(null);
        }
        if (user) refreshUserGroups(user.id);
        return;
      }
      if (isCreatingGroup) {
        setIsCreatingGroup(false);
        return;
      }
      if (viewingGroup) {
        setViewingGroup(null);
        return;
      }
      if (isViewingConnections) {
        setIsViewingConnections(false);
        return;
      }
      if (isViewingSettings) {
        if (settingsSection) {
          setSettingsSection(null);
        } else {
          setIsViewingSettings(false);
        }
        return;
      }
      if (isViewingLibrary) {
        setIsViewingLibrary(false);
        return;
      }
      if (isViewingStreakSets) {
        setIsViewingStreakSets(false);
        return;
      }
      if (activeFeedPost) {
        setActiveFeedPost(null);
        return;
      }
      if (currentPlace === 'profile') {
        setCurrentPlace('more');
        return;
      }
      if (currentPlace !== 'home') {
        setCurrentPlace('home');
      }
    };
  }, [
    isHistoryDrawerOpen,
    pendingInviteCode,
    isFindingPeople,
    isNewChatOpen,
    isDiscoveringGroups,
    isMyCirclesOpen,
    activeConversation,
    activeGroupSpace,
    selectedGroupId,
    returnToGroupSpace,
    isCreatingGroup,
    viewingGroup,
    isViewingConnections,
    isViewingSettings,
    isViewingLibrary,
    isViewingStreakSets,
    settingsSection,
    activeFeedPost,
    currentPlace,
    user,
    handleCloseConversation,
    refreshConnectionCounts,
    refreshUserGroups,
  ]);

  // Ensure exactly one back-guard entry exists whenever deeper than Home root.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hasDismissibleLayer && !backSentinelActiveRef.current) {
      window.history.pushState({ tchatBackGuard: true }, '');
      backSentinelActiveRef.current = true;
    } else if (!hasDismissibleLayer && backSentinelActiveRef.current) {
      backSentinelActiveRef.current = false;
      if (window.history.state?.tchatBackGuard) {
        window.history.back();
      }
    }
  }, [hasDismissibleLayer, backPopTick]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      backSentinelActiveRef.current = false;
      if (hasDismissibleLayerRef.current) {
        dismissTopLayerRef.current();
        setBackPopTick((t) => t + 1);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Resolve authoritative pending incoming call for the authenticated user
  const refreshPendingIncomingCall = useCallback(async (userId: string) => {
    const reqSeq = ++incomingCallReqSeqRef.current;
    try {
      const res = await getPendingIncomingCallForUser(userId);
      if (reqSeq !== incomingCallReqSeqRef.current) return;
      setIncomingCall((prev) =>
        resolveGlobalIncomingCallState(prev, res.data || null, userId)
      );
    } catch {
      // Gracefully ignore transient errors
    }
  }, []);

  // Resolve authoritative ongoing active call (accepted / connecting / connected) for either role
  const refreshOngoingCall = useCallback(async (userId: string) => {
    const reqSeq = ++ongoingCallReqSeqRef.current;
    try {
      const res = await getActiveOngoingCallForUser(userId);
      if (reqSeq !== ongoingCallReqSeqRef.current) return;
      const next = res.data || null;
      setOngoingCall((prev) => {
        if (!next) return null;
        if (prev && prev.id === next.id) {
          return { ...prev, ...next, caller_profile: next.caller_profile || prev.caller_profile };
        }
        return next;
      });
    } catch {
      // Gracefully ignore transient errors
    }
  }, []);

  // Global Online Presence Tracking (stays active on EVERY screen while signed into Tchat)
  useEffect(() => {
    if (!user?.id || !profile) return;
    const stopTracking = startTrackingPresence({
      id: user.id,
      username: profile.username,
      displayName: profile.display_name,
      avatarUrl: profile.avatar_url,
    });
    return () => {
      stopTracking();
    };
  }, [user?.id, profile?.username, profile?.display_name, profile?.avatar_url]);

  // Global Incoming & Ongoing Call Realtime Listeners (mounted across all screens)
  useEffect(() => {
    if (!user?.id || !profile) {
      setIncomingCall(null);
      setOngoingCall(null);
      return;
    }

    const currentUserId = user.id;
    refreshPendingIncomingCall(currentUserId);
    refreshOngoingCall(currentUserId);

    const unsubscribeRealtime = subscribeToUserIncomingCalls(currentUserId, {
      onIncomingCallChange: (call) => {
        if (call.recipient_id !== currentUserId) return;
        if (call.status !== 'pending') {
          setIncomingCall((prev) => (prev?.id === call.id ? null : prev));
        }
        refreshPendingIncomingCall(currentUserId);
        refreshOngoingCall(currentUserId);
      },
      onReconnected: () => {
        refreshPendingIncomingCall(currentUserId);
        refreshOngoingCall(currentUserId);
      },
    });

    const unsubscribeOutgoing = subscribeToUserOutgoingCalls(currentUserId, (call) => {
      if (call.status === 'accepted' || call.status === 'connecting' || call.status === 'connected') {
        refreshOngoingCall(currentUserId);
      } else {
        setOngoingCall((prev) => (prev?.id === call.id ? null : prev));
      }
    });

    const unsubscribeCallEvents = onCallEvent((event) => {
      const call = event.call;
      if (!call) return;
      if (call.recipient_id === currentUserId) {
        if (call.status !== 'pending') {
          setIncomingCall((prev) => (prev?.id === call.id ? null : prev));
        }
        refreshPendingIncomingCall(currentUserId);
      }
      if (call.initiator_id === currentUserId || call.recipient_id === currentUserId) {
        if (call.status === 'ended' || call.status === 'declined' || call.status === 'cancelled' || call.status === 'expired') {
          setOngoingCall((prev) => (prev?.id === call.id ? null : prev));
        } else if (call.status === 'accepted' || call.status === 'connecting' || call.status === 'connected') {
          refreshOngoingCall(currentUserId);
        }
      }
    });

    return () => {
      unsubscribeRealtime();
      unsubscribeOutgoing();
      unsubscribeCallEvents();
    };
  }, [user?.id, profile, refreshPendingIncomingCall, refreshOngoingCall]);

  // Handoff accepted global incoming call into the existing ConversationView + ActiveCallSession flow
  const handleAcceptGlobalCall = useCallback(
    async (acceptedCall: TchatCall, callerProfile?: TchatCallerProfile | null) => {
      if (!user) return;
      setIncomingCall(null);
      setIsViewingConnections(false);
      setIsCreatingGroup(false);
      setViewingGroup(null);
      setSelectedGroupId(null);
      setActiveGroupSpace(null);
      setReturnToGroupSpace(null);
      setIsDiscoveringGroups(false);
      setIsFindingPeople(false);
      setIsViewingLibrary(false);
      setIsViewingStreakSets(false);

      const existingConv = conversations.find((c) => c.id === acceptedCall.conversation_id);
      if (existingConv && existingConv.other_participant) {
        handleOpenConversation(existingConv);
        return;
      }

      const convRes = await getConversationById(acceptedCall.conversation_id, user.id);
      if (convRes.data) {
        const conv = convRes.data;
        if (!conv.other_participant && callerProfile) {
          conv.other_participant = {
            id: callerProfile.id,
            username: callerProfile.username,
            display_name: callerProfile.display_name,
            avatar_url: callerProfile.avatar_url,
          };
        }
        if (conv.other_participant) {
          handleOpenConversation(conv);
          return;
        }
      }

      if (callerProfile) {
        const fallbackConv: TchatConversation = {
          id: acceptedCall.conversation_id,
          connection_id: '',
          user_a_id:
            acceptedCall.initiator_id < acceptedCall.recipient_id
              ? acceptedCall.initiator_id
              : acceptedCall.recipient_id,
          user_b_id:
            acceptedCall.initiator_id < acceptedCall.recipient_id
              ? acceptedCall.recipient_id
              : acceptedCall.initiator_id,
          last_activity_at: acceptedCall.updated_at,
          last_activity_type: 'call',
          last_message_preview: null,
          last_sender_id: acceptedCall.initiator_id,
          created_at: acceptedCall.created_at,
          updated_at: acceptedCall.updated_at,
          other_participant: {
            id: callerProfile.id,
            username: callerProfile.username,
            display_name: callerProfile.display_name,
            avatar_url: callerProfile.avatar_url,
          },
        };
        handleOpenConversation(fallbackConv);
      }
    },
    [user, conversations, handleOpenConversation]
  );

  const buildFeedPostReplyTarget = (post: TchatFeedPost): ReplyTarget => {
    const cleanText = post.content.replace(/\s+/g, ' ').trim();
    const preview = cleanText
      ? cleanText.length > 90
        ? `${cleanText.slice(0, 89)}…`
        : cleanText
      : post.media_type === 'audio'
      ? 'Voice note'
      : post.media_type === 'video'
      ? 'Video'
      : post.media_type === 'gif'
      ? 'GIF'
      : post.media_type === 'image'
      ? 'Photo'
      : 'Post';

    return {
      id: `feed-post:${post.id}`,
      senderName: post.author_display_name || post.author_username,
      preview,
    };
  };

  const handleOpenConversationFromConnection = async (
    targetUserId: string,
    partnerProfile?: any,
    replyTarget?: ReplyTarget | null
  ) => {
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
        handleOpenConversation(conv, replyTarget ?? null);
        setIsViewingConnections(false);
      }
    } catch (err) {
      console.error('Failed to open conversation:', err);
    }
  };

  // Check identity against Supabase database.
  // When isSilent=true (or when a profile is already in memory),
  // verification proceeds as a quiet background validation without tearing down
  // the active application tree or unmounting inputs.
  const verifyUserIdentity = useCallback(async (userId: string, isSilent = false) => {
    const shouldBlock = !isSilent && !profileRef.current;
    if (shouldBlock) {
      setIsCheckingIdentity(true);
    }
    setSchemaPending(false);
    try {
      const res = await checkIdentity(userId);
      if (res.error === 'DATABASE_SCHEMA_PENDING') {
        setSchemaPending(true);
        setProfile(null);
        setAccount(null);
        clearCachedIdentity();
      } else {
        setProfile(res.profile);
        setAccount(res.account);
        if (res.profile && res.account) {
          saveCachedIdentity(userId, res.profile, res.account, res.account.email);
        } else {
          clearCachedIdentity();
        }
      }
    } finally {
      if (shouldBlock) {
        setIsCheckingIdentity(false);
      }
    }
  }, []);

  // Process recreation & page reload restoration for active conversation
  const hasAttemptedRestoreRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !profile || activeConversation) return;

    const storedConvId = getStoredActiveConversationId();
    if (!storedConvId || hasAttemptedRestoreRef.current === storedConvId) return;

    hasAttemptedRestoreRef.current = storedConvId;

    // 1. Try finding in current conversations list if already loaded
    const found = conversations.find((c) => c.id === storedConvId);
    if (found && found.other_participant) {
      setActiveConversation(found);
      return;
    }

    // 2. Fetch directly and verify authorization with Supabase RLS
    getConversationById(storedConvId, user.id).then((res) => {
      if (res.data && res.data.other_participant) {
        setActiveConversation(res.data);
      } else {
        // Conversation not found or user is not an authorized participant
        clearStoredActiveConversationId();
      }
    }).catch(() => {
      clearStoredActiveConversationId();
    });
  }, [user, profile, activeConversation, conversations]);

  // Initialize Supabase Auth Session and URL handlers
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      if (!supabase) {
        if (isMounted) {
          setIsSessionResolved(true);
          setIsInitializing(false);
        }
        return;
      }

      // Check URL parameters for recovery state, verification links, or OAuth errors
      const urlParams = parseAuthUrlParams();
      if (urlParams.type === 'recovery') {
        if (isMounted) setIsPasswordRecovery(true);
      }

      const formattedUrlError = formatAuthUrlError(urlParams);
      if (formattedUrlError && isMounted) {
        setAuthInitialError(formattedUrlError);
      }

      // Safety fallback so slow/stalled mobile connections never block the app indefinitely
      const initTimeout = setTimeout(() => {
        if (isMounted) {
          setIsSessionResolved(true);
          setIsInitializing(false);
          setIsCheckingIdentity(false);
        }
      }, 5000);

      try {
        const { data } = await supabase.auth.getSession();
        let resolvedSession = data.session;

        // Fallback: if URL contains explicit verification/OAuth tokens that getSession() did not yet consume
        if (!resolvedSession && !formattedUrlError) {
          if (urlParams.accessToken && urlParams.refreshToken) {
            const setRes = await supabase.auth.setSession({
              access_token: urlParams.accessToken,
              refresh_token: urlParams.refreshToken,
            });
            resolvedSession = setRes.data.session;
          } else if (urlParams.code) {
            const codeRes = await supabase.auth.exchangeCodeForSession(urlParams.code);
            resolvedSession = codeRes.data.session;
          } else if (urlParams.tokenHash && urlParams.type) {
            const otpRes = await supabase.auth.verifyOtp({
              token_hash: urlParams.tokenHash,
              type: urlParams.type as 'signup' | 'recovery' | 'invite' | 'magiclink' | 'email_change' | 'email',
            });
            resolvedSession = otpRes.data.session;
          }
        }

        // Clean address bar ONLY after Supabase Auth has finished reading/consuming URL tokens
        if (hasAuthUrlParams(urlParams)) {
          clearAuthUrlParams();
        }

        if (isMounted) {
          setSession(resolvedSession);
          setUser(resolvedSession?.user || null);
          setIsSessionResolved(true);

          if (resolvedSession?.user) {
            // Verify in background if we already had a cached profile, otherwise blocking
            const hasCachedProfile = Boolean(profileRef.current);
            await verifyUserIdentity(resolvedSession.user.id, hasCachedProfile);
          } else {
            // No active session: clear any cached identity
            clearCachedIdentity();
            setProfile(null);
            setAccount(null);
          }
        }
      } catch (err) {
        console.error('Failed to get initial session:', err);
        if (hasAuthUrlParams(urlParams)) {
          clearAuthUrlParams();
        }
        if (isMounted) {
          setIsSessionResolved(true);
        }
      } finally {
        clearTimeout(initTimeout);
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    }

    initSession();

    // Listen to Supabase auth events
    const { data: authListener } = supabase?.auth.onAuthStateChange(
      async (event, newSession) => {
        if (!isMounted) return;

        setSession(newSession);
        setUser(newSession?.user || null);

        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecovery(true);
        } else if (event === 'SIGNED_IN' && newSession?.user) {
          // If we already have a profile in memory, verify silently in background
          // so that Android file-picker returns or tab focus events do not unmount UI!
          const hasExistingProfile = Boolean(profileRef.current);
          await verifyUserIdentity(newSession.user.id, hasExistingProfile);
        } else if (event === 'TOKEN_REFRESHED' && newSession?.user) {
          // Routine token refresh is strictly background
          await verifyUserIdentity(newSession.user.id, true);
        } else if (event === 'SIGNED_OUT') {
          clearCachedIdentity();
          clearStoredActiveConversationId();
          setProfile(null);
          setAccount(null);
          setActiveConversation(null);
          setIncomingCall(null);
          setIsPasswordRecovery(false);
          setCurrentPlace('home');
        }
      }
    ) || { data: null };

    return () => {
      isMounted = false;
      authListener?.subscription.unsubscribe();
    };
  }, [verifyUserIdentity]);

  // Handle Logout
  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      clearCachedIdentity();
      clearStoredActiveConversationId();
      setSession(null);
      setUser(null);
      setProfile(null);
      setAccount(null);
      setActiveConversation(null);
      setConversations([]);
      setIncomingCount(0);
      setConnectionsCount(0);
      setBlockedCount(0);
      setConnectionsList([]);
      setIncomingCall(null);
      setIsPasswordRecovery(false);
      setCurrentPlace('home');
    } finally {
      setIsSigningOut(false);
    }
  };

  // Called when identity setup completes successfully
  const handleIdentityComplete = (newProfile: TchatProfile) => {
    setProfile(newProfile);
    const activeAccount: TchatAccount = account || {
      id: newProfile.id,
      status: 'active',
      email: user?.email || null,
      created_at: newProfile.created_at || new Date().toISOString(),
      updated_at: newProfile.updated_at || new Date().toISOString(),
    };
    setAccount(activeAccount);
    if (user) {
      saveCachedIdentity(user.id, newProfile, activeAccount, activeAccount.email);
    }
    setCurrentPlace('home');
  };

  // Keep OS status bar chrome light across splash, sign-in, setup, and authenticated views
  const isLightChromeActive = true;

  useEffect(() => {
    const color = isLightChromeActive ? '#F2F2F5' : '#0c0a09';
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', color);
    }
    const metaApple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (metaApple) {
      metaApple.setAttribute('content', isLightChromeActive ? 'default' : 'black-translucent');
    }
  }, [isLightChromeActive]);

  // 1. Initializing state (Only block if we have NO cached profile and NO session resolved yet)
  if (isInitializing && !profile) {
    return (
      <div
        id="app-viewport-root"
        className="w-full h-full min-h-screen bg-[#F2F2F5] flex items-center justify-center p-4 selection:bg-stone-200"
      >
        <div className="flex flex-col items-center gap-3 text-center animate-pulse">
          <div className="w-11 h-11 rounded-[14px] bg-stone-900 flex items-center justify-center text-white font-display text-2xl leading-none shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            T
          </div>
        </div>
      </div>
    );
  }

  // 2. Active Password Recovery Session
  if (isPasswordRecovery) {
    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4 selection:bg-stone-200"
      >
        <main
          id="app-shell-container"
          className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md bg-[#F2F2F5] text-neutral-900 flex flex-col relative sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 overflow-hidden safe-top safe-bottom"
        >
          <section id="app-main-content" className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
            <AuthEntry
              initialView="reset_password"
              onAuthSuccess={() => {
                setIsPasswordRecovery(false);
                if (user) {
                  verifyUserIdentity(user.id);
                }
              }}
            />
          </section>
        </main>
      </div>
    );
  }

  // 3. Unauthenticated state -> Auth Entry (Protected access to all screens)
  if ((!session && isSessionResolved) || !user) {
    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4 selection:bg-stone-200"
      >
        <main
          id="app-shell-container"
          className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md landscape:h-full landscape:max-w-none bg-[#F2F2F5] text-neutral-900 flex flex-col relative sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 overflow-hidden safe-top safe-bottom"
        >
          <section id="app-main-content" className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
            <AuthEntry
              initialError={authInitialError}
              onClearUrlParams={() => setAuthInitialError(null)}
              onAuthSuccess={() => {
                // Session will be updated by onAuthStateChange
              }}
            />
          </section>
        </main>
      </div>
    );
  }

  // 4. Authenticated but checking identity (ONLY on cold start when no profile is available yet)
  if (isCheckingIdentity && !profile) {
    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4"
      >
        <main className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md landscape:h-full landscape:max-w-none bg-[#F2F2F5] text-neutral-900 flex flex-col items-center justify-center sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 p-6 text-center animate-pulse">
          <div className="w-11 h-11 rounded-[14px] bg-stone-900 flex items-center justify-center text-white font-display text-2xl leading-none shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            T
          </div>
        </main>
      </div>
    );
  }

  // 5. Authenticated, but account is suspended or deactivated
  if (account && (account.status === 'suspended' || account.status === 'deactivated')) {
    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4"
      >
        <main className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md bg-[#F2F2F5] text-neutral-900 flex flex-col justify-between p-6 sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 overflow-y-auto safe-top safe-bottom">
          <div className="space-y-5 pt-6">
            <div className="w-12 h-12 rounded-[16px] bg-red-50 border border-red-200/80 flex items-center justify-center text-[#FF3B30]">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <span className="text-[12px] font-semibold text-[#FF3B30]">
                Account restricted
              </span>
              <h1 className="text-[26px] font-bold tracking-tight text-stone-900 leading-tight">
                Account {account.status === 'suspended' ? 'suspended' : 'deactivated'}
              </h1>
              <p className="text-[14px] text-stone-500 leading-relaxed">
                Your Tchat account is currently marked as <span className="font-semibold text-stone-800">{account.status}</span>, so messaging and social features are paused.
              </p>
            </div>

            <div className="p-4 rounded-[20px] bg-white border border-black/[0.04] shadow-[0_2px_10px_rgba(0,0,0,0.03)] text-[13px] text-stone-500 leading-relaxed">
              If you think this is a mistake, reach out to support with your registered email:{' '}
              <span className="text-stone-900 font-medium select-text">{account.email}</span>.
            </div>
          </div>

          <div className="pt-6">
            <button
              id="btn-signout-restricted"
              type="button"
              onClick={handleSignOut}
              className="w-full h-11 flex items-center justify-center gap-2 px-4 rounded-xl bg-white hover:bg-stone-50 border border-black/[0.06] shadow-[0_1px_4px_rgba(0,0,0,0.04)] text-[#FF3B30] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // 6. Authenticated, but account tables are unavailable / pending setup
  if (schemaPending) {
    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4"
      >
        <main className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md bg-[#F2F2F5] text-neutral-900 flex flex-col justify-between p-6 sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 overflow-y-auto safe-top safe-bottom">
          <div className="space-y-5 pt-6">
            <div className="w-12 h-12 rounded-[16px] bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600">
              <Database className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[26px] font-bold tracking-tight text-stone-900 leading-tight">
                Temporarily unavailable
              </h1>
              <p className="text-[14px] text-stone-500 leading-relaxed">
                We couldn’t finish loading your account right now. Please try again in a moment.
              </p>
            </div>

            <div className="p-4 rounded-[20px] bg-white border border-black/[0.04] shadow-[0_2px_10px_rgba(0,0,0,0.03)] text-[13px] text-stone-500 leading-relaxed">
              Signed in as <span className="text-stone-900 font-medium select-text">{user.email || user.id.slice(0, 8)}</span>.
            </div>
          </div>

          <div className="pt-6 space-y-2.5">
            <button
              id="btn-retry-schema"
              type="button"
              onClick={() => verifyUserIdentity(user.id)}
              className="w-full h-11 flex items-center justify-center gap-2 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-tight transition-colors shadow-[0_2px_8px_rgba(0,122,255,0.22)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Try again</span>
            </button>
            <button
              id="btn-signout-migration"
              type="button"
              onClick={handleSignOut}
              className="w-full h-11 px-4 rounded-xl bg-white hover:bg-stone-50 border border-black/[0.06] text-stone-700 text-[14px] font-medium transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </main>
      </div>
    );
  }

  // 7. Authenticated, but no Tchat Profile completed yet -> Identity Setup
  if (!profile) {
    const requestedUsername = user.user_metadata?.requested_username || '';
    const initialDisplayName = user.user_metadata?.full_name || user.user_metadata?.name || '';
    const initialAvatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || '';

    return (
      <div
        id="app-viewport-root"
        className="w-full tchat-viewport-shell bg-[#E5E5EA] flex items-center justify-center sm:p-4 selection:bg-stone-200"
      >
        <main
          id="app-shell-container"
          className="w-full h-full min-h-0 sm:h-[844px] sm:max-w-md landscape:h-full landscape:max-w-none bg-[#F2F2F5] text-neutral-900 flex flex-col relative sm:rounded-[40px] sm:border sm:border-black/[0.08] sm:shadow-2xl sm:shadow-black/15 overflow-hidden safe-top safe-bottom"
        >
          <section id="app-main-content" className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
            <IdentitySetup
              userId={user.id}
              userEmail={user.email}
              initialUsername={requestedUsername}
              initialDisplayName={initialDisplayName}
              initialAvatarUrl={initialAvatarUrl}
              onIdentityComplete={handleIdentityComplete}
              onSignOut={handleSignOut}
            />
          </section>
        </main>
      </div>
    );
  }

  // 8. Authenticated and Profile Completed -> Home / Feed / Groups / More / Profile
  const isInTopLevelPlace =
    !activeConversation &&
    !activeFeedPost &&
    !isCreatingGroup &&
    !viewingGroup &&
    !selectedGroupId &&
    !activeGroupSpace &&
    !isViewingConnections &&
    !isViewingSettings &&
    !isViewingLibrary &&
    !isViewingStreakSets;

  const isLightShellPlace =
    isInTopLevelPlace ||
    Boolean(activeConversation) ||
    Boolean(activeFeedPost) ||
    isViewingConnections ||
    isViewingSettings ||
    isViewingLibrary ||
    isViewingStreakSets ||
    Boolean(selectedGroupId) ||
    Boolean(activeGroupSpace) ||
    isCreatingGroup ||
    Boolean(viewingGroup);

  const handleStartCreateGroup = () => {
    setIsViewingConnections(false);
    setActiveConversation(null);
    setViewingGroup(null);
    setSelectedGroupId(null);
    setActiveGroupSpace(null);
    setReturnToGroupSpace(null);
    setIsCreatingGroup(true);
  };

  return (
    <div 
      id="app-viewport-root"
      className={`w-full tchat-viewport-shell flex items-center justify-center sm:p-4 transition-colors duration-200 ${
        isLightShellPlace
          ? 'bg-[#E5E5EA] selection:bg-stone-200'
          : 'bg-stone-950 selection:bg-stone-800'
      }`}
    >
      <main
        id="app-shell-container"
        className={`w-full h-full min-h-0 sm:h-[844px] sm:max-w-md landscape:h-full landscape:max-w-none flex flex-col relative sm:rounded-[40px] sm:border sm:shadow-2xl overflow-hidden transition-colors duration-200 ${
          isLightShellPlace
            ? 'bg-[#F2F2F5] text-neutral-900 sm:border-black/[0.08] sm:shadow-black/15'
            : 'bg-stone-950 text-stone-100 sm:border-stone-800/70 sm:shadow-black'
        }`}
      >
        {/* Top Header (quiet iOS Liquid Glass circular buttons; hidden inside conversations, connections, and group sub-views) */}
        {isInTopLevelPlace && (
          <header 
            id="app-status-header"
            className={`w-full pt-[max(0.75rem,env(safe-area-inset-top,0px))] px-4 pb-2 flex items-center justify-between select-none z-20 shrink-0 ${
              isLightShellPlace ? 'bg-[#F2F2F5] text-neutral-900' : 'bg-stone-950 text-stone-100'
            }`}
          >
            {/* Left: Menu (=) opens History Drawer, or Back when viewing Profile from More */}
            {currentPlace === 'profile' ? (
              <button
                id="btn-header-back-to-more"
                type="button"
                onClick={() => setCurrentPlace('more')}
                aria-label="Back to More"
                className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
              </button>
            ) : (
              <button
                id="btn-header-open-drawer"
                type="button"
                onClick={() => openHistoryDrawer('chats', false)}
                aria-label="Open chats and archive drawer"
                title="Chats and archive"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform cursor-pointer active:scale-95 ${
                  isLightShellPlace
                    ? 'ios-glass text-neutral-900'
                    : 'bg-stone-900/90 hover:bg-stone-800 border border-stone-800 text-stone-200'
                }`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 6.25H15M3 11.75H10.5"
                    stroke="currentColor"
                    strokeWidth="1.85"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            )}

            {/* Center: Quiet label on Home / Profile, Yours | Discover segmented pill on Feed */}
            <div className="flex items-center justify-center min-w-0">
              {currentPlace === 'home' && (
                <span className="text-sm font-semibold tracking-tight text-neutral-900 whitespace-nowrap">
                  Tchat
                </span>
              )}
              {currentPlace === 'feed' && (
                <div
                  role="tablist"
                  aria-label="Feed view"
                  className="p-0.5 rounded-full ios-glass inline-flex items-center gap-0.5"
                >
                  <button
                    id="btn-feed-tab-yours"
                    type="button"
                    role="tab"
                    aria-selected={feedAudience === 'yours'}
                    onClick={() => setFeedAudience('yours')}
                    className={`h-8 px-4 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                      feedAudience === 'yours'
                        ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                        : 'text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    Yours
                  </button>
                  <button
                    id="btn-feed-tab-discover"
                    type="button"
                    role="tab"
                    aria-selected={feedAudience === 'discover'}
                    onClick={() => setFeedAudience('discover')}
                    className={`h-8 px-4 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                      feedAudience === 'discover'
                        ? 'bg-white text-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                        : 'text-neutral-500 hover:text-neutral-900'
                    }`}
                  >
                    Discover
                  </button>
                </div>
              )}
              {currentPlace === 'profile' && (
                <span className="text-sm font-semibold tracking-tight text-neutral-900 whitespace-nowrap">
                  Profile
                </span>
              )}
            </div>

            {/* Right: Contextual single circular button */}
            <div className="flex items-center gap-2">
              {currentPlace === 'home' && (
                <>
                  <PWAInstallButton variant="compact" tone="light" />
                  <button
                    id="btn-header-search"
                    type="button"
                    onClick={() => openHistoryDrawer('chats', true)}
                    aria-label="Search chats"
                    title="Search chats"
                    className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
                  >
                    <Search className="w-[17px] h-[17px] stroke-[2]" />
                  </button>
                </>
              )}
              {currentPlace === 'groups' && (
                <button
                  id="btn-header-circles"
                  type="button"
                  onClick={() => setIsMyCirclesOpen(true)}
                  aria-label="Open circles"
                  title="Circles"
                  className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
                >
                  <CircleDot className="w-[18px] h-[18px] stroke-[1.9]" />
                </button>
              )}
              {currentPlace === 'more' && (
                <button
                  id="btn-header-settings"
                  type="button"
                  onClick={() => setIsViewingSettings(true)}
                  aria-label="Settings"
                  title="Settings"
                  className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
                >
                  <Settings className="w-[18px] h-[18px] stroke-[1.85]" />
                </button>
              )}
              {currentPlace === 'feed' && (
                <button
                  id="btn-feed-search"
                  type="button"
                  onClick={() => setIsFeedSearchOpen((v) => !v)}
                  aria-label="Search feed"
                  title="Search feed"
                  className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
                >
                  <Search className="w-[17px] h-[17px] stroke-[2]" />
                </button>
              )}
              {currentPlace === 'profile' && (
                <div className="w-10 h-10" aria-hidden="true" />
              )}
            </div>
          </header>
        )}

        {/* Persistent Global Active Call Session (never drops when leaving chat or switching tabs) */}
        {ongoingCall && (ongoingCall.status === 'accepted' || ongoingCall.status === 'connecting' || ongoingCall.status === 'connected') && (
          <ActiveCallSession
            call={ongoingCall}
            currentUserId={user.id}
            partnerName={
              ongoingCall.caller_profile?.display_name ||
              ongoingCall.caller_profile?.username ||
              conversations.find((c) => c.id === ongoingCall.conversation_id)?.other_participant?.display_name ||
              conversations.find((c) => c.id === ongoingCall.conversation_id)?.other_participant?.username ||
              'Call'
            }
            partnerAvatarUrl={
              ongoingCall.caller_profile?.avatar_url ||
              conversations.find((c) => c.id === ongoingCall.conversation_id)?.other_participant?.avatar_url ||
              null
            }
            isViewingCallConversation={activeConversation?.id === ongoingCall.conversation_id}
            onCallUpdated={() => {
              refreshOngoingCall(user.id);
              refreshPendingIncomingCall(user.id);
            }}
            onOpenConversation={
              activeConversation?.id === ongoingCall.conversation_id
                ? undefined
                : () => {
                    const existing = conversations.find((c) => c.id === ongoingCall.conversation_id);
                    if (existing) {
                      setIsViewingConnections(false);
                      setIsViewingSettings(false);
                      setIsCreatingGroup(false);
                      setViewingGroup(null);
                      setSelectedGroupId(null);
                      setActiveGroupSpace(null);
                      setActiveFeedPost(null);
                      handleOpenConversation(existing);
                    } else if (ongoingCall.caller_profile) {
                      handleAcceptGlobalCall(ongoingCall, ongoingCall.caller_profile);
                    }
                  }
            }
          />
        )}

        {/* Global Incoming Call Prompt (shown on any screen when not already viewing that conversation's inline banner) */}
        {incomingCall && (!activeConversation || activeConversation.id !== incomingCall.conversation_id) && (
          <GlobalIncomingCallBanner
            call={incomingCall}
            currentUserId={user.id}
            onAccept={(acceptedCall, callerProfile) => {
              setOngoingCall({ ...acceptedCall, caller_profile: callerProfile });
              handleAcceptGlobalCall(acceptedCall, callerProfile);
            }}
            onDismiss={() => {
              setIncomingCall(null);
              refreshPendingIncomingCall(user.id);
            }}
          />
        )}

        {/* Place Content */}
        <section 
          id="app-main-content"
          className="flex-1 flex flex-col min-h-0 overflow-hidden relative"
        >
          {activeConversation && activeConversation.other_participant ? (
            <ConversationView
              conversationId={activeConversation.id}
              currentUserId={user.id}
              partner={activeConversation.other_participant}
              isArchived={Boolean(activeConversation.is_archived)}
              initialReplyTarget={pendingReplyTarget}
              onInitialReplyConsumed={() => setPendingReplyTarget(null)}
              onBack={handleCloseConversation}
              allConversations={conversations}
              onSwitchConversation={handleOpenConversation}
            />
          ) : activeGroupSpace ? (
            <ActiveGroupView
              group={activeGroupSpace}
              currentUserId={user.id}
              initialCircle={initialCircleToOpen}
              onBackToHome={() => {
                setActiveGroupSpace(null);
                setReturnToGroupSpace(null);
                setInitialCircleToOpen(null);
                refreshUserGroups(user.id);
              }}
              onViewDetails={() => {
                setReturnToGroupSpace(activeGroupSpace);
                setSelectedGroupId(activeGroupSpace.id);
                setActiveGroupSpace(null);
                setInitialCircleToOpen(null);
              }}
              onLeaveSuccess={() => {
                setActiveGroupSpace(null);
                setReturnToGroupSpace(null);
                setInitialCircleToOpen(null);
                refreshUserGroups(user.id);
              }}
              onRefreshGroup={async () => {
                refreshUserGroups(user.id);
                if (activeGroupSpace) {
                  const detailsRes = await getGroupDetails(activeGroupSpace.id);
                  if (detailsRes.data) {
                    setActiveGroupSpace(detailsRes.data);
                  }
                }
              }}
            />
          ) : selectedGroupId ? (
            <GroupDetailView
              groupId={selectedGroupId}
              currentUserId={user.id}
              initialGroup={
                returnToGroupSpace && returnToGroupSpace.id === selectedGroupId
                  ? returnToGroupSpace
                  : null
              }
              hideEnterButton={Boolean(
                returnToGroupSpace && returnToGroupSpace.id === selectedGroupId
              )}
              onBack={() => {
                if (returnToGroupSpace && returnToGroupSpace.id === selectedGroupId) {
                  const restored = returnToGroupSpace;
                  setReturnToGroupSpace(null);
                  setSelectedGroupId(null);
                  setActiveGroupSpace(restored);
                } else {
                  setReturnToGroupSpace(null);
                  setSelectedGroupId(null);
                }
                refreshUserGroups(user.id);
              }}
              onEnterGroup={(grp) => {
                setReturnToGroupSpace(null);
                setSelectedGroupId(null);
                setActiveGroupSpace(grp);
              }}
              onLeaveSuccess={() => {
                setReturnToGroupSpace(null);
                setSelectedGroupId(null);
                refreshUserGroups(user.id);
              }}
            />
          ) : isCreatingGroup ? (
            <CreateGroupView
              currentUserId={user.id}
              onBack={() => setIsCreatingGroup(false)}
              onGroupCreated={(group) => {
                setIsCreatingGroup(false);
                setSelectedGroupId(group.id);
                refreshUserGroups(user.id);
              }}
            />
          ) : viewingGroup ? (
            <GroupArrivalView
              group={viewingGroup}
              onBack={() => setViewingGroup(null)}
              onCreateAnother={() => {
                setViewingGroup(null);
                setIsCreatingGroup(true);
              }}
            />
          ) : currentPlace === 'home' && isViewingConnections ? (
            <ConnectionsView
              currentUserId={user.id}
              initialTab={connectionsActiveTab}
              onBackToHome={() => setIsViewingConnections(false)}
              onOpenConversation={handleOpenConversationFromConnection}
              onIncomingSeen={() => setIncomingCount(0)}
            />
          ) : currentPlace === 'home' && !isViewingSettings ? (
            <HomeAuthenticatedView
              user={user}
              profile={profile}
              account={account}
              onSignOut={handleSignOut}
              isSigningOut={isSigningOut}
              onOpenConnections={handleOpenConnections}
              onNewChat={() => setIsNewChatOpen(true)}
              onFindPeople={() => setIsFindingPeople(true)}
              onCreateGroup={() => {
                setIsViewingConnections(false);
                setActiveConversation(null);
                setViewingGroup(null);
                setSelectedGroupId(null);
                setActiveGroupSpace(null);
                setIsCreatingGroup(true);
              }}
              activeGroups={activeUserGroups}
              isLoadingActiveGroups={isLoadingActiveGroups}
              onSelectGroup={handleOpenJoinedGroup}
              onFindGroups={() => {
                setIsDiscoveringGroups(true);
              }}
              incomingRequestsCount={incomingCount}
              connectionsCount={connectionsCount}
              connections={connectionsList}
              conversations={conversations}
              isLoadingConversations={isLoadingConversations}
              onRefreshConversations={() => refreshConversations(user.id)}
              onSelectConversation={handleOpenConversation}
              onOpenHistoryDrawer={(tab) => openHistoryDrawer(tab, false)}
            />
          ) : null}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingSettings && activeFeedPost && (
            <FeedPostDetailView
              post={activeFeedPost}
              currentUserId={user.id}
              onBack={() => setActiveFeedPost(null)}
              onMessageAuthor={
                activeFeedPost.audience === 'yours'
                  ? (post) => {
                      setActiveFeedPost(null);
                      handleOpenConversationFromConnection(
                        post.author_id,
                        {
                          id: post.author_id,
                          username: post.author_username,
                          display_name: post.author_display_name,
                          avatar_url: post.author_avatar_url,
                        },
                        buildFeedPostReplyTarget(post)
                      );
                    }
                  : undefined
              }
              onPostUpdated={(updated) => setActiveFeedPost(updated)}
              onPostDeleted={() => {
                setActiveFeedPost(null);
              }}
            />
          )}

          {!activeConversation && !activeFeedPost && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingSettings && currentPlace === 'feed' && (
            <FeedView
              currentUserId={user.id}
              audience={feedAudience}
              onAudienceChange={setFeedAudience}
              isComposeOpen={isFeedComposeOpen}
              onCloseCompose={() => setIsFeedComposeOpen(false)}
              onOpenCompose={() => setIsFeedComposeOpen(true)}
              isSearchOpen={isFeedSearchOpen}
              onCloseSearch={() => setIsFeedSearchOpen(false)}
              onSelectPost={(post) => setActiveFeedPost(post)}
              onMessageAuthor={(post) => {
                handleOpenConversationFromConnection(
                  post.author_id,
                  {
                    id: post.author_id,
                    username: post.author_username,
                    display_name: post.author_display_name,
                    avatar_url: post.author_avatar_url,
                  },
                  buildFeedPostReplyTarget(post)
                );
              }}
            />
          )}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingSettings && currentPlace === 'groups' && (
            <GroupsHubView
              activeGroups={activeUserGroups}
              pendingInvites={pendingGroupInvites}
              busyInviteId={busyGroupInviteId}
              isLoading={isLoadingActiveGroups}
              onSelectGroup={handleOpenJoinedGroup}
              onCreateGroup={handleStartCreateGroup}
              onFindGroups={() => setIsDiscoveringGroups(true)}
              onRespondInvite={async (inviteId, accept) => {
                if (busyGroupInviteId) return;
                setBusyGroupInviteId(inviteId);
                const res = await respondToGroupInvite(inviteId, accept);
                setBusyGroupInviteId(null);
                if (!res.error) {
                  setPendingGroupInvites((prev) => prev.filter((i) => i.id !== inviteId));
                  if (accept && res.data?.group_id) {
                    refreshUserGroups(user.id);
                    handleOpenJoinedGroup(res.data.group_id);
                  }
                }
              }}
              onRefresh={() => refreshUserGroups(user.id)}
            />
          )}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && currentPlace === 'more' && isViewingConnections ? (
            <ConnectionsView
              currentUserId={user.id}
              initialTab={connectionsActiveTab}
              onBackToHome={() => setIsViewingConnections(false)}
              onOpenConversation={handleOpenConversationFromConnection}
              onIncomingSeen={() => setIncomingCount(0)}
            />
          ) : !activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingSettings && !isViewingLibrary && !isViewingStreakSets && currentPlace === 'more' ? (
            <MoreView
              incomingRequestsCount={incomingCount}
              libraryCount={libraryCount}
              streakSetsCount={streakSetsCount}
              conversations={conversations}
              connections={connectionsList}
              userAvatarUrl={profile.avatar_url}
              userName={profile.display_name || profile.username}
              onOpenProfile={() => setCurrentPlace('profile')}
              onOpenConnections={() => handleOpenConnections('connections')}
              onOpenRequests={() => handleOpenConnections('incoming')}
              onFindPeople={() => setIsFindingPeople(true)}
              onOpenLibrary={() => setIsViewingLibrary(true)}
              onOpenStreakSets={() => setIsViewingStreakSets(true)}
              onSelectConversation={handleOpenConversation}
              onOpenConnectionChat={handleOpenConversationFromConnection}
            />
          ) : null}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingConnections && !isViewingSettings && isViewingLibrary ? (
            <LibraryView
              currentUserId={user.id}
              onBack={() => setIsViewingLibrary(false)}
              onOpenSource={handleOpenLibrarySource}
            />
          ) : null}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingConnections && !isViewingSettings && !isViewingLibrary && isViewingStreakSets ? (
            <StreakSetsView
              onBack={() => setIsViewingStreakSets(false)}
              onSetsCountChange={setStreakSetsCount}
            />
          ) : null}

          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && currentPlace === 'profile' && isViewingConnections ? (
            <ConnectionsView
              currentUserId={user.id}
              initialTab={connectionsActiveTab}
              onBackToHome={() => setIsViewingConnections(false)}
              onOpenConversation={handleOpenConversationFromConnection}
              onIncomingSeen={() => setIncomingCount(0)}
            />
          ) : !activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingSettings && currentPlace === 'profile' ? (
            <ProfileView
              user={user}
              profile={profile}
              account={account}
              connectionsCount={connectionsCount}
              blockedCount={blockedCount}
              onOpenConnections={() => handleOpenConnections('connections')}
              onOpenBlocked={() => handleOpenConnections('blocked')}
              onSignOut={handleSignOut}
              isSigningOut={isSigningOut}
              onProfileUpdated={(updatedProfile) => {
                setProfile(updatedProfile);
                if (account) {
                  saveCachedIdentity(user.id, updatedProfile, account, account.email);
                }
              }}
            />
          ) : null}
          {!activeConversation && !isCreatingGroup && !viewingGroup && !selectedGroupId && !activeGroupSpace && !isViewingConnections && isViewingSettings ? (
            <SettingsView
              user={user}
              profile={profile}
              blockedCount={blockedCount}
              activeSection={settingsSection}
              onChangeSection={setSettingsSection}
              onBack={() => {
                setSettingsSection(null);
                setIsViewingSettings(false);
              }}
              onOpenProfile={() => {
                setSettingsSection(null);
                setIsViewingSettings(false);
                setIsViewingConnections(false);
                setCurrentPlace('profile');
              }}
              onOpenBlocked={() => handleOpenConnections('blocked')}
              onSignOut={handleSignOut}
              isSigningOut={isSigningOut}
              onProfileUpdated={(updatedProfile) => {
                setProfile(updatedProfile);
                if (account) {
                  saveCachedIdentity(user.id, updatedProfile, account, account.email);
                }
              }}
            />
          ) : null}
        </section>

        {/* Left History & Archive Drawer */}
        <HistoryDrawer
          isOpen={isHistoryDrawerOpen}
          initialTab={historyDrawerTab}
          initialSearchFocused={historyDrawerSearchFocused}
          onClose={() => {
            setIsHistoryDrawerOpen(false);
            setHistoryDrawerSearchFocused(false);
          }}
          conversations={conversations}
          currentUserId={user.id}
          onSelectConversation={handleOpenConversation}
          onNewChat={() => setIsNewChatOpen(true)}
          onNewPost={() => {
            handleCloseConversation();
            setActiveFeedPost(null);
            setIsViewingConnections(false);
            setIsViewingSettings(false);
            setIsCreatingGroup(false);
            setViewingGroup(null);
            setSelectedGroupId(null);
            setActiveGroupSpace(null);
            setCurrentPlace('feed');
            setIsFeedComposeOpen(true);
          }}
          onNewGroup={handleStartCreateGroup}
          onFindPeople={() => setIsFindingPeople(true)}
          onOpenAccount={() => {
            setIsViewingConnections(false);
            setIsViewingSettings(true);
          }}
        />

        {/* Discover Groups Modal */}
        <DiscoverGroupsModal
          isOpen={isDiscoveringGroups}
          onClose={() => setIsDiscoveringGroups(false)}
          onSelectGroup={(groupId) => {
            setReturnToGroupSpace(null);
            setSelectedGroupId(groupId);
          }}
          onSelectInviteCode={(code) => {
            setPendingInviteCode(code);
          }}
        />

        {/* Join via Invite Link Sheet */}
        <JoinByInviteSheet
          inviteCode={pendingInviteCode}
          onClose={() => setPendingInviteCode(null)}
          onJoined={(groupId) => {
            setPendingInviteCode(null);
            refreshUserGroups(user.id);
            handleOpenJoinedGroup(groupId);
          }}
        />

        {/* Quick-Access Circles Sheet (across all active groups) */}
        <MyCirclesSheet
          isOpen={isMyCirclesOpen}
          activeGroups={activeUserGroups}
          onClose={() => setIsMyCirclesOpen(false)}
          onSelectCircle={async (circle) => {
            setIsMyCirclesOpen(false);
            const detailsRes = await getGroupDetails(circle.group_id);
            if (detailsRes.data) {
              setReturnToGroupSpace(null);
              setSelectedGroupId(null);
              setInitialCircleToOpen(circle);
              setActiveGroupSpace(detailsRes.data);
            } else {
              setReturnToGroupSpace(null);
              setSelectedGroupId(circle.group_id);
            }
          }}
        />

        {/* New Chat Sheet (Home + button: Connections + Find People) */}
        <NewChatSheet
          isOpen={isNewChatOpen}
          connections={connectionsList}
          onClose={() => setIsNewChatOpen(false)}
          onSelectConnection={handleOpenConversationFromConnection}
          onFindPeople={() => setIsFindingPeople(true)}
        />

        {/* Find People Discovery Modal */}
        {isFindingPeople && user && (
          <FindPeopleModal
            isOpen={isFindingPeople}
            onClose={() => {
              setIsFindingPeople(false);
              // Refresh counts in case new connection requests were sent/handled
              refreshConnectionCounts(user.id);
            }}
            currentUserId={user.id}
          />
        )}

        {/* Permanent Places Navigation (hidden when inside active conversation, connections, or group flow) */}
        {isInTopLevelPlace && (
          <Navigation 
            currentPlace={currentPlace} 
            variant={isLightShellPlace ? 'light' : 'dark-backdrop'}
            onSelectPlace={(place) => {
              handleCloseConversation();
              setActiveFeedPost(null);
              setIsFeedSearchOpen(false);
              setIsViewingConnections(false);
              setIsCreatingGroup(false);
              setViewingGroup(null);
              setSelectedGroupId(null);
              setActiveGroupSpace(null);
              setReturnToGroupSpace(null);
              setInitialCircleToOpen(null);
              setCurrentPlace(place);
            }}
            onPrimaryAction={
              currentPlace === 'home'
                ? () => setIsNewChatOpen(true)
                : currentPlace === 'feed'
                ? () => setIsFeedComposeOpen(true)
                : currentPlace === 'groups'
                ? handleStartCreateGroup
                : undefined
            }
            primaryActionLabel={
              currentPlace === 'groups'
                ? 'Create group'
                : currentPlace === 'feed'
                ? 'New post'
                : 'New chat'
            }
            incomingRequestsCount={incomingCount}
          />
        )}
      </main>
      <PWAInstallPrompt
        enabled={isInTopLevelPlace && currentPlace === 'home' && !isHistoryDrawerOpen && !isNewChatOpen && !isFindingPeople && !incomingCall && !ongoingCall}
        aboveDock={isInTopLevelPlace}
      />
      <OfflineIndicator />
    </div>
  );
}
