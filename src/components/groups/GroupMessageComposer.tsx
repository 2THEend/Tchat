import React, { useState, useRef, useEffect, ChangeEvent, KeyboardEvent } from 'react';
import { Plus, AlertCircle, X, Lock, Mic, Smile, Camera, Image as ImageIcon } from 'lucide-react';
import { GroupLifecycleStatus, GroupMessageMedia } from '../../domains/groups/types';
import { MediaAttachmentPreview } from '../conversations/MediaAttachmentPreview';
import { FeedVoiceRecorder } from '../feed/FeedVoiceRecorder';
import { SendMessageButton } from '../shared/SendMessageButton';
import { StickerGifPicker } from '../shared/StickerGifPicker';
import { InAppCameraModal } from '../shared/InAppCameraModal';
import { FeedMediaDraft } from '../../domains/feed/types';
import { validateMediaFile } from '../../domains/media/validation';
import { ReplyTarget, encodeStickerMessage } from '../../domains/groups/replyFormat';
import {
  clearRoomDraft,
  getRoomDraft,
  storeRoomDraft,
} from '../../domains/conversations/conversationState';

interface GroupMessageComposerProps {
  groupId: string;
  isGroupActive: boolean;
  lifecycleStatus: GroupLifecycleStatus;
  replyingTo?: ReplyTarget | null;
  onCancelReply?: () => void;
  onSendMessage: (
    content: string,
    mediaAssetId?: string,
    options?: { silent?: boolean }
  ) => Promise<{ error: string | null }>;
  onUploadMedia: (file: File, options?: { allowRecipientSave?: boolean }) => Promise<{ data: GroupMessageMedia | null; error: string | null }>;
  cooldownRemaining?: number;
  insertedPrompt?: { text: string; nonce: number } | null;
}

const MAX_MESSAGE_LENGTH = 2000;

export const GroupMessageComposer: React.FC<GroupMessageComposerProps> = ({
  groupId,
  isGroupActive,
  lifecycleStatus,
  replyingTo = null,
  onCancelReply,
  onSendMessage,
  onUploadMedia,
  cooldownRemaining = 0,
  insertedPrompt = null,
}) => {
  const [content, setContent] = useState<string>(() => getRoomDraft('group', groupId));
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [allowRecipientSave, setAllowRecipientSave] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState<boolean>(false);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setContent(getRoomDraft('group', groupId));
  }, [groupId]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const newHeight = Math.min(textareaRef.current.scrollHeight, 120);
      textareaRef.current.style.height = `${Math.max(newHeight, 38)}px`;
    }
  }, [content]);

  // Auto-focus when entering reply mode
  useEffect(() => {
    if (replyingTo) {
      textareaRef.current?.focus();
    }
  }, [replyingTo]);

  // Populate draft when user taps a quiet check-in prompt chip
  useEffect(() => {
    if (!insertedPrompt) return;
    setContent(insertedPrompt.text);
    storeRoomDraft('group', groupId, insertedPrompt.text);
    setErrorMessage(null);
    textareaRef.current?.focus();
  }, [insertedPrompt, groupId]);

  // Clean up object URL
  useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  // If group is no longer active, display calm disabled banner
  if (!isGroupActive) {
    const isReadOnly = lifecycleStatus === 'read_only';
    return (
      <div
        id="group-composer-disabled"
        className="px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom,0px))] bg-white/85 backdrop-blur-md border-t border-black/[0.06] flex items-center gap-3 text-neutral-600 select-none"
      >
        <div className="w-9 h-9 rounded-full bg-black/[0.05] flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4 text-neutral-500" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-neutral-900">
            {isReadOnly ? 'Read-only' : 'Group ended'}
          </p>
          <p className="text-[12.5px] text-neutral-500 leading-snug">
            {isReadOnly
              ? 'This group is closing soon. Messages are still visible, but you can no longer send new ones.'
              : 'This group has ended. New messages cannot be sent.'}
          </p>
        </div>
      </div>
    );
  }

  const applySelectedFile = (file: File) => {
    setErrorMessage(null);
    const validation = validateMediaFile(file);
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Invalid media file');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
    }

    setSelectedFile(file);
    if (validation.mediaType === 'image') {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    applySelectedFile(file);
  };

  const handleSelectGifFile = (file: File) => {
    const validation = validateMediaFile(file);
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Invalid GIF file');
      return;
    }
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
    }
    setErrorMessage(null);
    setSelectedFile(file);
    setFilePreviewUrl(URL.createObjectURL(file));
  };

  const handleSelectSticker = async (emoji: string) => {
    if (isSending || cooldownRemaining > 0) return;
    setErrorMessage(null);
    setIsSending(true);
    try {
      const sendRes = await onSendMessage(encodeStickerMessage(emoji));
      if (sendRes.error) setErrorMessage(sendRes.error);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send sticker.');
    } finally {
      setIsSending(false);
    }
  };

  const handleVoiceRecorded = (draft: FeedMediaDraft) => {
    setIsRecordingVoice(false);
    if (draft.previewUrl) {
      URL.revokeObjectURL(draft.previewUrl);
    }
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }
    setErrorMessage(null);
    setSelectedFile(draft.file);
  };

  const handleRemoveAttachment = () => {
    setSelectedFile(null);
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSend = async (silent = false) => {
    if (isSending || cooldownRemaining > 0) return;

    const trimmed = content.trim();
    if (!trimmed && !selectedFile) return;

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setErrorMessage(`Message exceeds ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    try {
      let mediaAssetId: string | undefined = undefined;

      if (selectedFile) {
        const uploadRes = await onUploadMedia(selectedFile, { allowRecipientSave });
        if (uploadRes.error || !uploadRes.data) {
          setErrorMessage(uploadRes.error || 'Failed to upload media attachment.');
          setIsSending(false);
          return;
        }
        mediaAssetId = uploadRes.data.id;
      }

      const sendRes = await onSendMessage(trimmed, mediaAssetId, silent ? { silent: true } : undefined);

      if (sendRes.error) {
        setErrorMessage(sendRes.error);
        setIsSending(false);
        return;
      }

      setContent('');
      clearRoomDraft('group', groupId);
      handleRemoveAttachment();
      if (textareaRef.current) {
        textareaRef.current.style.height = '38px';
        textareaRef.current.focus();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = Boolean(content.trim() || selectedFile);

  return (
    <div
      id="group-message-composer"
      className="bg-[#F2F2F5]/90 backdrop-blur-md border-t border-black/[0.06] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] relative"
    >
      {/* Non-blocking Error Banner */}
      {errorMessage && (
        <div
          id="group-composer-error"
          className="mb-2 px-3 py-2 rounded-2xl bg-rose-50 border border-rose-200/80 flex items-center justify-between text-rose-700 text-[12.5px] animate-in fade-in"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-1 text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Reply Banner */}
      {replyingTo && (
        <div
          id="group-composer-reply-banner"
          className="mb-2 pl-3 pr-2 py-2 rounded-[16px] bg-white ring-[0.5px] ring-black/[0.08] flex items-center justify-between gap-2 animate-in fade-in slide-in-from-bottom-1 duration-150"
        >
          <div className="min-w-0 flex-1 pl-2.5 border-l-2 border-[#007AFF]">
            <p className="text-[12px] font-semibold text-[#007AFF] truncate">
              Replying to {replyingTo.senderName}
            </p>
            <p className="text-[12.5px] text-neutral-500 truncate">
              {replyingTo.preview}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="w-7 h-7 rounded-full hover:bg-black/[0.06] text-neutral-400 hover:text-neutral-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Attachment Preview */}
      {selectedFile && (
        <div className="mb-1">
          <MediaAttachmentPreview
            file={selectedFile}
            mediaType={validateMediaFile(selectedFile).mediaType || 'image'}
            thumbnailUrl={filePreviewUrl}
            allowRecipientSave={allowRecipientSave}
            onToggleAllowSave={setAllowRecipientSave}
            onRemove={handleRemoveAttachment}
            disabled={isSending}
            variant="light"
          />
        </div>
      )}

      {/* Input Row or Voice Recorder */}
      {isRecordingVoice ? (
        <FeedVoiceRecorder
          onRecorded={handleVoiceRecorded}
          onCancel={() => setIsRecordingVoice(false)}
          onError={(msg) => setErrorMessage(msg)}
        />
      ) : (
        <div className="flex items-end gap-2">
          {/* Attachment Button (+ opens Camera / Library menu) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,audio/*,application/pdf"
            onChange={handleFileChange}
            className="hidden"
            id="group-media-file-input"
            disabled={isSending}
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
              id="btn-group-attach-media"
              onClick={() => setIsAttachMenuOpen((v) => !v)}
              disabled={isSending || Boolean(selectedFile)}
              className={`w-[38px] h-[38px] rounded-full bg-white ring-[0.5px] ring-black/[0.08] text-neutral-700 hover:text-neutral-900 flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-45 active:scale-95 ${
                isAttachMenuOpen ? 'rotate-45 text-[#007AFF]' : ''
              }`}
              title="Add media"
              aria-label="Add media"
            >
              <Plus className="w-5 h-5 stroke-[2]" />
            </button>
          </div>

          {/* Pill Textarea */}
          <div className="flex-1 min-w-0 relative rounded-[20px] bg-white ring-[0.5px] ring-black/[0.1] focus-within:ring-2 focus-within:ring-[#007AFF]/35 transition-shadow flex items-end">
            <textarea
              ref={textareaRef}
              id="group-message-input"
              value={content}
              onChange={(e) => {
                const val = e.target.value;
                setContent(val);
                storeRoomDraft('group', groupId, val);
              }}
              onKeyDown={handleKeyDown}
              placeholder={selectedFile ? 'Add a caption...' : 'Message'}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={isSending}
              className="flex-1 min-w-0 resize-none pl-4 pr-1 py-[8px] bg-transparent text-neutral-900 placeholder:text-neutral-400 text-[15px] focus:outline-none leading-[1.35] disabled:opacity-50"
            />
            <button
              id="btn-group-open-sticker-gif-picker"
              type="button"
              onClick={() => setIsPickerOpen(true)}
              disabled={isSending}
              aria-label="Stickers and GIFs"
              className="w-8 h-8 mb-[3px] mr-1 rounded-full text-neutral-500 hover:text-[#007AFF] hover:bg-black/[0.04] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40"
            >
              <Smile className="w-[18px] h-[18px] stroke-[2]" />
            </button>
          </div>

          {/* Right Action: Cooldown pill, Mic when empty, Send otherwise */}
          {cooldownRemaining > 0 ? (
            <div
              id="group-slow-mode-cooldown"
              aria-live="polite"
              className="h-[38px] px-3 rounded-full bg-black/[0.06] text-neutral-500 text-[12.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums select-none"
            >
              {cooldownRemaining}s
            </div>
          ) : canSend ? (
            <SendMessageButton
              id="btn-group-send-message"
              disabled={isSending}
              isBusy={isSending}
              sizeClass="w-[38px] h-[38px]"
              onSend={() => handleSend(false)}
              onSendSilent={() => handleSend(true)}
            />
          ) : (
            <button
              type="button"
              id="btn-group-record-voice-note"
              onClick={() => {
                setErrorMessage(null);
                setIsRecordingVoice(true);
              }}
              disabled={isSending}
              className="w-[38px] h-[38px] rounded-full bg-white ring-[0.5px] ring-black/[0.08] text-neutral-600 hover:text-[#007AFF] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 active:scale-95"
              title="Record voice note"
              aria-label="Record voice note"
            >
              <Mic className="w-[18px] h-[18px] stroke-[2]" />
            </button>
          )}
        </div>
      )}

      <StickerGifPicker
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelectSticker={handleSelectSticker}
        onSelectGifFile={handleSelectGifFile}
      />

      <InAppCameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={applySelectedFile}
      />
    </div>
  );
};
