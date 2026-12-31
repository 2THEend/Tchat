import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import { FeedMediaDraft } from '../../domains/feed/types';
import {
  formatFeedDuration,
  MAX_FEED_AUDIO_SECONDS,
} from '../../domains/feed/validation';

interface FeedVoiceRecorderProps {
  onRecorded: (draft: FeedMediaDraft) => void;
  onCancel: () => void;
  onError?: (message: string) => void;
}

export const FeedVoiceRecorder: React.FC<FeedVoiceRecorderProps> = ({
  onRecorded,
  onCancel,
  onError,
}) => {
  const [elapsed, setElapsed] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);

  const cleanupStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let mounted = true;
    cancelledRef.current = false;

    const startRecording = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        onError?.('Voice recording is not supported in this browser.');
        onCancel();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const duration = Math.max(1, Math.min(MAX_FEED_AUDIO_SECONDS, elapsedRef.current || 1));
          const mimeType = (recorder.mimeType || 'audio/webm').split(';')[0];
          const blob = new Blob(chunksRef.current, { type: mimeType });
          cleanupStream();

          if (cancelledRef.current || !mounted || blob.size === 0) {
            return;
          }

          const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: mimeType,
          });
          const previewUrl = URL.createObjectURL(blob);

          onRecorded({
            file,
            mediaType: 'audio',
            mimeType,
            previewUrl,
            durationSeconds: duration,
            sizeBytes: file.size,
          });
        };

        recorderRef.current = recorder;
        recorder.start(250);
        setIsActive(true);
        elapsedRef.current = 0;
        setElapsed(0);

        timerRef.current = window.setInterval(() => {
          elapsedRef.current += 1;
          setElapsed(elapsedRef.current);
          if (elapsedRef.current >= MAX_FEED_AUDIO_SECONDS) {
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              recorderRef.current.stop();
            }
          }
        }, 1000);
      } catch {
        cleanupStream();
        onError?.('Microphone access was blocked. Allow mic access to record a voice note.');
        onCancel();
      }
    };

    startRecording();

    return () => {
      mounted = false;
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStream();
    };
  }, []);

  const handleStopAndSave = () => {
    cancelledRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      onCancel();
    }
  };

  const handleDiscard = () => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    cleanupStream();
    onCancel();
  };

  return (
    <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-full bg-red-50 border border-red-200/80 text-neutral-900">
      <div className="flex items-center gap-2 min-w-0">
        {isActive ? (
          <>
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF3B30] animate-pulse shrink-0" />
            <Mic className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
            <span className="text-xs font-medium tabular-nums">
              {formatFeedDuration(elapsed)}
            </span>
            <span className="text-[11px] text-neutral-500 tabular-nums">
              / {formatFeedDuration(MAX_FEED_AUDIO_SECONDS)}
            </span>
          </>
        ) : (
          <>
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-300 shrink-0" />
            <Mic className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <span className="text-xs font-medium text-neutral-500">
              Connecting...
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleDiscard}
          aria-label="Cancel recording"
          className="w-8 h-8 rounded-full bg-white hover:bg-neutral-100 border border-black/[0.06] flex items-center justify-center text-neutral-600 cursor-pointer active:scale-95"
        >
          <X className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleStopAndSave}
          disabled={!isActive}
          aria-label="Stop and attach voice note"
          className="h-8 px-3 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer active:scale-95"
        >
          <Square className="w-3 h-3 fill-current" />
          <span>Use</span>
        </button>
      </div>
    </div>
  );
};
