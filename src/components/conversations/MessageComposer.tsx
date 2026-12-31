import React, { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { ArrowUp, AlertCircle, Plus, Mic, X } from 'lucide-react';
import { MAX_MESSAGE_LENGTH, validateTextMessageContent } from '../../domains/conversations/validation';
import { validateMediaFile } from '../../domains/media/validation';
import { uploadMediaFile } from '../../domains/media/mediaService';
import {
  getConversationDraft,
  storeConversationDraft,
  clearConversationDraft,
} from '../../domains/conversations/conversationState';
import { ReplyTarget, isPostReplyTarget } from '../../domains/groups/replyFormat';
import { FeedMediaDraft } from '../../domains/feed/types';
import { FeedVoiceRecorder } from '../feed/FeedVoiceRecorder';
import { MediaAttachmentPreview } from './MediaAttachmentPreview';
import { MediaCategory, TchatMediaAsset } from '../../domains/media/types';

interface MessageComposerProps {
  conversationId: string;
  onSend: (content: string, mediaAssetId?: string, mediaAsset?: TchatMediaAsset) => Promise<void>;
  isSending: boolean;
  disabled?: boolean;
  replyingTo?: ReplyTarget | null;
  onCancelReply?: () => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  conversationId,
  onSend,
  isSending,
  disabled = false,
  replyingTo = null,
  onCancelReply,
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

  // Media Attachment State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<MediaCategory | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [allowRecipientSave, setAllowRecipientSave] = useState<boolean>(true);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    const validation = validateMediaFile(file);
    if (!validation.isValid || !validation.mediaType) {
      setValidationError(validation.error || 'Invalid file format.');
      return;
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

  const handleSubmit = async () => {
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
      await onSend(contentToSend, uploadedAsset?.id, uploadedAsset);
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
          {/* Attachment Button */}
          <button
            id="btn-attach-media"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isSending || isUploadingMedia || selectedFile !== null}
            aria-label="Attach media"
            className="w-9 h-9 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:bg-neutral-50 text-neutral-700 flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 active:scale-95"
          >
            <Plus className="w-5 h-5 stroke-[2]" />
          </button>

          {/* Rounded iOS Input Field */}
          <div className="flex-1 min-w-0 relative rounded-[20px] bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.04)] focus-within:ring-[#007AFF]/45 transition-all">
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
              className="w-full px-3.5 py-2 bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none max-h-32 leading-snug disabled:opacity-50"
            />

            {isNearLimit && (
              <div
                className={`absolute right-3 bottom-1.5 text-[10px] tabular-nums ${
                  isOverLimit ? 'text-[#FF3B30] font-semibold' : 'text-neutral-400'
                }`}
              >
                {remainingChars}
              </div>
            )}
          </div>

          {/* Right Action: Mic when empty & no attachment, Send (#007AFF) otherwise */}
          {hasContent ? (
            <button
              id="btn-send-message"
              type="button"
              onClick={handleSubmit}
              disabled={!canSend}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-sm active:scale-95"
            >
              {isUploadingMedia ? (
                <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <ArrowUp className="w-5 h-5 stroke-[2.3]" />
              )}
            </button>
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
    </footer>
  );
};
