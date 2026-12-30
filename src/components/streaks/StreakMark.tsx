import React from 'react';

interface StreakMarkProps {
  className?: string;
}

/**
 * Tchat continuity mark — two interlocking rings representing unbroken daily rhythm.
 * Distinct from flames or sparkles.
 */
export const StreakMark: React.FC<StreakMarkProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 18 12"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <circle
      cx="6.2"
      cy="6"
      r="4.15"
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <circle
      cx="11.8"
      cy="6"
      r="4.15"
      stroke="currentColor"
      strokeWidth="1.65"
    />
  </svg>
);
