import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  Users,
  MoreHorizontal,
  LogOut,
  PowerOff,
  AlertCircle,
  Loader2,
  Plus,
  Camera,
  Image as ImageIcon,
  Lock,
  CircleDot,
  Mic,
  BellOff,
  Copy,
  Trash2,
  Flag,
  Pin,
  Smile,
  Phone,
} from 'lucide-react';
import {
  CircleMessage,
  GroupDetails,
  TchatCircle,
} from '../../domains/groups/types';
import {
  getCircleMessages,
  joinCircle,
  leaveCircle,
  endCircle,
  sendCircleMessage,
  markCircleMessagesRead,
  uploadCircleMediaFile,
} from '../../domains/groups/circlesService';
import {
  subscribeToCircleMessages,
  resyncCircleMessages,
} from '../../domains/groups/realtime';
import { getMediaAssetById } from '../../domains/media/mediaService';
import { CircleMembersModal } from './CircleMembersModal';
import { GroupMediaBubble } from './GroupMediaBubble';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import { FeedVoiceRecorder } from '../feed/FeedVoiceRecorder';
import { JumpToBottomButton, NewMessagesDivider } from '../shared/JumpToBottomButton';
import { SendMessageButton } from '../shared/SendMessageButton';
import { StickerGifPicker } from '../shared/StickerGifPicker';
import { InAppCameraModal } from '../shared/InAppCameraModal';
import {
  clearRoomDraft,
  getRoomDraft,
  storeRoomDraft,
} from '../../domains/conversations/conversationState';
import {
  encodeSilentMessage,
  encodeStickerMessage,
  isSilentMessage,
  parseStickerMessage,
  stripSilentMarker,
} from '../../domains/groups/replyFormat';
import { FeedMediaDraft } from '../../domains/feed/types';
import { MediaAttachmentPreview } from '../conversations/MediaAttachmentPreview';
import { MessageReactionPills, QuickReactionBar } from '../shared/MessageReactions';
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
import { CircleRecapCard } from './CircleRecapCard';
import {
  computeCircleRecap,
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

interface CircleConversationViewProps {
  circle: TchatCircle;
  parentGroup: GroupDetails;
  currentUserId: string;
  onBackToGroup: () => void;
  onCircleUpdated?: () => void;
}

export function CircleConversationView({
  circle: initialCircle,
  parentGroup,
  currentUserId,
  onBackToGroup,
  onCircleUpdated,
}: CircleConversationViewProps) {
  const [circle, setCircle] = useState<TchatCircle>(initialCircle);
  const [messages, setMessages] = useState<CircleMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isEndModalOpen, setIsEndModalOpen] = useState(false);
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  const [inputText, setInputText] = useState(() => getRoomDraft('circle', initialCircle.id));
  const [isSending, setIsSending] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [pendingVoiceFile, setPendingVoiceFile] = useState<File | null>(null);
  const [allowRecipientSave, setAllowRecipientSave] = useState(true);

  const lastSeqRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevLastIdRef = useRef<string | null>(null);
  const [showJumpButton, setShowJumpButton] = useState<boolean>(false);
  const [newBelowCount, setNewBelowCount] = useState<number>(0);
  const [firstNewMessageId, setFirstNewMessageId] = useState<string | null>(null);
  const [contextMenuMsg, setContextMenuMsg] = useState<CircleMessage | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  const lastTouchReactAtRef = useRef<number>(0);
  const { reactionsByMessage, reactionNotice, toggleReaction, removeMessageReactions } = useContainerReactions(
    'circle',
    circle.id,
    currentUserId
  );
  const [messageToDelete, setMessageToDelete] = useState<CircleMessage | null>(null);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [messageToReport, setMessageToReport] = useState<CircleMessage | null>(null);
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
    isCheckInDismissed('circle', initialCircle.id)
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPromptsDismissed(isCheckInDismissed('circle', circle.id));
    setInputText(getRoomDraft('circle', circle.id));
  }, [circle.id]);

  // #21: Circle Room Call state (calm opt-in, no loud ringing)
  const [activeRoomCall, setActiveRoomCall] = useState<RoomCall | null>(null);
  const [isStartCallSheetOpen, setIsStartCallSheetOpen] = useState(false);
  const [isStartingRoomCall, setIsStartingRoomCall] = useState(false);
  const [startCallError, setStartCallError] = useState<string | null>(null);
  const [joinedRoomCallId, setJoinedRoomCallId] = useState<string | null>(null);
  const [joinedRoomCallVideo, setJoinedRoomCallVideo] = useState(false);
  const [isRoomCallMinimized, setIsRoomCallMinimized] = useState(false);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!contextMenuMsg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenuMsg(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextMenuMsg]);

  useEffect(() => {
    lastSeqRef.current = messages.length > 0 ? messages[messages.length - 1].sequence_number : 0;
  }, [messages]);

  useEffect(() => {
    prevLastIdRef.current = null;
    isNearBottomRef.current = true;
    setShowJumpButton(false);
    setNewBelowCount(0);
    setFirstNewMessageId(null);
  }, [circle.id]);

  const isExpired =
    circle.lifecycle_status === 'expired' ||
    new Date(circle.expires_at).getTime() <= Date.now();
  const isParentGroupActive =
    parentGroup.lifecycle_status === 'active' &&
    new Date(parentGroup.expires_at).getTime() > Date.now();
  const canInteract =
    circle.lifecycle_status === 'active' &&
    !isExpired &&
    isParentGroupActive &&
    circle.is_member;

  const isAdminOrMod =
    parentGroup.membership?.role === 'admin' ||
    parentGroup.membership?.role === 'mod';
  const canManageRoomSettings = (circle.created_by === currentUserId || isAdminOrMod) && !isExpired;
  const canEndCircle = (circle.created_by === currentUserId || isAdminOrMod) && !isExpired;
  const hasMenuActions = (circle.is_member && !isExpired) || canEndCircle || canManageRoomSettings;

  useEffect(() => {
    getRoomSettings('circle', circle.id).then((res) => {
      if (res.data) {
        setPinnedNote(res.data.pinned_note);
        setSlowModeSeconds(res.data.slow_mode_seconds);
        setCooldownRemaining(res.data.cooldown_remaining_seconds);
      }
    });
  }, [circle.id]);

  const fetchActiveCall = useCallback(async () => {
    const res = await getActiveRoomCall('circle', circle.id);
    if (!res.error) {
      setActiveRoomCall(res.data || null);
      if (joinedRoomCallId && (!res.data || res.data.id !== joinedRoomCallId)) {
        setJoinedRoomCallId(null);
        setIsRoomCallMinimized(false);
      }
    }
  }, [circle.id, joinedRoomCallId]);

  useEffect(() => {
    void fetchActiveCall();
    return subscribeToRoomCallUpdates('circle', circle.id, activeRoomCall?.id || null, () => {
      void fetchActiveCall();
    });
  }, [circle.id, activeRoomCall?.id, fetchActiveCall]);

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
    const res = await startRoomCall('circle', circle.id, mode, title);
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

  const advanceReadMarker = useCallback(
    async (msgId: string) => {
      if (!circle.is_member) return;
      await markCircleMessagesRead(circle.id, msgId);
    },
    [circle.id, circle.is_member]
  );

  useEffect(() => {
    let isMounted = true;
    setIsLoadingMessages(true);
    setFetchError(null);

    getCircleMessages(circle.id, 50).then((res) => {
      if (!isMounted) return;
      setIsLoadingMessages(false);
      if (res.data) {
        setMessages(res.data);
        if (res.data.length > 0) {
          advanceReadMarker(res.data[res.data.length - 1].id);
        }
      }
      if (res.error) setFetchError(res.error);
    });

    return () => {
      isMounted = false;
    };
  }, [circle.id, advanceReadMarker]);

  useEffect(() => {
    const unsub = subscribeToCircleMessages({
      circleId: circle.id,
      onMessage: (newMsg) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
        if (newMsg.media_asset_id && !newMsg.media) {
          const targetAssetId = newMsg.media_asset_id;
          const targetMsgId = newMsg.id;
          getMediaAssetById(targetAssetId).then((asset) => {
            if (!asset) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === targetMsgId || m.media_asset_id === targetAssetId
                  ? {
                      ...m,
                      media: {
                        id: asset.id,
                        uploader_id: asset.uploader_id,
                        storage_path: asset.storage_path,
                        media_type: asset.media_type,
                        mime_type: asset.mime_type,
                        file_size_bytes: asset.file_size_bytes,
                        original_filename: asset.original_filename,
                        allow_recipient_save: asset.allow_recipient_save,
                        is_saved: asset.is_saved,
                        saved_at: asset.saved_at,
                        saved_by_id: asset.saved_by_id,
                        expires_at: asset.expires_at,
                        created_at: asset.created_at,
                        is_expired: Boolean(asset.is_expired),
                      },
                    }
                  : m
              )
            );
          });
        }
        advanceReadMarker(newMsg.id);
      },
      onMessageDeleted: (deletedId) => {
        setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        removeMessageReactions(deletedId);
      },
      onResyncRequired: async () => {
        const lastSeq = lastSeqRef.current;
        const catchup = await resyncCircleMessages(circle.id, lastSeq);
        if (catchup.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const fresh = catchup.filter((m) => !existingIds.has(m.id));
            return [...prev, ...fresh];
          });
        }
      },
    });

    return unsub;
  }, [circle.id, advanceReadMarker, removeMessageReactions]);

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

  const handleVoiceRecorded = (draft: FeedMediaDraft) => {
    setIsRecordingVoice(false);
    if (draft.previewUrl) {
      URL.revokeObjectURL(draft.previewUrl);
    }
    setActionError(null);
    setPendingVoiceFile(draft.file);
    setAllowRecipientSave(true);
  };

  const submitCircleMessage = async (silent = false) => {
    if ((!inputText.trim() && !pendingVoiceFile) || isSending || isUploadingMedia || !canInteract) return;

    const content = inputText.trim();
    setActionError(null);

    let mediaAssetId: string | undefined = undefined;
    if (pendingVoiceFile) {
      setIsUploadingMedia(true);
      const uploadRes = await uploadCircleMediaFile(circle.id, parentGroup.id, pendingVoiceFile, {
        allowRecipientSave,
      });
      setIsUploadingMedia(false);
      if (uploadRes.error || !uploadRes.data) {
        setActionError(uploadRes.error || 'Could not upload voice note.');
        return;
      }
      mediaAssetId = uploadRes.data.id;
    }

    setInputText('');
    clearRoomDraft('circle', circle.id);
    const sentFileName = pendingVoiceFile?.name;
    setPendingVoiceFile(null);
    setAllowRecipientSave(true);
    setIsSending(true);

    const rawBody = content || (mediaAssetId && !silent ? sentFileName || '' : '');
    const finalContent = silent ? encodeSilentMessage(rawBody) : rawBody;

    const res = await sendCircleMessage(
      circle.id,
      finalContent,
      mediaAssetId ? 'media' : 'text',
      mediaAssetId
    );
    setIsSending(false);

    if (res.data) {
      const sentMsg = res.data;
      setMessages((prev) => {
        if (prev.some((m) => m.id === sentMsg.id)) return prev;
        return [...prev, sentMsg];
      });
      advanceReadMarker(sentMsg.id);
      if (!isAdminOrMod && slowModeSeconds > 0) {
        setCooldownRemaining(slowModeSeconds);
      }
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCircleMessage(false);
  };

  const sendMediaFileDirect = async (file: File) => {
    if (!canInteract) return;
    setIsUploadingMedia(true);
    setActionError(null);

    const uploadRes = await uploadCircleMediaFile(circle.id, parentGroup.id, file);
    if (uploadRes.data) {
      const sendRes = await sendCircleMessage(circle.id, file.name, 'media', uploadRes.data.id);
      if (sendRes.data) {
        const sentMsg = sendRes.data;
        setMessages((prev) => {
          if (prev.some((m) => m.id === sentMsg.id)) return prev;
          return [...prev, sentMsg];
        });
      }
    } else if (uploadRes.error) {
      setActionError(uploadRes.error);
    }

    setIsUploadingMedia(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canInteract) return;
    await sendMediaFileDirect(file);
  };

  const handleSelectSticker = async (emoji: string) => {
    if (isSending || isUploadingMedia || !canInteract) return;
    setActionError(null);
    setIsSending(true);
    const res = await sendCircleMessage(circle.id, encodeStickerMessage(emoji), 'text');
    setIsSending(false);
    if (res.data) {
      const sentMsg = res.data;
      setMessages((prev) => {
        if (prev.some((m) => m.id === sentMsg.id)) return prev;
        return [...prev, sentMsg];
      });
      advanceReadMarker(sentMsg.id);
      if (!isAdminOrMod && slowModeSeconds > 0) {
        setCooldownRemaining(slowModeSeconds);
      }
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const handleSelectGifFile = async (file: File) => {
    if (!canInteract) return;
    setIsUploadingMedia(true);
    setActionError(null);
    const uploadRes = await uploadCircleMediaFile(circle.id, parentGroup.id, file);
    if (uploadRes.data) {
      const sendRes = await sendCircleMessage(circle.id, file.name, 'media', uploadRes.data.id);
      if (sendRes.data) {
        const sentMsg = sendRes.data;
        setMessages((prev) => {
          if (prev.some((m) => m.id === sentMsg.id)) return prev;
          return [...prev, sentMsg];
        });
      }
    } else if (uploadRes.error) {
      setActionError(uploadRes.error);
    }
    setIsUploadingMedia(false);
  };

  const handleJoinCircle = async () => {
    setIsActionPending(true);
    setActionError(null);
    const res = await joinCircle(circle.id);
    setIsActionPending(false);

    if (res.data) {
      setCircle((prev) => ({
        ...prev,
        is_member: true,
        member_count: res.data.member_count,
      }));
      onCircleUpdated?.();
      getCircleMessages(circle.id, 50).then((mRes) => {
        if (mRes.data) setMessages(mRes.data);
      });
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const executeLeaveCircle = async () => {
    setIsActionPending(true);
    setActionError(null);
    const res = await leaveCircle(circle.id);
    setIsActionPending(false);
    setIsLeaveModalOpen(false);

    if (res.data) {
      setCircle((prev) => ({
        ...prev,
        is_member: false,
        member_count: res.data.member_count,
      }));
      onCircleUpdated?.();
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const executeEndCircle = async () => {
    setIsActionPending(true);
    setActionError(null);
    const res = await endCircle(circle.id);
    setIsActionPending(false);
    setIsEndModalOpen(false);

    if (res.data) {
      setCircle((prev) => ({
        ...prev,
        lifecycle_status: 'expired',
        ended_at: res.data.ended_at,
      }));
      onCircleUpdated?.();
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const handleConfirmDeleteMessage = async () => {
    if (!messageToDelete || isDeletingMessage) return;
    setIsDeletingMessage(true);
    setDeleteError(null);
    const res = await deleteChatMessage('circle', circle.id, messageToDelete.id);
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
      scope: 'circle',
      containerId: circle.id,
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
    const res = await updateRoomSettings('circle', circle.id, {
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

  const formatRemaining = (expiresAt: string) => {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    if (diffMs <= 0) return 'Ended';
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h left`;
    return `${Math.max(1, mins)}m left`;
  };

  return (
    <div
      id="circle-conversation-view"
      className="flex-1 flex flex-col h-full bg-[#F2F2F5] text-neutral-900 overflow-hidden"
    >
      {/* 1. Clean iOS Header */}
      <header className="shrink-0 bg-[#F2F2F5]/90 backdrop-blur-md px-3.5 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 border-b border-black/[0.06] flex items-center justify-between gap-2.5 z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToGroup}
            aria-label="Back to group"
            className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform duration-[120ms] cursor-pointer active:scale-95 shrink-0"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsMembersModalOpen(true)}
            className="min-w-0 flex-1 text-left cursor-pointer active:opacity-75 transition-opacity"
            title="View members"
          >
            <h1 className="text-[16px] font-bold tracking-[-0.02em] text-neutral-900 truncate leading-tight">
              {circle.name}
            </h1>
            <p className="text-[12px] text-neutral-500 truncate tabular-nums leading-tight mt-0.5">
              {parentGroup.name} · {formatRemaining(circle.expires_at)}
            </p>
          </button>
        </div>

        {/* Right: optional Room Call button + ••• menu (or Join button if not a member) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {canInteract && (
            <button
              id="btn-circle-room-call"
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
          {!circle.is_member && !isExpired ? (
            <button
              type="button"
              onClick={handleJoinCircle}
              disabled={isActionPending}
              className="h-9 px-4 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Join
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsHeaderMenuOpen((prev) => !prev)}
                aria-label="Circle options"
                className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform cursor-pointer active:scale-95"
              >
                <MoreHorizontal className="w-5 h-5 stroke-[2]" />
              </button>

              {isHeaderMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsHeaderMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-2 w-48 rounded-[18px] bg-white ring-[0.5px] ring-black/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.14)] py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeaderMenuOpen(false);
                        setIsMembersModalOpen(true);
                      }}
                      className="w-full px-4 py-2.5 text-left text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center justify-between cursor-pointer"
                    >
                      <span>Members</span>
                      <span className="text-[13px] text-neutral-400 tabular-nums inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {circle.member_count}
                      </span>
                    </button>

                    {hasMenuActions && <div className="h-px bg-black/[0.06] my-1" />}

                    {canManageRoomSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          setRoomSettingsError(null);
                          setIsRoomSettingsOpen(true);
                        }}
                        className="w-full px-4 py-2.5 text-left text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Pin className="w-4 h-4 text-[#007AFF]" />
                        <span>Note & slow mode</span>
                      </button>
                    )}

                    {circle.is_member && !isExpired && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          setIsLeaveModalOpen(true);
                        }}
                        className="w-full px-4 py-2.5 text-left text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-neutral-500" />
                        <span>Leave Circle</span>
                      </button>
                    )}

                    {canEndCircle && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          setIsEndModalOpen(true);
                        }}
                        className="w-full px-4 py-2.5 text-left text-[14px] text-[#FF3B30] hover:bg-rose-50/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <PowerOff className="w-4 h-4" />
                        <span>End Circle</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <PinnedNoteBanner
        note={pinnedNote}
        slowModeSeconds={slowModeSeconds}
        canManage={canManageRoomSettings}
        onEdit={() => {
          setRoomSettingsError(null);
          setIsRoomSettingsOpen(true);
        }}
      />

      {activeRoomCall && canInteract && (
        <RoomCallBannerCard
          call={activeRoomCall}
          currentUserId={currentUserId}
          onJoinOrOpen={() => void handleOpenRoomCallButton()}
        />
      )}

      {/* Action / Error Banner */}
      {reportNotice && (
        <div className="shrink-0 px-4 py-2 bg-[#007AFF]/[0.08] border-b border-[#007AFF]/15 text-[#007AFF] text-[12.5px] font-medium text-center">
          {reportNotice}
        </div>
      )}

      {(actionError || reactionNotice) && (
        <div className="shrink-0 px-4 py-2 bg-rose-50 border-b border-rose-200/70 flex items-center justify-between text-[12.5px] text-rose-700">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
            <span className="truncate">{actionError || reactionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-500 hover:text-rose-800 text-[12px] font-medium cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quiet Status Banners */}
      {isExpired && (
        <div className="shrink-0 px-4 py-2 bg-black/[0.04] border-b border-black/[0.06] text-neutral-600 text-[12.5px] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <span>This circle has ended.</span>
        </div>
      )}

      {!isParentGroupActive && (
        <div className="shrink-0 px-4 py-2 bg-orange-50 border-b border-orange-200/60 text-orange-800 text-[12.5px] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
          <span>The group is read-only.</span>
        </div>
      )}

      {/* 2. Message Stream */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollContainerRef}
          id="circle-message-stream"
          onScroll={handleStreamScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-2"
        >
        {isLoadingMessages ? (
          <div className="flex flex-col items-center justify-center py-16 text-neutral-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
            <p className="text-[13.5px]">Loading messages...</p>
          </div>
        ) : fetchError ? (
          <div className="p-4 rounded-[22px] ios-tile text-neutral-700 text-[13.5px] text-center space-y-3">
            <p className="text-neutral-600">{fetchError}</p>
            {!circle.is_member && !isExpired && (
              <button
                type="button"
                onClick={handleJoinCircle}
                className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold cursor-pointer"
              >
                Join Circle
              </button>
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center select-none">
            <div className="w-12 h-12 rounded-[16px] bg-white ring-[0.5px] ring-black/[0.07] shadow-sm flex items-center justify-center text-neutral-400 mb-3">
              <CircleDot className="w-5 h-5 stroke-[1.8]" />
            </div>
            <p className="text-[17px] font-semibold text-neutral-900 mb-1">
              {circle.name}
            </p>
            <p className="text-[13.5px] text-neutral-500 max-w-[240px] leading-snug">
              {circle.reason || formatRemaining(circle.expires_at)}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === currentUserId;
            const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <React.Fragment key={msg.id}>
                {firstNewMessageId === msg.id && <NewMessagesDivider />}
                <div
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} space-y-1`}
                >
                  {!isMe && (
                    <button
                      type="button"
                      onClick={() => setViewingProfileUserId(msg.sender_id)}
                      className="text-[12px] font-semibold text-neutral-600 hover:text-neutral-900 px-1.5 text-left cursor-pointer transition-colors"
                    >
                      {msg.sender_display_name || msg.sender_username || 'Member'}
                    </button>
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-[75%] flex flex-col select-none ${isMe ? 'items-end' : 'items-start'}`}
                    onDoubleClick={() => {
                      if (!canInteract || msg.message_type === 'system') return;
                      if (Date.now() - lastTouchReactAtRef.current < 600) return;
                      toggleReaction(msg.id, '❤️');
                    }}
                    onTouchStart={() => {
                      if (!canInteract || msg.message_type === 'system') return;
                      if (longPressTimerRef.current !== null) {
                        window.clearTimeout(longPressTimerRef.current);
                      }
                      longPressTimerRef.current = window.setTimeout(() => {
                        setContextMenuMsg(msg);
                        try {
                          navigator.vibrate?.(10);
                        } catch {
                          // Ignore unsupported haptic
                        }
                      }, 440);
                    }}
                    onTouchMove={() => {
                      if (longPressTimerRef.current !== null) {
                        window.clearTimeout(longPressTimerRef.current);
                        longPressTimerRef.current = null;
                      }
                    }}
                    onTouchEnd={() => {
                      if (longPressTimerRef.current !== null) {
                        window.clearTimeout(longPressTimerRef.current);
                        longPressTimerRef.current = null;
                      }
                      if (!canInteract || msg.message_type === 'system') return;
                      const now = Date.now();
                      const prev = lastTapRef.current;
                      if (prev && prev.id === msg.id && now - prev.at < 280) {
                        lastTapRef.current = null;
                        lastTouchReactAtRef.current = now;
                        toggleReaction(msg.id, '❤️');
                      } else {
                        lastTapRef.current = { id: msg.id, at: now };
                      }
                    }}
                    onContextMenu={(e) => {
                      if (!canInteract || msg.message_type === 'system') return;
                      e.preventDefault();
                      setContextMenuMsg(msg);
                    }}
                  >
                    {msg.media && (
                      <div className="mb-1">
                        <GroupMediaBubble
                          media={msg.media}
                          groupId={parentGroup.id}
                          isMine={isMe}
                          currentUserId={currentUserId}
                          context="circle"
                          onMediaSaved={(updatedAsset) => {
                            setMessages((prev) =>
                              prev.map((m) =>
                                m.media && m.media.id === updatedAsset.id
                                  ? { ...m, media: updatedAsset }
                                  : m
                              )
                            );
                          }}
                        />
                      </div>
                    )}

                    {(() => {
                      const raw = msg.content || '';
                      const isSilent = isSilentMessage(raw);
                      const clean = stripSilentMarker(raw);
                      const stickerEmoji = parseStickerMessage(clean);
                      const showBubble =
                        !stickerEmoji &&
                        clean.trim().length > 0 &&
                        (!msg.media || clean !== msg.media.original_filename);
                      const msgReactions = reactionsByMessage[msg.id] || [];
                      return (
                        <>
                          {stickerEmoji ? (
                            <span
                              role="img"
                              aria-label="Sticker"
                              className="text-[56px] leading-none py-1 px-1 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.08)]"
                            >
                              {stickerEmoji}
                            </span>
                          ) : showBubble && (
                            <div
                              className={`px-3.5 py-2 rounded-[20px] text-[15px] leading-[1.38] break-words ${
                                isMe
                                  ? 'bg-[#007AFF] text-white rounded-br-[6px]'
                                  : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                              }`}
                            >
                              {clean}
                            </div>
                          )}

                          {msgReactions.length > 0 && (
                            <MessageReactionPills
                              reactions={msgReactions}
                              isMine={isMe}
                              onToggle={(emoji) => toggleReaction(msg.id, emoji)}
                            />
                          )}

                          <span className="inline-flex items-center gap-1 text-[10.5px] text-neutral-400 select-none px-1.5 tabular-nums">
                            <span>{timeStr}</span>
                            {isSilent && (
                              <BellOff
                                className="w-2.5 h-2.5 text-neutral-400 shrink-0"
                                aria-label="Sent silently"
                              />
                            )}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
          {isExpired && !isLoadingMessages && (
            <CircleRecapCard
              recap={computeCircleRecap(circle, parentGroup.name, messages)}
              onBackToGroup={onBackToGroup}
            />
          )}

          <div ref={messagesEndRef} />
        </div>
        <JumpToBottomButton
          visible={showJumpButton}
          newCount={newBelowCount}
          onClick={() => scrollToBottom('smooth')}
        />
      </div>

      {/* 3. Quiet check-in prompts + Composer or Join Bar */}
      {!isLoadingMessages &&
        canInteract &&
        !promptsDismissed &&
        isRoomQuiet(messages.length > 0 ? messages[messages.length - 1].created_at : null) && (
          <CheckInPromptBar
            prompts={getCheckInPrompts('circle', circle.id)}
            onSelectPrompt={(prompt) => {
              setInputText(prompt);
              storeRoomDraft('circle', circle.id, prompt);
              dismissCheckIn('circle', circle.id);
              setPromptsDismissed(true);
              inputRef.current?.focus();
            }}
            onDismiss={() => {
              dismissCheckIn('circle', circle.id);
              setPromptsDismissed(true);
            }}
          />
        )}
      {!circle.is_member ? (
        <div className="shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-white/85 backdrop-blur-md border-t border-black/[0.06] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-neutral-900 truncate">
              Join {circle.name}
            </p>
            <p className="text-[12.5px] text-neutral-500">
              {formatRemaining(circle.expires_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleJoinCircle}
            disabled={isActionPending || isExpired}
            className="h-10 px-5 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14.5px] font-semibold disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            Join
          </button>
        </div>
      ) : canInteract ? (
        <div className="shrink-0 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-[#F2F2F5]/90 backdrop-blur-md border-t border-black/[0.06]">
          {pendingVoiceFile && (
            <div className="mb-1.5">
              <MediaAttachmentPreview
                file={pendingVoiceFile}
                mediaType="audio"
                thumbnailUrl={null}
                allowRecipientSave={allowRecipientSave}
                onToggleAllowSave={setAllowRecipientSave}
                onRemove={() => {
                  setPendingVoiceFile(null);
                  setAllowRecipientSave(true);
                }}
                disabled={isSending || isUploadingMedia}
                variant="light"
              />
            </div>
          )}

          {isRecordingVoice ? (
            <FeedVoiceRecorder
              onRecorded={handleVoiceRecorded}
              onCancel={() => setIsRecordingVoice(false)}
              onError={(msg) => setActionError(msg)}
            />
          ) : (
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*,video/*,audio/*,.pdf,.txt"
                className="hidden"
              />

              <div className="relative shrink-0">
                {isAttachMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsAttachMenuOpen(false)}
                    />
                    <div className="absolute left-0 bottom-full mb-2 w-48 rounded-[18px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.05] z-40 animate-in fade-in slide-in-from-bottom-2 duration-120">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAttachMenuOpen(false);
                          setIsCameraOpen(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-[14px] font-medium text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[#007AFF] shrink-0" />
                        <span>Take photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAttachMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full px-3.5 py-2.5 text-[14px] font-medium text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span>Photo, video or file</span>
                      </button>
                    </div>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setIsAttachMenuOpen((v) => !v)}
                  disabled={isUploadingMedia || isSending || Boolean(pendingVoiceFile)}
                  className={`w-[38px] h-[38px] rounded-full bg-white ring-[0.5px] ring-black/[0.08] text-neutral-700 hover:text-neutral-900 flex items-center justify-center transition-all cursor-pointer disabled:opacity-45 shrink-0 active:scale-95 ${
                    isAttachMenuOpen ? 'rotate-45 text-[#007AFF]' : ''
                  }`}
                  aria-label="Add media"
                >
                  {isUploadingMedia ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
                  ) : (
                    <Plus className="w-5 h-5 stroke-[2]" />
                  )}
                </button>
              </div>

              <div className="flex-1 min-w-0 h-[38px] bg-white ring-[0.5px] ring-black/[0.1] rounded-full focus-within:ring-2 focus-within:ring-[#007AFF]/35 transition-shadow flex items-center">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInputText(val);
                    storeRoomDraft('circle', circle.id, val);
                  }}
                  placeholder={pendingVoiceFile ? 'Add a caption...' : 'Message'}
                  maxLength={1000}
                  disabled={isSending || isUploadingMedia}
                  className="flex-1 min-w-0 h-full pl-4 pr-1 bg-transparent text-neutral-900 placeholder:text-neutral-400 text-[15px] focus:outline-none"
                />
                <button
                  id="btn-circle-open-sticker-gif-picker"
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  disabled={isSending || isUploadingMedia}
                  aria-label="Stickers and GIFs"
                  className="w-8 h-8 mr-1 rounded-full text-neutral-500 hover:text-[#007AFF] hover:bg-black/[0.04] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                >
                  <Smile className="w-[18px] h-[18px] stroke-[2]" />
                </button>
              </div>

              {!isAdminOrMod && cooldownRemaining > 0 ? (
                <div
                  id="circle-slow-mode-cooldown"
                  aria-live="polite"
                  className="h-[38px] px-3 rounded-full bg-black/[0.06] text-neutral-500 text-[12.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums select-none"
                >
                  {cooldownRemaining}s
                </div>
              ) : inputText.trim() || pendingVoiceFile ? (
                <SendMessageButton
                  id="btn-circle-send-message"
                  disabled={isSending || isUploadingMedia}
                  isBusy={isSending || isUploadingMedia}
                  sizeClass="w-[38px] h-[38px]"
                  onSend={() => submitCircleMessage(false)}
                  onSendSilent={() => submitCircleMessage(true)}
                />
              ) : (
                <button
                  type="button"
                  id="btn-circle-record-voice-note"
                  onClick={() => {
                    setActionError(null);
                    setIsRecordingVoice(true);
                  }}
                  disabled={isSending || isUploadingMedia}
                  className="w-[38px] h-[38px] rounded-full bg-white ring-[0.5px] ring-black/[0.08] text-neutral-600 hover:text-[#007AFF] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 active:scale-95"
                  title="Record voice note"
                  aria-label="Record voice note"
                >
                  <Mic className="w-[18px] h-[18px] stroke-[2]" />
                </button>
              )}
            </form>
          )}
        </div>
      ) : null}

      {/* Circle Members Sheet */}
      {isMembersModalOpen && (
        <CircleMembersModal
          circleId={circle.id}
          circleName={circle.name}
          isOpen={isMembersModalOpen}
          onClose={() => setIsMembersModalOpen(false)}
          onOpenProfile={setViewingProfileUserId}
          onCountLoaded={(count) => {
            setCircle((prev) =>
              prev.member_count === count ? prev : { ...prev, member_count: count }
            );
          }}
        />
      )}

      {/* Leave Circle Sheet */}
      {isLeaveModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="leave-circle-modal-overlay"
            className="fixed inset-0 z-[100] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] animate-in fade-in duration-150"
            onClick={() => {
              if (!isActionPending) setIsLeaveModalOpen(false);
            }}
          >
            <div
              id="leave-circle-modal-container"
              className="w-full max-w-md space-y-2.5 animate-in slide-in-from-bottom-4 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[24px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.18)] p-4 space-y-4">
                <div className="px-2 pt-1 text-center space-y-1">
                  <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900">
                    Leave {circle.name}?
                  </h2>
                  <p className="text-[13.5px] text-neutral-500">
                    You can rejoin while this circle is still active.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={executeLeaveCircle}
                  disabled={isActionPending}
                  className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E6352B] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                  {isActionPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Leave Circle</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsLeaveModalOpen(false)}
                disabled={isActionPending}
                className="w-full h-[54px] rounded-[20px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.12)] text-[#007AFF] text-[16.5px] font-semibold hover:bg-white transition-colors cursor-pointer active:scale-[0.99]"
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* End Circle Sheet */}
      {isEndModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="end-circle-modal-overlay"
            className="fixed inset-0 z-[100] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] animate-in fade-in duration-150"
            onClick={() => {
              if (!isActionPending) setIsEndModalOpen(false);
            }}
          >
            <div
              id="end-circle-modal-container"
              className="w-full max-w-md space-y-2.5 animate-in slide-in-from-bottom-4 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[24px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.18)] p-4 space-y-4">
                <div className="px-2 pt-1 text-center space-y-1">
                  <h2 className="text-[18px] font-bold tracking-[-0.02em] text-neutral-900">
                    End {circle.name}?
                  </h2>
                  <p className="text-[13.5px] text-neutral-500">
                    No new messages can be sent once it ends.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={executeEndCircle}
                  disabled={isActionPending}
                  className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E6352B] text-white text-[15.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                  {isActionPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>End Circle</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsEndModalOpen(false)}
                disabled={isActionPending}
                className="w-full h-[54px] rounded-[20px] bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_10px_30px_rgba(0,0,0,0.12)] text-[#007AFF] text-[16.5px] font-semibold hover:bg-white transition-colors cursor-pointer active:scale-[0.99]"
              >
                Cancel
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Circle Message Context Menu (Reactions + Copy) */}
      {contextMenuMsg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] bg-black/25 backdrop-blur-[6px] flex items-center justify-center p-6 animate-in fade-in duration-100"
            onClick={() => setContextMenuMsg(null)}
          >
            <div
              className="w-full max-w-[292px] flex flex-col items-center gap-2 animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <QuickReactionBar
                activeEmojis={(reactionsByMessage[contextMenuMsg.id] || [])
                  .filter((r) => r.reacted_by_me)
                  .map((r) => r.emoji)}
                onSelect={(emoji) => {
                  const targetId = contextMenuMsg.id;
                  setContextMenuMsg(null);
                  toggleReaction(targetId, emoji);
                }}
              />
              {(stripSilentMarker(contextMenuMsg.content || '').trim().length > 0 ||
                contextMenuMsg.sender_id !== currentUserId ||
                contextMenuMsg.sender_id === currentUserId ||
                isAdminOrMod) && (
                <div className="w-full rounded-[18px] bg-white/95 ring-[0.5px] ring-black/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.06]">
                  {stripSilentMarker(contextMenuMsg.content || '').trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const rawClean = stripSilentMarker(contextMenuMsg.content || '');
                        const toCopy = parseStickerMessage(rawClean) || rawClean;
                        navigator.clipboard?.writeText(toCopy).catch(() => {});
                        setContextMenuMsg(null);
                      }}
                      className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                    >
                      <span>Copy</span>
                      <Copy className="w-4 h-4 text-neutral-500" />
                    </button>
                  )}

                  {contextMenuMsg.sender_id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = contextMenuMsg;
                        setContextMenuMsg(null);
                        setReportError(null);
                        setMessageToReport(target);
                      }}
                      className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-[#FF3B30] hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <span>Report</span>
                      <Flag className="w-4 h-4" />
                    </button>
                  )}

                  {(contextMenuMsg.sender_id === currentUserId || isAdminOrMod) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = contextMenuMsg;
                        setContextMenuMsg(null);
                        setDeleteError(null);
                        setMessageToDelete(target);
                      }}
                      className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-[#FF3B30] hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <span>{contextMenuMsg.sender_id === currentUserId ? 'Unsend' : 'Delete'}</span>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Other User Profile Modal */}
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
        roomName={circle.name}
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
      <StickerGifPicker
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelectSticker={handleSelectSticker}
        onSelectGifFile={handleSelectGifFile}
      />

      <InAppCameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(file) => void sendMediaFileDirect(file)}
      />

      {isStartCallSheetOpen && (
        <StartRoomCallSheet
          roomName={circle.name}
          isStarting={isStartingRoomCall}
          error={startCallError}
          onClose={() => setIsStartCallSheetOpen(false)}
          onStart={(mode, title) => void handleStartRoomCall(mode, title)}
        />
      )}

      {activeRoomCall && joinedRoomCallId === activeRoomCall.id && (
        <RoomCallModal
          call={activeRoomCall}
          roomName={circle.name}
          currentUserId={currentUserId}
          initialVideo={joinedRoomCallVideo}
          isMinimized={isRoomCallMinimized}
          canEndForAll={
            activeRoomCall.started_by === currentUserId ||
            circle.created_by === currentUserId ||
            isAdminOrMod
          }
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
