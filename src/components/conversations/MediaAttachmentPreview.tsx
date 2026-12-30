import React from 'react';
import { 
  X, 
  Camera, 
  Video, 
  Mic, 
  FileText, 
  Lock, 
  Unlock 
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

  const renderIcon = () => {
    const cls = isLight ? 'w-5 h-5 text-neutral-500' : 'w-5 h-5 text-stone-400';
    switch (mediaType) {
      case 'image': return <Camera className={cls} />;
      case 'video': return <Video className={cls} />;
      case 'audio': return <Mic className={cls} />;
      default: return <FileText className={cls} />;
    }
  };

  return (
    <div
      id="media-attachment-preview"
      className={`p-2.5 ${isLight ? '' : 'mx-3'} mb-2 rounded-2xl border flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 ${
        isLight
          ? 'bg-white border-black/[0.08] shadow-sm'
          : 'bg-stone-900 border-stone-800'
      }`}
    >
      {/* Thumbnail or Category Icon */}
      <div
        className={`w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center shrink-0 border ${
          isLight ? 'bg-neutral-100 border-black/[0.06]' : 'bg-stone-950 border-stone-800'
        }`}
      >
        {thumbnailUrl && mediaType === 'image' ? (
          <img
            src={thumbnailUrl}
            alt="Preview"
            className="w-full h-full object-cover"
          />
        ) : (
          renderIcon()
        )}
      </div>

      {/* Info & Options */}
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-medium truncate ${isLight ? 'text-neutral-900' : 'text-stone-200'}`}>
          {file.name}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`text-[10px] ${isLight ? 'text-neutral-500' : 'text-stone-400'}`}>
            {formatFileSize(file.size)}
          </span>
          <span className={`text-[10px] ${isLight ? 'text-neutral-300' : 'text-stone-600'}`}>•</span>
          <span className={`text-[10px] uppercase ${isLight ? 'text-neutral-500' : 'text-stone-400'}`}>
            {mediaType}
          </span>
        </div>

        {/* Sender Option: Allow Recipient to Save */}
        <button
          type="button"
          id="btn-toggle-allow-save"
          disabled={disabled}
          onClick={() => onToggleAllowSave(!allowRecipientSave)}
          className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
            isLight
              ? allowRecipientSave
                ? 'bg-black/[0.04] text-neutral-700 border-black/[0.08] hover:bg-black/[0.08]'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'
              : allowRecipientSave
              ? 'bg-stone-800/80 text-stone-300 border-stone-700/60 hover:bg-stone-800'
              : 'bg-amber-950/40 text-amber-300 border-amber-800/50 hover:bg-amber-950/60'
          }`}
          title="Toggle whether recipient is allowed to permanently save this media"
        >
          {allowRecipientSave ? (
            <>
              <Unlock className={`w-3 h-3 ${isLight ? 'text-neutral-500' : 'text-stone-400'}`} />
              <span>Recipient can save</span>
            </>
          ) : (
            <>
              <Lock className={`w-3 h-3 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              <span>Save restricted</span>
            </>
          )}
        </button>
      </div>

      {/* Remove Button */}
      <button
        type="button"
        id="btn-remove-attachment"
        disabled={disabled}
        onClick={onRemove}
        aria-label="Remove attachment"
        className={`p-1.5 rounded-full cursor-pointer transition-colors disabled:opacity-40 ${
          isLight
            ? 'text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.06]'
            : 'text-stone-500 hover:text-stone-300 hover:bg-stone-800'
        }`}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
