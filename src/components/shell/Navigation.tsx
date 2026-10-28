import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Home, Compass, User, ChevronUp, ChevronDown } from 'lucide-react';
import { NavigationPlace } from '../../types/navigation';

interface NavigationProps {
  currentPlace: NavigationPlace;
  onSelectPlace: (place: NavigationPlace) => void;
  incomingRequestsCount?: number;
}

interface Destination {
  id: NavigationPlace;
  label: string;
  icon: typeof Home;
}

const DESTINATIONS: Destination[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'feed', label: 'Feed', icon: Compass },
  { id: 'profile', label: 'Profile', icon: User },
];

export function Navigation({
  currentPlace,
  onSelectPlace,
  incomingRequestsCount = 0,
}: NavigationProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [hoveredPlace, setHoveredPlace] = useState<NavigationPlace | null>(null);

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressingRef = useRef<boolean>(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const navContainerRef = useRef<HTMLDivElement>(null);

  // Auto-collapse after 6 seconds of inactivity if expanded
  useEffect(() => {
    if (!isExpanded) return;
    const timeout = setTimeout(() => {
      setIsExpanded(false);
      setHoveredPlace(null);
    }, 6000);
    return () => clearTimeout(timeout);
  }, [isExpanded]);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    startPosRef.current = { x: e.clientX, y: e.clientY };
    isLongPressingRef.current = false;

    cancelLongPress();
    longPressTimerRef.current = setTimeout(() => {
      isLongPressingRef.current = true;
      setIsExpanded(true);
      // Give haptic feedback if available
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(20);
        } catch {
          // Ignore
        }
      }
    }, 350);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isExpanded && startPosRef.current) {
      const dist = Math.hypot(e.clientX - startPosRef.current.x, e.clientY - startPosRef.current.y);
      if (dist > 15) {
        cancelLongPress();
      }
    }

    if (isExpanded && navContainerRef.current) {
      // Find which destination button is under the pointer
      const element = document.elementFromPoint(e.clientX, e.clientY);
      const placeBtn = element?.closest('[data-nav-place]') as HTMLElement | null;
      if (placeBtn) {
        const place = placeBtn.dataset.navPlace as NavigationPlace;
        if (place) {
          setHoveredPlace(place);
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    cancelLongPress();

    if (isLongPressingRef.current) {
      // Finger lifted after long-press drag
      if (hoveredPlace) {
        onSelectPlace(hoveredPlace);
      }
      setIsExpanded(false);
      setHoveredPlace(null);
      isLongPressingRef.current = false;
      return;
    }

    // Normal quick click
    if (!isExpanded) {
      if (currentPlace === 'home') {
        // Tapping Home while on Home: smooth scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
        const homeContainer = document.getElementById('home-authenticated-view');
        if (homeContainer) {
          homeContainer.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else {
        onSelectPlace('home');
      }
    }
  };

  const toggleExpand = () => {
    setIsExpanded((prev) => !prev);
    setHoveredPlace(null);
  };

  return (
    <nav
      id="permanent-navigation"
      aria-label="Places navigation"
      className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
    >
      <div 
        ref={navContainerRef}
        className="max-w-xs mx-auto flex items-center justify-center px-4"
      >
        {isExpanded ? (
          /* Expanded Multi-Destination Pill (Pinterest Style) */
          <div 
            id="nav-expanded-pill"
            className="pointer-events-auto p-1.5 rounded-3xl bg-stone-900/95 border border-stone-800/90 backdrop-blur-md shadow-2xl flex items-center gap-1 animate-slide-up"
            onPointerMove={handlePointerMove}
          >
            {DESTINATIONS.map((dest) => {
              const Icon = dest.icon;
              const isActive = currentPlace === dest.id;
              const isHovered = hoveredPlace === dest.id;

              return (
                <button
                  key={dest.id}
                  id={`nav-tab-${dest.id}`}
                  data-nav-place={dest.id}
                  type="button"
                  onClick={() => {
                    onSelectPlace(dest.id);
                    setIsExpanded(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-2 py-2 px-3.5 rounded-2xl transition-all cursor-pointer select-none ${
                    isHovered
                      ? 'bg-stone-750 text-white scale-105'
                      : isActive
                      ? 'bg-stone-800 text-stone-100 font-semibold'
                      : 'text-stone-400 hover:text-stone-200 hover:bg-stone-850'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
                  <span className="text-xs tracking-tight">{dest.label}</span>
                  {dest.id === 'home' && incomingRequestsCount > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={toggleExpand}
              className="p-1.5 rounded-xl text-stone-500 hover:text-stone-300 hover:bg-stone-800 transition-colors cursor-pointer"
              aria-label="Collapse navigation"
              title="Collapse navigation"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          /* Collapsed Single Anchor State (Default Minimal Anchor) */
          <div className="pointer-events-auto flex items-center gap-1.5 bg-stone-900/90 border border-stone-800/80 backdrop-blur-md rounded-2xl p-1 shadow-lg">
            <button
              id="nav-anchor-home"
              type="button"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={cancelLongPress}
              aria-label="Home anchor. Quick tap to view Home, hold to switch places."
              title="Quick tap for Home, press & hold to switch places"
              className="group relative flex items-center gap-2 py-2 px-4 rounded-xl bg-stone-850 hover:bg-stone-800 text-stone-100 font-medium transition-all cursor-pointer active:scale-95 select-none"
            >
              <Home className="w-4 h-4 stroke-[2.2] text-stone-100" />
              <span className="text-xs tracking-tight font-semibold">Home</span>

              {/* Contextual indicator for incoming items */}
              {incomingRequestsCount > 0 && (
                <span 
                  id="nav-contextual-pip"
                  className="w-2 h-2 rounded-full bg-amber-400 shadow-xs" 
                  title={`${incomingRequestsCount} new connection request`}
                />
              )}
            </button>

            {/* Accessible Expand Button (for tap-only / screen reader users) */}
            <button
              id="btn-nav-accessible-expand"
              type="button"
              onClick={toggleExpand}
              aria-expanded={isExpanded}
              aria-label="Expand navigation destinations"
              title="Expand places navigation"
              className="p-2 rounded-xl text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
