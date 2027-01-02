import React, { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { AlertCircle, Plus, Mic, Smile, X, Camera, Image as ImageIcon } from 'lucide-react';
import { MAX_MESSAGE_LENGTH, validateTextMessageContent } from '../../domains/conversations/validation';
import { validateMediaFile } from '../../domains/media/validation';
import { uploadMediaFile } from '../../domains/media/mediaService';
import {
  getConversationDraft,
  storeConversationDraft,
  clearConversationDraft,
} from '../../domains/conversations/conversationState';
import { ReplyTarget, encodeStickerMessage, isPostReplyTarget } from '../../domains/groups/replyFormat';
import { FeedMediaDraft } from '../../domains/feed/types';
import { FeedVoiceRecorder } from '../feed/FeedVoiceRecorder';
import { SendMessageButton } from '../shared/SendMessageButton';
import { StickerGifPicker } from '../shared/StickerGifPicker';
import { InAppCameraModal } from '../shared/InAppCameraModal';
import { MediaAttachmentPreview } from './MediaAttachmentPreview';
import { MediaCategory, TchatMediaAsset } from '../../domains/media/types';

interface MessageComposerProps {
  conversationId: string;
  onSend: (
    content: string,
    mediaAssetId?: string,
    mediaAsset?: TchatMediaAsset,
    options?: { silent?: boolean }
  ) => Promise<void>;
  isSending: boolean;
  disabled?: boolean;
  replyingTo?: ReplyTarget | null;
  onCancelReply?: () => void;
  insertedPrompt?: { text: string; nonce: number } | null;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  conversationId,
  onSend,
  isSending,
  disabled = false,
  replyingTo = null,
  onCancelReply,
  insertedPrompt = null,
}) => {
  // Restore any unsent text draft for this conversation (string-only, never files)
  const [text, setText] = useState<string>(() => getConversationDraft(conversationId));
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setText(getConversationDraft(conversationId));
  }, [conversationId]);

  // Focus textarea when entering reply mode
  useEffect(() => {
    if (replyingTo) {
      textareaRef.current?.focus();
    }
  }, [replyingTo]);

  // Populate draft when user taps a quiet check-in prompt chip
  useEffect(() => {
    if (!insertedPrompt) return;
    setText(insertedPrompt.text);
    storeConversationDraft(conversationId, insertedPrompt.text);
    setValidationError(null);
    textareaRef.current?.focus();
  }, [insertedPrompt, conversationId]);

  // Media Attachment State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<MediaCategory | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [allowRecipientSave, setAllowRecipientSave] = useState<boolean>(true);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState<boolean>(false);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-resize textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(scrollHeight, 120)}px`;
    }
  }, [text]);

  // Clean up object URL on unmount or when selected file changes
  useEffect(() => {
    return () => {
      if (thumbnailUrl) {
        URL.revokeObjectURL(thumbnailUrl);
      }
    };
  }, [thumbnailUrl]);

  const applySelectedFile = (file: File) => {
    const validation = validateMediaFile(file);
    if (!validation.isValid || !validation.mediaType) {
      setValidationError(validation.error || 'Invalid file format.');
      return;
    }

    if (thumbnailUrl) {
      URL.revokeObjectURL(thumbnailUrl);
    }

    setValidationError(null);
    setSelectedFile(file);
    setSelectedMediaType(validation.mediaType);

    if (validation.mediaType === 'image') {
      const url = URL.createObjectURL(file);
      setThumbnailUrl(url);
    } else {
      setThumbnailUrl(null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    applySelectedFile(file);
  };

  const handleSelectGifFile = (file: File) => {
    const validation = validateMediaFile(file);
    if (!validation.isValid || !validation.mediaType) {
      setValidationError(validation.error || 'Invalid GIF format.');
      return;
    }
    if (thumbnailUrl) {
      URL.revokeObjectURL(thumbnailUrl);
    }
    setValidationError(null);
    setSelectedFile(file);
    setSelectedMediaType(validation.mediaType);
    setThumbnailUrl(URL.createObjectURL(file));
  };

  const handleSelectSticker = async (emoji: string) => {
    if (isSending || isUploadingMedia || disabled) return;
    setValidationError(null);
    try {
      await onSend(encodeStickerMessage(emoji));
    } catch (err: any) {
      setValidationError(err?.message || 'Failed to send sticker');
    }
  };

  const handleVoiceRecorded = (draft: FeedMediaDraft) => {
    setIsRecordingVoice(false);
    if (draft.previewUrl) {
      URL.revokeObjectURL(draft.previewUrl);
    }
    setValidationError(null);
    setSelectedFile(draft.file);
    setSelectedMediaType('audio');
    setThumbnailUrl(null);
  };

  const handleRemoveAttachment = () => {
    if (thumbnailUrl) {
      URL.revokeObjectURL(thumbnailUrl);
      setThumbnailUrl(null);
    }
    setSelectedFile(null);
    setSelectedMediaType(null);
    setAllowRecipientSave(true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = async (silent = false) => {
    if (isSending || isUploadingMedia || disabled) return;

    let contentToSend = text.trim();
    if (contentToSend.length > 0) {
      const validation = validateTextMessageContent(contentToSend);
      if (!validation.isValid) {
        setValidationError(validation.error || 'Invalid message');
        return;
      }
      contentToSend = validation.cleanContent;
    }

    if (!contentToSend && !selectedFile) {
      return;
    }

    setValidationError(null);

    let uploadedAsset: TchatMediaAsset | undefined = undefined;

    if (selectedFile) {
      setIsUploadingMedia(true);
      try {
        const uploadRes = await uploadMediaFile(conversationId, selectedFile, {
          allowRecipientSave,
        });

        if (uploadRes.isSchemaPending) {
          setValidationError('Media uploads are temporarily unavailable. Please try again later.');
          setIsUploadingMedia(false);
          return;
        }

        if (uploadRes.error || !uploadRes.data) {
          setValidationError(uploadRes.error || 'Failed to upload media file.');
          setIsUploadingMedia(false);
          return;
        }

        uploadedAsset = uploadRes.data;
      } catch (err: any) {
        setValidationError(err?.message || 'Failed to upload media.');
        setIsUploadingMedia(false);
        return;
      } finally {
        setIsUploadingMedia(false);
      }
    }

    // Clear composer inputs
    setText('');
    clearConversationDraft(conversationId);
    handleRemoveAttachment();
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      await onSend(contentToSend, uploadedAsset?.id, uploadedAsset, silent ? { silent: true } : undefined);
    } catch (err: any) {
      setText(contentToSend);
      storeConversationDraft(conversationId, contentToSend);
      setValidationError(err?.message || 'Failed to send message');
    }
  };

  const remainingChars = MAX_MESSAGE_LENGTH - text.length;
  const isNearLimit = remainingChars < 100;
  const isOverLimit = remainingChars < 0;
  const hasContent = text.trim().length > 0 || selectedFile !== null;
  const canSend = hasContent && !isOverLimit && !isSending && !isUploadingMedia && !disabled;

  return (
    <footer
      id="conversation-composer"
      className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-[#F2F2F5]/95 border-t border-black/[0.06] backdrop-blur-xl"
    >
      <input
        type="file"
        ref={fileInputRef}
        id="composer-file-input"
        onChange={handleFileSelect}
        accept="image/*,video/*,audio/*,application/pdf,text/plain"
        className="hidden"
      />

      {validationError && (
        <div
          id="composer-validation-error"
          className="mb-2 px-3 py-2 rounded-2xl bg-red-50 ring-[0.5px] ring-red-200 flex items-center gap-2 text-[12.5px] text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
          <span className="flex-1">{validationError}</span>
        </div>
      )}

      {/* Reply Preview Banner */}
      {replyingTo && (
        <div
          id="composer-reply-banner"
          className="mb-2 px-3 py-2 rounded-2xl bg-white ring-[0.5px] ring-black/[0.07] shadow-xs flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1"
        >
          <div className="w-0.5 self-stretch rounded-full bg-[#007AFF] shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11.5px] font-semibold text-[#007AFF] leading-tight">
              {isPostReplyTarget(replyingTo)
                ? `Replying to ${replyingTo.senderName}'s post`
                : `Replying to ${replyingTo.senderName}`}
            </p>
            <p className="text-[12.5px] text-neutral-500 truncate mt-0.5">
              {replyingTo.preview}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="w-7 h-7 rounded-full hover:bg-black/[0.06] text-neutral-400 hover:text-neutral-700 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Selected Media Attachment Preview (light iOS variant) */}
      {selectedFile && selectedMediaType && (
        <MediaAttachmentPreview
          file={selectedFile}
          mediaType={selectedMediaType}
          thumbnailUrl={thumbnailUrl}
          allowRecipientSave={allowRecipientSave}
          onToggleAllowSave={setAllowRecipientSave}
          onRemove={handleRemoveAttachment}
          disabled={isSending || isUploadingMedia}
          variant="light"
        />
      )}

      {isRecordingVoice ? (
        <FeedVoiceRecorder
          onRecorded={handleVoiceRecorded}
          onCancel={() => setIsRecordingVoice(false)}
          onError={(msg) => setValidationError(msg)}
        />
      ) : (
        <div className="flex items-end gap-2">
          {/* Attachment Button (+ opens Camera / Library menu) */}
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
              id="btn-attach-media"
              type="button"
              onClick={() => setIsAttachMenuOpen((v) => !v)}
              disabled={disabled || isSending || isUploadingMedia || selectedFile !== null}
              aria-label="Add media"
              className={`w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:bg-neutral-50 text-neutral-700 flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 active:scale-95 ${
                isAttachMenuOpen ? 'rotate-45 text-[#007AFF]' : ''
              }`}
            >
              <Plus className="w-5 h-5 stroke-[2]" />
            </button>
          </div>

          {/* Rounded iOS Input Field */}
          <div className="flex-1 min-w-0 relative rounded-[20px] bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] focus-within:ring-[#007AFF]/45 transition-all flex items-end">
            <textarea
              ref={textareaRef}
              id="message-input-textarea"
              rows={1}
              value={text}
              onChange={(e) => {
                const val = e.target.value;
                setText(val);
                storeConversationDraft(conversationId, val);
                if (validationError) setValidationError(null);
              }}
              onKeyDown={handleKeyDown}
              disabled={disabled || isSending || isUploadingMedia}
              placeholder={selectedFile ? 'Add a caption...' : 'Message'}
              className="flex-1 min-w-0 pl-3.5 pr-1 py-2 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none max-h-32 leading-snug disabled:opacity-50"
            />

            <button
              id="btn-open-sticker-gif-picker"
              type="button"
              onClick={() => setIsPickerOpen(true)}
              disabled={disabled || isSending || isUploadingMedia}
              aria-label="Stickers and GIFs"
              className="w-8 h-8 mb-[2px] mr-1 rounded-full text-neutral-500 hover:text-[#007AFF] hover:bg-black/[0.04] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40"
            >
              <Smile className="w-[18px] h-[18px] stroke-[2]" />
            </button>

            {isNearLimit && (
              <div
                className={`absolute right-10 bottom-1.5 text-[10px] tabular-nums ${
                  isOverLimit ? 'text-[#FF3B30] font-semibold' : 'text-neutral-400'
                }`}
              >
                {remainingChars}
              </div>
            )}
          </div>

          {/* Right Action: Mic when empty & no attachment, Send (#007AFF) otherwise */}
          {hasContent ? (
            <SendMessageButton
              id="btn-send-message"
              disabled={!canSend}
              isBusy={isUploadingMedia}
              sizeClass="w-9 h-9"
              onSend={() => handleSubmit(false)}
              onSendSilent={() => handleSubmit(true)}
            />
          ) : (
            <button
              id="btn-record-voice-note"
              type="button"
              onClick={() => {
                setValidationError(null);
                setIsRecordingVoice(true);
              }}
              disabled={disabled || isSending || isUploadingMedia}
              aria-label="Record voice note"
              className="w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:bg-neutral-50 text-neutral-700 hover:text-[#007AFF] flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 active:scale-95"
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
    </footer>
  );
};
