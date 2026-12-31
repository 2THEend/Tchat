import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  MoreHorizontal,
  MessageCircle,
  Search,
  X,
  AlertCircle,
  UserMinus,
  ShieldAlert,
} from 'lucide-react';
import { TchatConnection } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface ConnectionsListProps {
  connections: TchatConnection[];
  onUnfriend: (targetUserId: string) => Promise<void>;
  onBlock: (targetUserId: string) => Promise<void>;
  isLoading: boolean;
  onOpenConversation?: (targetUserId: string, partnerProfile?: any) => void;
  onOpenProfile?: (userId: string) => void;
}

function triggerTapHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(18);
    }
  } catch {
    // Ignore browsers that block vibration
  }
}

export function ConnectionsList({
  connections,
  onUnfriend,
  onBlock,
  isLoading,
  onOpenConversation,
  onOpenProfile,
}: ConnectionsListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeConnection, setActiveConnection] = useState<TchatConnection | null>(null);
  const [confirmMode, setConfirmMode] = useState<'none' | 'unfriend' | 'block'>('none');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredConnections = useMemo(() => {
    if (!normalizedQuery) return connections;
    return connections.filter((conn) => {
      const other = conn.other_user;
      return (
        other?.display_name?.toLowerCase().includes(normalizedQuery) ||
        other?.username?.toLowerCase().includes(normalizedQuery) ||
        other?.bio?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [connections, normalizedQuery]);

  const closeSheet = () => {
    if (processingId) return;
    setActiveConnection(null);
    setConfirmMode('none');
    setError(null);
  };

  const handleUnfriendConfirm = async (userId: string) => {
    setProcessingId(userId);
    setError(null);
    try {
      await onUnfriend(userId);
      setActiveConnection(null);
      setConfirmMode('none');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to unfriend.';
      setError(msg);
    } finally {
      setProcessingId(null);
    }
  };

  const handleBlockConfirm = async (userId: string) => {
    setProcessingId(userId);
    setError(null);
    try {
      await onBlock(userId);
      setActiveConnection(null);
      setConfirmMode('none');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to block user.';
      setError(msg);
    } finally {
      setProcessingId(null);
    }
  };

  if (connections.length === 0 && !isLoading) {
    return (
      <div
        id="connections-empty"
        className="px-6 py-12 text-center rounded-[22px] ios-tile space-y-1.5"
      >
        <p className="text-[15px] font-semibold text-neutral-900">No connections yet</p>
        <p className="text-[13px] text-neutral-500 max-w-[260px] mx-auto leading-relaxed">
          Use Find People to send a connection request with a short note.
        </p>
      </div>
    );
  }

  const sheetOther = activeConnection?.other_user;
  const sheetOtherId = sheetOther?.id || activeConnection?.user_a_id || '';
  const sheetBusy = processingId === sheetOtherId;
  const sheetConnectedDate = activeConnection
    ? new Date(activeConnection.created_at).toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div id="connections-list" className="space-y-3.5">
      {/* Frosted Liquid Glass Search Pill with count folded into placeholder */}
      {connections.length > 0 && (
        <div className="relative flex items-center gap-2.5 h-12 px-4 rounded-full ios-glass">
          <Search className="w-[18px] h-[18px] text-neutral-500 shrink-0 stroke-[2]" />
          <input
            id="connections-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${connections.length} ${connections.length === 1 ? 'connection' : 'connections'}`}
            aria-label="Search connections"
            className="flex-1 bg-transparent text-[15px] text-neutral-900 placeholder-neutral-500 focus:outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="w-6 h-6 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-black/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {error && !activeConnection && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-rose-50 border border-rose-200/80 text-[13px] text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Inset Grouped White Container (iOS Contacts / Settings pattern) */}
      {filteredConnections.length === 0 ? (
        <div className="px-6 py-10 text-center rounded-[22px] ios-tile space-y-1">
          <p className="text-[15px] font-semibold text-neutral-900">No matches</p>
          <p className="text-[13px] text-neutral-500">
            Try another name or @username.
          </p>
        </div>
      ) : (
        <div className="rounded-[22px] ios-tile overflow-hidden divide-y divide-black/[0.06]">
          {filteredConnections.map((conn) => {
            const other = conn.other_user;
            const otherId = other?.id || conn.user_a_id;
            const name = other?.display_name || other?.username || 'Tchat Member';

            return (
              <div
                key={conn.id}
                id={`connection-card-${conn.id}`}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.015]"
              >
                {/* Clickable Identity Area -> opens profile */}
                <button
                  type="button"
                  onClick={() => {
                    if (other?.id) {
                      triggerTapHaptic();
                      onOpenProfile?.(other.id);
                    }
                  }}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer active:opacity-75 transition-opacity"
                  title={`View ${name}'s profile`}
                >
                  <div className="w-[46px] h-[46px] rounded-[13px] bg-neutral-100 ring-[0.5px] ring-black/10 flex items-center justify-center text-neutral-400 overflow-hidden shrink-0">
                    {other?.avatar_url ? (
                      <img
                        src={other.avatar_url}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[13px] font-semibold uppercase text-neutral-600">
                        {getFeedInitials(other?.display_name, other?.username)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[15.5px] font-semibold tracking-[-0.015em] text-neutral-900 truncate leading-snug">
                      {name}
                    </div>
                    <div className="text-[13px] text-neutral-500 truncate leading-snug">
                      @{other?.username || 'member'}
                    </div>
                    {other?.bio && (
                      <p className="text-[12.5px] text-neutral-400 truncate mt-0.5 leading-snug">
                        {other.bio}
                      </p>
                    )}
                  </div>
                </button>

                {/* Calm Primary Message + Quiet Overflow Menu */}
                <div className="flex items-center gap-2 shrink-0">
                  {onOpenConversation && (
                    <button
                      id={`btn-message-${otherId}`}
                      type="button"
                      onClick={() => {
                        triggerTapHaptic();
                        onOpenConversation(otherId, other);
                      }}
                      aria-label={`Message ${name}`}
                      title={`Message ${name}`}
                      className="w-9 h-9 rounded-full bg-[#007AFF]/[0.11] hover:bg-[#007AFF]/[0.17] text-[#007AFF] flex items-center justify-center transition-all duration-[120ms] cursor-pointer active:scale-95"
                    >
                      <MessageCircle className="w-[18px] h-[18px] stroke-[2]" />
                    </button>
                  )}

                  <button
                    id={`btn-connection-menu-${otherId}`}
                    type="button"
                    onClick={() => {
                      triggerTapHaptic();
                      setError(null);
                      setConfirmMode('none');
                      setActiveConnection(conn);
                    }}
                    aria-label={`More options for ${name}`}
                    title={`Options for ${name}`}
                    className="w-9 h-9 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-black/[0.05] flex items-center justify-center transition-all duration-[120ms] cursor-pointer active:scale-95"
                  >
                    <MoreHorizontal className="w-[18px] h-[18px] stroke-[2]" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Native iOS Action Sheet (portaled to root; keeps Disconnect & Block calm and out of the main list) */}
      {activeConnection && (() => {
        const sheet = (
          <div
            id="connection-action-sheet"
            className="fixed inset-0 z-[70] flex flex-col justify-end p-3 bg-black/28 backdrop-blur-[2px]"
            onClick={closeSheet}
          >
            <div
              className="w-full max-w-md mx-auto space-y-2 pb-[env(safe-area-inset-bottom,0px)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-[24px] bg-white/95 backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.16)] overflow-hidden">
                {/* Person Header + Quiet Metadata */}
                <div className="px-5 py-4 flex items-center gap-3.5 border-b border-black/[0.06]">
                  <div className="w-11 h-11 rounded-[12px] bg-neutral-100 ring-[0.5px] ring-black/10 overflow-hidden shrink-0 flex items-center justify-center text-neutral-600">
                    {sheetOther?.avatar_url ? (
                      <img
                        src={sheetOther.avatar_url}
                        alt={sheetOther.display_name || sheetOther.username}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[13px] font-semibold uppercase">
                        {getFeedInitials(sheetOther?.display_name, sheetOther?.username)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15.5px] font-semibold text-neutral-900 truncate">
                      {sheetOther?.display_name || sheetOther?.username || 'Tchat Member'}
                    </p>
                    <p className="text-[12.5px] text-neutral-500 truncate">
                      @{sheetOther?.username || 'member'} · Connected {sheetConnectedDate}
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="mx-3 mt-3 px-3.5 py-2.5 rounded-[12px] bg-rose-50 text-[12.5px] text-rose-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {confirmMode === 'unfriend' ? (
                  <div className="px-5 py-4 space-y-3 text-center">
                    <p className="text-[15px] font-semibold text-neutral-900">
                      Disconnect @{sheetOther?.username}?
                    </p>
                    <p className="text-[13px] text-neutral-500 leading-relaxed">
                      They won&apos;t be blocked and you can reconnect later with a new request.
                    </p>
                    <button
                      id={`btn-confirm-unfriend-${sheetOtherId}`}
                      type="button"
                      disabled={sheetBusy}
                      onClick={() => handleUnfriendConfirm(sheetOtherId)}
                      className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.985]"
                    >
                      {sheetBusy ? 'Disconnecting...' : 'Disconnect'}
                    </button>
                  </div>
                ) : confirmMode === 'block' ? (
                  <div className="px-5 py-4 space-y-3 text-center">
                    <p className="text-[15px] font-semibold text-neutral-900">
                      Block @{sheetOther?.username}?
                    </p>
                    <p className="text-[13px] text-neutral-500 leading-relaxed">
                      This ends the connection and stops them from finding you, viewing your profile, or sending requests.
                    </p>
                    <button
                      id={`btn-confirm-block-${sheetOtherId}`}
                      type="button"
                      disabled={sheetBusy}
                      onClick={() => handleBlockConfirm(sheetOtherId)}
                      className="w-full h-12 rounded-[14px] bg-[#FF3B30] hover:bg-[#E0332A] text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.985]"
                    >
                      {sheetBusy ? 'Blocking...' : 'Confirm Block'}
                    </button>
                  </div>
                ) : (
                  <div className="p-3 space-y-2">
                    {onOpenConversation && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerTapHaptic();
                          closeSheet();
                          onOpenConversation(sheetOtherId, sheetOther);
                        }}
                        className="w-full h-12 px-4 rounded-[14px] bg-[#007AFF] hover:bg-[#006DE6] text-white flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                      >
                        <MessageCircle className="w-[18px] h-[18px] shrink-0" />
                        <span>Send Message</span>
                      </button>
                    )}

                    {sheetOther?.id && onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerTapHaptic();
                          const targetId = sheetOther.id;
                          closeSheet();
                          onOpenProfile(targetId);
                        }}
                        className="w-full h-12 px-4 rounded-[14px] bg-[#F2F2F5] hover:bg-[#E7E7EC] border border-black/[0.06] text-neutral-900 flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                      >
                        <User className="w-[18px] h-[18px] text-neutral-600 shrink-0" />
                        <span>View Profile</span>
                      </button>
                    )}

                    <button
                      id={`btn-unfriend-${sheetOtherId}`}
                      type="button"
                      onClick={() => {
                        triggerTapHaptic();
                        setConfirmMode('unfriend');
                      }}
                      className="w-full h-12 px-4 rounded-[14px] bg-[#F2F2F5] hover:bg-[#E7E7EC] text-neutral-700 flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                    >
                      <UserMinus className="w-[18px] h-[18px] text-neutral-500 shrink-0" />
                      <span>Disconnect</span>
                    </button>

                    <button
                      id={`btn-block-${sheetOtherId}`}
                      type="button"
                      onClick={() => {
                        triggerTapHaptic();
                        setConfirmMode('block');
                      }}
                      className="w-full h-12 px-4 rounded-[14px] bg-[#FF3B30]/[0.09] hover:bg-[#FF3B30]/[0.15] text-[#FF3B30] flex items-center justify-center gap-2.5 text-[15px] font-semibold transition-all duration-[120ms] cursor-pointer active:scale-[0.985]"
                    >
                      <ShieldAlert className="w-[18px] h-[18px] text-[#FF3B30] shrink-0" />
                      <span>Block @{sheetOther?.username || 'user'}</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={sheetBusy}
                onClick={closeSheet}
                className="w-full py-3.5 rounded-[18px] bg-white hover:bg-neutral-50 text-[16px] font-semibold text-[#007AFF] shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        );

        return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
      })()}
    </div>
  );
}
