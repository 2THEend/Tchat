export type StickerCategoryId = 'recent' | 'all' | 'reactions' | 'calm' | 'everyday' | 'celebrate';

export interface TchatSticker {
  id: string;
  emoji: string;
  label: string;
  category: Exclude<StickerCategoryId, 'recent' | 'all'>;
  keywords: string[];
}

export const STICKER_CATEGORIES: Array<{ id: StickerCategoryId; label: string }> = [
  { id: 'recent', label: 'Recent' },
  { id: 'all', label: 'All' },
  { id: 'reactions', label: 'Reactions' },
  { id: 'calm', label: 'Calm' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'celebrate', label: 'Celebrate' },
];

export const STICKER_CATALOG: TchatSticker[] = [
  // Reactions
  { id: 'r-heart', emoji: '❤️', label: 'Heart', category: 'reactions', keywords: ['love', 'like', 'care'] },
  { id: 'r-smile', emoji: '😊', label: 'Warm smile', category: 'reactions', keywords: ['happy', 'kind', 'sweet', 'blush'] },
  { id: 'r-laugh', emoji: '😂', label: 'Laugh', category: 'reactions', keywords: ['lol', 'funny', 'haha', 'joy'] },
  { id: 'r-rofl', emoji: '🤣', label: 'Crack up', category: 'reactions', keywords: ['lmao', 'hilarious', 'laugh'] },
  { id: 'r-hug', emoji: '🫂', label: 'Hug', category: 'reactions', keywords: ['comfort', 'support', 'hold', 'warm'] },
  { id: 'r-thumbsup', emoji: '👍', label: 'Thumbs up', category: 'reactions', keywords: ['ok', 'yes', 'good', 'agree', 'nice'] },
  { id: 'r-clap', emoji: '👏', label: 'Applause', category: 'reactions', keywords: ['bravo', 'proud', 'congrats', 'clap'] },
  { id: 'r-fire', emoji: '🔥', label: 'Fire', category: 'reactions', keywords: ['hot', 'lit', 'amazing', 'cool'] },
  { id: 'r-mindblown', emoji: '🤯', label: 'Mind blown', category: 'reactions', keywords: ['wow', 'shock', 'whoa', 'amazed'] },
  { id: 'r-plead', emoji: '🥹', label: 'Touched', category: 'reactions', keywords: ['aww', 'emotional', 'sweet', 'grateful'] },
  { id: 'r-cool', emoji: '😎', label: 'Cool', category: 'reactions', keywords: ['chill', 'smooth', 'nice', 'sunglasses'] },
  { id: 'r-wink', emoji: '😉', label: 'Wink', category: 'reactions', keywords: ['playful', 'gotcha', 'hey'] },
  { id: 'r-thinking', emoji: '🤔', label: 'Thinking', category: 'reactions', keywords: ['hmm', 'wonder', 'maybe', 'consider'] },
  { id: 'r-eyes', emoji: '👀', label: 'Looking', category: 'reactions', keywords: ['watch', 'tea', 'curious', 'see'] },
  { id: 'r-hundred', emoji: '💯', label: 'Hundred', category: 'reactions', keywords: ['true', 'real', 'agree', 'facts'] },
  { id: 'r-folded', emoji: '🙏', label: 'Grateful', category: 'reactions', keywords: ['thanks', 'please', 'thank you', 'appreciate'] },
  { id: 'r-salute', emoji: '🫡', label: 'Salute', category: 'reactions', keywords: ['respect', 'got it', 'roger', 'yes'] },
  { id: 'r-cry', emoji: '😭', label: 'Sobbing', category: 'reactions', keywords: ['sad', 'cry', 'dramatic', 'funny'] },
  { id: 'r-shrug', emoji: '🤷', label: 'Shrug', category: 'reactions', keywords: ['idk', 'maybe', 'dunno', 'whatever'] },
  { id: 'r-fingers', emoji: '🤞', label: 'Crossed fingers', category: 'reactions', keywords: ['hope', 'luck', 'wish'] },

  // Calm
  { id: 'c-sparkles', emoji: '✨', label: 'Sparkles', category: 'calm', keywords: ['magic', 'shine', 'glow', 'nice', 'clean'] },
  { id: 'c-moon', emoji: '🌙', label: 'Crescent moon', category: 'calm', keywords: ['night', 'sleep', 'goodnight', 'calm', 'quiet'] },
  { id: 'c-sun', emoji: '☀️', label: 'Sun', category: 'calm', keywords: ['morning', 'bright', 'warm', 'day'] },
  { id: 'c-sunrise', emoji: '🌅', label: 'Sunrise', category: 'calm', keywords: ['morning', 'fresh', 'start', 'peace'] },
  { id: 'c-cloud', emoji: '☁️', label: 'Cloud', category: 'calm', keywords: ['soft', 'sky', 'calm', 'drift'] },
  { id: 'c-tea', emoji: '🍵', label: 'Warm tea', category: 'calm', keywords: ['matcha', 'sip', 'relax', 'cozy'] },
  { id: 'c-coffee', emoji: '☕', label: 'Coffee', category: 'calm', keywords: ['morning', 'brew', 'cafe', 'energy'] },
  { id: 'c-leaf', emoji: '🍃', label: 'Breeze', category: 'calm', keywords: ['nature', 'fresh', 'air', 'calm'] },
  { id: 'c-plant', emoji: '🌿', label: 'Herb', category: 'calm', keywords: ['green', 'peace', 'growth', 'nature'] },
  { id: 'c-lotus', emoji: '🪷', label: 'Lotus', category: 'calm', keywords: ['zen', 'flower', 'serene', 'mindful'] },
  { id: 'c-wave', emoji: '🌊', label: 'Ocean wave', category: 'calm', keywords: ['water', 'beach', 'calm', 'flow'] },
  { id: 'c-candle', emoji: '🕯️', label: 'Candle', category: 'calm', keywords: ['cozy', 'warm', 'evening', 'quiet'] },
  { id: 'c-peace', emoji: '🕊️', label: 'Peace', category: 'calm', keywords: ['quiet', 'dove', 'gentle', 'calm'] },
  { id: 'c-book', emoji: '📖', label: 'Reading', category: 'calm', keywords: ['study', 'book', 'quiet', 'chill'] },
  { id: 'c-headphones', emoji: '🎧', label: 'Listening', category: 'calm', keywords: ['music', 'focus', 'vibe', 'chill'] },

  // Everyday
  { id: 'e-hi', emoji: '👋', label: 'Wave', category: 'everyday', keywords: ['hello', 'hi', 'hey', 'bye', 'yo'] },
  { id: 'e-ok', emoji: '👌', label: 'OK hand', category: 'everyday', keywords: ['perfect', 'sure', 'fine', 'done'] },
  { id: 'e-check', emoji: '✅', label: 'Done', category: 'everyday', keywords: ['yes', 'complete', 'checked', 'ready'] },
  { id: 'e-clock', emoji: '⏳', label: 'On my way', category: 'everyday', keywords: ['wait', 'soon', 'time', 'loading'] },
  { id: 'e-sleep', emoji: '😴', label: 'Sleepy', category: 'everyday', keywords: ['tired', 'nap', 'bed', 'goodnight', 'zzz'] },
  { id: 'e-pinch', emoji: '🤏', label: 'A little bit', category: 'everyday', keywords: ['tiny', 'small', 'almost', 'close'] },
  { id: 'e-run', emoji: '🏃', label: 'Running', category: 'everyday', keywords: ['hurry', 'late', 'omw', 'go'] },
  { id: 'e-food', emoji: '🍜', label: 'Noodles', category: 'everyday', keywords: ['eat', 'dinner', 'lunch', 'food', 'ramen'] },
  { id: 'e-pizza', emoji: '🍕', label: 'Pizza', category: 'everyday', keywords: ['eat', 'hungry', 'snack', 'dinner'] },
  { id: 'e-camera', emoji: '📸', label: 'Snapshot', category: 'everyday', keywords: ['photo', 'pic', 'capture', 'moment'] },
  { id: 'e-phone', emoji: '📞', label: 'Call me', category: 'everyday', keywords: ['talk', 'ring', 'voice', 'phone'] },
  { id: 'e-home', emoji: '🏡', label: 'Home', category: 'everyday', keywords: ['house', 'safe', 'cozy', 'back'] },
  { id: 'e-car', emoji: '🚗', label: 'Driving', category: 'everyday', keywords: ['omw', 'ride', 'trip', 'traffic'] },
  { id: 'e-laptop', emoji: '💻', label: 'Working', category: 'everyday', keywords: ['work', 'code', 'busy', 'focus'] },
  { id: 'e-walk', emoji: '🚶', label: 'Walking', category: 'everyday', keywords: ['stroll', 'outside', 'break', 'steps'] },

  // Celebrate
  { id: 'b-party', emoji: '🎉', label: 'Celebrate', category: 'celebrate', keywords: ['party', 'yay', 'congrats', 'hooray', 'confetti'] },
  { id: 'b-pop', emoji: '🥳', label: 'Party face', category: 'celebrate', keywords: ['birthday', 'yay', 'fun', 'woo'] },
  { id: 'b-cake', emoji: '🎂', label: 'Birthday cake', category: 'celebrate', keywords: ['birthday', 'hbd', 'sweet', 'wish'] },
  { id: 'b-star', emoji: '🌟', label: 'Gold star', category: 'celebrate', keywords: ['awesome', 'win', 'shine', 'great'] },
  { id: 'b-rainbow', emoji: '🌈', label: 'Rainbow', category: 'celebrate', keywords: ['happy', 'bright', 'hope', 'colors'] },
  { id: 'b-balloon', emoji: '🎈', label: 'Balloon', category: 'celebrate', keywords: ['party', 'birthday', 'light', 'float'] },
  { id: 'b-gift', emoji: '🎁', label: 'Gift', category: 'celebrate', keywords: ['present', 'surprise', 'birthday', 'thank'] },
  { id: 'b-trophy', emoji: '🏆', label: 'Trophy', category: 'celebrate', keywords: ['win', 'champ', 'best', 'goal'] },
  { id: 'b-music', emoji: '🎶', label: 'Music notes', category: 'celebrate', keywords: ['song', 'dance', 'vibe', 'tune'] },
  { id: 'b-clink', emoji: '🥂', label: 'Cheers', category: 'celebrate', keywords: ['toast', 'congrats', 'celebrate', 'weekend'] },
  { id: 'b-rocket', emoji: '🚀', label: 'Launch', category: 'celebrate', keywords: ['go', 'ship', 'fast', 'up', 'win'] },
  { id: 'b-bouquet', emoji: '💐', label: 'Flowers', category: 'celebrate', keywords: ['thanks', 'love', 'pretty', 'congrats'] },
  { id: 'b-crown', emoji: '👑', label: 'Crown', category: 'celebrate', keywords: ['king', 'queen', 'legend', 'best'] },
  { id: 'b-gem', emoji: '💎', label: 'Gem', category: 'celebrate', keywords: ['rare', 'special', 'shine', 'precious'] },
  { id: 'b-disco', emoji: '🪩', label: 'Disco ball', category: 'celebrate', keywords: ['dance', 'friday', 'night', 'party'] },
];

const RECENT_STICKERS_KEY = 'tchat_recent_stickers_v1';
const MAX_RECENT_STICKERS = 16;

export function getRecentStickerEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, MAX_RECENT_STICKERS);
  } catch {
    return [];
  }
}

export function pushRecentStickerEmoji(emoji: string): string[] {
  const clean = emoji.trim();
  if (!clean) return getRecentStickerEmojis();
  const next = [clean, ...getRecentStickerEmojis().filter((e) => e !== clean)].slice(
    0,
    MAX_RECENT_STICKERS
  );
  try {
    window.localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function filterStickers(
  query: string,
  category: StickerCategoryId,
  recentEmojis: string[]
): TchatSticker[] {
  const q = query.trim().toLowerCase();

  if (category === 'recent' && !q) {
    return recentEmojis
      .map(
        (emoji) =>
          STICKER_CATALOG.find((s) => s.emoji === emoji) || {
            id: `recent-${emoji}`,
            emoji,
            label: emoji,
            category: 'reactions' as const,
            keywords: [],
          }
      );
  }

  return STICKER_CATALOG.filter((sticker) => {
    if (!q && category !== 'all' && category !== 'recent' && sticker.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      sticker.label.toLowerCase().includes(q) ||
      sticker.category.toLowerCase().includes(q) ||
      sticker.emoji.includes(q) ||
      sticker.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  });
}
