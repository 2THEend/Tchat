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
}

const MAX_PREVIEW_LEN = 90;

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

export function encodeReplyMessage(replyTo: ReplyTarget, body: string): string {
  const safeSender = sanitizeSingleLine(replyTo.senderName).replace(/:/g, '').slice(0, 40) || 'Member';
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

  const senderName = headerLine.slice(0, colonIndex).trim();
  const preview = headerLine.slice(colonIndex + 2).trim();
  const body = content.slice(splitIndex + 2);

  if (!senderName || !preview) return null;
  return { senderName, preview, body };
}
