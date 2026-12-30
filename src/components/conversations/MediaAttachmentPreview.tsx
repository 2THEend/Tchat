import React from 'react';
import {
  X,
  Camera,
  Video,
  Mic,
  FileText,
  Lock,
  Unlock,
} from 'lucide-react';
import { MediaCategory } from '../../domains/media/types';
import { formatFileSize } from '../../domains/media/validation';

interface MediaAttachmentPreviewProps {
  file: File;
  mediaType: MediaCategory;
  thumbnailUrl?: string | null;
  allowRecipientSave: boolean;
  onToggleAllowSave: (allowed: boolean) => void;
  onRemove: () => void;
  disabled?: boolean;
  variant?: 'dark' | 'light';
}

export const MediaAttachmentPreview: React.FC<MediaAttachmentPreviewProps> = ({
  file,
  mediaType,
  thumbnailUrl,
  allowRecipientSave,
  onToggleAllowSave,
  onRemove,
  disabled = false,
  variant = 'dark',
}) => {
  const isLight = variant === 'light';

  // Light iOS-style preview (used inside GroupMessageComposer)
  if (isLight) {
    const isVisualMedia = mediaType === 'image' || mediaType === 'video';

    if (isVisualMedia) {
      return (
        <div
          id="media-attachment-preview"
          className="mb-2 flex items-end gap-3 animate-in fade-in slide-in-from-bottom-2"
        >
          {/* Clean Thumbnail with overlaid corner dismiss */}
          <div className="relative shrink-0">
            <div className="w-16 h-16 rounded-[14px] overflow-hidden bg-neutral-200 ring-[0.5px] ring-black/[0.08] flex items-center justify-center shadow-sm">
              {thumbnailUrl && mediaType === 'image' ? (
                <img
                  src={thumbnailUrl}
                  alt="Selected media"
                  className="w-full h-full object-cover"
                />
              ) : mediaType === 'video' ? (
                <Video className="w-6 h-6 text-neutral-500 stroke-[1.8]" />
              ) : (
                <Camera className="w-6 h-6 text-neutral-500 stroke-[1.8]" />
              )}
            </div>

            <button
              type="button"
              id="btn-remove-attachment"
              disabled={disabled}
              onClick={onRemove}
              aria-label="Remove attachment"
              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-neutral-800/90 hover:bg-neutral-900 text-white flex items-center justify-center shadow-sm cursor-pointer transition-transform active:scale-90 disabled:opacity-40"
            >
              <X className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          {/* Quiet save permission pill */}
          <button
            type="button"
            id="btn-toggle-allow-save"
            disabled={disabled}
            onClick={() => onToggleAllowSave(!allowRecipientSave)}
            className={`mb-1 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
              allowRecipientSave
                ? 'bg-white ring-[0.5px] ring-black/[0.1] text-neutral-700 hover:bg-neutral-50'
                : 'bg-amber-50 ring-[0.5px] ring-amber-300/70 text-amber-800 hover:bg-amber-100/70'
            }`}
            title="Toggle whether others can save this media"
          >
            {allowRecipientSave ? (
              <>
                <Unlock className="w-3 h-3 text-neutral-500" />
                <span>Allow saving</span>
              </>
            ) : (
              <>
                <Lock className="w-3 h-3 text-amber-600" />
                <span>No saving</span>
              </>
            )}
          </button>
        </div>
      );
    }

    // Audio / Document light preview (filename & size are useful here)
    return (
      <div
        id="media-attachment-preview"
        className="mb-2 p-2.5 rounded-[18px] bg-white ring-[0.5px] ring-black/[0.08] shadow-sm flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2"
      >
        <div className="w-10 h-10 rounded-[12px] bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
          {mediaType === 'audio' ? <Mic className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium text-neutral-900 truncate">
            {file.name}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[11px] text-neutral-500 tabular-nums">
              {formatFileSize(file.size)}
            </span>
            <button
              type="button"
              id="btn-toggle-allow-save"
              disabled={disabled}
              onClick={() => onToggleAllowSave(!allowRecipientSave)}
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                allowRecipientSave
                  ? 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.09]'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100/70'
              }`}
            >
              {allowRecipientSave ? (
                <>
                  <Unlock className="w-2.5 h-2.5 text-neutral-500" />
                  <span>Allow saving</span>
                </>
              ) : (
                <>
                  <Lock className="w-2.5 h-2.5 text-amber-600" />
                  <span>No saving</span>
                </>
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          id="btn-remove-attachment"
          disabled={disabled}
          onClick={onRemove}
          aria-label="Remove attachment"
          className="w-7 h-7 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // Default dark variant (for ConversationView)
  const renderDarkIcon = () => {
    switch (mediaType) {
      case 'image': return <Camera className="w-5 h-5 text-stone-400" />;
      case 'video': return <Video className="w-5 h-5 text-stone-400" />;
      case 'audio': return <Mic className="w-5 h-5 text-stone-400" />;
      default: return <FileText className="w-5 h-5 text-stone-400" />;
    }
  };

  return (
    <div
      id="media-attachment-preview"
      className="p-2.5 mx-3 mb-2 rounded-xl bg-stone-900 border border-stone-800 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2"
    >
      <div className="w-12 h-12 rounded-lg bg-stone-950 border border-stone-800 overflow-hidden flex items-center justify-center shrink-0">
        {thumbnailUrl && mediaType === 'image' ? (
          <img
            src={thumbnailUrl}
            alt="Preview"
            className="w-full h-full object-cover"
          />
        ) : (
          renderDarkIcon()
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs text-stone-200 font-medium truncate">
          {file.name}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-stone-400">
            {formatFileSize(file.size)}
          </span>
          <span className="text-[10px] text-stone-600">•</span>
          <span className="text-[10px] text-stone-400 uppercase">
            {mediaType}
          </span>
        </div>

        <button
          type="button"
          id="btn-toggle-allow-save"
          disabled={disabled}
          onClick={() => onToggleAllowSave(!allowRecipientSave)}
          className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
            allowRecipientSave
              ? 'bg-stone-800/80 text-stone-300 border-stone-700/60 hover:bg-stone-800'
              : 'bg-amber-950/40 text-amber-300 border-amber-800/50 hover:bg-amber-950/60'
          }`}
          title="Toggle whether recipient is allowed to permanently save this media"
        >
          {allowRecipientSave ? (
            <>
              <Unlock className="w-3 h-3 text-stone-400" />
              <span>Recipient can save</span>
            </>
          ) : (
            <>
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Save restricted</span>
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        id="btn-remove-attachment"
        disabled={disabled}
        onClick={onRemove}
        aria-label="Remove attachment"
        className="p-1.5 rounded-lg text-stone-500 hover:text-stone-300 hover:bg-stone-800 cursor-pointer transition-colors disabled:opacity-40"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
