import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, Archive } from 'lucide-react';
import {
  TchatConversation,
  TchatMessage,
  TchatParticipantProfile,
} from '../../domains/conversations/types';
import { TchatMediaAsset } from '../../domains/media/types';
import { TchatStreak } from '../../domains/streaks/types';
import { TchatCall } from '../../domains/calls/types';
import {
  getConversationMessages,
  sendMessage as apiSendMessage,
  markConversationRead,
  getConversationReadReceiptsVisible,
  archiveConversation,
  unarchiveConversation,
} from '../../domains/conversations/conversationsService';
import { getMediaAssetById } from '../../domains/media/mediaService';
import { clearConversationManualUnread } from '../../domains/conversations/unreadMarks';
import { getConversationStreaks } from '../../domains/streaks/streaksService';
import { getActiveCallForConversation } from '../../domains/calls/callsService';
import { subscribeToConversation } from '../../domains/conversations/realtime';
import { subscribeToConversationCalls } from '../../domains/calls/realtime';
import { onMediaEvent } from '../../domains/media/events';
import { onStreakEvent } from '../../domains/streaks/events';
import { onCallEvent } from '../../domains/calls/events';
import { ReplyTarget, encodeReplyMessage, encodeSilentMessage } from '../../domains/groups/replyFormat';
import { useContainerReactions } from '../../domains/reactions/useContainerReactions';
import { deleteChatMessage } from '../../domains/messages/deleteMessage';
import { DeleteMessageSheet } from '../shared/DeleteMessageSheet';
import { reportChatMessage } from '../../domains/reports/chatReportsService';
import { FeedReportReason } from '../../domains/feed/types';
import { FeedReportSheet } from '../feed/FeedSafetySheets';
import { ConversationHeader } from './ConversationHeader';
import { MessageList } from './MessageList';
import { MessageComposer } from './MessageComposer';
import { FirstUseMediaSaveTip } from './FirstUseMediaSaveTip';
import { PendingStreakBanner } from './streaks/PendingStreakBanner';
import { StreaksModal } from './streaks/StreaksModal';
import { OtherUserProfileModal } from '../profile/OtherUserProfileModal';
import { PendingCallBanner } from './calls/PendingCallBanner';
import { CallRequestModal } from './calls/CallRequestModal';
import { ChatSwitcherTray } from './ChatSwitcherTray';
import { CheckInPromptBar } from '../shared/CheckInPromptBar';
import {
  dismissCheckIn,
  getCheckInPrompts,
  isCheckInDismissed,
  isRoomQuiet,
} from '../../domains/prompts/checkInPrompts';

interface ConversationViewProps {
  conversationId: string;
  currentUserId: string;
  partner: TchatParticipantProfile;
  onBack: () => void;
  isArchived?: boolean;
  initialReplyTarget?: ReplyTarget | null;
  onInitialReplyConsumed?: () => void;
  allConversations?: TchatConversation[];
  onSwitchConversation?: (conversation: TchatConversation) => void;
}

export const ConversationView: React.FC<ConversationViewProps> = ({
  conversationId,
  currentUserId,
  partner,
  onBack,
  isArchived = false,
  initialReplyTarget = null,
  onInitialReplyConsumed,
  allConversations = [],
  onSwitchConversation,
}) => {
  const [messages, setMessages] = useState<TchatMessage[]>([]);
  const [streaks, setStreaks] = useState<TchatStreak[]>([]);
  const [activeCall, setActiveCall] = useState<TchatCall | null>(null);
  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(initialReplyTarget);
  const [isStreaksModalOpen, setIsStreaksModalOpen] = useState<boolean>(false);
  const [isPartnerProfileOpen, setIsPartnerProfileOpen] = useState<boolean>(false);
  const [isCallModalOpen, setIsCallModalOpen] = useState<boolean>(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isSchemaPending, setIsSchemaPending] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isArchivedState, setIsArchivedState] = useState<boolean>(isArchived);
  const [readReceiptsVisible, setReadReceiptsVisible] = useState<boolean>(true);
  const readReceiptsVisibleRef = useRef<boolean>(true);
  useEffect(() => {
    readReceiptsVisibleRef.current = readReceiptsVisible;
  }, [readReceiptsVisible]);
  const { reactionsByMessage, reactionNotice, toggleReaction, removeMessageReactions } = useContainerReactions(
    'dm',
    conversationId,
    currentUserId
  );
  const [messageToDelete, setMessageToDelete] = useState<TchatMessage | null>(null);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [messageToReport, setMessageToReport] = useState<TchatMessage | null>(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [promptsDismissed, setPromptsDismissed] = useState<boolean>(() =>
    isCheckInDismissed('dm', conversationId)
  );
  const [insertedPrompt, setInsertedPrompt] = useState<{ text: string; nonce: number } | null>(null);

  useEffect(() => {
    setPromptsDismissed(isCheckInDismissed('dm', conversationId));
    setInsertedPrompt(null);
  }, [conversationId]);

  useEffect(() => {
    setIsArchivedState(isArchived);
  }, [isArchived]);

  useEffect(() => {
    if (initialReplyTarget) {
      setReplyingTo(initialReplyTarget);
      onInitialReplyConsumed?.();
    }
  }, [initialReplyTarget, onInitialReplyConsumed]);

  const handleArchive = async () => {
    setIsArchivedState(true);
    await archiveConversation(conversationId, currentUserId);
  };

  const handleUnarchive = async () => {
    setIsArchivedState(false);
    await unarchiveConversation(conversationId, currentUserId);
  };

  const isMountedRef = useRef(true);
  const prevConversationIdRef = useRef(conversationId);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadActiveCall = useCallback(async () => {
    try {
      const res = await getActiveCallForConversation(conversationId);
      if (!isMountedRef.current) return;
      if (res.data !== undefined) {
        setActiveCall(res.data);
      }
    } catch (err) {
      console.error('[ConversationView] Error loading active call:', err);
    }
  }, [conversationId]);

  const loadStreaks = useCallback(async () => {
    try {
      const res = await getConversationStreaks(conversationId);
      if (!isMountedRef.current) return;
      if (res.data) {
        setStreaks(res.data);
      }
    } catch (err) {
      console.error('[ConversationView] Error loading streaks:', err);
    }
  }, [conversationId]);

  const loadMessages = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await getConversationMessages(conversationId, 100);

      if (!isMountedRef.current) return;

      if (res.isSchemaPending) {
        setIsSchemaPending(true);
        return;
      }

      if (res.error) {
        setErrorMessage(res.error);
      } else {
        setMessages(res.data || []);
        clearConversationManualUnread(currentUserId, conversationId);
        markConversationRead(conversationId, currentUserId).catch(() => {});
      }
      getConversationReadReceiptsVisible(conversationId)
        .then((visible) => {
          if (isMountedRef.current) {
            setReadReceiptsVisible(visible);
          }
        })
        .catch(() => {});
    } catch (err: any) {
      if (isMountedRef.current) {
        setErrorMessage(err?.message || 'Error loading conversation messages.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [conversationId, currentUserId]);

  useEffect(() => {
    if (prevConversationIdRef.current !== conversationId) {
      prevConversationIdRef.current = conversationId;
      if (!initialReplyTarget) {
        setReplyingTo(null);
      }
    }
    loadMessages();
    loadStreaks();
    loadActiveCall();
  }, [conversationId, loadMessages, loadStreaks, loadActiveCall]);

  useEffect(() => {
    const unsubscribe = subscribeToConversation(conversationId, {
      onNewMessage: (incomingMsg) => {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === incomingMsg.id);
          if (exists) return prev;

          if (incomingMsg.sender_id === currentUserId) {
            const tempIdx = prev.findIndex(
              (m) => m.status === 'sending' && m.content === incomingMsg.content
            );
            if (tempIdx !== -1) {
              const updated = [...prev];
              updated[tempIdx] = incomingMsg;
              return updated;
            }
          }

          return [...prev, incomingMsg];
        });

        // Hydrate media asset immediately for realtime messages so VNs/photos never flash expired
        if (incomingMsg.media_asset_id && !incomingMsg.media) {
          const targetAssetId = incomingMsg.media_asset_id;
          const targetMsgId = incomingMsg.id;
          const hydrate = async (attempt = 0) => {
            const asset = await getMediaAssetById(targetAssetId);
            if (!isMountedRef.current) return;
            if (asset) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === targetMsgId || m.media_asset_id === targetAssetId
                    ? { ...m, media: asset }
                    : m
                )
              );
            } else if (attempt < 2) {
              window.setTimeout(() => {
                if (isMountedRef.current) hydrate(attempt + 1);
              }, 350 * (attempt + 1));
            }
          };
          hydrate();
        }

        if (incomingMsg.sender_id !== currentUserId) {
          markConversationRead(conversationId, currentUserId).catch(() => {});
          loadStreaks();
        }
      },
      onMessageUpdated: (updatedMsg) => {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== updatedMsg.id) return m;
            const isMine = updatedMsg.sender_id === currentUserId;
            const maskedStatus =
              isMine && !readReceiptsVisibleRef.current && updatedMsg.status === 'read'
                ? 'delivered'
                : updatedMsg.status;
            const maskedReadAt =
              isMine && !readReceiptsVisibleRef.current ? null : updatedMsg.read_at;
            return {
              ...m,
              ...updatedMsg,
              status: maskedStatus,
              read_at: maskedReadAt,
              media: updatedMsg.media || m.media,
            };
          })
        );
      },
      onMessageDeleted: (deletedId) => {
        setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        removeMessageReactions(deletedId);
      },
      onReconnected: () => {
        loadMessages(true);
        loadStreaks();
        loadActiveCall();
      },
    });

    const unsubscribeMedia = onMediaEvent((event) => {
      if (event.conversationId === conversationId && event.type === 'media:saved' && event.asset) {
        setMessages((prev) =>
          prev.map((msg) => {
            if (msg.media_asset_id === event.mediaAssetId || msg.media?.id === event.mediaAssetId) {
              return {
                ...msg,
                media: {
                  ...(msg.media || event.asset!),
                  is_saved: true,
                  is_expired: false,
                  saved_at: event.timestamp,
                  saved_by_id: event.savedByUserId || msg.media?.saved_by_id,
                },
              };
            }
            return msg;
          })
        );
      }
    });

    const unsubscribeStreak = onStreakEvent((event) => {
      if (event.streak?.conversation_id === conversationId) {
        loadStreaks();
      }
    });

    const unsubscribeCallsRealtime = subscribeToConversationCalls(conversationId, {
      onCallUpdated: () => {
        loadActiveCall();
      },
    });

    const unsubscribeCallEvent = onCallEvent((event) => {
      if (event.call?.conversation_id === conversationId) {
        loadActiveCall();
      }
    });

    return () => {
      unsubscribe();
      unsubscribeMedia();
      unsubscribeStreak();
      unsubscribeCallsRealtime();
      unsubscribeCallEvent();
    };
  }, [conversationId, currentUserId, loadMessages, loadStreaks, loadActiveCall, removeMessageReactions]);

  const handleSendMessage = async (
    content: string,
    mediaAssetId?: string,
    mediaAsset?: TchatMediaAsset,
    options?: { skipReplyEncoding?: boolean; silent?: boolean }
  ) => {
    setIsSending(true);
    const activeReply = options?.skipReplyEncoding ? null : replyingTo;
    const replyEncoded = activeReply ? encodeReplyMessage(activeReply, content) : content;
    const encodedContent = options?.silent ? encodeSilentMessage(replyEncoded) : replyEncoded;
    if (!options?.skipReplyEncoding) {
      setReplyingTo(null);
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const messageType = mediaAssetId ? 'media' : 'text';

    const optimisticMessage: TchatMessage = {
      id: tempId,
      client_temp_id: tempId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      message_type: messageType,
      content: encodedContent || null,
      media_asset_id: mediaAssetId || null,
      media: mediaAsset || null,
      sequence_number: Date.now(),
      status: 'sending',
      delivered_at: null,
      read_at: null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMessage]);

    try {
      const res = await apiSendMessage(conversationId, encodedContent, messageType, mediaAssetId);

      if (res.isSchemaPending) {
        setIsSchemaPending(true);
        setMessages((prev) =>
          prev.map((m) =>
            m.client_temp_id === tempId
              ? { ...m, status: 'failed', error: 'Messaging is temporarily unavailable.' }
              : m
          )
        );
        return;
      }

      if (res.error) {
        setMessages((prev) =>
          prev.map((m) =>
            m.client_temp_id === tempId
              ? { ...m, status: 'failed', error: res.error }
              : m
          )
        );
      } else if (res.data) {
        const confirmedMsg = res.data;
        setMessages((prev) =>
          prev.map((m) =>
            m.client_temp_id === tempId
              ? { ...confirmedMsg, client_temp_id: tempId, media: confirmedMsg.media || mediaAsset }
              : m
          )
        );
        loadStreaks();
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.client_temp_id === tempId
            ? { ...m, status: 'failed', error: err?.message || 'Send failed' }
            : m
        )
      );
    } finally {
      if (isMountedRef.current) {
        setIsSending(false);
      }
    }
  };

  const handleMediaSaved = (updatedAsset: TchatMediaAsset) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.media_asset_id === updatedAsset.id || msg.media?.id === updatedAsset.id) {
          return { ...msg, media: updatedAsset };
        }
        return msg;
      })
    );
  };

  const handleRetryMessage = async (failedMsg: TchatMessage) => {
    const key = failedMsg.client_temp_id || failedMsg.id;
    setMessages((prev) => prev.filter((m) => (m.client_temp_id || m.id) !== key));
    await handleSendMessage(
      failedMsg.content || '',
      failedMsg.media_asset_id || undefined,
      failedMsg.media || undefined,
      { skipReplyEncoding: true }
    );
  };

  const handleConfirmDeleteMessage = async () => {
    if (!messageToDelete || isDeletingMessage) return;
    setIsDeletingMessage(true);
    setDeleteError(null);
    const res = await deleteChatMessage('dm', conversationId, messageToDelete.id);
    if (!isMountedRef.current) return;
    setIsDeletingMessage(false);
    if (!res.deleted) {
      setDeleteError(res.error || 'Could not unsend message.');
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
      scope: 'dm',
      containerId: conversationId,
      messageId: messageToReport.id,
      reason,
      details,
    });
    if (!isMountedRef.current) return;
    setIsSubmittingReport(false);
    if (res.error) {
      setReportError(res.error);
      return;
    }
    setMessageToReport(null);
    setReportNotice('Report sent. Thanks for keeping Tchat calm.');
    window.setTimeout(() => {
      if (isMountedRef.current) setReportNotice(null);
    }, 3200);
  };

  const hasPendingStreak = streaks.some((s) => s.state === 'pending');

  return (
    <div
      id="conversation-view-container"
      className="flex-1 flex flex-col h-full bg-[#F2F2F5] overflow-hidden relative"
    >
      <ConversationHeader
        conversationId={conversationId}
        partner={partner}
        onBack={onBack}
        onOpenPartnerProfile={() => setIsPartnerProfileOpen(true)}
        onOpenCallRequest={() => setIsCallModalOpen(true)}
        onOpenStreaks={() => setIsStreaksModalOpen(true)}
        hasActiveCall={!!activeCall && ['pending', 'accepted', 'connecting', 'connected'].includes(activeCall.status)}
        hasPendingStreak={hasPendingStreak}
        isArchived={isArchivedState}
        onArchive={handleArchive}
        onUnarchive={handleUnarchive}
        onOpenSwitcher={onSwitchConversation ? () => setIsSwitcherOpen(true) : undefined}
      />

      {isArchivedState && (
        <div
          id="archived-conversation-banner"
          className="px-4 py-2 bg-amber-50 border-b border-amber-200/70 flex items-center justify-between text-[12px] text-amber-900 shrink-0"
        >
          <div className="flex items-center gap-2">
            <Archive className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Archived chat. New messages return to Home.</span>
          </div>
          <button
            id="btn-banner-unarchive"
            type="button"
            onClick={handleUnarchive}
            className="font-semibold text-[#007AFF] hover:opacity-80 cursor-pointer ml-2 shrink-0"
          >
            Unarchive
          </button>
        </div>
      )}

      {activeCall && activeCall.status === 'pending' && (
        <PendingCallBanner
          call={activeCall}
          currentUserId={currentUserId}
          partnerName={partner.display_name || partner.username}
          onCallUpdated={loadActiveCall}
        />
      )}

      {streaks
        .filter((s) => s.state === 'pending')
        .map((pendingStreak) => (
          <PendingStreakBanner
            key={pendingStreak.id}
            streak={pendingStreak}
            currentUserId={currentUserId}
            partnerName={partner.display_name || partner.username}
            onStreakUpdated={loadStreaks}
          />
        ))}

      {reportNotice && (
        <div className="px-4 py-2 bg-[#007AFF]/[0.08] border-b border-[#007AFF]/15 text-[#007AFF] text-[12.5px] font-medium text-center">
          {reportNotice}
        </div>
      )}

      {(errorMessage || reactionNotice) && (
        <div className="px-4 py-2.5 bg-red-50 border-b border-red-200/70 text-red-700 text-[12.5px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
          <span className="flex-1">{errorMessage || reactionNotice}</span>
        </div>
      )}

      <FirstUseMediaSaveTip />

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-700 rounded-full animate-spin" />
        </div>
      ) : (
        <MessageList
          messages={messages}
          currentUserId={currentUserId}
          partner={partner}
          conversationId={conversationId}
          readReceiptsVisible={readReceiptsVisible}
          onRetryMessage={handleRetryMessage}
          onMediaSaved={handleMediaSaved}
          onReplyMessage={setReplyingTo}
          reactionsByMessage={reactionsByMessage}
          onToggleReaction={toggleReaction}
          onRequestDeleteMessage={(msg) => {
            setDeleteError(null);
            setMessageToDelete(msg);
          }}
          onRequestReportMessage={(msg) => {
            setReportError(null);
            setMessageToReport(msg);
          }}
          onPullUpSwitcher={onSwitchConversation ? () => setIsSwitcherOpen(true) : undefined}
        />
      )}

      {!isLoading &&
        !isSchemaPending &&
        !promptsDismissed &&
        isRoomQuiet(messages.length > 0 ? messages[messages.length - 1].created_at : null) && (
          <CheckInPromptBar
            prompts={getCheckInPrompts('dm', conversationId)}
            onSelectPrompt={(prompt) => {
              setInsertedPrompt({ text: prompt, nonce: Date.now() });
              dismissCheckIn('dm', conversationId);
              setPromptsDismissed(true);
            }}
            onDismiss={() => {
              dismissCheckIn('dm', conversationId);
              setPromptsDismissed(true);
            }}
          />
        )}

      <MessageComposer
        conversationId={conversationId}
        onSend={handleSendMessage}
        isSending={isSending}
        disabled={isSchemaPending}
        replyingTo={replyingTo}
        onCancelReply={() => setReplyingTo(null)}
        insertedPrompt={insertedPrompt}
      />

      <StreaksModal
        isOpen={isStreaksModalOpen}
        onClose={() => setIsStreaksModalOpen(false)}
        streaks={streaks}
        conversationId={conversationId}
        partnerName={partner.display_name || partner.username}
        currentUserId={currentUserId}
        onStreakUpdated={loadStreaks}
      />

      <CallRequestModal
        isOpen={isCallModalOpen}
        onClose={() => setIsCallModalOpen(false)}
        conversationId={conversationId}
        partnerName={partner.display_name || partner.username}
        onCallRequested={loadActiveCall}
      />

      <OtherUserProfileModal
        targetUserId={partner.id}
        currentUserId={currentUserId}
        isOpen={isPartnerProfileOpen}
        onClose={() => setIsPartnerProfileOpen(false)}
        onRelationshipChange={loadStreaks}
      />

      <DeleteMessageSheet
        isOpen={Boolean(messageToDelete)}
        mode="unsend"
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

      {onSwitchConversation && (
        <ChatSwitcherTray
          isOpen={isSwitcherOpen}
          onClose={() => setIsSwitcherOpen(false)}
          conversations={allConversations}
          activeConversationId={conversationId}
          currentUserId={currentUserId}
          onSwitchConversation={onSwitchConversation}
        />
      )}
    </div>
  );
};
