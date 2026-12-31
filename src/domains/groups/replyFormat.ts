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

function sanitizeSingleLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export interface ReplyPreviewMessageLike {
  content?: string | null;
  media?: {
    media_type?: string | null;
    original_filename?: string | null;
  } | null;
}

export function getReplyPreviewText(message: GroupMessage | ReplyPreviewMessageLike): string {
  const parsed = parseReplyMessage(message.content || '');
  const rawBody = parsed ? parsed.body : (message.content || '');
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

export function parseReplyMessage(content: string): ParsedReply | null {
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
  const parsed = parseReplyMessage(preview);
  if (parsed) {
    const cleanBody = sanitizeSingleLine(parsed.body);
    if (cleanBody) return cleanBody;
    return parsed.isPostReply ? 'Replied to a post' : `Replied to ${parsed.senderName}`;
  }
  if (preview.startsWith('> ')) {
    const colonIdx = preview.indexOf(': ');
    if (colonIdx > 2 && colonIdx < 50) {
      const rest = sanitizeSingleLine(preview.slice(colonIdx + 2));
      return rest || fallback;
    }
  }
  return preview;
}
