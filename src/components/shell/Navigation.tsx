import { Home, Compass, Users, LayoutGrid, Plus } from 'lucide-react';
import { NavigationPlace } from '../../types/navigation';

interface NavigationProps {
  currentPlace: NavigationPlace;
  onSelectPlace: (place: NavigationPlace) => void;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
  incomingRequestsCount?: number;
  variant?: 'light' | 'dark-backdrop';
}

interface Destination {
  id: Exclude<NavigationPlace, 'profile'>;
  label: string;
  icon: typeof Home;
}

const DESTINATIONS: Destination[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'feed', label: 'Feed', icon: Compass },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'more', label: 'More', icon: LayoutGrid },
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
      className="absolute bottom-0 left-0 right-0 z-30 pointer-events-none px-4 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] pt-2"
    >
      <div className="flex items-center justify-center gap-2.5 max-w-sm mx-auto">
        {/* Icon-only frosted floating pill (4 destinations: Home, Feed, Groups, More) */}
        <div
          id="nav-pill-bar"
          className={`pointer-events-auto flex items-center gap-1 p-1.5 rounded-full backdrop-blur-xl transition-colors duration-200 ${
            isOverDark
              ? 'bg-white/92 border border-white/60 shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
              : 'bg-white/88 border border-black/[0.06] shadow-[0_6px_26px_rgba(0,0,0,0.08)]'
          }`}
        >
          {DESTINATIONS.map((dest) => {
            const Icon = dest.icon;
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
                className={`relative flex items-center justify-center min-w-[54px] h-11 rounded-full transition-all duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/40 active:scale-95 ${
                  isActive
                    ? 'bg-stone-200/80 text-stone-950'
                    : 'text-stone-500 hover:text-stone-900 hover:bg-stone-100/70'
                }`}
              >
                <Icon
                  className={`w-[21px] h-[21px] transition-transform duration-150 ${
                    isActive ? 'stroke-[2.2]' : 'stroke-[1.75]'
                  }`}
                />
                {showRequestsDot && (
                  <span
                    id="nav-contextual-pip"
                    aria-hidden="true"
                    className="absolute top-2 right-3 w-1.5 h-1.5 rounded-full bg-amber-500"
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
            className={`pointer-events-auto w-14 h-14 shrink-0 rounded-full backdrop-blur-xl flex items-center justify-center text-stone-900 transition-all duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/40 active:scale-95 ${
              isOverDark
                ? 'bg-white/95 border border-white/60 shadow-[0_8px_30px_rgba(0,0,0,0.45)] hover:bg-white'
                : 'bg-white/92 border border-black/[0.06] shadow-[0_6px_26px_rgba(0,0,0,0.08)] hover:bg-white'
            }`}
          >
            <Plus className="w-5 h-5 stroke-[2.1]" />
          </button>
        )}
      </div>
    </nav>
  );
}
