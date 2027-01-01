import { useEffect, useState, useCallback } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ChatTint = 'default' | 'sage' | 'slate' | 'sand' | 'rose';

export interface ChatTintOption {
  id: ChatTint;
  label: string;
  swatchLight: string;
  swatchDark: string;
  canvasLight: string;
  canvasDark: string;
}

export const CHAT_TINT_OPTIONS: ChatTintOption[] = [
  {
    id: 'default',
    label: 'Blue',
    swatchLight: '#007AFF',
    swatchDark: '#0A84FF',
    canvasLight: '#F2F2F5',
    canvasDark: '#0B0B0F',
  },
  {
    id: 'sage',
    label: 'Sage',
    swatchLight: '#4B7A68',
    swatchDark: '#68A68F',
    canvasLight: '#EFF3F1',
    canvasDark: '#0E1412',
  },
  {
    id: 'slate',
    label: 'Slate',
    swatchLight: '#4E6478',
    swatchDark: '#7392AD',
    canvasLight: '#EEF1F5',
    canvasDark: '#0E1116',
  },
  {
    id: 'sand',
    label: 'Sand',
    swatchLight: '#8A6D4E',
    swatchDark: '#BA9772',
    canvasLight: '#F4F1EC',
    canvasDark: '#14120F',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchLight: '#965B64',
    swatchDark: '#C4838D',
    canvasLight: '#F5EFF0',
    canvasDark: '#151012',
  },
];

const THEME_MODE_KEY = 'tchat_theme_mode';
const CHAT_TINT_KEY = 'tchat_chat_tint';
const THEME_EVENT = 'tchat:theme-changed';

const VALID_MODES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_TINTS = new Set<ChatTint>(['default', 'sage', 'slate', 'sand', 'rose']);

export function getStoredThemeMode(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'light';
  try {
    const raw = localStorage.getItem(THEME_MODE_KEY) as ThemeMode | null;
    if (raw && VALID_MODES.has(raw)) return raw;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

export function getStoredChatTint(): ChatTint {
  if (typeof localStorage === 'undefined') return 'default';
  try {
    const raw = localStorage.getItem(CHAT_TINT_KEY) as ChatTint | null;
    if (raw && VALID_TINTS.has(raw)) return raw;
  } catch {
    // Ignore storage read errors
  }
  return 'default';
}

export function resolveEffectiveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeAndTint(mode: ThemeMode, tint: ChatTint): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(mode);
  if (typeof document === 'undefined') return effective;

  const root = document.documentElement;
  root.setAttribute('data-theme', effective);
  root.setAttribute('data-theme-mode', mode);
  root.setAttribute('data-chat-tint', tint);
  root.classList.toggle('dark', effective === 'dark');
  root.style.colorScheme = effective;

  const themeBg = effective === 'dark' ? '#0B0B0F' : '#F2F2F5';
  const themeText = effective === 'dark' ? '#F5F5F7' : '#1C1917';
  document.body.style.backgroundColor = themeBg;
  document.body.style.color = themeText;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', themeBg);
  }
  const metaStatusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (metaStatusBar) {
    metaStatusBar.setAttribute('content', effective === 'dark' ? 'black-translucent' : 'default');
  }

  return effective;
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_MODE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
  const tint = getStoredChatTint();
  applyThemeAndTint(mode, tint);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { mode, tint } }));
}

export function saveChatTint(tint: ChatTint): void {
  try {
    localStorage.setItem(CHAT_TINT_KEY, tint);
  } catch {
    // Ignore storage write errors
  }
  const mode = getStoredThemeMode();
  applyThemeAndTint(mode, tint);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { mode, tint } }));
}

let initialized = false;

export function initTheme(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  const mode = getStoredThemeMode();
  const tint = getStoredChatTint();
  applyThemeAndTint(mode, tint);

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      const currentMode = getStoredThemeMode();
      if (currentMode === 'system') {
        const currentTint = getStoredChatTint();
        applyThemeAndTint(currentMode, currentTint);
        window.dispatchEvent(
          new CustomEvent(THEME_EVENT, { detail: { mode: currentMode, tint: currentTint } })
        );
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleSystemChange);
    }
  }
}

export function useThemePreferences() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getStoredThemeMode());
  const [chatTint, setChatTintState] = useState<ChatTint>(() => getStoredChatTint());
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(getStoredThemeMode())
  );

  useEffect(() => {
    const sync = () => {
      const nextMode = getStoredThemeMode();
      const nextTint = getStoredChatTint();
      setThemeModeState(nextMode);
      setChatTintState(nextTint);
      setEffectiveTheme(resolveEffectiveTheme(nextMode));
    };
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    saveThemeMode(mode);
    setThemeModeState(mode);
    setEffectiveTheme(resolveEffectiveTheme(mode));
  }, []);

  const setChatTint = useCallback((tint: ChatTint) => {
    saveChatTint(tint);
    setChatTintState(tint);
  }, []);

  return {
    themeMode,
    chatTint,
    effectiveTheme,
    setThemeMode,
    setChatTint,
  };
}
