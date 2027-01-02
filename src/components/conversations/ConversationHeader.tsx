import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  Phone,
  MoreHorizontal,
  Archive,
  ArchiveRestore,
  User,
  MicOff,
  Loader2,
  AlertCircle,
  ArrowLeftRight,
} from 'lucide-react';
import { TchatParticipantProfile } from '../../domains/conversations/types';
import {
  ActiveCallUISnapshot,
  formatCallDuration,
  getActiveCallUISnapshot,
  subscribeActiveCallUI,
} from '../../domains/calls/activeCallUi';
import { getFeedInitials } from '../../domains/feed/validation';
import { StreakMark } from '../streaks/StreakMark';

interface ConversationHeaderProps {
  conversationId?: string;
  partner: TchatParticipantProfile;
  onBack: () => void;
  onOpenPartnerProfile?: () => void;
  onOpenCallRequest?: () => void;
  onOpenStreaks?: () => void;
  hasActiveCall?: boolean;
  hasPendingStreak?: boolean;
  isArchived?: boolean;
  onArchive?: () => void;
  onUnarchive?: () => void;
  onOpenSwitcher?: () => void;
}

export function ConversationHeader({
  conversationId,
  partner,
  onBack,
  onOpenPartnerProfile,
  onOpenCallRequest,
  onOpenStreaks,
  hasActiveCall = false,
  hasPendingStreak = false,
  isArchived = false,
  onArchive,
  onUnarchive,
  onOpenSwitcher,
}: ConversationHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 64, right: 16 });
  const [callUI, setCallUI] = useState<ActiveCallUISnapshot>(() => getActiveCallUISnapshot());
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const displayName = partner.display_name || partner.username;
  const initials = getFeedInitials(partner.display_name, partner.username);

  useEffect(() => {
    return subscribeActiveCallUI(setCallUI);
  }, []);

  const isLiveCallHere =
    callUI.isActive && Boolean(conversationId) && callUI.conversationId === conversationId;

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen]);

  const handleToggleMenu = () => {
    if (menuBtnRef.current) {
      const rect = menuBtnRef.current.getBoundingClientRect();
      setMenuPos({
        top: Math.min(window.innerHeight - 190, rect.bottom + 8),
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    setIsMenuOpen((prev) => !prev);
  };

  return (
    <header
      id="conversation-header"
      className="shrink-0 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 bg-[#F2F2F5]/95 backdrop-blur-xl border-b border-black/[0.06] z-20"
    >
      <div className="flex items-center gap-2 min-w-0">
        <button
          id="btn-conversation-back"
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-transform shrink-0 cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2] -ml-0.5" />
        </button>

        <button
          id="btn-conversation-partner-profile"
          type="button"
          onClick={onOpenPartnerProfile}
          className="flex items-center gap-2.5 min-w-0 text-left px-1.5 py-1 rounded-2xl hover:bg-black/[0.04] active:scale-[0.98] transition-all cursor-pointer"
          title={`View ${displayName}'s profile`}
        >
          <div className="w-9 h-9 rounded-xl bg-neutral-200/80 border border-black/[0.06] flex items-center justify-center text-[12px] font-semibold text-neutral-700 overflow-hidden shrink-0">
            {partner.avatar_url ? (
              <img
                src={partner.avatar_url}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>

          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold text-neutral-900 truncate leading-tight">
              {displayName}
            </h1>
            <p className="text-[11.5px] text-neutral-500 truncate leading-tight">
              @{partner.username}
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isLiveCallHere ? (
          <button
            id="btn-header-call-pill"
            type="button"
            onClick={callUI.openControls}
            aria-label="Open call controls"
            title="Call controls"
            className={`h-10 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums transition-all duration-200 cursor-pointer active:scale-95 shadow-sm ${
              callUI.webrtcStatus === 'connected'
                ? 'bg-[#34C759] text-white'
                : callUI.webrtcStatus === 'failed'
                ? 'bg-[#FF3B30] text-white'
                : 'bg-[#007AFF] text-white'
            }`}
          >
            {callUI.webrtcStatus === 'connected' ? (
              <Phone className="w-3.5 h-3.5 fill-current shrink-0" />
            ) : callUI.webrtcStatus === 'failed' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            )}
            <span>
              {callUI.webrtcStatus === 'connected'
                ? formatCallDuration(callUI.durationSeconds)
                : callUI.webrtcStatus === 'requesting_permissions'
                ? 'Mic'
                : callUI.webrtcStatus === 'failed'
                ? 'Retry'
                : '...'}
            </span>
            {callUI.isMuted && callUI.webrtcStatus === 'connected' && (
              <MicOff className="w-3.5 h-3.5 opacity-90 shrink-0" />
            )}
          </button>
        ) : (
          onOpenCallRequest && (
            <button
              id="btn-header-call"
              type="button"
              onClick={onOpenCallRequest}
              aria-label="Request call"
              title="Request Call"
              className="relative w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 hover:text-[#007AFF] transition-all cursor-pointer active:scale-95"
            >
              <Phone className="w-[17px] h-[17px] stroke-[2]" />
              {hasActiveCall && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[#F2F2F5] animate-pulse" />
              )}
            </button>
          )
        )}

        <button
          ref={menuBtnRef}
          id="btn-header-more"
          type="button"
          onClick={handleToggleMenu}
          aria-label="Conversation options"
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          className="relative w-10 h-10 rounded-full ios-glass flex items-center justify-center text-neutral-900 transition-all cursor-pointer active:scale-95"
        >
          <MoreHorizontal className="w-5 h-5 stroke-[2]" />
          {hasPendingStreak && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-[#F2F2F5]" />
          )}
        </button>
      </div>

      {isMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[105]"
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(false);
              }}
            />
            <div
              id="conversation-header-menu"
              role="menu"
              style={{ top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[106] w-48 rounded-2xl bg-white/95 backdrop-blur-xl ring-[0.5px] ring-black/[0.08] shadow-[0_14px_36px_rgba(0,0,0,0.16)] overflow-hidden divide-y divide-black/[0.05] animate-in fade-in zoom-in-95 duration-100"
            >
              {onOpenStreaks && (
                <button
                  id="btn-menu-streaks"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenStreaks();
                  }}
                  className="w-full px-4 py-3 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <StreakMark className="w-4 h-3 text-amber-600 shrink-0" />
                    <span>Streaks</span>
                  </span>
                  {hasPendingStreak && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                  )}
                </button>
              )}

              {onOpenSwitcher && (
                <button
                  id="btn-menu-switch-chat"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenSwitcher();
                  }}
                  className="w-full px-4 py-3 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4 text-[#007AFF] shrink-0" />
                  <span>Switch chat</span>
                </button>
              )}

              {onOpenPartnerProfile && (
                <button
                  id="btn-menu-view-profile"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenPartnerProfile();
                  }}
                  className="w-full px-4 py-3 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <User className="w-4 h-4 text-neutral-500 shrink-0" />
                  <span>View profile</span>
                </button>
              )}

              {isArchived
                ? onUnarchive && (
                    <button
                      id="btn-header-unarchive"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onUnarchive();
                      }}
                      className="w-full px-4 py-3 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <ArchiveRestore className="w-4 h-4 text-[#007AFF] shrink-0" />
                      <span>Unarchive</span>
                    </button>
                  )
                : onArchive && (
                    <button
                      id="btn-header-archive"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onArchive();
                      }}
                      className="w-full px-4 py-3 text-[14px] text-neutral-900 hover:bg-black/[0.04] flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Archive</span>
                    </button>
                  )}
            </div>
          </>,
          document.body
        )}
    </header>
  );
}
