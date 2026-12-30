import React, { useState, useRef, useEffect } from 'react';
import { Copy, Check, Bookmark, Download } from 'lucide-react';
import { GroupMessage, GroupMessageMedia } from '../../domains/groups/types';
import { GroupMediaBubble } from './GroupMediaBubble';
import { isMediaExpired } from '../../domains/media/validation';
import { getSignedMediaUrl } from '../../domains/media/mediaService';
import { saveGroupMediaAsset } from '../../domains/groups/groupsService';

interface GroupMessageBubbleProps {
  message: GroupMessage;
  currentUserId: string;
  groupId: string;
  showSenderHeader: boolean;
  onMediaSaved?: (updatedAsset: GroupMessageMedia) => void;
  onOpenProfile?: (userId: string) => void;
}

function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFullTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString(undefined, {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const GroupMessageBubble: React.FC<GroupMessageBubbleProps> = ({
  message,
  currentUserId,
  groupId,
  showSenderHeader,
  onMediaSaved,
  onOpenProfile,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [menuNotice, setMenuNotice] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setIsPressing(false);
    startPosRef.current = null;
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen]);

  const isMine = message.sender_id === currentUserId;
  const timeFormatted = formatTime(message.created_at);
  const isSystem = message.message_type === 'system';

  // 1. System messages
  if (isSystem) {
    return (
      <div
        id={`group-system-msg-${message.id}`}
        className="flex justify-center my-2.5 select-none"
      >
        <div className="px-3 py-1 rounded-full bg-black/[0.05] text-[12px] text-neutral-500 max-w-sm text-center leading-snug">
          {message.content}
        </div>
      </div>
    );
  }

  const senderName = message.sender?.display_name || message.sender?.username || 'Member';
  const senderRole = message.sender?.role || 'member';
  const initials = (message.sender?.username || message.sender?.display_name || 'M').slice(0, 2);
  const hasText = Boolean(message.content && message.content.trim().length > 0);
  const hasActiveMedia = Boolean(
    message.media && !isMediaExpired(message.media.expires_at, message.media.is_saved)
  );
  const canSaveMedia = Boolean(
    message.media &&
      hasActiveMedia &&
      message.media.allow_recipient_save &&
      !message.media.is_saved
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setIsPressing(true);
    longPressTimerRef.current = window.setTimeout(() => {
      setIsPressing(false);
      setMenuNotice(null);
      setCopied(false);
      setIsMenuOpen(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // Ignore unsupported haptic calls
        }
      }
    }, 450);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!startPosRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  const handleCopy = async () => {
    if (!hasText) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => {
        setIsMenuOpen(false);
        setCopied(false);
      }, 600);
    } catch {
      setMenuNotice('Could not copy');
    }
  };

  const handleSaveMedia = async () => {
    if (!message.media || isSaving || !canSaveMedia) return;
    setIsSaving(true);
    const res = await saveGroupMediaAsset(message.media.id, groupId, currentUserId);
    setIsSaving(false);
    if (res.error) {
      setMenuNotice(res.error);
    } else if (res.data) {
      onMediaSaved?.(res.data);
      setMenuNotice('Saved to group');
      setTimeout(() => {
        setIsMenuOpen(false);
        setMenuNotice(null);
      }, 700);
    }
  };

  const handleDownloadMedia = async () => {
    if (!message.media || !hasActiveMedia) return;
    const url = await getSignedMediaUrl(
      message.media.storage_path,
      message.media.id,
      message.media.is_saved,
      message.media.expires_at
    );
    if (!url) {
      setMenuNotice('Could not download');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = message.media.original_filename || 'media';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setIsMenuOpen(false);
  };

  return (
    <>
      <div
        id={`group-message-${message.id}`}
        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} ${
          showSenderHeader ? 'mt-3' : 'mt-1'
        }`}
      >
        {/* Sender Header for Other Members */}
        {!isMine && showSenderHeader && (
          <button
            type="button"
            onClick={() => onOpenProfile?.(message.sender_id)}
            className={`flex items-center gap-2 mb-1 pl-1 text-left ${
              onOpenProfile ? 'hover:opacity-80 cursor-pointer transition-opacity' : 'cursor-default'
            }`}
            title={onOpenProfile ? `View ${senderName}'s profile` : undefined}
          >
            <div className="w-5 h-5 rounded-full bg-black/[0.07] flex items-center justify-center overflow-hidden shrink-0">
              {message.sender?.avatar_url ? (
                <img
                  src={message.sender.avatar_url}
                  alt={senderName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[9.5px] font-semibold uppercase text-neutral-600">
                  {initials}
                </span>
              )}
            </div>

            <span className="text-[12.5px] font-semibold text-neutral-700">
              {senderName}
            </span>

            {senderRole === 'admin' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#007AFF]/10 text-[#007AFF] leading-none">
                Admin
              </span>
            )}
            {senderRole === 'mod' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-black/[0.06] text-neutral-600 leading-none">
                Mod
              </span>
            )}
            {senderRole === 'special' && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 leading-none">
                Special
              </span>
            )}
          </button>
        )}

        {/* Message Content Container (supports press-and-hold / right-click context menu) */}
        <div
          className={`max-w-[85%] sm:max-w-[75%] flex flex-col transition-transform duration-150 ${
            isMine ? 'items-end' : 'items-start'
          } ${isPressing ? 'scale-[0.97]' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearLongPress}
          onPointerCancel={clearLongPress}
          onPointerLeave={clearLongPress}
          onContextMenu={(e) => {
            if (!hasText && !hasActiveMedia) return;
            e.preventDefault();
            clearLongPress();
            setMenuNotice(null);
            setCopied(false);
            setIsMenuOpen(true);
          }}
        >
          {message.media && (
            <div className={hasText ? 'mb-1' : ''}>
              <GroupMediaBubble
                media={message.media}
                currentUserId={currentUserId}
                groupId={groupId}
                isMine={isMine}
                onMediaSaved={onMediaSaved}
              />
            </div>
          )}

          {hasText && (
            <div
              className={`px-3.5 py-2 rounded-[20px] text-[15px] leading-[1.38] break-words select-none ${
                isMine
                  ? 'bg-[#007AFF] text-white rounded-br-[6px]'
                  : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
              }`}
            >
              {message.content}
            </div>
          )}

          <div className="flex items-center gap-1 mt-0.5 px-1.5">
            <span className="text-[10.5px] text-neutral-400 select-none tabular-nums">
              {timeFormatted}
            </span>
          </div>
        </div>
      </div>

      {/* Frosted iOS Long-Press Context Menu */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[6px] flex items-center justify-center p-6 animate-in fade-in duration-100"
          onClick={() => setIsMenuOpen(false)}
        >
          <div
            className="w-full max-w-[260px] flex flex-col gap-2 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Subtle message preview header */}
            <div className="px-3.5 py-2.5 rounded-[18px] bg-white/95 ring-[0.5px] ring-black/[0.08] shadow-lg">
              <p className="text-[12px] font-semibold text-neutral-500">
                {isMine ? 'You' : senderName} · {formatFullTimestamp(message.created_at)}
              </p>
              {hasText && (
                <p className="text-[14px] text-neutral-900 mt-1 line-clamp-3 leading-snug">
                  {message.content}
                </p>
              )}
            </div>

            {/* Action Menu */}
            <div className="rounded-[18px] bg-white/95 ring-[0.5px] ring-black/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.06]">
              {hasText && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                >
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                  {copied ? (
                    <Check className="w-4 h-4 text-[#007AFF]" />
                  ) : (
                    <Copy className="w-4 h-4 text-neutral-500" />
                  )}
                </button>
              )}

              {canSaveMedia && (
                <button
                  type="button"
                  onClick={handleSaveMedia}
                  disabled={isSaving}
                  className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{isSaving ? 'Saving...' : 'Save to group'}</span>
                  <Bookmark className="w-4 h-4 text-neutral-500" />
                </button>
              )}

              {hasActiveMedia && (
                <button
                  type="button"
                  onClick={handleDownloadMedia}
                  className="w-full h-11 px-4 flex items-center justify-between text-[15px] text-neutral-900 hover:bg-black/[0.04] transition-colors cursor-pointer"
                >
                  <span>Download</span>
                  <Download className="w-4 h-4 text-neutral-500" />
                </button>
              )}

              {menuNotice && (
                <div className="px-4 py-2 text-[12.5px] text-[#007AFF] text-center bg-[#007AFF]/[0.05]">
                  {menuNotice}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
