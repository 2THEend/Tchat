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
  // Stacked cards / timeline silhouette — clearly reads as a Feed of posts
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="16" height="10.5" rx="3" fill="currentColor" />
        <rect x="6.5" y="17" width="11" height="2.4" rx="1.2" fill="currentColor" opacity="0.48" />
        <circle cx="8.2" cy="8.2" r="1.25" fill="#F2F2F5" />
        <rect x="10.8" y="7.35" width="5.8" height="1.7" rx="0.85" fill="#F2F2F5" />
        <rect x="7" y="10.7" width="9.6" height="1.6" rx="0.8" fill="#F2F2F5" opacity="0.85" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="10.5" rx="3" />
      <path d="M7.5 18h9" />
      <path d="M8 8.4h8" />
      <path d="M8 11.4h5" />
    </svg>
  );
}

function GroupsGlyph({ active }: { active: boolean }) {
  // 3-person group silhouette — distinct from 2-person Connections & Home chats
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="8.25" r="3.35" />
        <path d="M12 13.1c-3.25 0-5.6 1.72-5.6 4.15v1.1c0 .58.47 1.05 1.05 1.05h9.1c.58 0 1.05-.47 1.05-1.05v-1.1c0-2.43-2.35-4.15-5.6-4.15Z" />
        <circle cx="5.2" cy="9.6" r="2.2" opacity="0.5" />
        <path d="M4.85 13.3c-1.82.12-3.35 1.15-3.35 2.95v.9c0 .44.36.8.8.8h2.65v-.95c0-1.45.55-2.72 1.48-3.6-.5-.07-1.03-.12-1.58-.1Z" opacity="0.5" />
        <circle cx="18.8" cy="9.6" r="2.2" opacity="0.5" />
        <path d="M19.15 13.3c-.55-.02-1.08.03-1.58.1.93.88 1.48 2.15 1.48 3.6v.95h2.65c.44 0 .8-.36.8-.8v-.9c0-1.8-1.53-2.83-3.35-2.95Z" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8.25" r="3" />
      <path d="M6.75 18.75v-.9c0-2.1 2.2-3.6 5.25-3.6s5.25 1.5 5.25 3.6v.9" />
      <circle cx="5.25" cy="9.85" r="2" />
      <path d="M2.25 17.75v-.6c0-1.35 1.15-2.35 2.8-2.55" />
      <circle cx="18.75" cy="9.85" r="2" />
      <path d="M21.75 17.75v-.6c0-1.35-1.15-2.35-2.8-2.55" />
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
  const showPrimaryAction =
    Boolean(onPrimaryAction) &&
    (currentPlace === 'home' || currentPlace === 'feed' || currentPlace === 'groups');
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
                    className="absolute top-2.5 right-3.5 w-1.5 h-1.5 rounded-full bg-[#FF3B30]"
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
