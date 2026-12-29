import React from 'react';
import { Plus } from 'lucide-react';
import { NavigationPlace } from '../../types/navigation';

interface NavigationProps {
  currentPlace: NavigationPlace;
  onSelectPlace: (place: NavigationPlace) => void;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
  incomingRequestsCount?: number;
  variant?: 'light' | 'dark-backdrop';
}

function HomeGlyph({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.71 2.29a1 1 0 0 0-1.42 0l-8 8A1 1 0 0 0 4 12h1v7a2 2 0 0 0 2 2h3.5a.5.5 0 0 0 .5-.5V15a1 1 0 0 1 1-1h0a1 1 0 0 1 1 1v5.5a.5.5 0 0 0 .5.5H17a2 2 0 0 0 2-2v-7h1a1 1 0 0 0 .71-1.71l-8-8Z" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 10.75 12 3l8.5 7.75" />
      <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
      <path d="M9.75 20.5v-5.25a1.5 1.5 0 0 1 1.5-1.5h1.5a1.5 1.5 0 0 1 1.5 1.5v5.25" />
    </svg>
  );
}

function FeedGlyph({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="currentColor" />
        <path
          d="m15.7 8.3-2.1 5.3-5.3 2.1 2.1-5.3 5.3-2.1Z"
          fill="#F2F2F5"
        />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.8 8.2 13.5 13.5 8.2 15.8 10.5 10.5 15.8 8.2" />
    </svg>
  );
}

function GroupsGlyph({ active }: { active: boolean }) {
  // Overlapping speech bubbles — distinct from Connections people icon
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.5 4C19.538 4 22 6.135 22 8.75c0 1.384-.695 2.63-1.803 3.497l.482 1.98a.6.6 0 0 1-.827.688l-1.912-.864a6.4 6.4 0 0 1-1.44.162c-.34 0-.673-.027-.997-.08A5.4 5.4 0 0 0 15.75 12.5c0-3.176-2.91-5.75-6.5-5.75-.35 0-.692.025-1.026.073C9.046 5.146 12.444 4 16.5 4Z" opacity="0.45" />
        <path d="M9.25 8C5.246 8 2 10.79 2 14.25c0 1.622.715 3.1 1.888 4.212l-.608 2.277a.65.65 0 0 0 .904.756l2.437-1.158c.823.266 1.709.413 2.629.413 4.004 0 7.25-2.79 7.25-6.5S13.254 8 9.25 8Z" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 14.25c0 2.9-2.85 5.25-6.35 5.25-.78 0-1.53-.12-2.22-.34l-2.68 1.24.66-2.36C3.73 17.07 3 15.74 3 14.25 3 11.35 5.85 9 9.15 9c3.5 0 6.35 2.35 6.35 5.25Z" />
      <path d="M10.1 6.35C11.12 4.95 13.1 4 15.35 4c3.12 0 5.65 2.02 5.65 4.5 0 1.27-.66 2.42-1.72 3.24l.51 1.83-1.95-.88" />
    </svg>
  );
}

function MoreGlyph({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <rect x="2.2" y="2.2" width="6.6" height="6.6" rx="2.1" />
        <rect x="11.2" y="2.2" width="6.6" height="6.6" rx="2.1" />
        <rect x="2.2" y="11.2" width="6.6" height="6.6" rx="2.1" />
        <rect x="11.2" y="11.2" width="6.6" height="6.6" rx="2.1" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="2.75" y="2.75" width="5.7" height="5.7" rx="1.8" />
      <rect x="11.55" y="2.75" width="5.7" height="5.7" rx="1.8" />
      <rect x="2.75" y="11.55" width="5.7" height="5.7" rx="1.8" />
      <rect x="11.55" y="11.55" width="5.7" height="5.7" rx="1.8" />
    </svg>
  );
}

interface Destination {
  id: Exclude<NavigationPlace, 'profile'>;
  label: string;
  renderGlyph: (active: boolean) => React.ReactNode;
}

const DESTINATIONS: Destination[] = [
  { id: 'home', label: 'Home', renderGlyph: (a) => <HomeGlyph active={a} /> },
  { id: 'feed', label: 'Feed', renderGlyph: (a) => <FeedGlyph active={a} /> },
  { id: 'groups', label: 'Groups', renderGlyph: (a) => <GroupsGlyph active={a} /> },
  { id: 'more', label: 'More', renderGlyph: (a) => <MoreGlyph active={a} /> },
];

export function Navigation({
  currentPlace,
  onSelectPlace,
  onPrimaryAction,
  primaryActionLabel,
  incomingRequestsCount = 0,
  variant = 'light',
}: NavigationProps) {
  const showPrimaryAction = Boolean(onPrimaryAction) && (currentPlace === 'home' || currentPlace === 'groups');
  const isOverDark = variant === 'dark-backdrop';

  // Highlight "More" when viewing Profile (reached via More / Settings)
  const effectivePlace = currentPlace === 'profile' ? 'more' : currentPlace;

  return (
    <nav
      id="permanent-navigation"
      aria-label="Primary navigation"
      className="absolute bottom-0 left-0 right-0 z-30 pointer-events-none px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-2"
    >
      <div className="flex items-center justify-center gap-2.5 max-w-sm mx-auto">
        {/* Icon-only Liquid Glass floating pill (Home, Feed, Groups, More) */}
        <div
          id="nav-pill-bar"
          className={`pointer-events-auto flex items-center gap-1 p-1 rounded-full transition-colors duration-200 ${
            isOverDark
              ? 'bg-white/90 backdrop-blur-2xl border border-white/70 shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
              : 'ios-glass'
          }`}
        >
          {DESTINATIONS.map((dest) => {
            const isActive = effectivePlace === dest.id;
            const showRequestsDot = dest.id === 'more' && incomingRequestsCount > 0;

            return (
              <button
                key={dest.id}
                id={`nav-tab-${dest.id}`}
                data-nav-place={dest.id}
                type="button"
                onClick={() => {
                  if (dest.id === 'home' && currentPlace === 'home') {
                    const homeContainer = document.getElementById('home-authenticated-view');
                    if (homeContainer) {
                      homeContainer.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                    return;
                  }
                  onSelectPlace(dest.id);
                }}
                aria-label={
                  showRequestsDot
                    ? `${dest.label} (${incomingRequestsCount} pending connection ${incomingRequestsCount === 1 ? 'request' : 'requests'})`
                    : dest.label
                }
                aria-current={isActive ? 'page' : undefined}
                title={dest.label}
                className={`relative flex items-center justify-center h-[44px] rounded-full transition-all duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/40 active:scale-95 ${
                  showPrimaryAction ? 'w-[56px]' : 'w-[68px]'
                } ${
                  isActive
                    ? 'ios-glass-active text-neutral-950'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                {dest.renderGlyph(isActive)}
                {showRequestsDot && (
                  <span
                    id="nav-contextual-pip"
                    aria-hidden="true"
                    className="absolute top-2.5 right-3.5 w-1.5 h-1.5 rounded-full bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Detached contextual circular "+" button (Home -> Find People, Groups -> Create Group) */}
        {showPrimaryAction && (
          <button
            id="nav-contextual-plus"
            type="button"
            onClick={onPrimaryAction}
            aria-label={primaryActionLabel || (currentPlace === 'groups' ? 'Create group' : 'Find people')}
            title={primaryActionLabel || (currentPlace === 'groups' ? 'Create group' : 'Find people')}
            className={`pointer-events-auto w-[52px] h-[52px] shrink-0 rounded-full flex items-center justify-center text-neutral-900 transition-all duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/40 active:scale-95 ${
              isOverDark
                ? 'bg-white/95 backdrop-blur-2xl border border-white/70 shadow-[0_8px_30px_rgba(0,0,0,0.45)] hover:bg-white'
                : 'ios-glass hover:brightness-[1.02]'
            }`}
          >
            <Plus className="w-[22px] h-[22px] stroke-[2]" />
          </button>
        )}
      </div>
    </nav>
  );
}
