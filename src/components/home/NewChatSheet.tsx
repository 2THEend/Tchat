import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Search, UserPlus, X } from 'lucide-react';
import { TchatConnection } from '../../domains/connections/types';
import { getFeedInitials } from '../../domains/feed/validation';

interface NewChatSheetProps {
  isOpen: boolean;
  connections: TchatConnection[];
  onClose: () => void;
  onSelectConnection: (targetUserId: string, partnerProfile?: any) => void;
  onFindPeople: () => void;
}

export const NewChatSheet: React.FC<NewChatSheetProps> = ({
  isOpen,
  connections,
  onClose,
  onSelectConnection,
  onFindPeople,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return connections;
    return connections.filter((c) => {
      const name = c.other_user?.display_name?.toLowerCase() || '';
      const username = c.other_user?.username?.toLowerCase() || '';
      return name.includes(q) || username.includes(q);
    });
  }, [connections, query]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#F2F2F5] border border-black/[0.06] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-black/15 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Sheet Header */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/[0.06] shrink-0">
          <div className="w-10" aria-hidden="true" />
          <span className="text-[16px] font-semibold tracking-tight text-neutral-900">
            New Chat
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white border border-black/[0.06] flex items-center justify-center text-neutral-600 cursor-pointer active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4">
          {/* Find People primary shortcut */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onFindPeople();
            }}
            className="w-full px-4 py-3 rounded-2xl bg-white hover:bg-neutral-50 border border-black/[0.05] shadow-[0_1px_6px_rgba(0,0,0,0.03)] flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center shrink-0">
              <UserPlus className="w-[18px] h-[18px]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold text-neutral-900 leading-tight">
                Find People
              </div>
              <div className="text-[12px] text-neutral-500">
                Search by username and connect
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </button>

          {/* Search bar when user has multiple connections */}
          {connections.length >= 4 && (
            <div className="flex items-center gap-2 h-10 px-3.5 rounded-full bg-white border border-black/[0.05] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
              <Search className="w-4 h-4 text-neutral-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search connections..."
                className="flex-1 min-w-0 bg-transparent text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
            </div>
          )}

          {/* Connections List */}
          <div className="space-y-2">
            <div className="px-1 text-[12px] font-medium text-neutral-500 flex items-center justify-between">
              <span>Connections</span>
              {connections.length > 0 && (
                <span className="tabular-nums">{connections.length}</span>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-black/[0.05] text-center text-[13px] text-neutral-500">
                {connections.length === 0
                  ? 'No connections yet. Use Find People above to connect with someone.'
                  : 'No matching connections.'}
              </div>
            ) : (
              <div className="rounded-3xl bg-white border border-black/[0.05] shadow-[0_1px_6px_rgba(0,0,0,0.03)] divide-y divide-black/[0.06] overflow-hidden">
                {filtered.map((conn) => {
                  const other = conn.other_user;
                  if (!other) return null;
                  const name = other.display_name || other.username;
                  const initials = getFeedInitials(other.display_name, other.username);

                  return (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectConnection(other.id, other);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-neutral-200/80 border border-black/[0.05] flex items-center justify-center text-[12px] font-semibold text-neutral-700 overflow-hidden shrink-0">
                        {other.avatar_url ? (
                          <img
                            src={other.avatar_url}
                            alt={name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] font-semibold text-neutral-900 truncate leading-tight">
                          {name}
                        </div>
                        <div className="text-[12px] text-neutral-500 truncate">
                          @{other.username}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-neutral-300 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
