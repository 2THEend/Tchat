import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  Users,
  Inbox,
  MessageSquare,
  CircleDot,
  RefreshCw,
  AlertCircle,
  Pin,
  Phone,
} from 'lucide-react';
import {
  GroupDetails,
  GroupMessage,
  GroupMessageMedia,
  GroupRole,
  TchatCircle,
  TchatGroupMember,
} from '../../domains/groups/types';
import { GroupJoinRequestsModal } from './GroupJoinRequestsModal';
import { GroupLeaveModal } from './GroupLeaveModal';
import { JumpToBottomButton, NewMessagesDivider } from '../shared/JumpToBottomButton';
import { GroupMessageBubble } from './GroupMessageBubble';
import { GroupMessageComposer } from './GroupMessageComposer';
import { GroupCirclesSheet } from './GroupCirclesSheet';
import { CreateCircleModal } from './CreateCircleModal';
import { CircleConversationView } from './CircleConversationView';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import {
  getGroupJoinRequests,
  listGroupMembers,
  getGroupMessages,
  markGroupMessagesRead,
  sendGroupMessage,
  uploadGroupMediaFile,
} from '../../domains/groups/groupsService';
import { getGroupCircles } from '../../domains/groups/circlesService';
import {
  subscribeToGroupMessages,
  resyncGroupMessages,
} from '../../domains/groups/realtime';
import { onGroupEvent } from '../../domains/groups/events';
import { ReplyTarget, encodeReplyMessage, encodeSilentMessage } from '../../domains/groups/replyFormat';
import { useContainerReactions } from '../../domains/reactions/useContainerReactions';
import { deleteChatMessage } from '../../domains/messages/deleteMessage';
import { DeleteMessageSheet } from '../shared/DeleteMessageSheet';
import { reportChatMessage } from '../../domains/reports/chatReportsService';
import { FeedReportReason } from '../../domains/feed/types';
import { FeedReportSheet } from '../feed/FeedSafetySheets';
import { PinnedNoteBanner } from './PinnedNoteBanner';
import { RoomSettingsSheet } from './RoomSettingsSheet';
import {
  SlowModeSeconds,
  getRoomSettings,
  updateRoomSettings,
} from '../../domains/groups/roomSettingsService';
import { CheckInPromptBar } from '../shared/CheckInPromptBar';
import {
  dismissCheckIn,
  getCheckInPrompts,
  isCheckInDismissed,
  isRoomQuiet,
} from '../../domains/prompts/checkInPrompts';
import {
  RoomCall,
  RoomCallMode,
  getActiveRoomCall,
  joinRoomCall,
  startRoomCall,
  subscribeToRoomCallUpdates,
} from '../../domains/calls/roomCallsService';
import { RoomCallBannerCard, StartRoomCallSheet } from './RoomCallCard';
import { RoomCallModal } from './RoomCallModal';

interface ActiveGroupViewProps {
  group: GroupDetails;
  currentUserId: string;
  initialCircle?: TchatCircle | null;
  onBackToHome: () => void;
  onViewDetails: () => void;
  onLeaveSuccess: () => void;
  onRefreshGroup: () => void;
}

export function ActiveGroupView({
  group,
  currentUserId,
  initialCircle = null,
  onBackToHome,
  onViewDetails,
  onLeaveSuccess,
  onRefreshGroup,
}: ActiveGroupViewProps) {
  // Modal states
  const [isRequestsModalOpen, setIsRequestsModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  // Circle states
  const [circles, setCircles] = useState<TchatCircle[]>([]);
  const [isLoadingCircles, setIsLoadingCircles] = useState(true);
  const [isCirclesSheetOpen, setIsCirclesSheetOpen] = useState(false);
  const [selectedCircle, setSelectedCircle] = useState<TchatCircle | null>(initialCircle);
  const [isCreateCircleModalOpen, setIsCreateCircleModalOpen] = useState(false);

  // Long-press shortcut on top-right Circle button -> Create Circle
  const circlePressTimerRef = useRef<number | null>(null);
  const didLongPressCircleRef = useRef(false);

  // Profile modal state
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  // Message stream states
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState<boolean>(false);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const { reactionsByMessage, reactionNotice, toggleReaction, removeMessageReactions } = useContainerReactions(
    'group',
    group.id,
    currentUserId
  );
  const [messageToDelete, setMessageToDelete] = useState<GroupMessage | null>(null);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [messageToReport, setMessageToReport] = useState<GroupMessage | null>(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [pinnedNote, setPinnedNote] = useState<string | null>(null);
  const [slowModeSeconds, setSlowModeSeconds] = useState<SlowModeSeconds>(0);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);
  const [isRoomSettingsOpen, setIsRoomSettingsOpen] = useState<boolean>(false);
  const [isSavingRoomSettings, setIsSavingRoomSettings] = useState<boolean>(false);
  const [roomSettingsError, setRoomSettingsError] = useState<string | null>(null);
  const [promptsDismissed, setPromptsDismissed] = useState<boolean>(() =>
    isCheckInDismissed('group', group.id)
  );
  const [insertedPrompt, setInsertedPrompt] = useState<{ text: string; nonce: number } | null>(null);

  useEffect(() => {
    setPromptsDismissed(isCheckInDismissed('group', group.id));
    setInsertedPrompt(null);
  }, [group.id]);

  // #21: Group Room Call state (calm opt-in, no loud ringing)
  const [activeRoomCall, setActiveRoomCall] = useState<RoomCall | null>(null);
  const [isStartCallSheetOpen, setIsStartCallSheetOpen] = useState(false);
  const [isStartingRoomCall, setIsStartingRoomCall] = useState(false);
  const [startCallError, setStartCallError] = useState<string | null>(null);
  const [joinedRoomCallId, setJoinedRoomCallId] = useState<string | null>(null);
  const [joinedRoomCallVideo, setJoinedRoomCallVideo] = useState(false);
  const [isRoomCallMinimized, setIsRoomCallMinimized] = useState(false);

  // Member cache for enriching realtime messages
  const memberCacheRef = useRef<Map<string, TchatGroupMember>>(new Map());
  const lastSeqRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevLastIdRef = useRef<string | null>(null);
  const [showJumpButton, setShowJumpButton] = useState<boolean>(false);
  const [newBelowCount, setNewBelowCount] = useState<number>(0);
  const [firstNewMessageId, setFirstNewMessageId] = useState<string | null>(null);

  useEffect(() => {
    lastSeqRef.current = messages.length > 0 ? messages[messages.length - 1].sequence_number : 0;
  }, [messages]);

  useEffect(() => {
    prevLastIdRef.current = null;
    isNearBottomRef.current = true;
    setShowJumpButton(false);
    setNewBelowCount(0);
    setFirstNewMessageId(null);
  }, [group.id]);

  const userRole: GroupRole = group.membership?.role || 'member';
  const isAdminOrMod = userRole === 'admin' || userRole === 'mod';

  const isExpired = new Date(group.expires_at).getTime() <= Date.now();
  const isGroupActive = group.lifecycle_status === 'active' && !isExpired;

  // Formatted expiry
  const expiresDate = new Date(group.expires_at);
  const expiresFormatted = expiresDate.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  // Fetch circles for this group (for header badge & sheet)
  const fetchCircles = useCallback(async () => {
    const res = await getGroupCircles(group.id);
    if (res.data) {
      setCircles(res.data);
    }
    setIsLoadingCircles(false);
  }, [group.id]);

  useEffect(() => {
    setIsLoadingCircles(true);
    fetchCircles();
  }, [fetchCircles]);

  const fetchRoomSettings = useCallback(async () => {
    const res = await getRoomSettings('group', group.id);
    if (res.data) {
      setPinnedNote(res.data.pinned_note);
      setSlowModeSeconds(res.data.slow_mode_seconds);
      setCooldownRemaining(res.data.cooldown_remaining_seconds);
    }
  }, [group.id]);

  useEffect(() => {
    fetchRoomSettings();
  }, [fetchRoomSettings]);

  const fetchActiveCall = useCallback(async () => {
    const res = await getActiveRoomCall('group', group.id);
    if (!res.error) {
      setActiveRoomCall(res.data || null);
      if (joinedRoomCallId && (!res.data || res.data.id !== joinedRoomCallId)) {
        setJoinedRoomCallId(null);
        setIsRoomCallMinimized(false);
      }
    }
  }, [group.id, joinedRoomCallId]);

  useEffect(() => {
    void fetchActiveCall();
    return subscribeToRoomCallUpdates('group', group.id, activeRoomCall?.id || null, () => {
      void fetchActiveCall();
    });
  }, [group.id, activeRoomCall?.id, fetchActiveCall]);

  const handleOpenRoomCallButton = async () => {
    if (activeRoomCall) {
      if (joinedRoomCallId === activeRoomCall.id) {
        setIsRoomCallMinimized(false);
        return;
      }
      const res = await joinRoomCall(activeRoomCall.id, activeRoomCall.mode === 'video');
      if (res.data) {
        setActiveRoomCall(res.data);
        setJoinedRoomCallVideo(res.data.mode === 'video');
        setJoinedRoomCallId(res.data.id);
        setIsRoomCallMinimized(false);
      }
      return;
    }
    setStartCallError(null);
    setIsStartCallSheetOpen(true);
  };

  const handleStartRoomCall = async (mode: RoomCallMode, title: string) => {
    setIsStartingRoomCall(true);
    setStartCallError(null);
    const res = await startRoomCall('group', group.id, mode, title);
    setIsStartingRoomCall(false);
    if (res.error || !res.data) {
      setStartCallError(res.error || 'Could not start call.');
      return;
    }
    setIsStartCallSheetOpen(false);
    setActiveRoomCall(res.data);
    setJoinedRoomCallVideo(mode === 'video');
    setJoinedRoomCallId(res.data.id);
    setIsRoomCallMinimized(false);
  };

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const t = window.setTimeout(() => {
      setCooldownRemaining((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [cooldownRemaining]);

  useEffect(() => {
    return () => {
      if (circlePressTimerRef.current !== null) {
        window.clearTimeout(circlePressTimerRef.current);
      }
    };
  }, []);

  // 1. Fetch group members to populate member cache for sender resolution
  useEffect(() => {
    let isMounted = true;
    listGroupMembers(group.id).then((res) => {
      if (isMounted && res.data) {
        const cache = new Map<string, TchatGroupMember>();
        res.data.forEach((m) => cache.set(m.user_id, m));
        memberCacheRef.current = cache;
      }
    });
    return () => {
      isMounted = false;
    };
  }, [group.id]);

  // 2. Fetch pending requests for Admin/Mod
  useEffect(() => {
    if (!isAdminOrMod) return;

    let isMounted = true;
    getGroupJoinRequests(group.id).then((res) => {
      if (isMounted && res.data) {
        setPendingRequestsCount(res.data.length);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [group.id, isAdminOrMod]);

  // 3. Mark messages read helper
  const advanceReadMarker = useCallback(async (msgId: string) => {
    try {
      await markGroupMessagesRead(group.id, msgId);
    } catch {
      // Non-blocking
    }
  }, [group.id]);

  // 4. Initial messages fetch
  useEffect(() => {
    let isMounted = true;
    setIsLoadingMessages(true);
    setFetchError(null);

    getGroupMessages(group.id, 50).then((res) => {
      if (!isMounted) return;
      setIsLoadingMessages(false);

      if (res.error) {
        setFetchError(res.error);
        return;
      }

      if (res.data) {
        setMessages(res.data);
        setHasMoreOlder(res.data.length >= 50);

        if (res.data.length > 0) {
          const latest = res.data[res.data.length - 1];
          advanceReadMarker(latest.id);
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [group.id, advanceReadMarker]);

  const handleStreamScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 140;
    isNearBottomRef.current = nearBottom;
    setShowJumpButton(!nearBottom);
    if (nearBottom) {
      setNewBelowCount(0);
    }
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
    setNewBelowCount(0);
    setShowJumpButton(false);
    isNearBottomRef.current = true;
  };

  // Smart auto-scroll: follow bottom unless user scrolled up (ignore pagination prepends)
  useEffect(() => {
    if (isLoadingMessages || messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    const isInitial = prevLastIdRef.current === null;
    const isNewLast = prevLastIdRef.current !== lastMsg.id;
    prevLastIdRef.current = lastMsg.id;

    if (isInitial) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      return;
    }

    if (!isNewLast) return;

    if (lastMsg.sender_id === currentUserId || isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setNewBelowCount(0);
    } else {
      setNewBelowCount((c) => c + 1);
      setFirstNewMessageId((prev) => prev || lastMsg.id);
      setShowJumpButton(true);
    }
  }, [messages, isLoadingMessages, currentUserId]);

  // 5. Load older messages (pagination)
  const handleLoadOlder = async () => {
    if (isLoadingOlder || messages.length === 0) return;

    const oldestMsg = messages[0];
    const beforeSeq = oldestMsg.sequence_number;
    setIsLoadingOlder(true);

    const res = await getGroupMessages(group.id, 30, beforeSeq);
    setIsLoadingOlder(false);

    if (res.data && res.data.length > 0) {
      setMessages((prev) => [...res.data!, ...prev]);
      setHasMoreOlder(res.data.length >= 30);
    } else {
      setHasMoreOlder(false);
    }
  };

  // 6. Realtime subscription
  useEffect(() => {
    const unsub = subscribeToGroupMessages({
      groupId: group.id,
      onMessage: (rawMessage) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === rawMessage.id)) {
            return prev;
          }

          const enriched = { ...rawMessage };
          if (!enriched.sender) {
            const cachedMember = memberCacheRef.current.get(rawMessage.sender_id);
            if (cachedMember) {
              enriched.sender = {
                id: cachedMember.user_id,
                username: cachedMember.username,
                display_name: cachedMember.display_name,
                avatar_url: cachedMember.avatar_url,
                role: cachedMember.role,
              };
            }
          }

          if (rawMessage.media_asset_id && !rawMessage.media) {
            getGroupMessages(group.id, 5, undefined, rawMessage.sequence_number - 1).then((res) => {
              if (res.data && res.data.length > 0) {
                setMessages((curr) => {
                  const updated = [...curr];
                  res.data!.forEach((m) => {
                    const idx = updated.findIndex((u) => u.id === m.id);
                    if (idx >= 0) {
                      updated[idx] = m;
                    }
                  });
                  return updated;
                });
              }
            });
          }

          return [...prev, enriched];
        });

        advanceReadMarker(rawMessage.id);
      },
      onMessageDeleted: (deletedId) => {
        setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        removeMessageReactions(deletedId);
      },
      onResyncRequired: async () => {
        const lastSeq = lastSeqRef.current;
        const catchup = await resyncGroupMessages(group.id, lastSeq);
        if (catchup.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const fresh = catchup.filter((m) => !existingIds.has(m.id));
            return [...prev, ...fresh];
          });
        }
      },
      onError: (err) => {
        console.warn('[ActiveGroupView] Realtime subscription notice:', err);
      },
    });

    return unsub;
  }, [group.id, advanceReadMarker, removeMessageReactions]);

  // 7. Domain event listeners
  useEffect(() => {
    const unsub = onGroupEvent((evt) => {
      if (evt.groupId !== group.id) return;

      if (evt.type === 'group:circle_created' || evt.type === 'group:refreshed') {
        fetchCircles();
      }

      if (evt.type === 'group:media_saved' && evt.payload?.mediaAssetId) {
        setMessages((prev) =>
          prev.map((msg) => {
            if (msg.media && msg.media.id === evt.payload?.mediaAssetId) {
              return {
                ...msg,
                media: {
                  ...msg.media,
                  is_saved: true,
                },
              };
            }
            return msg;
          })
        );
      }

      if (
        evt.type === 'group:member_removed' ||
        evt.type === 'group:member_banned' ||
        evt.type === 'group:role_changed'
      ) {
        onRefreshGroup();
      }
    });

    return unsub;
  }, [group.id, onRefreshGroup, fetchCircles]);

  // 8. Send message handler
  const handleSendMessage = async (
    content: string,
    mediaAssetId?: string,
    options?: { silent?: boolean }
  ) => {
    const replyEncoded = replyingTo
      ? encodeReplyMessage(replyingTo, content)
      : content;
    const finalContent = options?.silent
      ? encodeSilentMessage(replyEncoded)
      : replyEncoded;

    const res = await sendGroupMessage(
      group.id,
      finalContent,
      mediaAssetId ? 'media' : 'text',
      mediaAssetId
    );

    if (res.error) {
      return { error: res.error };
    }

    setReplyingTo(null);

    if (res.data) {
      const authoritativeMsg: GroupMessage = res.data;
      setMessages((prev) => {
        if (prev.some((m) => m.id === authoritativeMsg.id)) {
          return prev;
        }
        return [...prev, authoritativeMsg];
      });

      advanceReadMarker(authoritativeMsg.id);
    }

    if (!isAdminOrMod && slowModeSeconds > 0) {
      setCooldownRemaining(slowModeSeconds);
    }

    return { error: null };
  };

  // 9. Upload media handler
  const handleUploadMedia = async (file: File, options?: { allowRecipientSave?: boolean }) => {
    return await uploadGroupMediaFile(group.id, file, options);
  };

  // 10. Saved media in-state updater
  const handleMediaSaved = (updatedAsset: GroupMessageMedia) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.media && msg.media.id === updatedAsset.id) {
          return {
            ...msg,
            media: updatedAsset,
          };
        }
        return msg;
      })
    );
  };

  const handleConfirmDeleteMessage = async () => {
    if (!messageToDelete || isDeletingMessage) return;
    setIsDeletingMessage(true);
    setDeleteError(null);
    const res = await deleteChatMessage('group', group.id, messageToDelete.id);
    setIsDeletingMessage(false);
    if (!res.deleted) {
      setDeleteError(res.error || 'Could not remove message.');
      return;
    }
    const deletedId = messageToDelete.id;
    setMessages((prev) => prev.filter((m) => m.id !== deletedId));
    removeMessageReactions(deletedId);
    setMessageToDelete(null);
  };

  const handleSubmitReport = async (reason: FeedReportReason, details: string) => {
    if (!messageToReport || isSubmittingReport) return;
    setIsSubmittingReport(true);
    setReportError(null);
    const res = await reportChatMessage({
      scope: 'group',
      containerId: group.id,
      messageId: messageToReport.id,
      reason,
      details,
    });
    setIsSubmittingReport(false);
    if (res.error) {
      setReportError(res.error);
      return;
    }
    setMessageToReport(null);
    setReportNotice('Report sent. Thanks for keeping Tchat calm.');
    window.setTimeout(() => setReportNotice(null), 3200);
  };

  const handleSaveRoomSettings = async (note: string | null, slowSecs: SlowModeSeconds) => {
    if (isSavingRoomSettings) return;
    setIsSavingRoomSettings(true);
    setRoomSettingsError(null);
    const res = await updateRoomSettings('group', group.id, {
      pinnedNote: note,
      updateNote: true,
      slowModeSeconds: slowSecs,
    });
    setIsSavingRoomSettings(false);
    if (res.error || !res.data) {
      setRoomSettingsError(res.error || 'Could not save settings.');
      return;
    }
    setPinnedNote(res.data.pinned_note);
    setSlowModeSeconds(res.data.slow_mode_seconds);
    setIsRoomSettingsOpen(false);
  };

  // Circle button tap vs long-press
  const handleCirclePointerDown = () => {
    didLongPressCircleRef.current = false;
    if (!isGroupActive) return;
    circlePressTimerRef.current = window.setTimeout(() => {
      didLongPressCircleRef.current = true;
      setIsCreateCircleModalOpen(true);
    }, 450);
  };

  const clearCirclePress = () => {
    if (circlePressTimerRef.current !== null) {
      window.clearTimeout(circlePressTimerRef.current);
      circlePressTimerRef.current = null;
    }
  };

  const handleCircleClick = () => {
    if (didLongPressCircleRef.current) {
      didLongPressCircleRef.current = false;
      return;
    }
    setIsCirclesSheetOpen(true);
  };

  // If viewing a Circle, render CircleConversationView
  if (selectedCircle) {
    return (
      <CircleConversationView
        circle={selectedCircle}
        parentGroup={group}
        currentUserId={currentUserId}
        onBackToGroup={() => {
          setSelectedCircle(null);
          fetchCircles();
        }}
        onCircleUpdated={() => {
          fetchCircles();
          onRefreshGroup();
        }}
      />
    );
  }

  return (
    <div
      id="active-group-view"
      className="flex-1 flex flex-col h-full bg-[#F2F2F5] text-neutral-900 overflow-hidden"
    >
      {/* 1. Clean iOS Header: [<]  [Cover + Name / Expiry]  [Circles] */}
      <header className="shrink-0 bg-[#F2F2F5]/90 backdrop-blur-md px-3.5 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 border-b border-black/[0.06] flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            id="btn-back-to-home-from-group"
            type="button"
            onClick={onBackToHome}
            aria-label="Go back"
            className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95 shrink-0"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
          </button>

          {/* Tappable Group Identity -> opens Group Info */}
          <button
            type="button"
            onClick={onViewDetails}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer active:opacity-75 transition-opacity"
            title="Group info"
          >
            <div className="w-9 h-9 rounded-[12px] bg-white ring-[0.5px] ring-black/[0.08] overflow-hidden flex items-center justify-center shrink-0">
              {group.cover_url ? (
                <img
                  src={group.cover_url}
                  alt={group.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Users className="w-4 h-4 text-neutral-400" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="text-[16px] font-bold tracking-[-0.02em] text-neutral-900 truncate leading-tight">
                {group.name}
              </h1>
              <p className="text-[12px] text-neutral-500 truncate tabular-nums leading-tight mt-0.5">
                {isExpired ? 'Ended' : `Ends ${expiresFormatted}`}
              </p>
            </div>
          </button>
        </div>

        {/* Right Controls: Room Call + optional Pin/Slow Mode (admin/mod) + Circles */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isGroupActive && (
            <button
              id="btn-group-room-call"
              type="button"
              onClick={() => void handleOpenRoomCallButton()}
              className={`relative w-10 h-10 rounded-full ios-glass flex items-center justify-center transition-transform duration-[120ms] cursor-pointer active:scale-95 shrink-0 ${
                activeRoomCall ? 'text-[#248A3D]' : 'text-neutral-700'
              }`}
              title={activeRoomCall ? 'Join live room call' : 'Start a room call'}
              aria-label={activeRoomCall ? 'Join live room call' : 'Start a room call'}
            >
              <Phone className="w-[17px] h-[17px] stroke-[1.9]" />
              {activeRoomCall && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#34C759] ring-2 ring-[#F2F2F5]" />
              )}
            </button>
          )}

          {isAdminOrMod && isGroupActive && (
            <button
              id="btn-open-group-room-settings"
              type="button"
              onClick={() => {
                setRoomSettingsError(null);
                setIsRoomSettingsOpen(true);
              }}
              className={`w-10 h-10 rounded-full ios-glass flex items-center justify-center transition-transform duration-[120ms] cursor-pointer active:scale-95 shrink-0 ${
                pinnedNote || slowModeSeconds > 0 ? 'text-[#007AFF]' : 'text-neutral-700'
              }`}
              title="Pinned note & slow mode"
              aria-label="Pinned note and slow mode"
            >
              <Pin className="w-[17px] h-[17px] stroke-[1.9]" />
            </button>
          )}

          <button
            id="btn-open-group-circles-header"
            type="button"
            onPointerDown={handleCirclePointerDown}
            onPointerUp={clearCirclePress}
            onPointerLeave={clearCirclePress}
            onPointerCancel={clearCirclePress}
            onContextMenu={(e) => {
              if (!isGroupActive) return;
              e.preventDefault();
              clearCirclePress();
              setIsCreateCircleModalOpen(true);
            }}
            onClick={handleCircleClick}
            className="relative w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95 shrink-0"
            title={circles.length > 0 ? `${circles.length} active circles (hold to start new)` : 'Circles (hold to start new)'}
            aria-label="Circles"
          >
            <CircleDot className="w-[18px] h-[18px] stroke-[1.9]" />
            {circles.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#007AFF] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-[#F2F2F5]">
                {circles.length}
              </span>
            )}
          </button>
        </div>
      </header>

      <PinnedNoteBanner
        note={pinnedNote}
        slowModeSeconds={slowModeSeconds}
        canManage={isAdminOrMod && isGroupActive}
        onEdit={() => {
          setRoomSettingsError(null);
          setIsRoomSettingsOpen(true);
        }}
      />

      {activeRoomCall && isGroupActive && (
        <RoomCallBannerCard
          call={activeRoomCall}
          currentUserId={currentUserId}
          onJoinOrOpen={() => void handleOpenRoomCallButton()}
        />
      )}

      {/* Admin/Mod Pending Requests Notification Banner */}
      {isAdminOrMod && pendingRequestsCount > 0 && (
        <button
          id="active-group-pending-requests-banner"
          type="button"
          onClick={() => setIsRequestsModalOpen(true)}
          className="shrink-0 px-4 py-2.5 bg-orange-50/90 border-b border-orange-200/70 flex items-center justify-between text-[13px] text-orange-800 cursor-pointer hover:bg-orange-100/70 transition-colors select-none text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Inbox className="w-4 h-4 text-orange-600 shrink-0" />
            <span className="truncate font-medium">
              {pendingRequestsCount} join {pendingRequestsCount === 1 ? 'request' : 'requests'} waiting
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white/80 text-[12px] font-semibold text-orange-700 shrink-0">
            Review
          </span>
        </button>
      )}

      {reportNotice && (
        <div className="shrink-0 px-4 py-2 bg-[#007AFF]/[0.08] border-b border-[#007AFF]/15 text-[#007AFF] text-[12.5px] font-medium text-center">
          {reportNotice}
        </div>
      )}

      {reactionNotice && (
        <div className="shrink-0 px-4 py-2 bg-red-50 border-b border-red-200/70 flex items-center gap-2 text-[12.5px] text-red-700">
          <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
          <span className="flex-1">{reactionNotice}</span>
        </div>
      )}

      {/* 2. Message Stream Container */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollContainerRef}
          id="group-message-stream"
          onScroll={handleStreamScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-1"
        >
        {isLoadingMessages && (
          <div className="flex flex-col items-center justify-center py-12 text-neutral-500 gap-2">
            <div className="w-5 h-5 border-2 border-black/[0.12] border-t-neutral-600 rounded-full animate-spin" />
            <p className="text-[13.5px]">Loading messages...</p>
          </div>
        )}

        {!isLoadingMessages && fetchError && (
          <div className="my-6 p-4 rounded-[22px] ios-tile text-neutral-800 text-[13.5px] flex flex-col items-center text-center gap-2">
            <AlertCircle className="w-5 h-5 text-[#FF3B30]" />
            <p className="text-neutral-600">{fetchError}</p>
            <button
              type="button"
              onClick={() => {
                setIsLoadingMessages(true);
                setFetchError(null);
                getGroupMessages(group.id, 50).then((res) => {
                  setIsLoadingMessages(false);
                  if (res.data) setMessages(res.data);
                  if (res.error) setFetchError(res.error);
                });
              }}
              className="mt-1 h-9 px-4 rounded-full bg-black/[0.06] hover:bg-black/[0.1] text-neutral-900 text-[13.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!isLoadingMessages && hasMoreOlder && (
          <div className="flex justify-center pb-3">
            <button
              type="button"
              id="btn-load-older-group-messages"
              onClick={handleLoadOlder}
              disabled={isLoadingOlder}
              className="h-8 px-4 rounded-full bg-white ring-[0.5px] ring-black/[0.08] hover:bg-[#FAFAFC] text-neutral-600 text-[12.5px] font-medium transition-colors cursor-pointer flex items-center gap-2"
            >
              {isLoadingOlder && (
                <div className="w-3.5 h-3.5 border-2 border-black/[0.15] border-t-neutral-600 rounded-full animate-spin" />
              )}
              <span>Load earlier messages</span>
            </button>
          </div>
        )}

        {!isLoadingMessages && !fetchError && messages.length === 0 && (
          <div
            id="group-empty-state"
            className="h-full flex flex-col items-center justify-center p-6 text-center select-none"
          >
            <div className="w-12 h-12 rounded-[16px] bg-white ring-[0.5px] ring-black/[0.07] shadow-sm flex items-center justify-center text-neutral-400 mb-3">
              <MessageSquare className="w-5 h-5 stroke-[1.8]" />
            </div>
            <h2 className="text-[17px] font-semibold text-neutral-900 mb-1">
              Welcome to {group.name}
            </h2>
            <p className="text-[13.5px] text-neutral-500 tabular-nums">
              {isExpired ? 'This group has ended.' : `Ends ${expiresFormatted}`}
            </p>
          </div>
        )}

        {!isLoadingMessages &&
          messages.map((msg, index) => {
            const prevMsg = index > 0 ? messages[index - 1] : null;
            const isSameSender = prevMsg ? prevMsg.sender_id === msg.sender_id : false;
            const isCloseInTime = prevMsg
              ? new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() < 5 * 60 * 1000
              : false;

            const showSenderHeader = !isSameSender || !isCloseInTime || msg.message_type === 'system';

            return (
              <React.Fragment key={msg.id}>
                {firstNewMessageId === msg.id && <NewMessagesDivider />}
                <GroupMessageBubble
                  message={msg}
                  currentUserId={currentUserId}
                  groupId={group.id}
                  showSenderHeader={showSenderHeader}
                  onMediaSaved={handleMediaSaved}
                  onOpenProfile={setViewingProfileUserId}
                  onReply={isGroupActive ? setReplyingTo : undefined}
                  reactions={reactionsByMessage[msg.id] || []}
                  onToggleReaction={isGroupActive ? toggleReaction : undefined}
                  canDelete={
                    msg.message_type !== 'system' &&
                    (msg.sender_id === currentUserId || isAdminOrMod)
                  }
                  onRequestDelete={(target) => {
                    setDeleteError(null);
                    setMessageToDelete(target);
                  }}
                  onRequestReport={(target) => {
                    setReportError(null);
                    setMessageToReport(target);
                  }}
                />
              </React.Fragment>
            );
          })}

          <div ref={messagesEndRef} />
        </div>
        <JumpToBottomButton
          visible={showJumpButton}
          newCount={newBelowCount}
          onClick={() => scrollToBottom('smooth')}
        />
      </div>

      {/* 3. Quiet check-in prompts + Composer */}
      {!isLoadingMessages &&
        isGroupActive &&
        !promptsDismissed &&
        isRoomQuiet(messages.length > 0 ? messages[messages.length - 1].created_at : null) && (
          <CheckInPromptBar
            prompts={getCheckInPrompts('group', group.id)}
            onSelectPrompt={(prompt) => {
              setInsertedPrompt({ text: prompt, nonce: Date.now() });
              dismissCheckIn('group', group.id);
              setPromptsDismissed(true);
            }}
            onDismiss={() => {
              dismissCheckIn('group', group.id);
              setPromptsDismissed(true);
            }}
          />
        )}

      <div className="shrink-0">
        <GroupMessageComposer
          groupId={group.id}
          isGroupActive={isGroupActive}
          lifecycleStatus={group.lifecycle_status}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          onSendMessage={handleSendMessage}
          onUploadMedia={handleUploadMedia}
          cooldownRemaining={isAdminOrMod ? 0 : cooldownRemaining}
          insertedPrompt={insertedPrompt}
        />
      </div>

      {/* Sheets & Modals */}
      <GroupCirclesSheet
        isOpen={isCirclesSheetOpen}
        groupName={group.name}
        circles={circles}
        isLoading={isLoadingCircles}
        isGroupActive={isGroupActive}
        onClose={() => setIsCirclesSheetOpen(false)}
        onSelectCircle={(c) => setSelectedCircle(c)}
        onOpenCreateCircle={() => setIsCreateCircleModalOpen(true)}
      />

      <CreateCircleModal
        groupId={group.id}
        isOpen={isCreateCircleModalOpen}
        onClose={() => setIsCreateCircleModalOpen(false)}
        onCreated={(newCircle) => {
          fetchCircles();
          setSelectedCircle(newCircle);
        }}
      />

      <GroupJoinRequestsModal
        groupId={group.id}
        groupName={group.name}
        isOpen={isRequestsModalOpen}
        onClose={() => setIsRequestsModalOpen(false)}
        onRequestProcessed={() => {
          onRefreshGroup();
          getGroupJoinRequests(group.id).then((res) => {
            if (res.data) setPendingRequestsCount(res.data.length);
          });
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

      <OtherUserProfileModal
        targetUserId={viewingProfileUserId}
        currentUserId={currentUserId}
        isOpen={Boolean(viewingProfileUserId)}
        onClose={() => setViewingProfileUserId(null)}
      />

      <DeleteMessageSheet
        isOpen={Boolean(messageToDelete)}
        mode={messageToDelete?.sender_id === currentUserId ? 'unsend' : 'delete'}
        isPending={isDeletingMessage}
        error={deleteError}
        onConfirm={handleConfirmDeleteMessage}
        onClose={() => {
          if (!isDeletingMessage) {
            setMessageToDelete(null);
            setDeleteError(null);
          }
        }}
      />

      <FeedReportSheet
        isOpen={Boolean(messageToReport)}
        isSubmitting={isSubmittingReport}
        error={reportError}
        onSubmit={handleSubmitReport}
        onClose={() => {
          if (!isSubmittingReport) {
            setMessageToReport(null);
            setReportError(null);
          }
        }}
      />

      <RoomSettingsSheet
        isOpen={isRoomSettingsOpen}
        roomName={group.name}
        initialNote={pinnedNote}
        initialSlowMode={slowModeSeconds}
        isSaving={isSavingRoomSettings}
        error={roomSettingsError}
        onSave={handleSaveRoomSettings}
        onClose={() => {
          if (!isSavingRoomSettings) {
            setIsRoomSettingsOpen(false);
            setRoomSettingsError(null);
          }
        }}
      />

      {isStartCallSheetOpen && (
        <StartRoomCallSheet
          roomName={group.name}
          isStarting={isStartingRoomCall}
          error={startCallError}
          onClose={() => setIsStartCallSheetOpen(false)}
          onStart={(mode, title) => void handleStartRoomCall(mode, title)}
        />
      )}

      {activeRoomCall && joinedRoomCallId === activeRoomCall.id && (
        <RoomCallModal
          call={activeRoomCall}
          roomName={group.name}
          currentUserId={currentUserId}
          initialVideo={joinedRoomCallVideo}
          isMinimized={isRoomCallMinimized}
          canEndForAll={activeRoomCall.started_by === currentUserId || isAdminOrMod}
          onMinimize={() => setIsRoomCallMinimized(true)}
          onLeft={() => {
            setJoinedRoomCallId(null);
            setIsRoomCallMinimized(false);
            void fetchActiveCall();
          }}
        />
      )}
    </div>
  );
}
