import React, { useMemo } from 'react';

interface VoiceWaveformProps {
  seed: string;
  progressPct: number;
  isPlaying: boolean;
  tone: 'on-blue' | 'on-light';
  compact?: boolean;
  duration?: number;
  currentTime?: number;
  disabled?: boolean;
  ariaLabel?: string;
  onSeek?: (nextTime: number) => void;
}

function buildWaveformBars(seed: string, count: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const raw = (Math.abs(hash) % 100) / 100;
    // Gentle envelope so ends taper naturally like real speech notes
    const pos = i / Math.max(1, count - 1);
    const envelope = 0.45 + 0.55 * Math.sin(pos * Math.PI);
    const height = Math.round(24 + raw * 72 * envelope);
    bars.push(Math.max(22, Math.min(100, height)));
  }
  return bars;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  seed,
  progressPct,
  isPlaying,
  tone,
  compact = false,
  duration = 0,
  currentTime = 0,
  disabled = false,
  ariaLabel = 'Seek voice note',
  onSeek,
}) => {
  const barCount = compact ? 22 : 28;
  const bars = useMemo(() => buildWaveformBars(seed || 'voice', barCount), [seed, barCount]);
  const clampedPct = Math.max(0, Math.min(100, progressPct));

  const activeColor = tone === 'on-blue' ? 'bg-white' : 'bg-[#007AFF]';
  const inactiveColor = tone === 'on-blue' ? 'bg-white/35' : 'bg-black/[0.16]';

  return (
    <div
      className={`relative flex items-center select-none ${
        compact ? 'h-6' : 'h-7'
      }`}
    >
      <div
        className="w-full h-full flex items-center justify-between gap-[2px]"
        aria-hidden="true"
      >
        {bars.map((heightPct, idx) => {
          const barPct = ((idx + 0.5) / bars.length) * 100;
          const isFilled = clampedPct > 0 && barPct <= clampedPct;
          const isNearPlayhead = isPlaying && Math.abs(barPct - clampedPct) < 28;

          return (
            <span
              key={idx}
              className={`w-[2.5px] rounded-full transition-colors duration-100 ${
                isFilled ? activeColor : inactiveColor
              } ${isPlaying ? 'vn-wave-bar' : ''}`}
              style={{
                height: `${heightPct}%`,
                animationDelay: isPlaying ? `${(idx % 7) * 85}ms` : undefined,
                animationDuration: isPlaying
                  ? `${isNearPlayhead ? 520 : 780 + (idx % 4) * 90}ms`
                  : undefined,
                opacity: isPlaying && !isFilled ? 0.65 : undefined,
              }}
            />
          );
        })}
      </div>

      {onSeek && (
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={Math.min(currentTime, duration > 0 ? duration : 1)}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next)) onSeek(next);
          }}
          disabled={disabled}
          aria-label={ariaLabel}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
        />
      )}
    </div>
  );
};
