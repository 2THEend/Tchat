import React, { useState, useEffect } from 'react';
import {
  Mic,
  FileText,
  Clock,
  Bookmark,
  BookmarkCheck,
  MoreVertical,
  Download,
  Lock,
  Info,
  X,
  Maximize2,
  RotateCw,
} from 'lucide-react';
import { GroupMessageMedia } from '../../domains/groups/types';
import {
  isMediaExpired,
  formatMediaTimeRemaining,
  formatFileSize,
} from '../../domains/media/validation';
import { getSignedMediaUrl } from '../../domains/media/mediaService';
import { saveGroupMediaAsset } from '../../domains/groups/groupsService';

interface GroupMediaBubbleProps {
  media: GroupMessageMedia;
  currentUserId: string;
  groupId: string;
  isMine: boolean;
  context?: 'group' | 'circle';
  onMediaSaved?: (updatedAsset: GroupMessageMedia) => void;
}

export const GroupMediaBubble: React.FC<GroupMediaBubbleProps> = ({
  media,
  currentUserId,
  groupId,
  context = 'group',
  onMediaSaved,
}) => {
  const [assetState, setAssetState] = useState<GroupMessageMedia>(media);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isRotated, setIsRotated] = useState<boolean>(false);

  useEffect(() => {
    setAssetState(media);
  }, [media]);

  const isExpired = isMediaExpired(assetState.expires_at, assetState.is_saved);
  const canSave = assetState.allow_recipient_save && !assetState.is_saved;

  const isCircle = context === 'circle';
  const saveLabel = isCircle ? 'Save Media' : 'Save to group';
  const infoTitle = isCircle ? 'Circle Media' : 'Group Media';
  const savedToast = isCircle ? 'Saved to circle' : 'Saved to group';

  useEffect(() => {
    let isCancelled = false;

    if (isExpired) {
      setSignedUrl(null);
      return;
    }

    if (!signedUrl && assetState.storage_path) {
      setIsLoadingUrl(true);
      getSignedMediaUrl(
        assetState.storage_path,
        assetState.id,
        assetState.is_saved,
        assetState.expires_at
      )
        .then((url) => {
          if (!isCancelled) {
            setSignedUrl(url);
            setIsLoadingUrl(false);
          }
        })
        .catch(() => {
          if (!isCancelled) setIsLoadingUrl(false);
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [assetState.id, assetState.storage_path, assetState.is_saved, assetState.expires_at, isExpired, signedUrl]);

  const handleSave = async () => {
    if (isSaving || !canSave) return;

    setIsSaving(true);
    setFeedbackMessage(null);

    const res = await saveGroupMediaAsset(assetState.id, groupId, currentUserId);

    setIsSaving(false);
    if (res.error) {
      setFeedbackMessage(res.error);
    } else if (res.data) {
      setAssetState(res.data);
      setFeedbackMessage(savedToast);
      if (onMediaSaved) onMediaSaved(res.data);
      setTimeout(() => {
        setIsMenuOpen(false);
        setFeedbackMessage(null);
      }, 1200);
    }
  };

  // 1. Expired state representation
  if (isExpired) {
    return (
      <div
        id={`group-media-expired-${assetState.id}`}
        className="px-3.5 py-2.5 rounded-2xl ios-tile flex items-center gap-3 text-neutral-500 max-w-sm select-none"
      >
        <div className="w-8 h-8 rounded-full bg-black/[0.05] flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4 text-neutral-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-neutral-700">
            Media expired
          </p>
          <p className="text-[11.5px] text-neutral-400 truncate">
            Expires after 24 hours
          </p>
        </div>
      </div>
    );
  }

  // 2. Active Unexpired State
  return (
    <>
      <div
        id={`group-media-asset-${assetState.id}`}
        className="relative group rounded-[20px] ios-tile transition-all"
      >
        {/* Media Content Display */}
        <div className="relative rounded-t-[20px] overflow-hidden max-w-xs sm:max-w-sm">
          {isLoadingUrl ? (
            <div className="w-64 h-44 bg-neutral-100 flex flex-col items-center justify-center gap-2">
              <div className="w-5 h-5 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
              <span className="text-[12px] text-neutral-500">Loading media...</span>
            </div>
          ) : signedUrl && assetState.media_type === 'image' ? (
            <div
              className="relative cursor-pointer overflow-hidden bg-neutral-100 flex items-center justify-center"
              onClick={() => setIsModalOpen(true)}
            >
              <img
                src={signedUrl}
                alt={assetState.original_filename || (isCircle ? 'Circle photo' : 'Group photo')}
                className="max-h-72 w-auto object-contain rounded-t-[20px] select-none"
                referrerPolicy="no-referrer"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-black/0 hover:bg-black/10 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                <span className="p-2 rounded-full bg-black/60 text-white backdrop-blur-md shadow-lg">
                  <Maximize2 className="w-4 h-4" />
                </span>
              </div>
            </div>
          ) : assetState.media_type === 'video' ? (
            <div className="w-64 sm:w-72 rounded-t-[20px] overflow-hidden bg-black relative group/video">
              {signedUrl ? (
                <div className="relative">
                  <video
                    src={signedUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-64 object-contain bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm opacity-80 group-hover/video:opacity-100 transition-opacity cursor-pointer"
                    title="Open full view"
                    aria-label="Open video in full view"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="w-full h-36 flex items-center justify-center bg-neutral-100 text-neutral-500 text-xs">
                  Loading video...
                </div>
              )}
            </div>
          ) : assetState.media_type === 'audio' ? (
            <div className="w-64 p-3 rounded-t-[20px] bg-white">
              <div className="flex items-center gap-2 mb-2">
                <Mic className="w-4 h-4 text-neutral-500" />
                <span className="text-[13px] text-neutral-800 truncate font-medium">
                  {assetState.original_filename || 'Audio Message'}
                </span>
              </div>
              {signedUrl ? (
                <audio src={signedUrl} controls className="w-full h-8" />
              ) : (
                <div className="text-[11.5px] text-neutral-400">Loading audio...</div>
              )}
            </div>
          ) : (
            <div className="w-64 p-3 rounded-t-[20px] flex items-center gap-3 bg-white">
              <div className="w-9 h-9 rounded-xl bg-black/[0.05] flex items-center justify-center text-neutral-600 shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-neutral-900 truncate">
                  {assetState.original_filename || 'Attachment'}
                </p>
                {assetState.file_size_bytes && (
                  <p className="text-[11px] text-neutral-500">
                    {formatFileSize(assetState.file_size_bytes)}
                  </p>
                )}
              </div>
              {signedUrl && (
                <a
                  href={signedUrl}
                  download={assetState.original_filename || 'download'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-black/[0.05] hover:bg-black/[0.1] text-neutral-700 transition-colors"
                  title="Download file"
                  aria-label="Download attachment"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Metadata Footer */}
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-neutral-500 bg-black/[0.025] rounded-b-[20px] border-t border-black/[0.05]">
          <div className="flex items-center gap-1.5 min-w-0">
            {assetState.is_saved ? (
              <span className="inline-flex items-center gap-1 text-[#007AFF] font-medium">
                <BookmarkCheck className="w-3 h-3" />
                <span>Saved</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-neutral-500 tabular-nums" title="Expires 24 hours after upload">
                <Clock className="w-3 h-3 text-neutral-400" />
                <span>{formatMediaTimeRemaining(assetState.expires_at, assetState.is_saved)}</span>
              </span>
            )}

            {!assetState.allow_recipient_save && !assetState.is_saved && (
              <span className="inline-flex items-center gap-0.5 text-neutral-400" title="Sender restricted saving">
                <Lock className="w-2.5 h-2.5 ml-1" />
                <span className="text-[10px]">Restricted</span>
              </span>
            )}
          </div>

          {/* Quick Actions & Menu */}
          <div className="relative flex items-center gap-0.5">
            {canSave && (
              <button
                type="button"
                id={`btn-save-media-${assetState.id}`}
                disabled={isSaving}
                onClick={handleSave}
                className="p-1 rounded-full text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] transition-colors cursor-pointer"
                title={saveLabel}
              >
                <Bookmark className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              id={`btn-media-menu-${assetState.id}`}
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-1 rounded-full text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] transition-colors cursor-pointer"
              title="More options"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div
                  id={`group-media-menu-${assetState.id}`}
                  className="absolute right-0 bottom-full mb-1.5 w-48 rounded-2xl bg-white ring-[0.5px] ring-black/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.14)] py-1 z-40 animate-in fade-in zoom-in-95"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canSave && (
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving}
                      className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      <span className="truncate">{isSaving ? 'Saving...' : saveLabel}</span>
                    </button>
                  )}

                  {signedUrl && (
                    <a
                      href={signedUrl}
                      download={assetState.original_filename || 'download'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-3.5 py-2 text-left text-[13px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      <span>Download</span>
                    </a>
                  )}

                  <div className="px-3.5 py-1.5 text-[11px] text-neutral-500 border-t border-black/[0.06] flex flex-col gap-0.5">
                    <div className="flex items-center gap-1">
                      <Info className="w-3 h-3 text-neutral-400 shrink-0" />
                      <span className="truncate">{infoTitle}</span>
                    </div>
                    <span>Expires 24h after send</span>
                  </div>

                  {feedbackMessage && (
                    <div className="px-3.5 py-1.5 text-[11px] text-[#007AFF] bg-[#007AFF]/[0.06] border-t border-black/[0.05]">
                      {feedbackMessage}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Modal (kept dark for viewing media) */}
      {isModalOpen && signedUrl && (
        <div
          id={`group-media-modal-${assetState.id}`}
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 animate-in fade-in"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="absolute top-4 left-4 right-4 flex items-center justify-between text-white/90 z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0 pr-4">
              <span className="text-xs font-medium truncate">
                {assetState.original_filename || (isCircle ? 'Circle Media' : 'Group Media')}
              </span>
              <span className="text-xs text-white/40 shrink-0">•</span>
              <span className="text-xs text-white/60 shrink-0">
                {assetState.is_saved ? 'Saved' : formatMediaTimeRemaining(assetState.expires_at, assetState.is_saved)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {assetState.media_type === 'image' && (
                <button
                  type="button"
                  onClick={() => setIsRotated(!isRotated)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  title="Rotate image"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              )}

              {canSave && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save'}</span>
                </button>
              )}

              <a
                href={signedUrl}
                download={assetState.original_filename || 'download'}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </a>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="max-w-full max-h-full p-2 flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {assetState.media_type === 'video' ? (
              <video
                src={signedUrl}
                controls
                autoPlay
                playsInline
                className="max-h-[85vh] max-w-[90vw] object-contain rounded-lg shadow-2xl"
              />
            ) : (
              <img
                src={signedUrl}
                alt={assetState.original_filename || 'Media preview'}
                className={`max-h-[85vh] max-w-[90vw] object-contain rounded-lg transition-transform duration-200 select-none shadow-2xl ${
                  isRotated ? 'rotate-90' : ''
                }`}
                referrerPolicy="no-referrer"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
};
