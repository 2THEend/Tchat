import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, X } from 'lucide-react';
import { FeedMediaDraft } from '../../domains/feed/types';
import {
  formatFeedDuration,
  MAX_FEED_AUDIO_SECONDS,
} from '../../domains/feed/validation';
import { VoiceWaveform } from '../shared/VoiceWaveform';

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
  const [previewDraft, setPreviewDraft] = useState<FeedMediaDraft | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [previewTime, setPreviewTime] = useState<number>(0);
  const [previewDuration, setPreviewDuration] = useState<number>(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const handedOffRef = useRef<boolean>(false);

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
    handedOffRef.current = false;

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
          setIsActive(false);

          if (cancelledRef.current || !mounted || blob.size === 0) {
            return;
          }

          const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: mimeType,
          });
          const previewUrl = URL.createObjectURL(blob);
          previewUrlRef.current = previewUrl;

          setPreviewDuration(duration);
          setPreviewTime(0);
          setPreviewDraft({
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
      if (previewUrlRef.current && !handedOffRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const handleStopToPreview = () => {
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
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewDraft(null);
    onCancel();
  };

  const handleAttachPreview = () => {
    if (!previewDraft) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    handedOffRef.current = true;
    onRecorded(previewDraft);
  };

  const togglePreviewPlay = () => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => setIsPreviewPlaying(false));
    } else {
      el.pause();
    }
  };

  // Preview state before attaching/sending
  if (previewDraft) {
    const total = previewDuration || previewDraft.durationSeconds || 1;
    const progressPct = total > 0 ? Math.min(100, (previewTime / total) * 100) : 0;

    return (
      <div className="flex items-center gap-2 px-2.5 py-2 rounded-full bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_6px_rgba(0,0,0,0.04)] text-neutral-900">
        <audio
          ref={previewAudioRef}
          src={previewDraft.previewUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setPreviewDuration(d);
          }}
          onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
          onPlay={() => setIsPreviewPlaying(true)}
          onPause={() => setIsPreviewPlaying(false)}
          onEnded={() => {
            setIsPreviewPlaying(false);
            setPreviewTime(0);
          }}
          className="hidden"
        />

        <button
          type="button"
          onClick={togglePreviewPlay}
          aria-label={isPreviewPlaying ? 'Pause preview' : 'Play preview'}
          className="w-8 h-8 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
        >
          {isPreviewPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
          )}
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <VoiceWaveform
              seed={previewDraft.previewUrl}
              progressPct={progressPct}
              isPlaying={isPreviewPlaying}
              tone="on-light"
              compact
              duration={total}
              currentTime={previewTime}
              ariaLabel="Seek preview"
              onSeek={(next) => {
                setPreviewTime(next);
                if (previewAudioRef.current) {
                  previewAudioRef.current.currentTime = next;
                }
              }}
            />
          </div>
          <span className="text-[11px] text-neutral-500 tabular-nums shrink-0">
            {isPreviewPlaying || previewTime > 0
              ? formatFeedDuration(previewTime)
              : formatFeedDuration(total)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDiscard}
            aria-label="Discard voice note"
            className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200/80 flex items-center justify-center text-neutral-600 cursor-pointer active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleAttachPreview}
            aria-label="Use voice note"
            className="h-8 px-3 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold flex items-center cursor-pointer active:scale-95"
          >
            Use
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-full transition-colors text-neutral-900 ${
        isActive
          ? 'bg-red-50 border border-red-200/80'
          : 'bg-white ring-[0.5px] ring-black/[0.08] shadow-[0_1px_6px_rgba(0,0,0,0.04)]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {isActive ? (
          <>
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF3B30] animate-pulse shrink-0" />
            <span className="text-xs font-semibold tabular-nums shrink-0">
              {formatFeedDuration(elapsed)}
            </span>
            <div className="flex items-center gap-[2.5px] h-5 px-1" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <span
                  key={i}
                  className="w-[2.5px] rounded-full bg-[#FF3B30]/75 vn-wave-bar"
                  style={{
                    height: `${45 + ((i * 19) % 50)}%`,
                    animationDelay: `${i * 95}ms`,
                    animationDuration: `${560 + (i % 3) * 110}ms`,
                  }}
                />
              ))}
            </div>
            <span className="text-[11px] text-neutral-500 tabular-nums shrink-0">
              / {formatFeedDuration(MAX_FEED_AUDIO_SECONDS)}
            </span>
          </>
        ) : (
          <>
            <span className="w-7 h-7 rounded-full bg-neutral-100 flex items-center justify-center shrink-0">
              <Mic className="w-3.5 h-3.5 text-neutral-500 animate-pulse" />
            </span>
            <span className="text-xs font-medium text-neutral-500">
              Starting mic...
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
          onClick={handleStopToPreview}
          disabled={!isActive}
          aria-label="Stop and preview voice note"
          className="h-8 px-3 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer active:scale-95"
        >
          <Square className="w-3 h-3 fill-current" />
          <span>Stop</span>
        </button>
      </div>
    </div>
  );
};
