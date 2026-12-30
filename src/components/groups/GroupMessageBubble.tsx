import React from 'react';
import { GroupMessage, GroupMessageMedia } from '../../domains/groups/types';
import { GroupMediaBubble } from './GroupMediaBubble';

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

export const GroupMessageBubble: React.FC<GroupMessageBubbleProps> = ({
  message,
  currentUserId,
  groupId,
  showSenderHeader,
  onMediaSaved,
  onOpenProfile,
}) => {
  const isMine = message.sender_id === currentUserId;
  const timeFormatted = formatTime(message.created_at);
  const isSystem = message.message_type === 'system';

  // 1. System messages (e.g. membership updates, lifecycle events)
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

  return (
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
          {/* Avatar or Initials */}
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

          {/* Display Name */}
          <span className="text-[12.5px] font-semibold text-neutral-700">
            {senderName}
          </span>

          {/* Subtle Role Indicator */}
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

      {/* Message Content Container */}
      <div className={`max-w-[85%] sm:max-w-[75%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
        {/* Media Attachment */}
        {message.media && (
          <div className="mb-1">
            <GroupMediaBubble
              media={message.media}
              currentUserId={currentUserId}
              groupId={groupId}
              isMine={isMine}
              onMediaSaved={onMediaSaved}
            />
          </div>
        )}

        {/* Text Content */}
        {message.content && message.content.trim().length > 0 && (
          <div
            className={`px-3.5 py-2 rounded-[20px] text-[15px] leading-[1.38] break-words ${
              isMine
                ? 'bg-[#007AFF] text-white rounded-br-[6px]'
                : 'bg-white text-neutral-900 ring-[0.5px] ring-black/[0.07] rounded-bl-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {message.content}
          </div>
        )}

        {/* Timestamp */}
        <div className="flex items-center gap-1 mt-0.5 px-1.5">
          <span className="text-[10.5px] text-neutral-400 select-none tabular-nums">
            {timeFormatted}
          </span>
        </div>
      </div>
    </div>
  );
};
