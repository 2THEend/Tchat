import { GroupMessage } from './types';

export interface ReplyTarget {
  id: string;
  senderName: string;
  preview: string;
}

export interface ParsedReply {
  senderName: string;
  preview: string;
  body: string;
  isPostReply?: boolean;
}

const MAX_PREVIEW_LEN = 90;
const POST_REPLY_SUFFIX = ' · Post';
const SILENT_MARKER = '[[quiet]]';
const STICKER_PREFIX = '[[sticker:';
const STICKER_SUFFIX = ']]';

function sanitizeSingleLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function isSilentMessage(content: string | null | undefined): boolean {
  if (!content) return false;
  return content === SILENT_MARKER || content.startsWith(`${SILENT_MARKER}\n`);
}

export function stripSilentMarker(content: string): string {
  if (!content) return '';
  if (content === SILENT_MARKER) return '';
  if (content.startsWith(`${SILENT_MARKER}\n`)) {
    return content.slice(SILENT_MARKER.length + 1);
  }
  return content;
}

export function encodeSilentMessage(content: string): string {
  const clean = stripSilentMarker(content || '');
  return clean.length > 0 ? `${SILENT_MARKER}\n${clean}` : SILENT_MARKER;
}

export function encodeStickerMessage(emoji: string): string {
  const clean = emoji.trim();
  return `${STICKER_PREFIX}${clean}${STICKER_SUFFIX}`;
}

export function parseStickerMessage(rawContent: string | null | undefined): string | null {
  if (!rawContent) return null;
  const cleaned = stripSilentMarker(rawContent).trim();
  if (!cleaned.startsWith(STICKER_PREFIX) || !cleaned.endsWith(STICKER_SUFFIX)) {
    return null;
  }
  const inner = cleaned.slice(STICKER_PREFIX.length, -STICKER_SUFFIX.length).trim();
  if (!inner || inner.length > 32 || inner.includes('\n')) return null;
  return inner;
}

export interface ReplyPreviewMessageLike {
  content?: string | null;
  media?: {
    media_type?: string | null;
    original_filename?: string | null;
  } | null;
}

export function getReplyPreviewText(message: GroupMessage | ReplyPreviewMessageLike): string {
  const cleaned = stripSilentMarker(message.content || '');
  const parsed = parseReplyMessage(cleaned);
  const rawBody = parsed ? parsed.body : cleaned;
  const sticker = parseStickerMessage(rawBody);
  if (sticker) {
    return `${sticker} Sticker`;
  }
  const clean = sanitizeSingleLine(rawBody);

  if (clean.length > 0) {
    return clean.length > MAX_PREVIEW_LEN ? `${clean.slice(0, MAX_PREVIEW_LEN - 1)}…` : clean;
  }

  if (message.media) {
    switch (message.media.media_type) {
      case 'image':
        return 'Photo';
      case 'video':
        return 'Video';
      case 'audio':
        return 'Audio';
      default:
        return message.media.original_filename || 'File';
    }
  }

  return 'Message';
}

export function isPostReplyTarget(replyTo: ReplyTarget | null | undefined): boolean {
  return Boolean(replyTo?.id && replyTo.id.startsWith('feed-post:'));
}

export function encodeReplyMessage(replyTo: ReplyTarget, body: string): string {
  const isPost = isPostReplyTarget(replyTo);
  const maxSenderLen = isPost ? 33 : 40;
  const baseSender =
    sanitizeSingleLine(replyTo.senderName).replace(/:/g, '').slice(0, maxSenderLen) || 'Member';
  const safeSender = isPost ? `${baseSender}${POST_REPLY_SUFFIX}` : baseSender;
  const safePreview = sanitizeSingleLine(replyTo.preview).slice(0, MAX_PREVIEW_LEN) || 'Message';
  return `> ${safeSender}: ${safePreview}\n\n${body}`;
}

export function parseReplyMessage(rawContent: string): ParsedReply | null {
  const content = stripSilentMarker(rawContent || '');
  if (!content || !content.startsWith('> ')) return null;
  const splitIndex = content.indexOf('\n\n');
  if (splitIndex === -1) return null;

  const headerLine = content.slice(2, splitIndex);
  const colonIndex = headerLine.indexOf(': ');
  if (colonIndex <= 0 || colonIndex > 45) return null;

  const rawSenderName = headerLine.slice(0, colonIndex).trim();
  const isPostReply = rawSenderName.endsWith(POST_REPLY_SUFFIX);
  const senderName = isPostReply
    ? rawSenderName.slice(0, -POST_REPLY_SUFFIX.length).trim()
    : rawSenderName;
  const preview = headerLine.slice(colonIndex + 2).trim();
  const body = content.slice(splitIndex + 2);

  if (!senderName || !preview) return null;
  return { senderName, preview, body, isPostReply };
}

export function formatConversationPreview(
  preview: string | null | undefined,
  fallback = 'No messages yet'
): string {
  if (!preview || !preview.trim()) return fallback;
  const stripped = stripSilentMarker(preview);
  if (!stripped.trim()) return isSilentMessage(preview) ? 'Quiet attachment' : fallback;

  const topSticker = parseStickerMessage(stripped);
  if (topSticker) {
    return `${topSticker} Sticker`;
  }

  const parsed = parseReplyMessage(stripped);
  if (parsed) {
    const replySticker = parseStickerMessage(parsed.body);
    if (replySticker) return `${replySticker} Sticker`;
    const cleanBody = sanitizeSingleLine(parsed.body);
    if (cleanBody) return cleanBody;
    return parsed.isPostReply ? 'Replied to a post' : `Replied to ${parsed.senderName}`;
  }
  if (stripped.startsWith('> ')) {
    const colonIdx = stripped.indexOf(': ');
    if (colonIdx > 2 && colonIdx < 50) {
      const rest = sanitizeSingleLine(stripped.slice(colonIdx + 2));
      return rest || fallback;
    }
  }
  return stripped;
}
