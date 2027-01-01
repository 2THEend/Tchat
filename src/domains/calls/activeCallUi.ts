import { WebRTCConnectionStatus } from './webrtcService';

export interface ActiveCallUIState {
  isActive: boolean;
  callId: string | null;
  conversationId: string | null;
  partnerName: string;
  partnerAvatarUrl: string | null;
  callReason: string | null;
  webrtcStatus: WebRTCConnectionStatus;
  errorMessage: string | null;
  durationSeconds: number;
  isMuted: boolean;
  isSpeakerMuted: boolean;
  isEnding: boolean;
  isControlsOpen: boolean;
}

export interface ActiveCallActions {
  openControls: () => void;
  closeControls: () => void;
  toggleMute: () => void;
  toggleSpeakerMute: () => void;
  retry: () => void;
  endCall: () => void;
}

export type ActiveCallUISnapshot = ActiveCallUIState & ActiveCallActions;

const noop = () => {};

const INITIAL_STATE: ActiveCallUIState = {
  isActive: false,
  callId: null,
  conversationId: null,
  partnerName: '',
  partnerAvatarUrl: null,
  callReason: null,
  webrtcStatus: 'idle',
  errorMessage: null,
  durationSeconds: 0,
  isMuted: false,
  isSpeakerMuted: false,
  isEnding: false,
  isControlsOpen: false,
};

let currentState: ActiveCallUIState = INITIAL_STATE;
let currentActions: ActiveCallActions = {
  openControls: noop,
  closeControls: noop,
  toggleMute: noop,
  toggleSpeakerMute: noop,
  retry: noop,
  endCall: noop,
};

const listeners = new Set<(snapshot: ActiveCallUISnapshot) => void>();

function notify() {
  const snapshot = getActiveCallUISnapshot();
  listeners.forEach((listener) => listener(snapshot));
}

export function getActiveCallUISnapshot(): ActiveCallUISnapshot {
  return { ...currentState, ...currentActions };
}

export function publishActiveCallUI(
  nextState: ActiveCallUIState,
  nextActions: ActiveCallActions
): void {
  currentState = nextState;
  currentActions = nextActions;
  notify();
}

export function resetActiveCallUI(): void {
  currentState = INITIAL_STATE;
  currentActions = {
    openControls: noop,
    closeControls: noop,
    toggleMute: noop,
    toggleSpeakerMute: noop,
    retry: noop,
    endCall: noop,
  };
  notify();
}

export function subscribeActiveCallUI(
  listener: (snapshot: ActiveCallUISnapshot) => void
): () => void {
  listeners.add(listener);
  listener(getActiveCallUISnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
