import { CircleMessage, TchatCircle } from '../groups/types';

export type PromptContext = 'dm' | 'group' | 'circle';

const DM_PROMPTS: string[] = [
  'Thinking of you — how’s today going?',
  'Anything small make you smile today?',
  'Free for a quick voice note later?',
  'No rush, just checking in.',
  'What’s on your mind lately?',
];

const GROUP_PROMPTS: string[] = [
  'Quick check-in — how’s everyone’s week?',
  'Best thing that happened today?',
  'Drop a photo from your day.',
  'Anyone up for a quiet voice note?',
  'What’s one win from this week?',
];

const CIRCLE_PROMPTS: string[] = [
  'Who’s around for this?',
  'Quick thought before I forget:',
  'Let’s decide in the next hour.',
  'Drop your take here.',
  'Good moment to check in.',
];

const QUIET_THRESHOLD_MS = 12 * 60 * 60 * 1000; // 12 hours
const DISMISS_STORAGE_PREFIX = 'tchat_checkin_dismissed_';

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Picks 3 calm, deterministic prompts for a room (rotates subtly by day so it stays fresh).
 */
export function getCheckInPrompts(context: PromptContext, roomId: string, count = 3): string[] {
  const pool =
    context === 'dm' ? DM_PROMPTS : context === 'group' ? GROUP_PROMPTS : CIRCLE_PROMPTS;
  const dayBucket = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const start = hashSeed(`${context}:${roomId}:${dayBucket}`) % pool.length;
  const picked: string[] = [];
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    picked.push(pool[(start + i) % pool.length]);
  }
  return picked;
}

export function isCheckInDismissed(context: PromptContext, roomId: string): boolean {
  try {
    const raw = window.localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${context}_${roomId}`);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) return false;
    // Stay dismissed for 48 hours so it stays quiet
    return Date.now() - dismissedAt < 48 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function dismissCheckIn(context: PromptContext, roomId: string): void {
  try {
    window.localStorage.setItem(
      `${DISMISS_STORAGE_PREFIX}${context}_${roomId}`,
      String(Date.now())
    );
  } catch {
    // Ignore storage errors
  }
}

export function isRoomQuiet(lastMessageCreatedAt: string | null | undefined): boolean {
  if (!lastMessageCreatedAt) return true;
  const ts = new Date(lastMessageCreatedAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts >= QUIET_THRESHOLD_MS;
}

export interface CircleRecapContributor {
  id: string;
  name: string;
  avatarUrl: string | null;
  count: number;
}

export interface CircleRecapData {
  circleName: string;
  parentGroupName: string;
  durationLabel: string;
  totalMessages: number;
  mediaCount: number;
  voiceCount: number;
  savedCount: number;
  participantCount: number;
  contributors: CircleRecapContributor[];
}

function formatDurationLabel(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 'Brief moment';
  }
  const diffMins = Math.max(1, Math.round((end - start) / 60000));
  if (diffMins < 60) {
    return diffMins === 1 ? '1 min' : `${diffMins} mins`;
  }
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hours >= 24) {
    return '24 hours';
  }
  return mins >= 10 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function computeCircleRecap(
  circle: TchatCircle,
  parentGroupName: string,
  messages: CircleMessage[]
): CircleRecapData {
  const realMessages = messages.filter((m) => m.message_type !== 'system');
  const contributorMap = new Map<string, CircleRecapContributor>();

  let mediaCount = 0;
  let voiceCount = 0;
  let savedCount = 0;

  for (const msg of realMessages) {
    const existing = contributorMap.get(msg.sender_id);
    const name = msg.sender_display_name || msg.sender_username || 'Member';
    if (existing) {
      existing.count += 1;
    } else {
      contributorMap.set(msg.sender_id, {
        id: msg.sender_id,
        name,
        avatarUrl: msg.sender_avatar_url || null,
        count: 1,
      });
    }

    if (msg.media) {
      if (msg.media.media_type === 'audio') {
        voiceCount += 1;
      } else {
        mediaCount += 1;
      }
      if (msg.media.is_saved) {
        savedCount += 1;
      }
    }
  }

  const contributors = Array.from(contributorMap.values()).sort((a, b) => b.count - a.count);
  const endRef = circle.ended_at || circle.expires_at;
  const clampedEnd =
    new Date(endRef).getTime() > Date.now() ? new Date().toISOString() : endRef;

  return {
    circleName: circle.name,
    parentGroupName,
    durationLabel: formatDurationLabel(circle.created_at, clampedEnd),
    totalMessages: realMessages.length,
    mediaCount,
    voiceCount,
    savedCount,
    participantCount: Math.max(circle.member_count || 0, contributors.length),
    contributors: contributors.slice(0, 5),
  };
}

export function formatCircleRecapSummaryText(recap: CircleRecapData): string {
  const parts: string[] = [
    `${recap.circleName} wrapped up after ${recap.durationLabel}`,
    `${recap.totalMessages} ${recap.totalMessages === 1 ? 'message' : 'messages'}`,
  ];
  if (recap.participantCount > 0) {
    parts.push(`${recap.participantCount} ${recap.participantCount === 1 ? 'person' : 'people'}`);
  }
  const mediaTotal = recap.mediaCount + recap.voiceCount;
  if (mediaTotal > 0) {
    parts.push(`${mediaTotal} shared ${mediaTotal === 1 ? 'moment' : 'moments'}`);
  }
  if (recap.savedCount > 0) {
    parts.push(`${recap.savedCount} saved`);
  }
  return parts.join(' · ');
}
